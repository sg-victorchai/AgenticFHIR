#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPA_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
export LAN_DEPLOY_DIR="${LAN_DEPLOY_DIR:-$HOME/.local/share/agenticfhir/lan-deployment}"
export LAN_CERT_DIR="${LAN_CERT_DIR:-$HOME/.local/share/agenticfhir/lan-certs}"
export LAN_BACKEND_NETWORK="${LAN_BACKEND_NETWORK:-agentic-services_fhir-network}"
COMPOSE=(docker compose -p agenticfhir-lan -f "$SCRIPT_DIR/compose.yaml")

fail() { echo "Error: $*" >&2; exit 1; }

make_certificate() {
  local public_ip="${LAN_PUBLIC_IP:-}" octet
  local -a octets
  [[ "$public_ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] ||
    fail "Set LAN_PUBLIC_IP to the public IPv4 address to include in the certificate."
  IFS=. read -r -a octets <<< "$public_ip"
  for octet in "${octets[@]}"; do
    [[ ! "$octet" =~ ^0[0-9]+$ ]] && (( 10#$octet <= 255 )) ||
      fail "LAN_PUBLIC_IP must be a valid dotted-decimal IPv4 address."
  done
  [[ "$public_ip" != "192.168.10.115" ]] ||
    fail "LAN_PUBLIC_IP must differ from the LAN IP."
  mkdir -p "$(dirname "$LAN_CERT_DIR")"
  mkdir -m 700 "$LAN_CERT_DIR" || fail "Certificate directory already exists: $LAN_CERT_DIR"
  (
    umask 077
    openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
      -keyout "$LAN_CERT_DIR/lan.key" -out "$LAN_CERT_DIR/lan.crt" \
      -subj "/CN=AgentiFHIR-Web/O=FHIR4Java Organization" \
      -addext "subjectAltName=IP:192.168.10.115,IP:$public_ip"
  )
  openssl x509 -in "$LAN_CERT_DIR/lan.crt" -noout -subject -dates -ext subjectAltName -fingerprint -sha256
  echo "Trust lan.crt on clients and the backend; never distribute lan.key."
}

check_certificate() {
  [[ -f "$LAN_CERT_DIR/lan.crt" && -f "$LAN_CERT_DIR/lan.key" ]] ||
    fail "Missing certificate or key in $LAN_CERT_DIR; run the certificate action first."
  openssl x509 -in "$LAN_CERT_DIR/lan.crt" -noout -checkend 0 >/dev/null ||
    fail "The LAN certificate has expired."
  openssl verify -CAfile "$LAN_CERT_DIR/lan.crt" -verify_ip 192.168.10.115 \
    "$LAN_CERT_DIR/lan.crt" >/dev/null || fail "Certificate trust or IP SAN check failed."
}

check_served_release() {
  local expected="$1" actual
  actual="$(curl --noproxy '*' --silent --show-error --fail --max-time 10 \
    --cacert "$LAN_CERT_DIR/lan.crt" --resolve 192.168.10.115:443:127.0.0.1 \
    https://192.168.10.115/smartapp/release.txt)" || return 1
  [[ "$actual" == "$expected" ]] || return 1
  curl --noproxy '*' --silent --show-error --fail --max-time 10 \
    --cacert "$LAN_CERT_DIR/lan.crt" --resolve 192.168.10.115:443:127.0.0.1 \
    -o /dev/null https://192.168.10.115/smartapp/login
}

activate_release() {
  local target="$1" link="$LAN_DEPLOY_DIR/.next-$$"
  ln -s "$target" "$link"
  mv -Tf "$link" "$LAN_DEPLOY_DIR/current"
}

main() {
  local action="${1:-}" config_hash current old_target release release_name
  [[ "$LAN_DEPLOY_DIR" == /* && "$LAN_CERT_DIR" == /* ]] ||
    fail "LAN_DEPLOY_DIR and LAN_CERT_DIR must be absolute paths."
  case "$action" in
    certificate) make_certificate; return ;;
    setup|update) ;;
    *) fail "Usage: bash deploy/lan/deploy.sh {certificate|setup|update}" ;;
  esac

  cd "$SPA_DIR"
  [[ -f .env.lan.local ]] || fail "Copy deploy/lan/env.example to .env.lan.local first."
  [[ -x node_modules/.bin/vite ]] || fail "Install SPA dependencies with npm ci first."
  check_certificate
  docker network inspect "$LAN_BACKEND_NETWORK" >/dev/null ||
    fail "Backend network $LAN_BACKEND_NETWORK is unavailable."
  config_hash="$(node "$SCRIPT_DIR/config-hash.mjs")"

  umask 022
  mkdir -p "$LAN_DEPLOY_DIR/releases"
  exec 9>"$LAN_DEPLOY_DIR/.deploy.lock"
  flock -n 9 || fail "Another LAN deployment is running."

  if [[ "$action" == setup ]]; then
    [[ ! -e "$LAN_DEPLOY_DIR/current" && ! -L "$LAN_DEPLOY_DIR/current" ]] ||
      fail "A LAN deployment already exists; use update instead."
    [[ -z "$("${COMPOSE[@]}" ps -q nginx)" ]] ||
      fail "The LAN Compose service already exists; inspect it before setup."
  else
    [[ -L "$LAN_DEPLOY_DIR/current" && -f "$LAN_DEPLOY_DIR/current/config.sha256" ]] ||
      fail "No existing LAN release was found."
    [[ "$(cat "$LAN_DEPLOY_DIR/current/config.sha256")" == "$config_hash" ]] ||
      fail "LAN build configuration changed; coordinate a full configuration change."
    current="$(cat "$LAN_DEPLOY_DIR/current/smartapp/release.txt")"
    [[ -n "$("${COMPOSE[@]}" ps -q --status running nginx)" ]] &&
      check_served_release "$current" || fail "The existing LAN deployment is not healthy."
  fi

  release="$(mktemp -d "$LAN_DEPLOY_DIR/releases/release.XXXXXXXX")"
  release_name="$(basename "$release")"
  NODE_ENV=production npm run build -- --mode lan --outDir "$release/smartapp"
  [[ -f "$release/smartapp/index.html" ]] || fail "The SPA build did not produce index.html."
  find "$release/smartapp" -type f -name '*.map' -delete
  printf '%s\n' "$release_name" > "$release/smartapp/release.txt"
  printf '%s\n' "$config_hash" > "$release/config.sha256"
  chmod -R a+rX "$release"

  old_target=""
  if [[ "$action" == update ]]; then old_target="$(readlink "$LAN_DEPLOY_DIR/current")"; fi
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
    fail "Setup verification failed; inspect the LAN container and deployment before retrying."
  fi
  echo "Serving $release_name at https://192.168.10.115/smartapp/"
  echo "Verify browser login and API access with trusted clients."
}

main "$@"
