# LAN Docker deployment

This deploys the built SPA and NGINX only. The existing FHIR and Keycloak services are not installed or changed. The `ddns` profile is not implemented.

The LAN origin is `https://192.168.10.115`. This is a proof of concept for trusted networks, not approval to expose patient data or public internet access. NGINX routing is not authorization.

For the separate public-IP SPA deployment, see [`../wan/README.md`](../wan/README.md). Internet login requires coordinated backend identity changes.

## Prerequisites

- Docker Desktop and Compose, Node.js compatible with this project's Vite version, npm, OpenSSL, curl and `flock` in WSL.
- The existing backend network `agentic-services_fhir-network` with DNS names `fhir-server` and `keycloak`, both listening on port 8080. Set `LAN_BACKEND_NETWORK` if its name differs. Backend readiness must be established separately.
- Windows owns the reserved IP `192.168.10.115`; host port 443 is available. Restrict Windows/Hyper-V firewall access to intended LAN clients and do not forward router ports. Docker's published port can otherwise be reachable on other interfaces.
- Coordinate Keycloak's issuer, exact client redirect URIs and web origin, backend issuer/tenant settings and backend TLS trust before expecting login to work. Changing an issuer can change backend identity and role mappings. This deployment does not change those settings.
- The operator is responsible for client certificate trust, firewall configuration, backend authorization and blocking direct access to backend and database ports. Use non-sensitive test data.

From `fhirweb-spa`, install dependencies if needed and prepare the LAN build settings:

```bash
npm ci
cp -n deploy/lan/env.example .env.lan.local
```

Review `.env.lan.local` and feature-specific settings. Vite values are public in the bundle; do not put secrets or `VITE_API_KEY` in them. Existing shell `VITE_*` variables and common Vite env files can override or supplement the profile. The deployment checks the effective LAN URLs, rejects an API key, and records a hash of the effective settings for later updates.

## Generate the certificate

Run once from `fhirweb-spa`, replacing the documentation-only address below with your home public IPv4 address:

```bash
LAN_PUBLIC_IP=203.0.113.42 bash deploy/lan/deploy.sh certificate
```

The command creates `~/.local/share/agenticfhir/lan-certs` with a self-signed certificate whose IP SANs contain `192.168.10.115` and the supplied public IP. Its subject is `CN=AgentiFHIR-Web, O=FHIR4Java Organization`. The public IP is supplied at generation time rather than saved in the repository. The command refuses to overwrite an existing directory; an existing LAN certificate remains valid for LAN use. To generate a replacement, set `LAN_CERT_DIR` to a new directory and follow the rotation procedure below. Protect `lan.key`; never commit it or distribute it. Record the displayed SHA-256 fingerprint, transfer only `lan.crt` through an authenticated channel, and verify the fingerprint before trusting it in each client's browser/OS and the backend's TLS trust store. The backend must still verify the IP and certificate. Certificate trust may require administrative approval; browser warning bypasses do not meet acceptance requirements.

Including the public IP in the certificate does **not** enable public access. The current LAN build, NGINX host check and OIDC settings still use `192.168.10.115`; testing the public IP requires coordinated configuration changes, network forwarding and a security review. If the public IP changes, generate and trust a replacement certificate.

Set `LAN_CERT_DIR` to an absolute, access-controlled directory if another location is needed. Ensure Docker Desktop can access the path and NGINX can read the key; Windows-mounted paths also require appropriate Windows ACLs. The key is unencrypted for unattended NGINX startup. Track expiry and replace the certificate before it expires; clients and the backend must trust the replacement before switching. Recreate NGINX to apply a changed bind mount, then verify the served certificate. See the deployment spec for the complete rotation procedure.

## Full setup

```bash
bash deploy/lan/deploy.sh setup
```

Setup requires `.env.lan.local`, the certificate, the external backend network and installed SPA dependencies. It builds a versioned release, publishes only HTTPS port 443, and starts the separate `agenticfhir-lan` Compose service. It refuses to overwrite an existing LAN deployment. Releases default to `~/.local/share/agenticfhir/lan-deployment`; set `LAN_DEPLOY_DIR` to an absolute Docker-accessible path if needed. Keep both `LAN_CERT_DIR` and `LAN_DEPLOY_DIR` consistent for subsequent commands.

After setup, verify from Windows and a second intended LAN client:

```bash
curl --noproxy '*' --cacert "$HOME/.local/share/agenticfhir/lan-certs/lan.crt" \
  -I https://192.168.10.115/smartapp/
```

If using a custom certificate directory, substitute its `lan.crt`. Confirm browser trust, OIDC login, FHIR/API calls, tenant and authorization checks, SSE and voice where enabled. Confirm the service is not reachable externally and direct backend/database ports are restricted. Setup's loopback check does not verify LAN access, authentication or firewall policy.

## Update the SPA only

```bash
bash deploy/lan/deploy.sh update
```

The update requires a running, healthy LAN deployment and exactly the same effective `VITE_*` configuration as the current release. It builds and stages a new release, switches the static content, and checks it through the existing NGINX listener with certificate verification. If the check fails, it restores the prior release. It does not recreate NGINX, change TLS or networking, or touch backend services or identity settings. The previous releases are retained for operator-managed rollback.

After the automated check, verify browser login and representative API workflows. To manually restore a prior release, under the deployment owner's control atomically repoint `current` to the desired `releases/release.*` directory within `LAN_DEPLOY_DIR`, then verify the served `release.txt`, login and API workflows. Do not copy files into the live release while it is being served. A changed build configuration or profile requires a coordinated deployment, not this update action.

NGINX resolves the backend service names at startup. If a backend container is recreated and its address changes, coordinate an NGINX configuration test and reload or restart, and verify access. Avoid logging tickets, OAuth codes, tokens and sensitive data in NGINX error logs or upstream logs.
