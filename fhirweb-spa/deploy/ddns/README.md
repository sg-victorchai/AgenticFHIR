# Dynamic DNS Docker deployment

This profile prepares a separate hostname-based SPA and NGINX deployment alongside the existing LAN and public-IP profiles. It does not configure No-IP, change router or firewall rules, or modify Keycloak or the backend. Host port 9080 serves HTTP-01 challenges and host port 9443 serves HTTPS; the existing LAN and WAN profiles keep ports 443 and 8443.

This is a demo, not approval to expose patient data. The proxy includes administration and authoring APIs. Before public access, verify backend authentication, tenant and patient authorization, and restrict access to intended clients. Do not expose Keycloak administration, the FHIR server, PostgreSQL, Redis or other backend ports directly.

## DNS updater and networking

Register and maintain the No-IP hostname. Choose **one** updater:

- If the router supports No-IP, configure its Dynamic DNS page with the registered hostname and No-IP's supported update credentials. The router updates the DNS record when its public address changes, independently of WSL. Exact menus and supported No-IP credential types depend on the router model; protect those credentials.
- Alternatively, install and run No-IP's Linux DUC in WSL using [No-IP's instructions](https://www.noip.com/support/knowledgebase/install-linux-3-x-dynamic-update-client-duc). WSL and the updater must start automatically and remain running; configure secure credential storage and monitoring.

On Linksys routers, look for **Dynamic DNS / DDNS**, often under Connectivity or Security / Apps and Gaming. Check whether the provider list includes No-IP; support depends on the model and firmware. Do not select DynDNS assuming it is the same provider. If the public IP is guaranteed static, set the hostname's A record once; an updater is unnecessary. An address that has merely remained unchanged is not guaranteed static, so an updater is recommended. No-IP confirmation requirements still apply either way.

Verify the hostname's public A record matches the router's public IPv4 address. Remove any stale or unreachable AAAA record. Confirm the router's WAN address is publicly reachable, not behind CGNAT, and that the ISP permits inbound ports. Monitor the No-IP hostname's confirmation/expiry requirements.

When ready to activate, forward external **TCP 80 to `192.168.10.115:9080`** and **TCP 443 to `192.168.10.115:9443`**. Allow those host ports in Windows and, if applicable, Hyper-V firewall; port 80 must remain reachable for HTTP-01 renewal. Changing the existing external 443 forwarding moves public traffic away from the WAN profile. Do not forward to the LAN port 443: a client can forge a Host header. Restrict other routes to those explicitly intended and verify access from a separate network. Docker Desktop may not preserve the original client address; verify before relying on IP-based restrictions.

| Purpose | Router external TCP port | Windows destination | Windows inbound rule |
|---|---|---|---|
| Initial certificate issuance and renewal | 80 | `192.168.10.115:9080` | Allow TCP 9080 |
| HTTPS application and login | 443 | `192.168.10.115:9443` | Allow TCP 9443 |

In Windows Defender Firewall with Advanced Security, create inbound **Port / TCP / specific local port / Allow** rules for the two host ports. Enable the active network profile (Private in the inspected setup; check with `Get-NetConnectionProfile` in PowerShell). Local address can remain Any. HTTP-01 needs access from public certificate validators, so the 9080 rule cannot be limited to the home subnet or one test client's IP. For 9443, limit remote addresses to intended clients where practical; Any allows all internet clients through this rule. Your router's public IP is not the remote client's IP. Keep the existing LAN TCP 443 rule restricted to the LAN.

## Prepare

Run from `fhirweb-spa` in WSL with Docker Desktop, Node.js, npm, OpenSSL, curl and `flock` available. Install dependencies with `npm ci` if needed. The existing backend network defaults to `agentic-services_fhir-network`; set `LAN_BACKEND_NETWORK` if different. Ensure host ports 9080 and 9443 are free and the directories below are accessible to Docker.

```bash
cp -n deploy/ddns/env.example .env.ddns.local
export DDNS_HOSTNAME=example.ddns.net
export DDNS_DEPLOY_DIR="$HOME/.local/share/agenticfhir/ddns-deployment"
export DDNS_CERT_DIR="$HOME/.local/share/agenticfhir/ddns-certs"
export DDNS_WEBROOT="$HOME/.local/share/agenticfhir/ddns-webroot"
```

Replace `example.ddns.net` in both the export and **every URL** in `.env.ddns.local` with the registered lowercase hostname. The deployment checks the effective Vite settings, including shell and common `.env` overrides. `VITE_*` values are public in the bundle; do not include credentials or `VITE_API_KEY`. The script stores a hash to prevent an SPA-only update from changing configuration.

For the current deployment, use `DDNS_HOSTNAME=agentifhir.ddns.net` and these values in `.env.ddns.local`:

```dotenv
VITE_FHIR_BASE_URL=https://agentifhir.ddns.net/fhir
VITE_AGENT_API_BASE_URL=https://agentifhir.ddns.net
VITE_SSE_BASE_URL=https://agentifhir.ddns.net
VITE_OIDC_AUTHORITY=https://agentifhir.ddns.net/realms/default
VITE_OIDC_CLIENT_ID=fhir4java-web
VITE_OIDC_REDIRECT_URI=https://agentifhir.ddns.net/smartapp/callback
VITE_OIDC_SILENT_REDIRECT_URI=https://agentifhir.ddns.net/smartapp/silent-renew
VITE_OIDC_POST_LOGOUT_REDIRECT_URI=https://agentifhir.ddns.net/smartapp/login
```

Changing the env file alone does not change a running SPA: Vite embeds these URLs during the build. Do not deploy the LAN or public-IP bundle under the hostname.

## Bootstrap the certificate

After DNS and firewall/router port 80 are ready, start the HTTP-only challenge server:

```bash
bash deploy/ddns/deploy.sh bootstrap
mkdir -p "$DDNS_WEBROOT/.well-known/acme-challenge"
printf 'challenge-check\n' > "$DDNS_WEBROOT/.well-known/acme-challenge/probe"
```

From a separate external network, open `http://<hostname>/.well-known/acme-challenge/probe` and confirm it returns `challenge-check`. Remove only the test file afterwards: `rm "$DDNS_WEBROOT/.well-known/acme-challenge/probe"`. Then request the certificate interactively:

```bash
bash deploy/ddns/deploy.sh issue
```

Follow Certbot's account and terms prompts. The full certificate store is kept in `DDNS_CERT_DIR` and the challenge files in `DDNS_WEBROOT`; protect and back up the certificate store, which contains private keys and account data. Never copy private keys to clients. The script refuses to replace an existing certificate lineage. Use Let's Encrypt staging for repeated testing to avoid production rate limits.

### Certificate storage and permissions

Inside Certbot and NGINX, the paths are `/etc/letsencrypt/live/<hostname>/fullchain.pem` and `/etc/letsencrypt/live/<hostname>/privkey.pem`. On WSL, the same files are under `$DDNS_CERT_DIR/live/<hostname>/`. These are symlinks into `$DDNS_CERT_DIR/archive/<hostname>/`; for example, the first private key is `archive/agentifhir.ddns.net/privkey1.pem`. Renewal can change the numbered archive file, so use the stable `live` paths and preserve the entire store.

Certbot creates root-owned, restricted directories and keys. `Permission denied` when the WSL user lists `archive` or reads the key is expected, not a deployment failure. NGINX and Certbot have the required container privileges; the deployment script validates the store through a restricted, read-only container. Do not make keys world-readable, change ownership to work around the restriction, or print their contents.

An earlier script version reported `Missing certificate or key` after Certbot had successfully issued a certificate because it checked the store as the unprivileged host user. Use the corrected deployment script and continue to setup; do not request another certificate or delete the store.

Stop only the temporary HTTP server before starting the HTTPS profile; keep the same exports:

```bash
docker compose --profile bootstrap -p agenticfhir-ddns -f deploy/ddns/compose.yaml stop bootstrap
```

## Setup and identity migration

```bash
bash deploy/ddns/deploy.sh setup
```

Setup builds a separate `ddns` Vite release, removes source maps, starts NGINX and checks the local HTTPS listener using normal certificate verification. It requires the hostname certificate and the existing backend network. It will not overwrite an existing DDNS release or change the LAN, WAN or backend services.

Before public login, coordinate the hostname issuer with the backend operator: Keycloak's public hostname and backend expected issuer must use `https://<hostname>/realms/default`; the `fhir4java-web` client needs matching redirect, post-logout redirect and web-origin entries. Preserve internal discovery/JWKS access with certificate verification, and migrate or reconcile issuer-linked users and RBAC. Plan rollback and check whether LAN and public-IP logins continue to work; one fixed issuer is not interchangeable across origins. The Keycloak admin console and master realm must remain unavailable on the public proxy.

### Backend environment and issuer migration

These settings belong to the separate **agentic-services** repository, not this SPA's env file. The inspected backend Compose project uses `docker/env/linux-host.env`. Its `docker-compose.yml` already passes the values to the appropriate services:

| Variable | Service | Purpose |
|---|---|---|
| `KC_HOSTNAME=https://agentifhir.ddns.net` | `keycloak` | Public base URL, advertised login URLs and token issuer |
| `OAUTH2_PUBLIC_ISSUER_URI=https://agentifhir.ddns.net/realms/default` | `fhir-server` | Expected issuer when validating access tokens |

Edit the existing entries in `agentic-services/docker/env/linux-host.env`. `KC_HOSTNAME` is the origin **without** `/realms/default`; the backend expected issuer includes that realm path. Keep `KC_HOSTNAME_ADMIN=http://localhost:8180`, `KC_PROXY_HEADERS=xforwarded`, `KC_HTTP_ENABLED=true` and `KC_HOSTNAME_BACKCHANNEL_DYNAMIC=true` as configured.

The backend fetches discovery and signing keys (JWKS) using the tenant's internal issuer URL, such as `http://keycloak:8080/realms/default`. The dynamic backchannel allows internal discovery to advertise internal key endpoints while tokens retain the public issuer. Keep that internal access working; do not replace the tenant's discovery URL merely because the public issuer changes, or disable TLS verification for HTTPS requests.

User/RBAC records may be keyed by tenant, OAuth issuer and subject. Switching from `https://27.125.160.97/realms/default` to the hostname can prevent existing users from matching their roles. Before switching, the backend operator must back up the affected configuration and mappings, check for conflicting identities, migrate or reconcile the affected rows, and ensure provisioning uses the new issuer. Preserve subjects, tenant boundaries and grants; do not merge users by display name. Record how to reverse the migration without overwriting newer data.

After preparing the client settings below and agreeing the migration window, run from the backend repository:

```bash
cd /mnt/c/Users/victorchai/eclipse-workspace/github-repos/agentic-services
unset KC_HOSTNAME OAUTH2_PUBLIC_ISSUER_URI
docker compose --env-file docker/env/linux-host.env up -d --no-deps keycloak fhir-server
```

The `unset` prevents old exported values from overriding the env file. A shell export alone does not change existing containers; `up` recreates services when their configuration changes. `--no-deps` leaves dependencies such as PostgreSQL and Redis untouched; they must already be running. Both explicitly named services are handled, with a possible temporary interruption. Do not use `docker compose down` or remove data volumes for this change.

Changing the shared issuer can affect LAN and public-IP logins even though those containers remain running. Adding client redirect entries does not by itself make all origins interchangeable. Coordinate and test any required local access separately.

### Configure the Keycloak client from the command line

The public proxy intentionally denies `/admin/` and `/realms/master/`. The local console path is `http://localhost:8180/admin/master/console/`, not `/admin/master`. With a fixed public frontend hostname, local console authentication can still refer to the blocked public master realm. Do not expose that realm or weaken iframe protection to work around this; use local `kcadm.sh` access.

Run the following in WSL. Replace `<admin-username>`; the password is requested interactively, not placed in shell history. Keep using the same shell for the temporary config variable:

```bash
KC_CONFIG="/tmp/agenticfhir-kcadm-$$.config"
docker exec -it fhir4java-keycloak sh -c \
  'umask 077; exec /opt/keycloak/bin/kcadm.sh config credentials --config "$1" --server http://127.0.0.1:8080 --realm master --user "$2"' \
  sh "$KC_CONFIG" '<admin-username>'

docker exec fhir4java-keycloak /opt/keycloak/bin/kcadm.sh get clients \
  --config "$KC_CONFIG" -r default -q clientId=fhir4java-web \
  --fields id,clientId,redirectUris,webOrigins,attributes
```

Record the existing settings for rollback. Copy the returned client's internal `id` (not the text `fhir4java-web`) into `CLIENT_ID`, then append only entries not already present:

```bash
CLIENT_ID='<client-id-from-output>'
docker exec fhir4java-keycloak /opt/keycloak/bin/kcadm.sh update "clients/$CLIENT_ID" \
  --config "$KC_CONFIG" -r default \
  -s 'redirectUris+=https://agentifhir.ddns.net/smartapp/*' \
  -s 'webOrigins+=https://agentifhir.ddns.net'
```

Inspect the existing `attributes["post.logout.redirect.uris"]` value before updating it. Preserve its existing entries, separated by `##`, and append `https://agentifhir.ddns.net/smartapp/*` if needed. If the value is absent, use only the new URI. A value of `+` means the allowed login redirect URIs are reused, so adding the login redirect above is sufficient. Otherwise, replace the placeholder below with the complete preserved-and-extended value:

```bash
docker exec fhir4java-keycloak /opt/keycloak/bin/kcadm.sh update "clients/$CLIENT_ID" \
  --config "$KC_CONFIG" -r default \
  -s 'attributes."post.logout.redirect.uris"=<complete-post-logout-value>'
```

Re-run the client query to confirm the settings, then remove the temporary CLI credentials before recreating Keycloak:

```bash
docker exec fhir4java-keycloak rm -f "$KC_CONFIG"
unset KC_CONFIG CLIENT_ID
```

These changes update the running realm. The backend operator should also update its realm template and provisioning configuration for future installations; editing an import file alone does not update an existing realm.

### Acceptance and troubleshooting

From an external client, check the hostname certificate, `https://<hostname>/realms/default/.well-known/openid-configuration`, login/logout, FHIR and API workflows, negative authorization cases and enabled SSE/WebSocket features. A local health check does not validate these or prove internet reachability. If setup fails after staging, inspect the DDNS container and `current` release before recovery; do not delete certificate material.

For `agentifhir.ddns.net`, discovery must advertise `https://agentifhir.ddns.net/realms/default` as `issuer`, with public HTTPS hostname URLs for browser-facing authorization and token endpoints. Verify that `/admin/master/console/` and `/realms/master/.well-known/openid-configuration` remain denied on the public proxy.

If the HTTP probe cannot be reached externally, first check local delivery from WSL:

```bash
curl --noproxy '*' -H "Host: $DDNS_HOSTNAME" \
  http://127.0.0.1:9080/.well-known/acme-challenge/probe
```

If this returns `challenge-check`, inspect Windows/Hyper-V inbound TCP 9080 rules, router external 80 forwarding, public DNS and ISP filtering. Test with mobile data; a home-Wi-Fi failure alone may be a NAT-loopback limitation.

If discovery returns **401 UNAUTHENTICATED** and the FHIR backend logs `/realms/default/.well-known/openid-configuration`, the request is reaching the wrong upstream; do not disable backend authentication. Recreating backend containers can change or swap their IP addresses. The corrected DDNS NGINX template uses Docker DNS (`127.0.0.11`) with resolving upstreams so it refreshes addresses automatically.

To apply an updated proxy template to an existing DDNS container, run from `fhirweb-spa` with the same exports:

```bash
docker compose -p agenticfhir-ddns -f deploy/ddns/compose.yaml \
  up -d --no-deps --force-recreate nginx
curl --noproxy '*' --fail --resolve "$DDNS_HOSTNAME:9443:127.0.0.1" \
  "https://$DDNS_HOSTNAME:9443/realms/default/.well-known/openid-configuration"
```

This recreates only DDNS NGINX, briefly interrupting DDNS traffic; it does not rebuild the SPA or restart backend services. Then repeat the external discovery and login checks. If discovery still advertises an IP-based issuer, check the effective Keycloak environment and any realm-specific frontend URL override.

## Start the existing deployment after a reboot

Start Docker Desktop and the intended WSL distribution, then run from `fhirweb-spa` with the same DDNS exports used for setup:

```bash
bash deploy/ddns/deploy.sh start
```

`start` requires an existing release and unchanged effective Vite configuration. It validates the certificate, stops the temporary bootstrap server, and recreates only DDNS NGINX to restore its published ports. It checks host ports 9080/9443 and the served release, then checks Keycloak discovery and FHIR metadata separately with bounded retries. It does not rebuild the SPA, issue certificates, change the active release, or start/recreate backend services. Existing DDNS connections may briefly be interrupted.

If dependency checks fail, the command exits nonzero and explains which endpoint is unavailable; the SPA can still be running. A FHIR metadata failure may also indicate an access-policy restriction, not necessarily a stopped server. Ask the backend operator to recover missing services and repeat the check. In particular, a Docker Desktop error mounting Keycloak's `realm-export.json` after reboot belongs to the backend deployment and is not repaired by this script.

Do not run `bootstrap` for a deployment that already has a certificate, or start every stopped container indiscriminately: bootstrap and HTTPS NGINX both need host port 9080. Certbot is a one-shot tool, not a service that must stay running. The DDNS updater, if installed in WSL, must be managed separately. The `start` action does not configure Windows startup; arrange and test that independently, then verify access from an external network.

### Post-reboot troubleshooting checklist

Inspect container status and recent NGINX errors:

```bash
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
docker logs --since 10m --tail 100 agenticfhir-ddns-nginx-1
```

HTTPS access logging is enabled, including proxied frontend-to-backend requests. To follow it live:

```bash
docker logs -f --tail 100 agenticfhir-ddns-nginx-1
```

JSON access entries include method, path, status, upstream address/status and timing. Query strings, headers and bodies are excluded to avoid logging OAuth codes, WebSocket tickets and submitted data. Paths can still contain resource identifiers; restrict log access and retention. Error logs are separate and may include request details. HTTP challenge access logging remains disabled. Streaming requests are logged when they finish.

In the recovered deployment, DDNS NGINX publishes `0.0.0.0:9080->9080/tcp` and `0.0.0.0:9443->9443/tcp` (and possibly IPv6 mappings). Merely listing `9080/tcp, 9443/tcp` does not mean host ports are published. The bootstrap container should be stopped once the certificate has been issued. A previously observed reboot failure left bootstrap owning 9080 while NGINX appeared running without active host mappings; `start` stops bootstrap and recreates only DDNS NGINX to recover those mappings.

Interpret the recovery output and logs as follows:

| Output or symptom | Meaning and next step |
|---|---|
| `The existing DDNS deployment is not healthy` during `update` | SPA-only updates require a healthy running deployment. Use `start` for reboot recovery instead; do not rerun `setup`. |
| `DDNS SPA <release> is available on host port 9443` | The existing release and local HTTPS listener passed verification. This does not yet confirm login or internet access. |
| `Keycloak discovery is unavailable` followed by `DDNS SPA is running, but dependency checks failed` | NGINX recovery succeeded, but login is not ready. Inspect Keycloak separately; the nonzero exit is intentional and does not mean the SPA was rolled back or stopped. |
| `FHIR metadata is unavailable` | Check the FHIR container, its network membership, readiness and metadata access policy. |
| `keycloak could not be resolved` or `fhir-server could not be resolved` | The backend container may be stopped or absent from the shared network. NGINX automatically retries Docker DNS; check recent timestamps rather than assuming old errors are current. |
| `an upstream response is buffered to a temporary file` | A large response spilled from memory to a temporary file. This warning alone does not mean the service is down. |
| `Configuration complete; ready for start up` | The NGINX entrypoint completed configuration, not a readiness check for backend services or router/firewall access. |

For Keycloak startup failures, inspect the container state as well as its logs, because a Docker mount error can occur before Keycloak itself writes a new log entry:

```bash
docker inspect fhir4java-keycloak --format '{{.State.Status}} exit={{.State.ExitCode}} error={{.State.Error}}'
docker logs --since 10m --tail 50 fhir4java-keycloak
```

The observed exit-127 error referenced a Docker Desktop bind mount for `/opt/keycloak/data/import/realm-export.json` and reported `not a directory`. The backend operator should verify that the configured host source exists as a file, that WSL/Docker Desktop file sharing is ready, and recreate only the affected backend service using its existing Compose project and env file. Do not delete the database, reset the realm, or expose Keycloak publicly to resolve this.

After backend recovery, verify the local DDNS endpoints with normal certificate validation:

```bash
curl --noproxy '*' --fail --resolve "$DDNS_HOSTNAME:9443:127.0.0.1" \
  "https://$DDNS_HOSTNAME:9443/smartapp/release.txt"
curl --noproxy '*' --fail --resolve "$DDNS_HOSTNAME:9443:127.0.0.1" \
  "https://$DDNS_HOSTNAME:9443/realms/default/.well-known/openid-configuration"
```

A successful local SPA response with failed discovery indicates an identity dependency problem. If both succeed but the browser times out externally, check DNS, router forwarding and Windows/Hyper-V firewall rather than rebuilding the SPA. Confirm the Windows address remains `192.168.10.115`, the active network profile matches the firewall rule, and TCP 9443 is not limited to LAN remote addresses when public access is intended. Finally test the hostname and login from mobile data; local success does not prove external reachability.

## SPA updates and certificate renewal

With the same exports and unchanged effective `VITE_*` settings:

```bash
bash deploy/ddns/deploy.sh update
bash deploy/ddns/deploy.sh renew
```

`update` only builds and switches the SPA release, restoring the prior release if the local check fails. It refuses configuration changes. `renew` runs Certbot non-interactively, tests NGINX configuration and reloads NGINX after a successful renewal check. It requires the HTTPS container to be running and external HTTP-01 reachability; it does not install a scheduler.

Configure a reliable Windows scheduled task or equivalent to invoke `renew` at least twice daily as the deployment user, with the same exports, repository path and WSL distribution. Ensure Windows, WSL and Docker Desktop start and remain available, and monitor task failures, external reachability and certificate expiry. Test renewal with:

```bash
docker compose --profile tools -p agenticfhir-ddns -f deploy/ddns/compose.yaml run --rm -T certbot renew --dry-run
```

Staging certificates from a dry run are not installed as the live certificate. Separately verify the served certificate after an actual renewal.

Recheck DNS after a public IP change; a hostname certificate remains valid when only the IP changes. A hostname change requires a new certificate, SPA build, proxy configuration and coordinated issuer migration, not an SPA-only update.
