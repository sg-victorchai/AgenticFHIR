#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPA_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
export DDNS_DEPLOY_DIR="${DDNS_DEPLOY_DIR:-$HOME/.local/share/agenticfhir/ddns-deployment}"
export DDNS_CERT_DIR="${DDNS_CERT_DIR:-$HOME/.local/share/agenticfhir/ddns-certs}"
export DDNS_WEBROOT="${DDNS_WEBROOT:-$HOME/.local/share/agenticfhir/ddns-webroot}"
export LAN_BACKEND_NETWORK="${LAN_BACKEND_NETWORK:-agentic-services_fhir-network}"
COMPOSE=(docker compose --profile bootstrap --profile tools -p agenticfhir-ddns -f "$SCRIPT_DIR/compose.yaml")

fail() { echo "Error: $*" >&2; exit 1; }

inspect_certificate() {
  docker run --rm --network none --read-only --cap-drop ALL --cap-add DAC_OVERRIDE \
    --security-opt no-new-privileges \
    --mount "type=bind,src=$DDNS_CERT_DIR,dst=/etc/letsencrypt,readonly" \
    --entrypoint sh certbot/certbot:v5.10.0 -c '
      dir="/etc/letsencrypt/live/$2"
      case "$1" in
        state)
          if [ -e "$dir" ] || [ -L "$dir" ]; then echo present; else echo absent; fi
          ;;
        validate)
          [ -f "$dir/fullchain.pem" ] && [ -f "$dir/privkey.pem" ] &&
            openssl x509 -in "$dir/fullchain.pem" -noout -checkend 0 >/dev/null &&
            openssl x509 -in "$dir/fullchain.pem" -noout -checkhost "$2" >/dev/null
          ;;
      esac
    ' sh "$1" "$DDNS_HOSTNAME"
}

check_certificate() {
  inspect_certificate validate ||
    fail "Certificate or key is missing, expired, unreadable, or does not match $DDNS_HOSTNAME."
}

check_served_release() {
  local expected="$1" actual
  actual="$(curl --noproxy '*' --silent --show-error --fail --max-time 10 \
    --resolve "$DDNS_HOSTNAME:9443:127.0.0.1" \
    "https://$DDNS_HOSTNAME:9443/smartapp/release.txt")" || return 1
  [[ "$actual" == "$expected" ]] || return 1
  curl --noproxy '*' --silent --show-error --fail --max-time 10 \
    --resolve "$DDNS_HOSTNAME:9443:127.0.0.1" \
    -o /dev/null "https://$DDNS_HOSTNAME:9443/smartapp/login"
}

activate_release() {
  local target="$1" link="$DDNS_DEPLOY_DIR/.next-$$"
  ln -s "$target" "$link"
  mv -Tf "$link" "$DDNS_DEPLOY_DIR/current"
}

wait_for_endpoint() {
  local path="$1" attempt
  for attempt in {1..6}; do
    if curl --noproxy '*' --silent --fail --max-time 5 \
      --resolve "$DDNS_HOSTNAME:9443:127.0.0.1" \
      -o /dev/null "https://$DDNS_HOSTNAME:9443$path"; then
      return 0
    fi
    if [[ "$attempt" != 6 ]]; then sleep 2; fi
  done
  return 1
}

