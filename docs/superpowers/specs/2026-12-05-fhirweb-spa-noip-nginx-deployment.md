# FHIR Web SPA: Local Docker HTTPS to Dynamic-DNS Deployment

**Date:** 2026-12-05

**Status:** LAN, public-IP demo and DDNS deployment profiles implemented. DDNS activation, certificate issuance and renewal scheduling, public identity integration and internet reachability require operator configuration and verification.

**Scope:** Deploy `fhirweb-spa` behind NGINX in local Docker first, reachable on the LAN at `https://192.168.10.115` with a self-signed certificate; optionally deploy a separate public-IP demo, then later expose it through a free No-IP hostname and a publicly trusted Let's Encrypt certificate.

## 1. Goals and boundaries

- **Phase 1 (local/LAN):** Serve the production SPA at `https://192.168.10.115/smartapp/` through Docker Desktop on the Windows host, using a self-signed certificate with the IP address in its subject alternative names (SAN).
- **Phase 2 (public, optional):** Serve the same application at `https://<hostname>/smartapp/`, update DNS when the public IP changes, and use a publicly trusted, automatically renewed certificate.
- Preserve SPA navigation, OIDC login, FHIR and agent API access, server-sent events (SSE), and WebSocket voice input where those features are deployed.
- Provide operational procedures, security requirements and acceptance checks.

The preferred proof-of-concept design runs NGINX in a Linux container on Docker Desktop for Windows, alongside the existing `agentic-services` Compose stack and Keycloak. Phase 1 is for trusted LAN clients and does not require public DNS, router port forwarding, No-IP or Let's Encrypt. Phase 2 adds those public-network dependencies. Direct installation in WSL 2 remains an alternative (section 5.3). The actual public hostname, router/firewall configuration and enabled application features remain **unconfirmed**. Examples use `yourapp.ddns.net`; replace it throughout with the registered hostname.

**Feasibility:** Both phases are feasible if Windows/Docker Desktop can publish TCP 443 to the LAN, the Windows firewall permits the intended clients, and NGINX can reach the backend services. Phase 1's self-signed certificate encrypts traffic but is not automatically trusted by browsers; install/trust the certificate (or its local CA) on each client to avoid browser warnings and OIDC/API failures. Phase 2 additionally requires an externally reachable public IP, working inbound TCP 80/443 and a DNS name; CGNAT, ISP filtering or router policy can block it. Phase 1 is a practical local deployment and integration test, not proof that internet exposure will work.

This is a proof-of-concept design, **not approval to expose real patient information**. A clinical deployment requires a separate security, privacy, authorization and operational review. NGINX, No-IP and TLS do not themselves provide application authorization.

## 2. Current application constraints

- `fhirweb-spa/package.json` builds a static Vite bundle with `npm run build`; the production server need not run Node.js.
- `vite.config.ts` sets `base: '/smartapp'`, and `src/main.tsx` sets React Router's basename to `/smartapp`. The files from `dist` must therefore be served under `/smartapp/`, with an HTML fallback for application routes.
- The Vite development server's `/fhir-proxy` is **not** a production proxy. `public/staticwebapp.config.json` is an Azure Static Web Apps configuration and has no effect on NGINX.
- Several clients default to `http://localhost:8080`; OIDC defaults to `http://localhost:8180/realms/default`. In a remote user's browser, `localhost` refers to that user's device. Set the production values explicitly.
- Build-time `VITE_*` values are included in browser-delivered code. They are public configuration, not a secret store. Do not put an API key, password or client secret in them. Existing code supports `VITE_API_KEY`; do not rely on that mechanism to protect a secret.
- The app uses OIDC callbacks under `/smartapp/callback`, `/smartapp/silent-renew`, and `/smartapp/login`. SMART-on-FHIR launch additionally uses `/smartapp/launch`.
- SSE uses `/api/events/stream`; realtime speech uses `/api/agentbuilder/ws-ticket` and `/ws/agentbuilder/stt`. The WebSocket ticket is a short-lived query parameter and must not be logged.
- `vite.config.ts` currently enables production source maps. Decide whether to generate them privately; at minimum, do not publish `.map` files or expose them through NGINX.

### Existing backend and identity stack

The inspected `agentic-services/docker-compose.yml` defines `fhir-server`, `keycloak`, `postgres`, `redis` and optional `ollama` on `fhir-network`. The running Compose project uses the Docker network `agentic-services_fhir-network`. NGINX can join this network and reach `fhir-server:8080` and `keycloak:8080` by service name. The actual network name is project-dependent; verify it at deployment.

At inspection time, FHIR, Keycloak, PostgreSQL and Redis had host ports published on all interfaces. Keycloak used `start-dev`, and Compose contained development credential defaults. The Keycloak health check reported unhealthy because `curl` was absent from its image, although its discovery endpoint returned HTTP 200 locally. The FHIR container was running, but its health endpoint timed out during a five-second check; readiness was not established. Recheck all of these conditions rather than assuming they remain unchanged.

The backend's `docs/SMARTONFHIR-SETUP-AND-INTEGRATION-GUIDE.md` describes the existing OIDC, SMART and role provisioning model. Its examples are primarily for local development or Azure and must be adapted, not copied verbatim, to this deployment.

## 3. Architecture

```text
Phase 1 — local/LAN
Browser on trusted LAN
  | HTTPS :443 to https://192.168.10.115 (self-signed certificate)
  v
Windows host / Docker Desktop
  | published TCP 443 (and optional TCP 80 redirect)
  v
NGINX container on agentic-services_fhir-network
  |-- /smartapp/              static Vite build + SPA fallback
  |-- /fhir/..., /api/..., /ws/... --> fhir-server:8080
  |-- /.well-known/smart-configuration --> fhir-server:8080, if SMART enabled
  `-- /realms/default/..., /resources/... --> keycloak:8080

Phase 2 — public, after Phase 1 acceptance
Browser --> https://yourapp.ddns.net --> public IP/router :80/:443
                                      --> Windows / Docker Desktop --> same NGINX
No-IP updater --> DNS A/AAAA record when the public IP changes
Certbot       --> Let's Encrypt HTTP-01 challenge on port 80; renews hostname cert
```

The browser uses one HTTPS origin. NGINX forwards approved backend and identity paths over the Docker network. `localhost` inside NGINX means the NGINX container, **not** the FHIR or Keycloak container. Docker service names are internal addresses and must never appear in browser-facing discovery documents. If services are moved to another network or host, adapt the upstreams accordingly.

The example uses HTTP on the local Docker bridge only for this single-host proof of concept; Docker network membership is not authentication or encryption. Across hosts or untrusted networks, use authenticated TLS with upstream certificate verification, including the correct server name; do not disable verification. Ensure backend and Keycloak trust forwarded headers only from the proxy, and restrict network membership.

### 3.1 Separate deployment profiles

Maintain two independently selectable configuration sets for the same application and backend:

| Configuration | `lan` (Phase 1) | `ddns` (Phase 2) |
|---|---|---|
| Browser origin | `https://192.168.10.115` | `https://yourapp.ddns.net` (replace with actual hostname) |
| SPA build | `lan` Vite mode and IP-based URLs | `ddns` Vite mode and hostname-based URLs |
| NGINX / Docker | IP server name, local certificate, port 443; LAN firewall scope | Hostname server name, public certificate, ports 80/443; approved public firewall and router rules |
| TLS | Self-signed IP-SAN certificate, explicitly trusted by clients and backend | Let's Encrypt hostname certificate and monitored renewal |
| Identity | IP-based issuer and matching client redirects, tenant issuer and backend trust | Hostname-based issuer and matching client redirects, tenant issuer and backend trust |

An intermediate **public-IP demo** profile is implemented in `fhirweb-spa/deploy/wan/`. It builds a separate SPA for the operator-supplied public IPv4 address and runs a separate NGINX container on host port 8443; the router forwards external 443 to that port. The self-signed certificate must contain that public IP. It does not configure Keycloak or the backend: public login and continued LAN login require coordinated identity and RBAC changes before acceptance. Use non-sensitive demo data and restrict external access until authorization is verified.

