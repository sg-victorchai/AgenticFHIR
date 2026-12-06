#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPA_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
export WAN_DEPLOY_DIR="${WAN_DEPLOY_DIR:-$HOME/.local/share/agenticfhir/wan-deployment}"
export LAN_CERT_DIR="${LAN_CERT_DIR:-$HOME/.local/share/agenticfhir/lan-certs}"
export LAN_BACKEND_NETWORK="${LAN_BACKEND_NETWORK:-agentic-services_fhir-network}"
COMPOSE=(docker compose -p agenticfhir-wan -f "$SCRIPT_DIR/compose.yaml")

fail() { echo "Error: $*" >&2; exit 1; }

check_certificate() {
  [[ -f "$LAN_CERT_DIR/lan.crt" && -f "$LAN_CERT_DIR/lan.key" ]] ||
    fail "Missing certificate or key in $LAN_CERT_DIR."
  openssl x509 -in "$LAN_CERT_DIR/lan.crt" -noout -checkend 0 >/dev/null ||
    fail "The WAN certificate has expired."
  openssl verify -CAfile "$LAN_CERT_DIR/lan.crt" -verify_ip "$WAN_PUBLIC_IP" \
    "$LAN_CERT_DIR/lan.crt" >/dev/null || fail "Certificate trust or public IP SAN check failed."
}

check_served_release() {
  local expected="$1" actual
  actual="$(curl --noproxy '*' --silent --show-error --fail --max-time 10 \
    --cacert "$LAN_CERT_DIR/lan.crt" --resolve "$WAN_PUBLIC_IP:8443:127.0.0.1" \
    "https://$WAN_PUBLIC_IP:8443/smartapp/release.txt")" || return 1
  [[ "$actual" == "$expected" ]] || return 1
  curl --noproxy '*' --silent --show-error --fail --max-time 10 \
    --cacert "$LAN_CERT_DIR/lan.crt" --resolve "$WAN_PUBLIC_IP:8443:127.0.0.1" \
    -o /dev/null "https://$WAN_PUBLIC_IP:8443/smartapp/login"
}

activate_release() {
  local target="$1" link="$WAN_DEPLOY_DIR/.next-$$"
  ln -s "$target" "$link"
  mv -Tf "$link" "$WAN_DEPLOY_DIR/current"
}

main() {
  local action="${1:-}" config_hash current old_target release release_name
  [[ "$WAN_DEPLOY_DIR" == /* && "$LAN_CERT_DIR" == /* ]] ||
    fail "WAN_DEPLOY_DIR and LAN_CERT_DIR must be absolute paths."
  case "$action" in
    setup|update) ;;
    *) fail "Usage: bash deploy/wan/deploy.sh {setup|update}" ;;
  esac

  cd "$SPA_DIR"
  [[ -f .env.wan.local ]] || fail "Copy deploy/wan/env.example to .env.wan.local and set the WAN URLs."
  [[ -x node_modules/.bin/vite ]] || fail "Install SPA dependencies with npm ci first."
  config_hash="$(node "$SCRIPT_DIR/config-hash.mjs")"
  check_certificate
  docker network inspect "$LAN_BACKEND_NETWORK" >/dev/null ||
    fail "Backend network $LAN_BACKEND_NETWORK is unavailable."

  umask 022
  mkdir -p "$WAN_DEPLOY_DIR/releases"
  exec 9>"$WAN_DEPLOY_DIR/.deploy.lock"
  flock -n 9 || fail "Another WAN deployment is running."

  if [[ "$action" == setup ]]; then
    [[ ! -e "$WAN_DEPLOY_DIR/current" && ! -L "$WAN_DEPLOY_DIR/current" ]] ||
      fail "A WAN deployment already exists; use update instead."
    [[ -z "$("${COMPOSE[@]}" ps -q nginx)" ]] ||
      fail "The WAN Compose service already exists; inspect it before setup."
  else
    [[ -L "$WAN_DEPLOY_DIR/current" && -f "$WAN_DEPLOY_DIR/current/config.sha256" ]] ||
      fail "No existing WAN release was found."
    [[ "$(cat "$WAN_DEPLOY_DIR/current/config.sha256")" == "$config_hash" ]] ||
      fail "WAN build configuration changed; coordinate a full configuration change."
    current="$(cat "$WAN_DEPLOY_DIR/current/smartapp/release.txt")"
    [[ -n "$("${COMPOSE[@]}" ps -q --status running nginx)" ]] &&
      check_served_release "$current" || fail "The existing WAN deployment is not healthy."
  fi

  release="$(mktemp -d "$WAN_DEPLOY_DIR/releases/release.XXXXXXXX")"
  release_name="$(basename "$release")"
  NODE_ENV=production npm run build -- --mode wan --outDir "$release/smartapp"
  [[ -f "$release/smartapp/index.html" ]] || fail "The SPA build did not produce index.html."
  find "$release/smartapp" -type f -name '*.map' -delete
  printf '%s\n' "$release_name" > "$release/smartapp/release.txt"
  printf '%s\n' "$config_hash" > "$release/config.sha256"
  chmod -R a+rX "$release"

  old_target=""
  if [[ "$action" == update ]]; then old_target="$(readlink "$WAN_DEPLOY_DIR/current")"; fi
  activate_release "releases/$release_name"
  if [[ "$action" == setup ]]; then
    "${COMPOSE[@]}" up -d nginx
    "${COMPOSE[@]}" exec -T nginx nginx -t
  fi

  if ! check_served_release "$release_name"; then
    if [[ -n "$old_target" ]]; then
      activate_release "$old_target"
      if check_served_release "$current"; then
        fail "New release verification failed; restored $current."
      fi
      fail "New release verification failed; previous release was restored but did not pass verification."
    fi
    fail "Setup verification failed; inspect the WAN container and deployment before retrying."
  fi
  echo "Serving $release_name at https://$WAN_PUBLIC_IP/smartapp/ via host port 8443."
  echo "Internet login requires coordinated Keycloak and backend issuer configuration."
}

main "$@"
