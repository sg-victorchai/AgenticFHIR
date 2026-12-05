# FHIR Web SPA: No-IP, NGINX and HTTPS Deployment

**Date:** 2026-12-05

**Status:** Proposed design; not yet implemented

**Scope:** Publish `fhirweb-spa` on the internet using a free No-IP hostname, NGINX and a publicly trusted Let's Encrypt certificate.

## 1. Goals and boundaries

- Serve the production SPA at `https://<hostname>/smartapp/`.
- Keep the hostname pointed at the server's changing public IP address.
- Encrypt browser traffic using HTTPS and renew the certificate automatically.
- Preserve SPA navigation, OIDC login, FHIR and agent API access, server-sent events (SSE), and WebSocket voice input where those features are deployed.
- Provide operational procedures, security requirements and acceptance checks.

This design assumes one Linux host running NGINX, a No-IP free Dynamic DNS hostname and existing FHIR/agent and identity services. Ubuntu with systemd is used in examples; adapt installation and service management to the actual host. The public hostname, host OS, network topology, backend endpoints and identity provider are **not yet confirmed**. Examples use `yourapp.ddns.net`; replace it throughout with the registered hostname.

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

## 3. Architecture

```text
Browser
  | HTTPS :443, hostname yourapp.ddns.net
  v
Public IP / router or cloud firewall
  | TCP 80 and 443 forwarded to the NGINX host
  v
NGINX
  |-- /smartapp/              static Vite build + SPA fallback
  |-- /fhir/...               selected FHIR backend, if proxied
  |-- /api/...                selected API backend, if proxied
  |-- /ws/...                 WebSocket backend, if enabled
  `-- /.well-known/acme-challenge/  Certbot HTTP-01 validation on port 80

