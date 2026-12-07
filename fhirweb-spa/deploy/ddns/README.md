# Dynamic DNS Docker deployment

This profile prepares a separate hostname-based SPA and NGINX deployment alongside the existing LAN and public-IP profiles. It does not configure No-IP, change router or firewall rules, or modify Keycloak or the backend. Host port 9080 serves HTTP-01 challenges and host port 9443 serves HTTPS; the existing LAN and WAN profiles keep ports 443 and 8443.

This is a demo, not approval to expose patient data. The proxy includes administration and authoring APIs. Before public access, verify backend authentication, tenant and patient authorization, and restrict access to intended clients. Do not expose Keycloak administration, the FHIR server, PostgreSQL, Redis or other backend ports directly.

## DNS updater and networking

Register and maintain the No-IP hostname. Choose **one** updater:

- If the router supports No-IP, configure its Dynamic DNS page with the registered hostname and No-IP's supported update credentials. The router updates the DNS record when its public address changes, independently of WSL. Exact menus and supported No-IP credential types depend on the router model; protect those credentials.
- Alternatively, install and run No-IP's Linux DUC in WSL using [No-IP's instructions](https://www.noip.com/support/knowledgebase/install-linux-3-x-dynamic-update-client-duc). WSL and the updater must start automatically and remain running; configure secure credential storage and monitoring.

Verify the hostname's public A record matches the router's public IPv4 address. Remove any stale or unreachable AAAA record. Confirm the router's WAN address is publicly reachable, not behind CGNAT, and that the ISP permits inbound ports. Monitor the No-IP hostname's confirmation/expiry requirements.

When ready to activate, forward external **TCP 80 to `192.168.10.115:9080`** and **TCP 443 to `192.168.10.115:9443`**. Allow those host ports in Windows and, if applicable, Hyper-V firewall; port 80 must remain reachable for HTTP-01 renewal. Changing the existing external 443 forwarding moves public traffic away from the WAN profile. Do not forward to the LAN port 443: a client can forge a Host header. Restrict other routes to those explicitly intended and verify access from a separate network. Docker Desktop may not preserve the original client address; verify before relying on IP-based restrictions.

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

From an external client, check the hostname certificate, `https://<hostname>/realms/default/.well-known/openid-configuration`, login/logout, FHIR and API workflows, negative authorization cases and enabled SSE/WebSocket features. A local health check does not validate these or prove internet reachability. If setup fails after staging, inspect the DDNS container and `current` release before recovery; do not delete certificate material.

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
