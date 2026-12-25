# Ruijie RG-MA3036 — OpenWrt Dashboard

Modern Crisp Light Glass (with Dark Mode toggle) web dashboard built specifically for **Ruijie RG-MA3036 (`Qualcomm IPQ5018`, OpenWrt Chaos Calmer 15.05.1)** on port `8088` (`http://192.168.20.100:8088`), complete with **ArmLogin** LAN mini server fleet monitoring.

## Features
- **Ruijie RG-MA3036 Overview**: Live ISP & WAN (`pppoe-wan`) telemetry, System Identity (`Ruijie RG-MA3036 (IPQ5018)`, `OpenWrt Chaos Calmer 15.05.1`, kernel `4.4.60`), CPU / IPQ5018 SoC Temperature / Memory / Conntrack gauges, 1-click **Release RAM**, and quick shortcuts to Ruijie eWeb, Classic LuCI, Interfaces, Firewall, DHCP & DNS, and System Logs.
- **Mini Servers Fleet Manager**: Live parallel telemetry probing (`armlogin-agent.py` or ICMP ping fallback), Add/Edit/Delete persisted to `/etc/dashboard/servers.json`, node inspector, and SSH command copy.
- **Network & Clients**: Real-time WAN/LAN throughput chart, interface breakdown (`LAN br-lan`, `WAN pppoe-wan`), and searchable DHCP leases (`/tmp/dhcp.leases`).
- **System & Logs**: UBIFS/OverlayFS/tmpfs storage mounts, top running processes, and live searchable `logread` viewer.
- **Native Lua CGI Backend**: Zero Node.js or `ucode` required — runs directly on Chaos Calmer's built-in `/usr/bin/lua`, `cjson`, `ubus`, and `nixio` (`/www/cgi-bin/dashboard-api`), with classic Lua LuCI integration (`Status -> Dashboard`).

## Local Development
```bash
npm install
npm run dev
```

## Deploy to Ruijie RG-MA3036 (`192.168.20.100`)
```bash
./deploy/install-ruijie.sh admin@192.168.20.100
```

After deployment:
- **Standalone Dashboard**: `http://192.168.20.100:8088/dashboard/`
- **Inside OpenWrt LuCI**: `http://192.168.20.100:8088/cgi-bin/luci/admin/status/dashboard`
- **Live API Endpoint**: `http://192.168.20.100:8088/cgi-bin/dashboard-api?action=overview`

## Optional: Mini Server Telemetry Agent
Run on any LAN Armbian/Linux mini server to stream live CPU, RAM, SoC Temp, Disk, Uptime, and Docker counts:
```bash
curl -fsSL http://192.168.20.100:8088/dashboard/agent/install-agent.sh | sudo bash
```

## Commit Message Convention
This repository enforces **[Conventional Commits v1.0.0](https://www.conventionalcommits.org/)** via `.githooks/commit-msg` and `.gitmessage`. See [CONTRIBUTING.md](CONTRIBUTING.md) for rules and setup.