No-IP updater --> No-IP DNS: updates hostname when public IP changes
Certbot       --> Let's Encrypt: obtains and renews certificate
Browser       --> OIDC provider: HTTPS authorization and token endpoints
```

Preferred integration is a **same-origin API proxy**: the browser connects to NGINX over HTTPS, and NGINX forwards approved paths to the backend. The example below assumes FHIR, API, SSE and WebSocket paths all reach one backend at `127.0.0.1:8080`; this is an illustrative topology, not a verified existing service. If services have different addresses, use separate upstreams and routing rules. A separately hosted HTTPS API is also possible, but requires appropriate CORS, authentication and URL configuration.

Use loopback or a private network for backend listeners and avoid exposing their ports directly. Loopback HTTP is suitable only when NGINX and backend are on the same trusted host. Across hosts, use authenticated TLS with upstream certificate verification, including the correct server name; do not disable verification. Ensure the backend treats forwarded headers as trustworthy only from NGINX.

## 4. Prerequisites and decisions

1. Register a free hostname with [No-IP](https://www.noip.com/) and retain control of the account and notification email. Free hostnames require [confirmation every 30 days](https://www.noip.com/support/knowledgebase/why-is-my-hostname-pending-deletion); configure an owner and reminders.
2. Obtain a public IPv4 address, or a working public IPv6 setup. Confirm that DNS records point only to addresses that actually reach this host. A stale or unreachable AAAA record can break validation and some users' access.
3. Ensure TCP ports 80 and 443 reach NGINX from the internet. Configure the router's port forwarding, host firewall and any cloud security groups. Carrier-grade NAT, ISP port blocking or upstream network policy can prevent direct hosting; if so, arrange a public host or approved gateway instead.
4. Confirm the deployment host OS, NGINX installation method, certificate management and a responsible operator. Do not expose SSH publicly without an approved access policy.
5. Confirm the actual FHIR, API, SSE, WebSocket and OIDC endpoints, tenant path, upstream authentication and allowed public operations. Confirm whether SMART launch, streaming and voice are in scope.
6. Confirm that the backend enforces authentication, tenant isolation and authorization independently of browser-side route guards. Review uploads, request size limits, timeouts and rate limits against actual backend requirements.

No-IP provides a hostname under a domain it controls, not ownership of a domain. Loss of the account or failure to confirm the hostname can interrupt service; if the hostname is later reassigned, stale clients could be redirected elsewhere. Use MFA where supported, monitor expiry and prefer an organization-controlled domain for production.

## 5. DNS and network setup

1. Create a DNS host in No-IP and select its supported free domain suffix. Record the full hostname and confirmation deadline.
2. Configure **one** updater: either the router's No-IP integration or the [No-IP Linux Dynamic Update Client](https://www.noip.com/support/knowledgebase/install-linux-3-x-dynamic-update-client-duc). If the host is behind NAT, the published address must be the external IP, not its private address.
3. For Linux DUC, follow No-IP's current install and [startup instructions](https://www.noip.com/support/knowledgebase/running-linux-duc-v3-0-startup-2) for the installed version. Use a dedicated update credential where supported; keep credentials out of Git, shell history, command-line arguments and logs, and restrict any configuration file to the service account and administrator. Verify the service starts on boot and after failure.
4. Forward external TCP 80 and 443 to the correct internal host, allowing them in each relevant firewall. Do not expose backend or database ports as a shortcut.
5. Verify the A/AAAA answers from an external resolver and compare them with the actual public addresses. Test from a separate network, such as a mobile connection; local NAT loopback may not work.
6. After an IP change, verify the updater publishes the new address, DNS answers converge, and external HTTPS works. A DNS change does not itself require a new certificate: the certificate is for the hostname.

## 6. Build configuration and deployment

Create a deployment-specific, uncommitted production environment file in `fhirweb-spa` or provide equivalent environment values in the build pipeline. Example for the single-origin topology:

```dotenv
VITE_FHIR_BASE_URL=https://yourapp.ddns.net/fhir
VITE_AGENT_API_BASE_URL=https://yourapp.ddns.net
VITE_SSE_BASE_URL=https://yourapp.ddns.net
VITE_OIDC_AUTHORITY=https://identity.example.org/realms/your-realm
VITE_OIDC_CLIENT_ID=your-public-spa-client
VITE_OIDC_REDIRECT_URI=https://yourapp.ddns.net/smartapp/callback
VITE_OIDC_SILENT_REDIRECT_URI=https://yourapp.ddns.net/smartapp/silent-renew
VITE_OIDC_POST_LOGOUT_REDIRECT_URI=https://yourapp.ddns.net/smartapp/login
```

These are placeholders, not actual service addresses. Select the real FHIR base path and tenant configuration. In particular, `src/services/fhir/webhookService.ts` derives its API origin by removing a trailing `/fhir`; a tenant-qualified FHIR path such as `/fhir/r5/<tenant>` will not be stripped by that code. Verify the resulting webhook URL and fix or explicitly exclude that feature before deployment.

Configure other feature-specific `VITE_*` settings as needed, including any harmonizer endpoint overrides, tenant ID, SMART client ID and STT provider. Do not leave an HTTP URL or localhost fallback for a browser-facing production dependency. An HTTPS SPA cannot safely call an HTTP API from the browser; use HTTPS for external services or route them through the same-origin proxy.

From `fhirweb-spa`, install from the lockfile and build:

```bash
npm ci
npm run build
```

Use a Node.js version supported by the installed Vite version. Inspect the built configuration and network requests for unintended localhost URLs, private addresses and secrets. Build values are fixed into the bundle, so configuration changes require a rebuild and redeployment.

Deploy the **contents** of `dist/` into a versioned, read-only release directory, for example `/srv/fhirweb/releases/<release-id>/smartapp/`, and point `/srv/fhirweb/current` to the chosen release. Thus `/srv/fhirweb/current/smartapp/index.html` exists, along with `assets/` and `.well-known/`. Do not deploy source maps. Build and stage the entire release before switching the `current` link; retain the previous release for rollback. Make the files readable by NGINX and writable only by the deployment administrator. Do not treat `vite preview` or `vite dev` as the internet-facing server.

## 7. NGINX and TLS design

### 7.1 Certificate bootstrap

Use [Certbot](https://certbot.eff.org/instructions) with Let's Encrypt's HTTP-01 challenge. Follow Certbot's installation instructions for the chosen OS; do not install conflicting copies. HTTP-01 requires public port 80, including for renewals. DNS-01 is an alternative if HTTP-01 cannot be used, but unattended renewal requires a DNS API integration supported by the selected No-IP account and ACME client; verify that separately.

Before a certificate exists, configure an HTTP-only NGINX server for the hostname. It must serve `/.well-known/acme-challenge/` from a dedicated webroot and may redirect other paths to HTTPS only once HTTPS is ready. Test NGINX configuration and reload it. Confirm a test file under the challenge webroot is reachable from outside.

Example challenge mapping; `/var/lib/letsencrypt` must exist and be readable by NGINX:

```nginx
server {
    listen 80;
    server_name yourapp.ddns.net;

    location ^~ /.well-known/acme-challenge/ {
        root /var/lib/letsencrypt;
        try_files $uri =404;
    }

    location / { return 404; }
}
```

Request the certificate after public DNS and HTTP reachability are verified:

```bash
sudo certbot certonly --webroot -w /var/lib/letsencrypt -d yourapp.ddns.net
```

Follow the interactive registration and terms prompts. Certbot places the certificate and key in its managed `live/<hostname>/` directory. Protect the private key and Certbot account files; never commit or distribute them. Then configure HTTPS and the HTTP redirect, test with `nginx -t`, and reload NGINX.

### 7.2 HTTPS and application routing

The following is a **reference configuration**, not a drop-in production security policy. Place the `map` in NGINX's `http` context and the server blocks in an included site file. Substitute the hostname and, only after backend review, the upstream. Remove or adapt proxy locations for features not deployed. Configure an IPv6 listener only when IPv6 is intentionally provisioned and tested.

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name yourapp.ddns.net;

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
    add_header X-Frame-Options DENY always;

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
        add_header X-Frame-Options DENY always;
        try_files $uri =404;
    }

    location /smartapp/ {
        try_files $uri $uri/ /smartapp/index.html;
    }

    # Illustrative only: review the API surface and backend authorization first.
    location /fhir/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /api/events/stream {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
        proxy_read_timeout 1h;
    }

    location /ws/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_read_timeout 1h;
    }

    location / { return 404; }
}
```

