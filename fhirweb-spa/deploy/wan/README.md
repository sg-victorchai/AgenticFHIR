# WAN connectivity test

This optional Compose override adds a **test-only** public-IP listener to the existing LAN NGINX container. It serves only `/connection-test`; SPA, FHIR, API, Keycloak and other paths return 404 on that listener. It does not configure public application access, DDNS, firewall rules or Keycloak. The LAN listener remains unchanged.

The WAN test uses a **separate host/container port 8443** and the existing certificate. Configure the router to forward external TCP 443 to Windows `192.168.10.115:8443`, not to LAN port 443. This separation prevents a public client from reaching LAN routes by sending a forged LAN `Host` header. Verify port 8443 is free, and keep LAN port 443 restricted to LAN clients. The certificate must include both the LAN IP and the public IP in its SAN; the public IP can change, so check it before each test. Trust the certificate on the external test client and verify its fingerprint through a separate trusted channel. Do not copy the private key to clients.

## Enable

Before enabling public forwarding, replace any existing external `443` → internal `443` router rule with external `443` → `192.168.10.115:8443`. Otherwise an external client could send the LAN Host header to the LAN application. Check the effective Windows/Hyper-V rules and test that the LAN port cannot be reached externally; do not rely on its hostname check as an access control. Restrict the test port to a specific external test source.

Run from `fhirweb-spa` after the LAN deployment is working. Replace the documentation-only address below with the actual public IPv4 address and use the exact paths/network used by the existing LAN deployment:

```bash
export WAN_PUBLIC_IP=203.0.113.42
export LAN_DEPLOY_DIR="$HOME/.local/share/agenticfhir/lan-deployment"
export LAN_CERT_DIR="$HOME/.local/share/agenticfhir/lan-certs"
# If the backend network differs, export LAN_BACKEND_NETWORK as well.

openssl verify -CAfile "$LAN_CERT_DIR/lan.crt" -verify_ip "$WAN_PUBLIC_IP" "$LAN_CERT_DIR/lan.crt"
docker compose -p agenticfhir-lan -f deploy/lan/compose.yaml -f deploy/wan/compose.yaml config
docker compose -p agenticfhir-lan -f deploy/lan/compose.yaml -f deploy/wan/compose.yaml up -d nginx
docker compose -p agenticfhir-lan -f deploy/lan/compose.yaml -f deploy/wan/compose.yaml exec -T nginx nginx -t
```

`WAN_PUBLIC_IP` must be a single valid IPv4 address matching the certificate, not a hostname, CIDR or arbitrary NGINX configuration. The Compose override renders it into the NGINX `server_name` at container startup; it is not saved in the repository. `up` recreates the NGINX container to add the template mount and causes a brief interruption. It does not restart the backend or change the Keycloak issuer. Review the rendered configuration first, especially bind mounts and network names, so they match the current deployment.

After changing the router forwarding target and allowing TCP 8443 in Windows/Hyper-V firewall only from a specific external test source, test from that source (for example mobile data). Do not allow internet sources to LAN port 443:

```bash
curl --noproxy '*' --cacert /path/to/lan.crt https://203.0.113.42/connection-test
```

Replace the example address and certificate path. Confirm the response is `Connection successful`, `/smartapp/` and `/api/` return 404 on the public IP, and LAN login still works. Also send a request to the public IP with `Host: 192.168.10.115` and confirm it is rejected rather than serving the LAN app. A test from the home LAN alone may depend on NAT loopback and does not prove external reachability. If the certificate is not trusted, fix client trust rather than bypassing TLS verification. The existing LAN-only firewall rules do not permit internet clients.

## Disable

Recreate only the NGINX service with the LAN configuration, using the same `LAN_DEPLOY_DIR`, `LAN_CERT_DIR` and `LAN_BACKEND_NETWORK` values:

```bash
docker compose -p agenticfhir-lan -f deploy/lan/compose.yaml up -d nginx
docker compose -p agenticfhir-lan -f deploy/lan/compose.yaml exec -T nginx nginx -t
```

Confirm `/connection-test` is no longer available on the public IP, LAN access still works, and remove temporary firewall and router forwarding rules when testing is finished. Running `up` later with only the LAN Compose file also disables the WAN override.
