# Accessing the SPA through the Windows host IP from WSL

This guide covers running the Vite development server in WSL 2 with mirrored
networking and accessing it through the Windows host's IPv4 address.

Example URLs:

- Local: `http://localhost:3000/smartapp`
- Windows host IP: `http://192.168.10.115:3000/smartapp`

Replace `192.168.10.115` if the Windows host's address changes. Find the current
address using `ipconfig` in Windows and check the active Wi-Fi or Ethernet adapter.

## What was changed

The SPA originally listened only on `127.0.0.1:3000`, so requests to the host IP
could not reach it. A second issue was that `hostAddressLoopback=true` was placed
under `[wsl2]` rather than `[experimental]` in the Windows `.wslconfig` file.

The repository change enables Vite to listen on all IPv4 interfaces. The WSL
configuration and firewall rule below are machine-level settings, not repository
settings.

## 1. Bind Vite to all IPv4 interfaces

`fhirweb-spa/vite.config.ts` includes:

```typescript
server: {
  host: '0.0.0.0',
  port: 3000,
  open: '/smartapp',
  // Existing proxy settings remain unchanged.
},
```

Vite normally reloads its configuration automatically. Restart `npm run dev` if
the listener does not change.

## 2. Configure WSL mirrored networking

This requires Windows 11 22H2 or later and a current WSL version that supports
mirrored networking.

Edit `%UserProfile%\.wslconfig` on Windows, for example
`C:\Users\<username>\.wslconfig`. Merge these settings into any existing
configuration without removing unrelated settings:

```ini
[wsl2]
networkingMode=mirrored

[experimental]
hostAddressLoopback=true
```

`hostAddressLoopback` allows Windows and WSL to communicate using IPv4 addresses
assigned to the Windows host, in addition to localhost. It must be under
`[experimental]`.

Apply the change from Windows PowerShell:

```powershell
wsl --shutdown
```

**This stops all running WSL distributions and their applications.** Save work
first, then reopen WSL and restart the SPA:

```bash
cd /path/to/AgenticFHIR/fhirweb-spa
npm run dev
```

## 3. Allow inbound TCP port 3000 through the Hyper-V firewall

Mirrored networking is subject to Hyper-V firewall policy. On the machine
investigated, the effective default policy blocked inbound traffic and there was
no application-specific allow rule for port 3000.

Open **PowerShell as Administrator**. From a non-elevated PowerShell window, use:

```powershell
Start-Process powershell.exe -Verb RunAs
```

Accept the UAC prompt, then run the following in the **new elevated window**:

```powershell
New-NetFirewallHyperVRule `
  -Name "AgenticFHIR-SPA-3000" `
  -DisplayName "AgenticFHIR SPA" `
  -Direction Inbound `
  -Action Allow `
  -VMCreatorId "{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}" `
  -Protocol TCP `
  -LocalPorts 3000
```

The creator ID identifies WSL. This rule allows inbound TCP port 3000 for WSL;
it does not disable the firewall or allow every port. Create it once. To inspect
an existing rule:

```powershell
Get-NetFirewallHyperVRule -Name "AgenticFHIR-SPA-3000"
```

If creation returns **Access is denied / Windows System Error 5**, confirm that
the command is running in the elevated window, not the original window. If it
still fails there, an administrator must check the machine's security policy.

## 4. Verify access

In WSL, check that the server listens on `0.0.0.0:3000`, not just `127.0.0.1`:

```bash
ss -ltnp '( sport = :3000 )'
curl --noproxy '*' -I http://192.168.10.115:3000/smartapp
```

From Windows PowerShell:

```powershell
curl.exe --noproxy "*" -I http://192.168.10.115:3000/smartapp
```

Then open `http://192.168.10.115:3000/smartapp` in the Windows browser.
To check access from another LAN device, open the same URL on that device;
successful access within WSL alone does not prove Windows or LAN access works.

If localhost works but the host-IP URL does not, confirm that WSL was fully
restarted after changing `.wslconfig`, that the current host IP is correct, and
that the firewall rule exists and is enabled. Managed Windows firewall policies
or network isolation can also restrict access.

During the original investigation, the bind change returned HTTP 200 through
both localhost and the host IP inside WSL. Windows host-IP access still timed
out before the WSL restart and administrator-only firewall setup; successful
Windows or LAN access after those steps was not verified in that session.

## Development-only exposure and cleanup

Binding to `0.0.0.0` and allowing inbound traffic can expose the development
server to other devices. Use this only on a trusted development network, not as
a production deployment. No NAT port-forwarding rule is needed for this mirrored
networking setup.

To remove the firewall exception, run in Administrator PowerShell:

```powershell
Remove-NetFirewallHyperVRule -Name "AgenticFHIR-SPA-3000"
```

For localhost-only development, remove the `host: '0.0.0.0'` setting from
`vite.config.ts` and restart Vite.

## References

- [Microsoft: Advanced settings configuration in WSL](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)
- [Microsoft: Accessing network applications with WSL](https://learn.microsoft.com/en-us/windows/wsl/networking)
- [Microsoft: Hyper-V firewall](https://learn.microsoft.com/en-us/windows/security/operating-system-security/network-security/windows-firewall/hyper-v-firewall)