The example preserves incoming paths because `proxy_pass` has no URI suffix. The `/api/` and `/fhir/` prefixes may expose more operations than the SPA needs; inventory them and narrow the routes or enforce backend policy before internet access. Set proxy timeouts and upload limits based on measured application needs. Validate that backend-generated redirects, FHIR pagination links, cookies and absolute URLs use the external HTTPS origin. Forwarded headers must not permit direct clients to spoof trusted identity or scheme.

The example disables HTTPS access logging to avoid recording ticket query parameters and patient information. This does **not** guarantee that NGINX error logs, HTTP access logs, upstream logs, monitoring agents or other gateways never record request URLs. Review and test every logging layer, including error paths; restrict access and retention and ensure tickets, OAuth codes/tokens, patient data and query strings are not recorded. Do not enable realtime voice with sensitive data until this is verified. If access logs are later enabled, use a reviewed format that excludes query strings and sensitive paths.

Use current supported NGINX and OS security updates, TLS 1.2/1.3 and restrictive firewall rules. Evaluate a Content Security Policy against the actual identity/API origins and voice features. Enable HSTS only after verifying stable HTTPS, renewal and recovery; it persists in browsers. Keep the SPA's index uncached, and add long-lived caching only for confirmed content-hashed assets. Missing assets and source maps must return 404, not SPA HTML.

### 7.3 Renewal

Ensure the installed Certbot package's timer or scheduler is enabled. For `certonly --webroot`, install a root-owned Certbot deploy hook that runs `nginx -t` and reloads NGINX **after successful renewal**, so it serves the new certificate. Avoid reloads if the configuration test fails. Check the scheduler and hook with the installed Certbot version; use `certbot renew --dry-run` and, where supported, `--run-deploy-hooks` to exercise the hook without replacing the production certificate. Independently confirm the served certificate changes after an actual renewal.

Monitor certificate expiry and renewal failures; do not depend solely on the scheduler existing. Keep port 80 and the challenge mapping available. No-IP's 30-day confirmation and the Let's Encrypt certificate renewal are **separate** obligations.

## 8. Identity and backend integration