The deployment instructions are in `fhirweb-spa/deploy/lan/` and `fhirweb-spa/deploy/ddns/`. The DDNS profile uses separate host ports 9080 and 9443, with external ports 80 and 443 forwarded to them; its HTTP bootstrap and HTTPS service use port 9080 at different times. Profiles reuse the application-route policy and upstream services while keeping environment, NGINX configuration, certificates and published ports distinct. The containers can run concurrently, but are not assumed to support simultaneous login with a single fixed issuer; one router mapping selects the public HTTPS profile. Docker Compose merges configuration across files: inspect the rendered result rather than assuming an override removes inherited ports, volumes or services.

Separate profiles make the deployment settings repeatable; they **do not** by themselves preserve identity or permissions when the issuer changes. The IP-to-hostname issuer migration and rollback described in section 8 remain required. As an alternative, a single canonical hostname issuer from the start may avoid that change, but requires a chosen hostname, LAN DNS resolution, suitable hostname certificate trust and explicit cross-origin/redirect testing if the SPA remains accessed by IP. That alternative is not assumed by the profiles above.

## 4. Prerequisites and decisions

### Phase 1: local/LAN

1. Reserve `192.168.10.115` for the Windows host using a static address or DHCP reservation. It must be the Windows host's reachable LAN IPv4 address, not the WSL or container address.
2. Confirm LAN clients can route to that address. Publish NGINX's port 443 from Docker Desktop and permit TCP 443 in Windows/Hyper-V firewall only for the intended LAN profile and clients. Do not configure router port forwarding for this phase.
3. Generate a self-signed certificate whose SAN contains `IP:192.168.10.115` and the operator-supplied public IPv4 address. Decide how the certificate or issuing local CA will be trusted on each browser/client. Do not expect a public CA to issue a certificate for this private LAN IP.
4. Confirm the Docker network, backend service names, identity settings and required application features described below. Keep backend and database ports unavailable to the LAN unless separately required and protected.

### Phase 2: public DDNS