main() {
  local action="${1:-}" config_hash current old_target release release_name cert_state port attempt unhealthy
  case "$action" in
    bootstrap|issue|setup|start|update|renew) ;;
    *) fail "Usage: bash deploy/ddns/deploy.sh {bootstrap|issue|setup|start|update|renew}" ;;
  esac
  [[ "$DDNS_DEPLOY_DIR" == /* && "$DDNS_CERT_DIR" == /* && "$DDNS_WEBROOT" == /* ]] ||
    fail "DDNS_DEPLOY_DIR, DDNS_CERT_DIR and DDNS_WEBROOT must be absolute paths."
  cd "$SPA_DIR"
  [[ -f .env.ddns.local ]] || fail "Copy deploy/ddns/env.example to .env.ddns.local and set the hostname URLs."
  [[ -x node_modules/.bin/vite ]] || fail "Install SPA dependencies with npm ci first."
  config_hash="$(node "$SCRIPT_DIR/config-hash.mjs")"

  umask 022
  mkdir -p "$DDNS_DEPLOY_DIR/releases" "$DDNS_WEBROOT"
  mkdir -p -m 700 "$DDNS_CERT_DIR"
  exec 9>"$DDNS_DEPLOY_DIR/.deploy.lock"
  flock -n 9 || fail "Another DDNS deployment operation is running."

  case "$action" in
    bootstrap)
      [[ -z "$("${COMPOSE[@]}" ps -q --status running nginx)" ]] ||
        fail "The DDNS HTTPS service is already running."
      "${COMPOSE[@]}" up -d bootstrap
      "${COMPOSE[@]}" exec -T bootstrap nginx -t
      echo "HTTP challenge server is listening on host port 9080."
      echo "Verify public DNS and external HTTP-01 reachability before running issue."
      return
      ;;
    issue)
      [[ -n "$("${COMPOSE[@]}" ps -q --status running bootstrap)" ]] ||
        fail "Start the HTTP challenge server with bootstrap first."
      cert_state="$(inspect_certificate state)" ||
        fail "Unable to inspect the certificate store."
      [[ "$cert_state" == absent ]] ||
        fail "Certificate already exists; inspect it instead of issuing another."
      "${COMPOSE[@]}" run --rm certbot certonly --webroot -w /var/lib/letsencrypt \
        --cert-name "$DDNS_HOSTNAME" -d "$DDNS_HOSTNAME"
      check_certificate
      echo "Certificate issued. Stop bootstrap before running setup."
      return
      ;;
    renew)
      [[ -n "$("${COMPOSE[@]}" ps -q --status running nginx)" ]] ||
        fail "The DDNS HTTPS service must be running for renewal."
      "${COMPOSE[@]}" run --rm -T certbot renew --non-interactive
      "${COMPOSE[@]}" exec -T nginx nginx -t
      "${COMPOSE[@]}" exec -T nginx nginx -s reload
      echo "Renewal check completed and NGINX reloaded."
      return
      ;;
  esac

  check_certificate
  docker network inspect "$LAN_BACKEND_NETWORK" >/dev/null ||
    fail "Backend network $LAN_BACKEND_NETWORK is unavailable."
  if [[ "$action" == start ]]; then
    [[ -L "$DDNS_DEPLOY_DIR/current" && -f "$DDNS_DEPLOY_DIR/current/config.sha256" &&
       -f "$DDNS_DEPLOY_DIR/current/smartapp/release.txt" ]] ||
      fail "No existing DDNS release was found; use setup for the first deployment."
    [[ "$(cat "$DDNS_DEPLOY_DIR/current/config.sha256")" == "$config_hash" ]] ||
      fail "DDNS build configuration changed; coordinate a full configuration change."
    current="$(cat "$DDNS_DEPLOY_DIR/current/smartapp/release.txt")"
    "${COMPOSE[@]}" stop bootstrap
    "${COMPOSE[@]}" up -d --no-deps --force-recreate nginx
    "${COMPOSE[@]}" exec -T nginx nginx -t
    for port in 9080 9443; do
      [[ -n "$("${COMPOSE[@]}" port nginx "$port")" ]] ||
        fail "DDNS NGINX has no published host port $port."
    done
    for attempt in {1..6}; do
      if check_served_release "$current"; then break; fi
      [[ "$attempt" != 6 ]] || fail "DDNS SPA verification failed; inspect NGINX ports, mounts and logs."
      sleep 2
    done
    echo "DDNS SPA $current is available on host port 9443."
    unhealthy=0
    if ! wait_for_endpoint /realms/default/.well-known/openid-configuration; then
      echo "Error: Keycloak discovery is unavailable through DDNS; login is not ready. Inspect the backend Keycloak service." >&2
      unhealthy=1
    fi
    if ! wait_for_endpoint /fhir/metadata; then
      echo "Error: FHIR metadata is unavailable through DDNS. Inspect the backend service and its access policy." >&2
      unhealthy=1
    fi
    [[ "$unhealthy" == 0 ]] ||
      fail "DDNS SPA is running, but dependency checks failed. No backend services were changed."
    echo "Keycloak discovery and FHIR metadata are reachable; verify external access and login separately."
    return
  fi
  if [[ "$action" == setup ]]; then
    [[ ! -e "$DDNS_DEPLOY_DIR/current" && ! -L "$DDNS_DEPLOY_DIR/current" ]] ||
      fail "A DDNS deployment already exists; use update instead."
    [[ -z "$("${COMPOSE[@]}" ps -q nginx)" ]] ||
      fail "The DDNS Compose service already exists; inspect it before setup."
    [[ -z "$("${COMPOSE[@]}" ps -q --status running bootstrap)" ]] ||
      fail "Stop the bootstrap service before setup."
  else
    [[ -L "$DDNS_DEPLOY_DIR/current" && -f "$DDNS_DEPLOY_DIR/current/config.sha256" ]] ||
      fail "No existing DDNS release was found."
    [[ "$(cat "$DDNS_DEPLOY_DIR/current/config.sha256")" == "$config_hash" ]] ||
      fail "DDNS build configuration changed; coordinate a full configuration change."
    current="$(cat "$DDNS_DEPLOY_DIR/current/smartapp/release.txt")"
    [[ -n "$("${COMPOSE[@]}" ps -q --status running nginx)" ]] &&
      check_served_release "$current" || fail "The existing DDNS deployment is not healthy."
  fi

  release="$(mktemp -d "$DDNS_DEPLOY_DIR/releases/release.XXXXXXXX")"
  release_name="$(basename "$release")"
  NODE_ENV=production npm run build -- --mode ddns --outDir "$release/smartapp"
  [[ -f "$release/smartapp/index.html" ]] || fail "The SPA build did not produce index.html."
  find "$release/smartapp" -type f -name '*.map' -delete
  printf '%s\n' "$release_name" > "$release/smartapp/release.txt"
  printf '%s\n' "$config_hash" > "$release/config.sha256"
  chmod -R a+rX "$release"

  old_target=""
  if [[ "$action" == update ]]; then old_target="$(readlink "$DDNS_DEPLOY_DIR/current")"; fi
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
    fail "Setup verification failed; inspect the DDNS container and deployment before retrying."
  fi
  echo "Serving $release_name for $DDNS_HOSTNAME via host port 9443."
  echo "Public login requires coordinated Keycloak and backend issuer configuration."
}

main "$@"