1. Register the SPA as an appropriate public OIDC client, using authorization code flow with PKCE. Configure exact HTTPS redirect URIs for callback and silent renewal, the post-logout URI and allowed web origin. Verify the provider's actual client settings and allowed origins; never put a client secret in the SPA.
2. Use an externally reachable HTTPS OIDC issuer. Its discovery metadata, issuer, authorization, token and user-info endpoints must be consistent and reachable from the browser. Enable required CORS at the identity provider if it is cross-origin. Do not blindly proxy an issuer without configuring its external URL and trusted proxy settings.
3. Verify FHIR and agent requests carry the expected bearer token and tenant context; the backend must validate them. Same-origin proxying avoids browser CORS for these proxied calls, but it does not replace authentication or authorization.
4. If SMART-on-FHIR is required, register the public `/smartapp/launch` URL and required redirects with the EHR/FHIR authorization server. Validate its discovery configuration, issuer and CORS separately; the bundled `public/.well-known/smart-configuration.json` contains example endpoints and is not automatically a valid production identity configuration.
5. Verify SSE stays open without buffering and reconnects. For realtime STT, forward WebSocket upgrades, use `wss://`, preserve ticket authentication, and test microphone permissions in a trusted HTTPS browser context.

## 9. Verification and acceptance

Perform checks from an external network using non-sensitive test data:

1. DNS resolves to the current reachable public address; after a controlled IP change the updater corrects it. Confirm no unintended AAAA record is published.
2. HTTP challenge files are reachable on port 80; other HTTP requests redirect to the same hostname over HTTPS. Certificate hostname, chain, expiry and browser trust are correct without bypassing warnings.
3. `/smartapp/` loads; refresh `/smartapp/login`, `/smartapp/callback` and a nested route without a server 404. Missing assets and `.map` files return 404; routes outside the intended application and API surface do not return the SPA.
4. The deployed bundle contains no secret or unintended localhost URL. Browser developer tools show no mixed-content, CORS or certificate errors.
5. Login, callback, silent renewal where supported, logout and session expiry behave correctly. If in scope, complete SMART launch with the real EHR.
6. With authorized test accounts, exercise FHIR reads/writes, agent API calls and tenant boundaries. Unauthenticated and unauthorized API calls must fail at the backend; direct backend access must be blocked.
7. If enabled, verify SSE delivery and reconnect, and a complete WebSocket voice session. Inspect relevant logs, including failure paths, to ensure tickets and sensitive request data are absent.
8. Run the Certbot renewal dry run and exercise the deploy hook. Verify No-IP updater startup and a simulated or actual address change. Confirm monitoring and hostname confirmation ownership.
9. Deploy a new release, verify it, and restore the previous release using the release switch procedure. Verify the rollback in a browser.

Useful read-only checks, with the example hostname replaced:

```bash
dig +short A yourapp.ddns.net
dig +short AAAA yourapp.ddns.net
curl -I http://yourapp.ddns.net/smartapp/
curl -I https://yourapp.ddns.net/smartapp/
sudo nginx -t
sudo certbot renew --dry-run
```

## 10. Operations and unresolved decisions

- **Ownership:** assign named operators for No-IP confirmation, DNS updates, certificate monitoring, OS/NGINX patching and incident response.
- **Recovery:** document recovery for a lapsed hostname, expired certificate, failed updater, changed public IP, upstream outage and rollback. Treat hostname loss as a possible security incident, not merely downtime.
- **Backups:** protect and back up deployment configuration and certificate/account material according to the host's security policy; do not back up secrets into the repository.
- **Before implementation:** confirm public hostname, deployment OS and location, NAT/firewall access, actual backend topology and FHIR base path, OIDC issuer/client, feature scope, data classification and whether a shared free hostname is acceptable.

## References

- [No-IP Linux Dynamic Update Client](https://www.noip.com/support/knowledgebase/install-linux-3-x-dynamic-update-client-duc)
- [No-IP free hostname confirmation](https://www.noip.com/support/knowledgebase/why-is-my-hostname-pending-deletion)
- [Let's Encrypt challenge types](https://letsencrypt.org/docs/challenge-types/)
- [Certbot instructions](https://certbot.eff.org/instructions)
- [NGINX HTTPS configuration](https://docs.nginx.com/nginx/admin-guide/security-controls/terminating-ssl-http/)