1. Register a free hostname with [No-IP](https://www.noip.com/) and retain control of the account and notification email. Free hostnames require [confirmation every 30 days](https://www.noip.com/support/knowledgebase/why-is-my-hostname-pending-deletion); configure an owner and reminders.
2. Obtain a public IPv4 address, or a working public IPv6 setup. Confirm that DNS records point only to addresses that actually reach this host. A stale or unreachable AAAA record can break validation and some users' access.
3. Ensure TCP ports 80 and 443 reach NGINX from the internet. Configure the router's port forwarding, host firewall and any cloud security groups. Carrier-grade NAT, ISP port blocking or upstream network policy can prevent direct hosting; if so, arrange a public host or approved gateway instead.
4. Confirm the deployment host OS, NGINX installation method, certificate management and a responsible operator. Do not expose SSH publicly without an approved access policy.
5. Confirm the actual FHIR, API, SSE, WebSocket and OIDC endpoints, tenant path, upstream authentication and allowed public operations. Confirm whether SMART launch, streaming and voice are in scope.
6. Confirm that the backend enforces authentication, tenant isolation and authorization independently of browser-side route guards. Review uploads, request size limits, timeouts and rate limits against actual backend requirements.

No-IP provides a hostname under a domain it controls, not ownership of a domain. Loss of the account or failure to confirm the hostname can interrupt service; if the hostname is later reassigned, stale clients could be redirected elsewhere. Use MFA where supported, monitor expiry and prefer an organization-controlled domain for production.

## 5. Network setup

### 5.1 Phase 1: local/LAN access by Windows IP

1. Verify the Windows host owns the reserved `192.168.10.115` address and that it is reachable from a second device on the intended LAN. A successful request from inside a container or WSL alone is not sufficient.
2. Publish NGINX's TCP 443 port to the Windows host. Check Docker Desktop and Windows/Hyper-V firewall behavior, and permit access only from the intended LAN. Do not forward ports on the internet router at this stage.
3. Start with an HTTPS-only listener if practical. If HTTP is also published, redirect it to `https://192.168.10.115`; do not serve application traffic over cleartext HTTP.
4. Use a self-signed server certificate with an IP SAN for `192.168.10.115`. Distribute it securely and explicitly trust it on each test client, or issue the server certificate from a private local CA and trust that CA. If a browser warning is bypassed instead, record that as a test-only exception: it does not establish a trusted deployment, and browser APIs/OIDC redirects may still fail.
5. Configure the app's public FHIR/API/SSE/OIDC URLs for the IP-based HTTPS origin, then verify Keycloak's issuer, redirect URIs, web origins, cookies and backend TLS trust. Use non-sensitive test data only.
6. Confirm the service is not reachable from outside the LAN. Inspect router forwarding and externally test from a separate network; do not infer isolation merely from using a private IP.

### 5.2 Phase 2: public Dynamic DNS and edge networking

1. Create a DNS host in No-IP and select its supported free domain suffix. Record the full hostname and confirmation deadline.
2. Configure **one** updater: either the router's No-IP integration or the [No-IP Linux Dynamic Update Client](https://www.noip.com/support/knowledgebase/install-linux-3-x-dynamic-update-client-duc). If the host is behind NAT, the published address must be the external IP, not its private address.
3. For Linux DUC, follow No-IP's current install and [startup instructions](https://www.noip.com/support/knowledgebase/running-linux-duc-v3-0-startup-2) for the installed version. Use a dedicated update credential where supported; keep credentials out of Git, shell history, command-line arguments and logs, and restrict any configuration file to the service account and administrator. Verify the service starts on boot and after failure.
4. Forward external TCP 80 and 443 to the correct internal host, allowing them in each relevant firewall. Do not expose backend or database ports as a shortcut.
5. Verify the A/AAAA answers from an external resolver and compare them with the actual public addresses. Test from a separate network, such as a mobile connection; local NAT loopback may not work.
6. After an IP change, verify the updater publishes the new address, DNS answers converge, and external HTTPS works. A DNS change does not itself require a new certificate: the certificate is for the hostname.

### 5.3 Hosting NGINX in WSL 2 on Windows

NGINX, Certbot and the SPA can run inside a Linux distribution under WSL 2. This is suitable for a proof of concept; for a continuously available public or clinical service, prefer a dedicated Linux server or VM with an appropriate operational and security review.

The WSL-specific traffic path is:

```text
Internet --> router :80/:443 --> Windows host :80/:443
         --> WSL networking / firewall --> NGINX in WSL
```

1. **Network mode:** With the default WSL 2 NAT, configure Windows-to-WSL forwarding for TCP 80 and 443, for example using Windows `netsh interface portproxy`. Forward the router to the Windows host, then forward Windows to the current WSL IPv4 address. Configure NGINX to listen on the WSL interface reachable by the forwarder. The WSL address may change when WSL restarts: use a managed startup/update procedure to refresh the forwarding targets and verify them after restart. A `v4tov4` port proxy is IPv4-only; do not publish an AAAA record on the assumption that it covers IPv6.
2. **Alternative networking:** On supported Windows 11 versions, WSL mirrored networking may permit direct LAN access without a NAT port proxy. Confirm version support and the actual interface, port and firewall behavior before selecting it. Follow [Microsoft's networking documentation](https://learn.microsoft.com/en-us/windows/wsl/networking); do not configure both approaches blindly.
3. **Firewall and port ownership:** Check Windows and, where applicable, Hyper-V firewall rules, WSL/Linux firewall rules and router forwarding. Check for Windows or WSL services already using ports 80 or 443 before making changes; do not stop or replace unrelated listeners. Limit rule scope as far as practical. Windows administrative permissions may be required.
4. **Lifecycle:** Enable systemd in the distribution if needed, following [Microsoft's systemd guide](https://learn.microsoft.com/en-us/windows/wsl/systemd), and enable NGINX and the Certbot renewal scheduler. Enabling a Linux service does **not** by itself guarantee that the WSL distribution starts at Windows boot or stays running. Arrange and test a Windows startup mechanism for the intended distribution and forwarding setup, including after an unattended reboot; consider its failure and recovery behavior. Do not shut down all WSL distributions on a shared machine without approval.
5. **Availability:** Windows must remain powered on and reachable; sleep, hibernation, shutdown, Windows updates and WSL shutdown interrupt the site and scheduled renewals. Apply an appropriate power and maintenance policy, monitor external availability and certificate expiry, and assign an operator.
6. **Dynamic DNS and upstreams:** No-IP must publish the router's public IP, never the WSL private IP. Prefer an updater on the router when available; if the updater runs in WSL, it shares the WSL lifecycle dependency. For NGINX installed directly in WSL, adapt the container-oriented upstream addresses and certificate/storage procedures in sections 6 and 7; verify how the chosen networking mode reaches the Docker-hosted services.
7. **Client addresses:** A Windows TCP port proxy may cause NGINX to see the proxy address rather than the original internet client's address. Verify this before relying on IP-based rate limits, audit records or access controls; do not trust client-supplied forwarding headers as a workaround.

For Phase 2, verify HTTP-01 on port 80 and HTTPS on port 443 from an external network, then repeat after Windows and WSL restarts. Confirm the WSL services, port forwarding, No-IP update and Certbot scheduler all recover without manual login.

### 5.4 Preferred Docker Desktop deployment

1. Run NGINX as a separate Compose project connected to the existing Docker network as an **external** network, or add it to the existing project by an agreed configuration change. For the separate-project option, declare `agentic-services_fhir-network` as external and start the backend project first; Compose must not create or own a replacement network. Coordinate backend `compose down`/network recreation with NGINX. Do not edit the other repository or restart its services without agreement.
2. **Phase 1:** publish TCP `443:443` from NGINX to Windows; publish port 80 only if an HTTP-to-HTTPS redirect is required. Restrict Windows/Hyper-V firewall access to the intended LAN. **Phase 2:** publish TCP `80:80` and `443:443` and allow router forwarding from the internet. Docker Desktop publishes container ports through its own networking, so the separate WSL NAT `portproxy` procedure is normally unnecessary for these container ports. Check existing listeners before binding.
3. Inventory the current published backend ports. Remove their host mappings if not needed, or bind them to loopback where local administration requires access. Confirm the actual Docker Desktop version's loopback behavior and firewall rules, including IPv6, and test externally. Do not expose PostgreSQL, Redis, Keycloak admin, Ollama or direct backend ports to the internet. This change can affect existing local tools and must be coordinated with their owners.
4. **Phase 2 only:** persist the ACME challenge webroot and the **entire** `/etc/letsencrypt` directory in separate managed volumes; NGINX mounts both read-only, while Certbot can write to them. The full certificate directory is required because `live` files are symlinks to `archive`. Protect volumes, host access and backups; Docker administrators can access mounted secrets.
5. Serve an immutable built SPA image or a read-only release mount and mount the NGINX configuration read-only. Use maintained, version-pinned NGINX and Certbot images and a documented update process. NGINX should have a restart policy such as `unless-stopped`; do not mount the Docker socket into an internet-facing container.
6. Configure Docker Desktop to start in the intended environment, and verify whether its startup requires user sign-in. A container restart policy does not start Docker Desktop. Arrange and test startup after Windows reboot, including without an interactive login if required, and prevent sleep/hibernation where continuous availability is expected. Confirm what happens after a manual container stop.
7. Check whether Docker Desktop's published-port proxy preserves the original client address before relying on IP-based controls or audit fields. Protect Docker Desktop/daemon administration and do not assume a bridge network prevents other local containers from connecting.

Keep phase-specific Compose and NGINX configuration (or explicit Compose overrides) for TLS and port exposure. In the Phase 1 NGINX service, publish `443:443` only, mount the certificate directory from section 7.1 read-only at `/etc/nginx/tls`, and point the local server block at `/etc/nginx/tls/lan.crt` and `/etc/nginx/tls/lan.key`. Do not start Certbot or mount the Phase 2 certificate store in this profile. The implemented DDNS profile uses separate host ports 9080 and 9443, mounts the persistent Let's Encrypt directory read-only into NGINX, and enables the Certbot tool service; the router forwards external 80 and 443 to those host ports.

The following is a **Phase 2 design fragment**, not a complete deployable Compose file. Pin reviewed image versions or digests and choose host paths and network names deliberately:

```yaml
services:
  nginx:
    image: nginx:<reviewed-version>
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./deploy/current:/srv/fhirweb/current:ro
      - ./deploy/nginx:/etc/nginx/conf.d:ro
      - acme-webroot:/var/lib/letsencrypt:ro
      - letsencrypt:/etc/letsencrypt:ro
    networks:
      - backend

  certbot:
    image: certbot/certbot:<reviewed-version>
    profiles: ["tools"]
    volumes:
      - acme-webroot:/var/lib/letsencrypt
      - letsencrypt:/etc/letsencrypt

networks:
  backend:
    external: true
    name: agentic-services_fhir-network

volumes:
  acme-webroot:
  letsencrypt:
```

Certbot is only needed in Phase 2 and is a one-shot tool in this design; a separately configured Windows scheduler runs it for renewal and reloads NGINX after a successful renewal. Phase 1 uses the self-signed certificate mounted into NGINX and does not require Certbot, ACME volumes or public port 80. This fragment does not install a scheduler, populate the SPA or NGINX configuration, create the external network, or bootstrap either certificate.

## 6. Build configuration and deployment

Use Vite modes `lan` and `ddns` with deployment-specific, uncommitted `fhirweb-spa/.env.lan.local` and `fhirweb-spa/.env.ddns.local` files, or provide equivalent environment values in the build pipeline. Create the profile files from the corresponding `deploy/lan/env.example` and `deploy/ddns/env.example` templates. The repository currently ignores `.env.*` files; ensure any shared examples contain placeholders only. All `VITE_*` values are public in the bundle and must not contain secrets. Build separate artifacts for each origin; changing the certificate or NGINX host name does not rewrite URLs embedded in the SPA.

For the intermediate public-IP demo, use the separate `wan` mode and `.env.wan.local` template documented in `fhirweb-spa/deploy/wan/README.md`.

**Phase 1 — `lan` mode (`.env.lan.local`):**
```dotenv
VITE_FHIR_BASE_URL=https://192.168.10.115/fhir
VITE_AGENT_API_BASE_URL=https://192.168.10.115
VITE_SSE_BASE_URL=https://192.168.10.115
VITE_OIDC_AUTHORITY=https://192.168.10.115/realms/default
VITE_OIDC_CLIENT_ID=fhir4java-web
VITE_OIDC_REDIRECT_URI=https://192.168.10.115/smartapp/callback
VITE_OIDC_SILENT_REDIRECT_URI=https://192.168.10.115/smartapp/silent-renew
VITE_OIDC_POST_LOGOUT_REDIRECT_URI=https://192.168.10.115/smartapp/login
```

**Phase 2 — `ddns` mode (`.env.ddns.local`):**
```dotenv
VITE_FHIR_BASE_URL=https://yourapp.ddns.net/fhir
VITE_AGENT_API_BASE_URL=https://yourapp.ddns.net
VITE_SSE_BASE_URL=https://yourapp.ddns.net
VITE_OIDC_AUTHORITY=https://yourapp.ddns.net/realms/default
VITE_OIDC_CLIENT_ID=fhir4java-web
VITE_OIDC_REDIRECT_URI=https://yourapp.ddns.net/smartapp/callback
VITE_OIDC_SILENT_REDIRECT_URI=https://yourapp.ddns.net/smartapp/silent-renew
VITE_OIDC_POST_LOGOUT_REDIRECT_URI=https://yourapp.ddns.net/smartapp/login
```

These are examples, not actual service addresses. Replace the Phase 2 hostname and select the real FHIR base path and tenant configuration. In particular, `src/services/fhir/webhookService.ts` derives its API origin by removing a trailing `/fhir`; a tenant-qualified FHIR path such as `/fhir/r5/<tenant>` will not be stripped by that code. Verify the resulting webhook URL and fix or explicitly exclude that feature before deployment.

Configure other feature-specific `VITE_*` settings as needed, including any harmonizer endpoint overrides, tenant ID, SMART client ID and STT provider. Do not leave an HTTP URL or localhost fallback for a browser-facing production dependency. An HTTPS SPA cannot safely call an HTTP API from the browser; use HTTPS for external services or route them through the same-origin proxy.

From `fhirweb-spa`, install from the lockfile and build the selected profile:

```bash
npm ci
npm run build -- --mode lan
# Or, for Phase 2 after configuring the hostname:
npm run build -- --mode ddns
```

Run only the intended build when deploying: both commands write to `dist`, so stage each output separately before building the other profile. Vite also loads common `.env` files and gives already-exported environment variables precedence over mode files; remove unintended overrides and verify the resulting values. Use a Node.js version supported by the installed Vite version. Inspect the built configuration and network requests for unintended localhost URLs, private addresses in the DDNS build and secrets. Build values are fixed into the bundle, so configuration changes require a rebuild and redeployment.

Deploy the **contents** of `dist/` as `smartapp/` in a versioned release. For the Compose mount above, `./deploy/current/smartapp/index.html` must exist on the host and appear at `/srv/fhirweb/current/smartapp/index.html` in NGINX, alongside `assets/` and `.well-known/`. Do not deploy source maps. Stage the complete release before switching versions, retain the previous release for rollback, and verify the chosen Docker Desktop bind-mount/symlink behavior; recreating NGINX after a release switch may be required. Make files readable by NGINX and writable only by the deployment administrator. Do not treat `vite preview` or `vite dev` as the internet-facing server.

### 6.1 Deployment options

Provide two explicit operator actions for each deployment profile. The LAN actions are `bash deploy/lan/deploy.sh setup` and `bash deploy/lan/deploy.sh update`; the public-IP and DDNS profiles use the corresponding `deploy/wan/deploy.sh` and `deploy/ddns/deploy.sh` actions. Run them from `fhirweb-spa` and consult each profile's README for prerequisites. Switching between `lan` and `ddns` is a separate operation governed by section 6.2.

| Action | Purpose | Scope |
|---|---|---|
| **Full setup** | First deployment or deliberate infrastructure setup | Configure and deploy the SPA and NGINX against the existing backend and Keycloak. |
| **SPA update** | Deploy a new SPA release to an already working setup | Replace only the SPA release; retain existing infrastructure, TLS and identity settings. |

#### Full setup

1. Check Docker Desktop, available host ports, selected profile inputs and access to the existing backend network and services. The backend and Keycloak must already be deployed; this option does not install, recreate or reset them, their databases or their data.
2. Prepare the profile's certificate and trust, NGINX routing and Compose settings. For `lan`, follow section 7.1 and restrict access to the intended LAN. For `ddns`, complete the public DNS, certificate and security prerequisites before public access.
3. Coordinate any required Keycloak client, issuer and backend trust configuration with their operators; do not silently change existing users, roles or the backend stack.
4. Build and stage the selected SPA artifact, start the SPA/NGINX deployment, and perform the relevant profile acceptance checks in section 9. Preserve existing certificate material and configuration on reruns; never silently regenerate keys or overwrite an existing deployment.

#### SPA update only

1. Require an existing, healthy deployment and identify its active profile, build-time configuration and current release. If the deployment or its profile cannot be determined, stop rather than running full setup.
2. Build the new SPA using that same profile and configuration; check that required backend/API compatibility and the built origin are unchanged. Stage the complete versioned release without source maps, then switch to it using the tested release mechanism. Keep the prior release available.
3. Verify the served version, SPA navigation, login and representative API requests. If verification fails, restore the previous SPA release and verify it again.

A SPA-only update must not regenerate or replace certificates, alter NGINX routing, Compose configuration, host ports, firewalls, DNS, Keycloak, backend services or data. It must not switch profiles or change the issuer. If the chosen read-only mount requires recreating the NGINX container to see the new release, retain the existing configuration and certificate mounts; do not restart backend services. Changes that require infrastructure or identity updates need the full setup or coordinated profile-switch procedure instead.

### 6.2 Switching profiles

1. Deploy and accept `lan` first. Record the SPA artifact, Compose and NGINX configuration, certificate/trust settings, Keycloak client and issuer settings, tenant configuration and role/patient bindings needed to restore it.
2. Before switching, complete the Phase 2 DNS, certificate bootstrap and security prerequisites. Build and stage the `ddns` artifact separately; prepare the matching NGINX/Compose configuration and the identity migration in section 8. Validate the rendered Compose configuration and NGINX configuration before activation.
3. During an agreed maintenance window, coordinate Keycloak, tenant/backend issuer and trust changes with activation of the DDNS artifact, proxy and certificate. Run the Phase 2 acceptance checks before enabling general public access. Users may need to sign in again because the issuer and origin have changed.
4. If rollback is needed, restore the `lan` artifact, proxy, certificate/trust, network restrictions and compatible issuer/client/tenant settings together, and reconcile identity and authorization changes using the agreed migration/rollback procedure. Do not blindly restore a database backup over newer data. Verify LAN login and access, and remove public exposure as required.

## 7. NGINX and TLS design

### 7.1 Certificate bootstrap

#### Phase 1: self-signed certificate for the LAN IP

1. **Prepare a private directory outside the repository.** Run the following in WSL as the deployment owner, with OpenSSL installed. The final `mkdir` intentionally fails if the directory already exists, so an existing certificate is not silently overwritten. For replacement, prepare a separate protected directory and follow the rotation procedure below.

```bash
mkdir -p "$HOME/.local/share/agenticfhir"
mkdir -m 700 "$HOME/.local/share/agenticfhir/lan-certs"
```

2. **Generate the key and certificate.** Proceed only if the directory was newly created; OpenSSL can overwrite existing output files. Set `LAN_PUBLIC_IP` to the home public IPv4 address; the value below is for documentation only. Both addresses must be IP subject alternative names (SANs); a Common Name alone is insufficient for modern browser hostname validation. `-nodes` leaves the private key unencrypted so NGINX can start unattended; protect access to the key and Docker host.

```bash
LAN_PUBLIC_IP=203.0.113.42
(
  umask 077
  openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "$HOME/.local/share/agenticfhir/lan-certs/lan.key" \
  -out "$HOME/.local/share/agenticfhir/lan-certs/lan.crt" \
  -subj "/CN=AgentiFHIR-Web/O=FHIR4Java Organization" \
  -addext "subjectAltName=IP:192.168.10.115,IP:$LAN_PUBLIC_IP"
)
```

Alternatively, run `LAN_PUBLIC_IP=<your-public-ip> bash deploy/lan/deploy.sh certificate` from `fhirweb-spa`, substituting the address without angle brackets. The script validates the input and refuses to overwrite an existing certificate directory. This example uses OpenSSL's `-addext` support; check the installed version if the command fails. Do not commit `lan.key` or put it in a shared directory. The restrictive WSL permissions above do not automatically enforce Windows ACLs on Windows-mounted paths; if using one instead, restrict its Windows ACLs and verify Docker can read it.

3. **Inspect before use.** Check both IP SANs, subject, validity dates and SHA-256 fingerprint, and securely record the fingerprint for client trust installation:

```bash
openssl x509 -in "$HOME/.local/share/agenticfhir/lan-certs/lan.crt" \
  -noout -subject -dates -ext subjectAltName -fingerprint -sha256
```

4. **Mount into NGINX.** The LAN Compose configuration mounts the absolute certificate directory as `LAN_CERT_DIR` read-only; the NGINX master process must be able to read the private key. The setup script defaults to the directory above; see `fhirweb-spa/deploy/lan/README.md`.

```bash
export LAN_CERT_DIR="$HOME/.local/share/agenticfhir/lan-certs"
```

```yaml
# Fragment of the LAN nginx service.
volumes:
  - "${LAN_CERT_DIR:?Set LAN_CERT_DIR}:/etc/nginx/tls:ro"
```

```nginx
# Inside the LAN HTTPS server block.
server_name 192.168.10.115;
ssl_certificate /etc/nginx/tls/lan.crt;
ssl_certificate_key /etc/nginx/tls/lan.key;
```

Set `LAN_CERT_DIR` in the environment used for every Compose invocation, including restarts or scheduled tasks. Verify that Docker Desktop can access the selected WSL path and that the NGINX container can read the key; use an approved, access-controlled host path if it cannot. Do not broaden private-key permissions indiscriminately. Once the service is configured, test with `docker compose exec -T nginx nginx -t` and reload NGINX only if the test succeeds.

5. **Trust the public certificate, not the key.** Transfer `lan.crt` to each test client through an authenticated channel and compare its SHA-256 fingerprint with the recorded value before trusting it. On Windows, import the certificate into the appropriate trusted certificate store using the certificate manager and the organization's trust policy; verify the selected browser uses that store, since some browsers or managed devices use separate trust settings. Trusting a certificate can grant more authority than intended, so use only a dedicated test certificate and remove it when no longer needed. Never copy `lan.key` to clients. Configure the backend's actual TLS trust store to trust the certificate as well when it retrieves issuer metadata or JWKS, and retain hostname/IP verification.

6. **Verify on the network.** From a client with access to the public certificate, this command explicitly verifies the certificate and IP without bypassing TLS checks:

```bash
curl --noproxy '*' --cacert /path/to/lan.crt -I https://192.168.10.115/smartapp/
```

Then open the same URL on Windows and a second intended LAN client, with the certificate trusted by their browser; confirm there is no warning and complete login and API checks in section 9. `--cacert` tests curl only; it does not install browser or backend trust. A browser warning bypass is not an acceptable production trust configuration.

7. **Rotate before expiry.** The one-year validity is an example, not a renewal policy. Generate a replacement in a separate protected directory, verify its IP SAN and fingerprint, and securely distribute and trust the new certificate on clients and the backend. Update `LAN_CERT_DIR`, recreate the NGINX container to apply the new bind mount, then test the configuration and verify the served certificate and application login before removing the old trust. Plan for overlap and rollback; direct trust of a self-signed leaf must be updated on each client when the certificate changes.

A locally trusted CA that signs an IP-SAN server certificate is an alternative that can simplify leaf renewal across multiple clients, but requires protecting and distributing the CA root; never install the CA private key on clients. Adding the public IP SAN does not enable public access: the LAN SPA, NGINX host check and OIDC configuration still use the LAN IP. Public-IP access needs separate configuration, forwarding and security review; if that IP changes, replace the certificate. This certificate is not valid for the later No-IP hostname and must not be used for the DDNS phase.

#### Phase 2: publicly trusted hostname certificate

Use [Certbot](https://certbot.eff.org/instructions) with Let's Encrypt's HTTP-01 challenge. The preferred design uses the one-shot Certbot container and shared persistent volumes in section 5.4. HTTP-01 requires public port 80, including for renewals. DNS-01 is an alternative if HTTP-01 cannot be used, but unattended renewal requires a DNS API integration supported by the selected No-IP account and ACME client; verify that separately.

Before a public certificate exists, configure an HTTP-only NGINX server for the hostname. It must serve `/.well-known/acme-challenge/` from a dedicated webroot and may redirect other paths to HTTPS only once HTTPS is ready. Test NGINX configuration and reload it. Confirm a test file under the challenge webroot is reachable from outside. This HTTP-01 bootstrap is not needed for Phase 1.

Example challenge mapping; the shared volume at `/var/lib/letsencrypt` must be writable by Certbot and readable by NGINX:

```nginx
server {
    listen 80;
    server_name yourapp.ddns.net;
    access_log off;

    location ^~ /.well-known/acme-challenge/ {
        root /var/lib/letsencrypt;
        try_files $uri =404;
    }

    location / { return 404; }
}
```

From the directory containing the proposed Compose file, request the certificate after public DNS and HTTP reachability are verified:

```bash
docker compose run --rm certbot certonly --webroot -w /var/lib/letsencrypt -d yourapp.ddns.net
```

Follow the interactive registration and terms prompts. Certbot places the certificate and key in its managed `live/<hostname>/` directory inside the shared volume. Protect the private key and Certbot account files; never commit or distribute them. Then configure HTTPS and the HTTP redirect, test with `docker compose exec -T nginx nginx -t`, and reload NGINX. Do not start with the HTTPS configuration before the certificate exists.

### 7.2 HTTPS and application routing

Use the same reviewed application-routing policy in both phases, but keep stage-specific TLS and host configuration: Phase 1's NGINX server uses `server_name 192.168.10.115` and the self-signed IP certificate; Phase 2 uses the registered hostname and its Let's Encrypt certificate. Do not configure the public redirect or ACME challenge as a prerequisite for the local-only deployment. Avoid publishing both origins as interchangeable aliases unless Keycloak, the app's exact redirect URIs and backend issuer validation are explicitly configured and tested for both.

Routing is based on the **API Endpoint Reference** in `agentic-services/docs/2026-01-18-FHIR4JAVA-IMPLEMENTATION-PLAN.md`: a 2026-12-05 snapshot of 70 controllers and 347 HTTP endpoint mappings. Reconcile this inventory with the deployed backend and SPA whenever endpoints change; it is not evidence that each endpoint is authenticated or safe to expose.

The selected scope is the **full SPA, including administrative and persona-authoring features**, with backend-enforced roles, tenant boundaries and patient permissions. Internet reachability does not mean anonymous access. MCP and A2A are optional authenticated integrations, disabled in the reference configuration until explicitly enabled and verified. Internal mission callbacks are not part of the public interface.

#### Route coverage and exposure

| Surface | Paths from the endpoint reference | Routing and access requirement |
|---|---|---|
| SPA | `/smartapp/` and nested browser routes | Static files and HTML fallback, including OIDC callbacks. |
| Core FHIR and Bundles | `/fhir`, `/fhir/...`, including versioned `r5`/`r4b` forms | Preserve the complete path and HTTP method. The exact `/fhir` route is required for unversioned batch/transaction POSTs; do not redirect it to `/fhir/`. |
| Metadata, conformance, terminology and operations | `/fhir/metadata`, versioned metadata, conformance/terminology resources, `$operation` paths and `$export` jobs | Covered by FHIR routing, but backend authorization must separately constrain bulk export, writes and sensitive operations. |
| Search and commands | `/api/terminology/...`, `/api/ai/...`, `/api/command` | Authenticated operations with appropriate tenant, resource and execution permissions. |
| Async jobs, events and subscriptions | `/api/batch/...`, `/api/events/...`, `/api/webhooks`, `/api/webhooks/...`, `/api/subscription/...` | Apply ownership/role checks. Webhook destinations require outbound-network controls; administrative subscription operations are not ordinary-user permissions. |
| Pipeline execution and review | `/api/datapipeline`, `/api/datapipeline/...`, `/api/persona/DataPipelinePersona/...`, `/api/personas/...` | Include execution, status, feedback, review, imports, missions and source/output retrieval. Enforce execution ownership and review permissions. |
| Persona snapshots | `/api/snapshot/{personaId}/$export`, `/api/snapshot/{personaId}/$import` | Require snapshot export/import permissions and validate the claimed PHI filtering before enabling export. |
| Agent/persona runtime | `/api/agent/execute`, `/api/agent/execute/stream`, `/api/agent/AgentPersona...`, `/api/agent/AgentMission...`, `/api/agent/ExecutionTrace` | Include persona lifecycle, missions, cancellation and traces, restricted by role and ownership. |
| Human intervention | `/api/agent/AgentInterventionRequest...` | Allow authorized users to view/respond to interventions; enforce assignment and tenant checks. |
| Internal mission callbacks | `/api/agent/AgentMission/{id}/heartbeat`, `/checkpoint`, `/complete` | Deny through public NGINX, including trailing-slash forms. Running mission containers must use a private backend route with their own authentication. The persona-read path is shared with the SPA and still requires backend caller authorization. |
| Agent Builder and onboarding | `/api/agentbuilder/...`, `/api/sessions/service-onboarding...` | Include authoring sessions, experiments, evaluations, lifecycle actions, plugin administration, STT configuration and WebSocket tickets. Authoring/admin permissions must be enforced server-side. |
| Administration and sandbox | `/api/admin/...` families listed in the map below | Include users, roles, policies, tenants, operation groups, resource attributes, SMART registration, data assets/sources/rules/mappings, templates, triggers, credentials inventory, registries, embeddings, subscription topics, personas and service-change-set/sandbox workflows. Each operation requires its corresponding backend permission. |
| Current-user capabilities | `/api/admin/me/capabilities`, `/api/admin/me/operation-groups` | Authenticated self-service capability discovery; the `/admin/` name alone does not define the caller's permissions. |
| SMART app catalog and launch | `/api/smart-apps`, `/api/smart-apps/...` | Backend-authorized catalog, deletion and launch operations. |
| Audit | `/api/audit/events...` | Restrict access to authorized audit viewers and the intended tenant/user scope. |
| Optional A2A | `/.well-known/agents`, `/.well-known/agent/{personaId}`, `/api/a2a/tasks...` | Enable discovery and task routes together only for an approved authenticated integration; apply task ownership and execution permissions. |
| Optional MCP | `/api/mcp`, `/api/mcp/message`, `/mcp/tools/{toolName}` | Require integration authentication and per-tool authorization. Direct tool invocation is not made safe by hiding the SPA UI. |
| Realtime voice | `/ws/agentbuilder/stt` | Exact WebSocket route with upgrade forwarding and short-lived ticket authentication; do not expose every `/ws/` path. |
| SMART discovery and Keycloak | `/.well-known/smart-configuration`, `/realms/default/...`, `/resources/...` | Deliberate public discovery/login endpoints. These are separate from privileged application APIs and must advertise the public HTTPS origin. Keycloak `/admin/`, health and management routes remain unavailable publicly. |

#### Reference NGINX configuration

The following is a **reference configuration**, not a drop-in production security policy. Place both `map` blocks in NGINX's `http` context and the server blocks in an included site file. Substitute the hostname and verify Docker service names and backend policy. Remove or adapt proxy locations for features not deployed. Configure an IPv6 listener only when IPv6 is intentionally provisioned and tested.

The API map permits inventoried route families, not every possible path under `/api/`. It is not a method-level authorization policy: the backend must reject unsupported methods and unauthorized operations, including new endpoints added within an allowed family. Public deployment is blocked until those checks are verified.

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

map $uri $public_api_route {
    default 0;

    # Internal callbacks must precede the broader agent-family rules.
    ~^/api/agent/AgentMission/[^/]+/(?:heartbeat|checkpoint|complete)/?$ 0;

    /api/command 1;
    ~^/api/(?:terminology|ai|batch|events|webhooks|subscription|datapipeline|personas|snapshot|agentbuilder|smart-apps)(?:/|$) 1;
    ~^/api/persona/DataPipelinePersona(?:/|$) 1;
    ~^/api/sessions/service-onboarding(?:/|$) 1;
    ~^/api/agent/execute(?:/stream)?$ 1;
    ~^/api/agent/AgentPersona(?:/[^/]+(?:/(?:AgentMission|\$(?:promote|activate|parameters)))?)?$ 1;
    ~^/api/agent/AgentMission(?:/[^/]+(?:/(?:events|\$cancel))?)?$ 1;
    ~^/api/agent/(?:AgentInterventionRequest(?:/[^/]+)?|ExecutionTrace)$ 1;
    ~^/api/audit/events(?:/|$) 1;
    ~^/api/admin/(?:embeddings|subscription-topics|service-change-sets|smart-apps|tenants|users|roles|policies|operation-groups|resources|data-assets|data-sources|email-templates|event-triggers|outbound-credentials|personas|registries)(?:/|$) 1;
    ~^/api/admin/me/(?:capabilities|operation-groups)$ 1;

    # Optional: uncomment only after integration authentication is verified.
    # ~^/api/a2a/tasks(?:/|$) 1;
    # ~^/api/mcp(?:/message)?$ 1;
}

server {
    listen 80;
    server_name yourapp.ddns.net;
    access_log off;

    location ^~ /.well-known/acme-challenge/ {
        root /var/lib/letsencrypt;
        try_files $uri =404;
    }

    location / {
        return 301 https://yourapp.ddns.net$request_uri;
    }
}

server {
    listen 443 ssl;
    server_name yourapp.ddns.net;
    ssl_certificate /etc/letsencrypt/live/yourapp.ddns.net/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourapp.ddns.net/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    root /srv/fhirweb/current;
    access_log off;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;

    location = / { return 302 /smartapp/; }
    location = /smartapp { return 301 /smartapp/; }

    location ~* [.]map$ { return 404; }

    location /smartapp/assets/ {
        try_files $uri =404;
    }

    location /smartapp/.well-known/ {
        try_files $uri =404;
    }

    location = /smartapp/index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate" always;
        add_header X-Content-Type-Options nosniff always;
        add_header X-Frame-Options SAMEORIGIN always;
        try_files $uri =404;
    }

    location /smartapp/ {
        try_files $uri $uri/ /smartapp/index.html;
    }

    # Preserve POST /fhir for unversioned batch/transaction Bundles.
    location = /fhir {
        proxy_pass http://fhir-server:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /fhir/ {
        proxy_pass http://fhir-server:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/ {
        if ($public_api_route = 0) { return 404; }
        proxy_pass http://fhir-server:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # GET and POST streaming endpoints; do not buffer SSE responses.
    location ~ "^/api/(?:events/stream|datapipeline/[^/]+/events|a2a/tasks/[^/]+/(?:events|subscribe)|agent/(?:execute/stream|AgentMission/[^/]+/events)|agentbuilder/sessions/[^/]+/messages|sessions/service-onboarding/[^/]+/(?:messages|stream)|mcp(?:/message)?)$" {
        if ($public_api_route = 0) { return 404; }
        proxy_pass http://fhir-server:8080;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 1h;
    }

    location = /ws/agentbuilder/stt {
        proxy_pass http://fhir-server:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 1h;
    }

    # Enable only when SMART discovery is required.
    location = /.well-known/smart-configuration {
        proxy_pass http://fhir-server:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Public Keycloak realm endpoints and login-page assets; admin paths remain closed.
    location ^~ /realms/default/ {
        proxy_pass http://keycloak:8080;
        proxy_set_header Host $host;
        proxy_set_header Forwarded "";
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port 443;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location ^~ /resources/ {
        proxy_pass http://keycloak:8080;
        proxy_set_header Host $host;
        proxy_set_header Forwarded "";
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port 443;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / { return 404; }
}
```

The example preserves incoming paths because `proxy_pass` has no URI suffix. It uses Keycloak at the origin root, so its public issuer is `https://yourapp.ddns.net/realms/default`, **not** the Azure guide's `/auth/realms/default` example. Verify the Keycloak version's reverse-proxy and hostname options, and which realm/resource routes are needed. Keycloak `/admin/` stays closed; application `/api/admin/...` is intentionally available for the full SPA, subject to backend authorization. Neither the route map nor a browser-side role guard authenticates callers.

The streaming location covers resource events, pipeline events, A2A task subscriptions, agent execution/mission events, authoring messages, service-onboarding messages/reconnects and MCP transport. The API map still denies optional A2A/MCP requests until enabled. Subscription info and acknowledgement routes under `/api/events/stream/{id}` are ordinary API requests, not the long-lived resource stream. The one-hour read timeout is an idle timeout between upstream reads, not a promise that streams survive indefinitely; verify heartbeats, expiry and reconnection.

To enable A2A, uncomment its API map entry and add the following discovery location inside the HTTPS server. To enable MCP, uncomment its API map entry and add the direct-tool location only if direct HTTP tool invocation is required. These examples assume backend integration authentication and authorization have been verified, including on discovery and tool routes. If that authentication is not implemented, leave the routes disabled. Do not expose all of `/.well-known/` or `/mcp/`.

```nginx
# Optional A2A discovery.
location ~ "^/[.]well-known/(?:agents|agent/[^/]+)$" {
    limit_except GET { deny all; }
    proxy_pass http://fhir-server:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# Optional direct MCP tool invocation.
location ~ "^/mcp/tools/[^/]+$" {
    limit_except POST { deny all; }
    proxy_pass http://fhir-server:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Set proxy timeouts and upload limits based on measured application needs, including document imports and long-running non-streaming agent operations. Validate that backend-generated redirects, FHIR pagination links, cookies and absolute URLs use the external HTTPS origin. Forwarded headers must not permit direct clients to spoof trusted identity or scheme.

Before public access, exercise the route matrix with non-sensitive data: full SPA admin/authoring workflows with permitted roles, negative role/tenant/patient tests, exact `POST /fhir` and versioned Bundle requests, every enabled GET/POST stream and voice upgrades. Confirm unknown API families, internal heartbeat/checkpoint/complete callbacks, other WebSocket paths and disabled integrations return 404 at NGINX. When integrations are enabled, verify anonymous and insufficiently privileged requests are rejected by the backend. Do not route internal mission callbacks through the public hostname to work around a failed container-to-backend connection.

NGINX commonly resolves static upstream service names when its configuration loads. A recreated backend container can receive a new IP; verify reconnection after recreation and arrange an NGINX reload/restart or a tested dynamic DNS resolution strategy. The shared network must exist and the upstream names must resolve when NGINX starts.

The example disables HTTP and HTTPS access logging to avoid recording ticket query parameters and patient information. This does **not** guarantee that NGINX error logs, upstream logs, monitoring agents or other gateways never record request URLs. Review and test every logging layer, including error paths; restrict access and retention and ensure tickets, OAuth codes/tokens, patient data and query strings are not recorded. Do not enable realtime voice with sensitive data until this is verified. If access logs are later enabled, use a reviewed format that excludes query strings and sensitive paths.

Use current supported NGINX and OS security updates, TLS 1.2/1.3 and restrictive firewall rules. `SAMEORIGIN` permits a same-origin silent-renew iframe; test the actual renewal flow and review any Content Security Policy `frame-ancestors` rules. Do not permit cross-origin embedding unless explicitly required and assessed for SMART/EHR use. Evaluate the remaining Content Security Policy against the actual identity/API origins and voice features. Enable HSTS only after verifying stable HTTPS, renewal and recovery; it persists in browsers. Keep the SPA's index uncached, and add long-lived caching only for confirmed content-hashed assets. Missing assets and source maps must return 404, not SPA HTML.

### 7.3 Renewal

This section applies only to Phase 2. Configure a Windows scheduled task or another reliable host scheduler to run `docker compose run --rm certbot renew` against the same project and volumes. After a successful renewal, run `docker compose exec -T nginx nginx -t` and, only if it succeeds, `docker compose exec -T nginx nginx -s reload` so NGINX serves the new certificate. Reloading after every successful renewal check is acceptable if the scheduler cannot distinguish renewal from no-op. Give the scheduler only the required host permissions; do not mount the Docker socket into Certbot or NGINX. Ensure Docker Desktop and NGINX are running when it executes, and monitor failures. Test with `docker compose run --rm certbot renew --dry-run` followed by the same test-and-reload sequence. A dry run uses a staging certificate and does not replace the live certificate; independently confirm the served certificate changes after an actual renewal.

Monitor certificate expiry and renewal failures; do not depend solely on the scheduler existing. Keep public port 80 and the challenge mapping available. No-IP's 30-day confirmation and the Let's Encrypt certificate renewal are **separate** obligations. Phase 1's self-signed certificate has a separate manual replacement and client-trust update process.

## 8. Identity and backend integration

1. **Keycloak issuer per phase:** For Phase 1, browser-facing discovery and issued tokens must consistently use `https://192.168.10.115/realms/default`; for Phase 2, they must use `https://yourapp.ddns.net/realms/default`. The backend guide says its current `start-dev` setup can derive issuer URLs from each request and that `KC_HOSTNAME_URL` may be ignored; do not assume setting that variable fixes it. Select and test the version-appropriate hostname and trusted proxy-header settings, with NGINX overwriting forwarded headers. Review `start-dev`, demo clients, credentials and admin exposure before public access; the example is not a production Keycloak configuration.
2. **SPA client:** Configure `fhir4java-web` as a public authorization-code client with PKCE S256 and no client secret. Register exact HTTPS callback `/smartapp/callback`, silent renewal `/smartapp/silent-renew`, post-logout `/smartapp/login` and the public web origin. The backend guide's `/smartapp/silent-callback` is an example for a different client implementation; use this SPA's actual routes. Verify the existing realm's configuration rather than assuming edits to `realm-export.json` are reapplied to an already imported realm.
3. **Backend issuer and discovery:** Set `OAUTH2_PUBLIC_ISSUER_URI` to the issuer for the active phase. The tenant-aware validator obtains discovery from the tenant's configured issuer and fetches the returned JWKS URI; ensure both are reachable from the backend container with normal certificate verification. In Phase 1, the backend must trust the local certificate/CA when fetching the IP-based issuer metadata and JWKS; do not disable certificate verification. In Phase 2, verify public-hostname reachability from the backend, including when it resolves back to the same desktop. Use an approved internal routing or DNS approach if the router lacks NAT loopback, while retaining the public `iss`. Verify tenant configuration, discovery metadata and JWKS connectivity end to end; a public-issuer override alone does not ensure key retrieval works.
4. **SMART discovery:** If SMART is required, configure `KEYCLOAK_ISSUER_URI`, `KEYCLOAK_AUTH_ENDPOINT`, `KEYCLOAK_TOKEN_ENDPOINT` and `KEYCLOAK_JWK_SET_URI` so the backend's public `/.well-known/smart-configuration` advertises the intended HTTPS endpoints. These settings are also referenced by other backend OAuth configuration, so assess their effect on internal validation before changing them. Register `/smartapp/launch` and any required redirect URLs with the EHR/FHIR authorization server and test the complete launch. The bundled SPA `public/.well-known/smart-configuration.json` is a separate example and is not the backend's production discovery document.
5. **Issuer migration and roles:** Moving from the Phase 1 IP issuer to the Phase 2 hostname issuer changes the OIDC `iss` value. The backend guide states user identity is keyed by tenant, OAuth issuer and subject; changing the issuer can create a new user without the old RBAC grants. Before switching, inventory users, tenant issuer settings and grants, back up configuration/data and agree a rollback and migration procedure. Reconcile or provision users and grants through approved backend administration methods, preserving intended patient bindings; do not merge identities based on username alone. Backend database roles enforce access, while Keycloak realm roles are also used by this SPA's UI guards. Verify both sides and patient-specific scope enforcement with positive and negative tests.
6. **Realm attributes and sessions:** Check that the existing Keycloak realm's user profile and protocol mappers preserve required `patient_id`, `fhir_scopes` and `fhir_user` attributes/claims as applicable. Review token/session lifetimes and confirm silent renewal and logout with the actual browser and Keycloak settings. Restrict the guide's administrative/provisioning clients and endpoints.
7. Verify FHIR and agent requests carry the expected bearer token and tenant context; the backend must validate them. Same-origin proxying avoids browser CORS for these proxied calls, but it does not replace authentication or authorization. Verify SSE stays open without buffering and reconnects. For realtime STT, forward WebSocket upgrades, use `wss://`, preserve ticket authentication, and test microphone permissions in a trusted HTTPS browser context.

## 9. Verification and acceptance

### Phase 1: local/LAN acceptance

1. From a second device on the intended LAN, `https://192.168.10.115/smartapp/` loads with the explicitly trusted certificate; the certificate SAN matches the IP and no certificate warning is bypassed.
2. The SPA build contains the IP-based HTTPS API and OIDC URLs, with no unintended localhost URL or secret. Browser developer tools show no mixed-content, CORS or certificate errors.
3. Refresh `/smartapp/login`, `/smartapp/callback` and a nested route without a server 404. Missing assets and `.map` files return 404; paths outside the intended application and API surface do not return the SPA.
4. Login, callback, silent renewal where supported, logout and session expiry behave correctly. If in scope, complete SMART launch with a test authorization server.
5. With authorized test accounts and non-sensitive data, exercise FHIR reads/writes, agent API calls and tenant boundaries. Unauthenticated and unauthorized API calls fail at the backend; direct backend access is unavailable to LAN clients.
6. If enabled, verify SSE delivery/reconnect and a complete WebSocket voice session. Confirm backend trust of the local certificate for issuer metadata/JWKS without disabling TLS verification.
7. Verify only intended LAN clients can reach NGINX; confirm public access fails and no router port forwarding has been enabled. Verify Windows reboot, Docker Desktop startup, NGINX restart and upstream resolution after backend container recreation.
8. Document the self-signed certificate expiry and replacement process, certificate distribution/client trust, release rollback and service recovery. Use the `192.168.10.115` address reservation to prevent address drift.
9. Inspect the rendered `lan` Compose configuration and served artifact to confirm no DDNS certificate, public-only port or wrong-origin settings are active.
10. Exercise full setup against the existing backend, then deploy and roll back a SPA-only update. Confirm certificates, NGINX configuration, backend services, issuer settings and data are unchanged by the SPA-only action.

### Phase 2: public DDNS acceptance

Perform checks from an external network using non-sensitive test data:

1. DNS resolves to the current reachable public address; after a controlled IP change the updater corrects it. Confirm no unintended AAAA record is published.
2. HTTP challenge files are reachable on port 80; other HTTP requests redirect to the same hostname over HTTPS. Certificate hostname, chain, expiry and browser trust are correct without bypassing warnings.
3. `/smartapp/` loads; refresh `/smartapp/login`, `/smartapp/callback` and a nested route without a server 404. Missing assets and `.map` files return 404; routes outside the intended application and API surface do not return the SPA.
4. The deployed bundle contains no secret or unintended localhost URL. Browser developer tools show no mixed-content, CORS or certificate errors.
5. Login, callback, silent renewal where supported, logout and session expiry behave correctly. If in scope, complete SMART launch with the real EHR.
6. With authorized test accounts, exercise FHIR reads/writes, agent API calls and tenant boundaries. Unauthenticated and unauthorized API calls must fail at the backend; direct backend access must be blocked.
7. If enabled, verify SSE delivery and reconnect, and a complete WebSocket voice session. Inspect relevant logs, including failure paths, to ensure tickets and sensitive request data are absent.
8. Run the containerized Certbot renewal dry run and the scheduler's NGINX test-and-reload sequence. Verify No-IP updater startup and a simulated or actual address change. Confirm monitoring and hostname confirmation ownership.
9. Deploy a new release, verify it, and restore the previous release using the release switch procedure. Verify the rollback in a browser.
10. If using WSL, repeat external HTTP, HTTPS and renewal-path checks after an unattended Windows reboot and WSL restart; verify services, any refreshed forwarding targets, firewall rules and No-IP updates. Check behavior after an address change and confirm the observed client address is suitable for the chosen security controls.
11. For Docker Desktop, verify the external network and upstream resolution after backend container recreation; test Windows reboot, Docker Desktop startup, NGINX restart and scheduled renewal without relying on an interactive login if unattended operation is required. Confirm direct backend, database, Redis and Keycloak admin access is blocked externally, and verify any IP-based controls see the expected client address.
12. Check public Keycloak discovery and token `iss`, tenant discovery and JWKS retrieval from the backend, SMART discovery if enabled, and user/role/patient bindings after issuer migration. Confirm an existing user retains intended access and cannot access another tenant or patient's data.
13. Inspect the rendered `ddns` Compose configuration and served artifact for the intended hostname, certificate and ports. Test a coordinated profile rollback, including issuer and identity/permission reconciliation, in a non-sensitive test environment.

Useful read-only checks for Phase 1:

```bash
curl -I https://192.168.10.115/smartapp/
docker compose exec -T nginx nginx -t
```

Useful read-only checks for Phase 2, with the example hostname replaced:

```bash
dig +short A yourapp.ddns.net
dig +short AAAA yourapp.ddns.net
curl -I http://yourapp.ddns.net/smartapp/
curl -I https://yourapp.ddns.net/smartapp/
docker compose exec -T nginx nginx -t
docker compose run --rm certbot renew --dry-run
```

## 10. Operations and unresolved decisions

- **Phase 1 ownership:** assign responsibility for the Windows IP reservation, firewall scope, self-signed certificate expiry/trust distribution, Docker Desktop startup, OS/NGINX patching and incident response.
- **Phase 2 ownership:** assign named operators for No-IP confirmation, DNS updates, public certificate monitoring, OS/NGINX patching and incident response.
- **Recovery:** document recovery for a lapsed hostname, expired certificate, failed updater, changed public IP, upstream outage and rollback. Treat hostname loss as a possible security incident, not merely downtime.
- **Backups:** protect and back up deployment configuration and certificate/account material according to the host's security policy; do not back up secrets into the repository.
- **Before Phase 1:** confirm the Windows host retains `192.168.10.115`, Docker Desktop startup/network mode, Compose project/network ownership, LAN firewall scope, FHIR base path, local certificate trust, Keycloak issuer settings, feature scope and backend readiness.
- **Before Phase 2:** additionally confirm public hostname, public IP reachability, router/firewall access, Keycloak proxy and issuer settings, user/role migration and rollback, data classification and whether a shared free hostname is acceptable. Resolve the observed Keycloak health-check defect before public exposure.

## References

- [No-IP Linux Dynamic Update Client](https://www.noip.com/support/knowledgebase/install-linux-3-x-dynamic-update-client-duc)
- [No-IP free hostname confirmation](https://www.noip.com/support/knowledgebase/why-is-my-hostname-pending-deletion)
- [Let's Encrypt challenge types](https://letsencrypt.org/docs/challenge-types/)
- [Certbot instructions](https://certbot.eff.org/instructions)
- [NGINX HTTPS configuration](https://docs.nginx.com/nginx/admin-guide/security-controls/terminating-ssl-http/)
- [Microsoft: WSL networking](https://learn.microsoft.com/en-us/windows/wsl/networking)
- [Microsoft: systemd in WSL](https://learn.microsoft.com/en-us/windows/wsl/systemd)
- [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/)
- [Docker container restart policies](https://docs.docker.com/engine/containers/start-containers-automatically/)
- [Keycloak hostname configuration](https://www.keycloak.org/server/hostname)
- Backend repository: `agentic-services/docker-compose.yml` and `agentic-services/docs/SMARTONFHIR-SETUP-AND-INTEGRATION-GUIDE.md`.
