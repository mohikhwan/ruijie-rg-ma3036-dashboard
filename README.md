# Ruijie RG-MA3036 — OpenWrt Dashboard

Modern Crisp Light Glass (with Dark Mode toggle) web dashboard built specifically for **Ruijie RG-MA3036 (`Qualcomm IPQ5018`, OpenWrt Chaos Calmer 15.05.1)** running on LuCI port `8088`.

Designed to run natively on the router's built-in **Lua + `uhttpd` + `ubus` + `nixio`** stack — **zero Node.js or `ucode` required on the router** (~700 KB total on `/overlay`).

---

## Key Features
- **Router Overview & Telemetry:** Live ISP & WAN (`pppoe-wan`) throughput, multi-zone IPQ5018 thermal sensors (`Z0`–`Z3`), CPU usage, memory breakdown with 1-click **Release RAM**, Conntrack & UBIFS/OverlayFS storage, and quick links to Ruijie eWeb & Classic LuCI.
- **Session Authentication:** Protected login screen backed by OpenWrt system credentials (`root` LuCI or `admin` SSH via `nixio.crypt`), `HttpOnly` session cookies, brute-force rate limiting, and `401` API protection.
- **ISP Health Monitor:** Multi-target ICMP probe (Cloudflare `1.1.1.1`, Google `8.8.8.8`, and auto-detected ISP WAN Gateway) tracking average latency, jitter, packet loss (%), rolling latency trend, and persistent WAN disconnect/reconnect event history.
- **WiFi & LAN Topology + New Device / Intruder Alert:** Merges Ruijie's `/etc/.laninfos.json` with DHCP leases to display WiFi `2.4G`/`5G`, SSID, RSSI (`dBm`), wired LAN Port `1–4`, link speed, and online status. Tracks trusted MAC addresses (`/etc/dashboard/known-devices.json`) and alerts when an unknown/new device joins your network.
- **Mini Servers Fleet Manager:** Monitor LAN Linux/Armbian/OpenWrt mini servers via lightweight zero-dependency telemetry agent (`armlogin-agent.py` or `armlogin-agent-openwrt.uc`) or ICMP ping, drag-and-drop & mobile reorder, Pick from LAN Clients, and persistent config (`/etc/dashboard/servers.json`).
- **IP Cameras (CCTV) Manager:** Dedicated IP Cameras page & Overview section with ICMP reachability, non-blocking TCP **RTSP port probe (`:554`)**, snapshot preview, copyable RTSP & `ffplay` commands, drag-and-drop ordering, and persistent config (`/etc/dashboard/cameras.json`).
- **Webhook Alerts (Cron Monitor):** Background Lua monitor (`/usr/sbin/dashboard-alert-monitor`) running every 5 minutes with deduplicated trigger/recovery notifications to **Telegram** (supports **Message Thread ID** for Forum Topics), **ntfy**, or **Discord**.
- **Backup, Restore & Quick Controls:** 1-click JSON export/restore of all dashboard configs, plus confirmed **Reconnect WAN** and **Reboot Router** actions.
- **Global Search (`Cmd/Ctrl + K`):** Instant cross-dashboard search across mini servers, services/ports, IP cameras, LAN clients, interfaces, processes, and logs.
- **PWA Mobile App Support:** Web manifest, iOS/Android home screen icons, safe-area inset layout, and static asset service worker for fullscreen standalone use on phones.

---

## Preparation on Ruijie RG-MA3036 (Before Installation)

By default, Ruijie RG-MA3036 disables SSH and blocks LuCI port `8088` via `/etc/init.d/dev_port_config.sh` and `/etc/config/rg_firewall`. Follow these steps once to enable LuCI and permanently open port `8088` **on LAN only** (keeping WAN blocked).

> Replace `<ROUTER_IP>` below with your router's LAN IP address (for example `192.168.1.1` or `192.168.110.1`).

### 1. Enable Temporary SSH Access
Open this URL in your browser (or via `curl`):
```text
http://<ROUTER_IP>/__factory_verify_mode__
```

### 2. Connect to the Router via SSH
Because Chaos Calmer Dropbear uses legacy RSA host keys, pass `HostKeyAlgorithms=+ssh-rsa`:
```bash
ssh admin@<ROUTER_IP> -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa
```
Enter the default SSH password:
```text
wifi@cmcc
```

### 3. Open Port `8088` Permanently on LAN (Keep WAN Blocked)
> **Security Note:** On Ruijie RG-MA3036, `/etc/config/firewall` sets `wan` input to `ACCEPT` and relies on `rg_firewall` (`dev_no_8088`) to block port `8088`. Do **not** delete `dev_no_8088` completely — restrict it with `! -i br-lan` so LAN can always access port `8088` while WAN remains blocked.

Run these commands inside the router SSH session:
```sh
# 1. Backup original script
cp /etc/init.d/dev_port_config.sh /root/dev_port_config.sh.bak

# 2. Restrict port 8088 REJECT rule to non-LAN interfaces (! -i br-lan)
sed -i 's|iptables -w -I INPUT -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|iptables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|g' /etc/init.d/dev_port_config.sh
sed -i 's|ip6tables -w -I INPUT -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|ip6tables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset|g' /etc/init.d/dev_port_config.sh

# 3. Apply immediately to rg_firewall config & live iptables
sh /sbin/rg_firewall del dev_no_8088
sh /sbin/rg_firewall del dev_no_8088_ipv6
sh /sbin/rg_firewall add dev_no_8088 "iptables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset"
sh /sbin/rg_firewall add dev_no_8088_ipv6 "ip6tables -w -I INPUT ! -i br-lan -p tcp --dport 8088 -j REJECT --reject-with tcp-reset"

# 4. Persist to flash overlay & verify
sync
/etc/init.d/firewall restart
iptables -L INPUT -n -v --line-numbers
```

Verify that line 1 shows `!br-lan` for `REJECT tcp dpt:8088`.

### 4. Verify LuCI Access & Set OpenWrt Password
Open LuCI in your browser:
```text
http://<ROUTER_IP>:8088/cgi-bin/luci
```
Log in with your OpenWrt `root` credentials (or set/update the `root` password under **System → Administration**). This same account (`root` or `admin`) will be used to sign in to the dashboard.

---

## Installation

### Prerequisites (On Your Computer)
- **Node.js 18+ (LTS)** and `npm`
- **OpenSSH Client** (`ssh` & `scp`)
- SSH enabled on the router (`http://<ROUTER_IP>/__factory_verify_mode__`)

Clone the repository and install frontend dependencies:
```bash
git clone https://github.com/mohikhwan/ruijie-rg-ma3036-dashboard.git
cd ruijie-rg-ma3036-dashboard
npm install
```

### Option A: Deploy from macOS / Linux
```bash
chmod +x deploy/install-ruijie.sh
./deploy/install-ruijie.sh admin@<ROUTER_IP>
```
Example:
```bash
./deploy/install-ruijie.sh admin@192.168.1.1
```

### Option B: Deploy from Windows (PowerShell)
Windows 10/11 includes OpenSSH (`ssh` and `scp`) by default. If `ssh` is not recognized, enable it via **Settings → Apps → Optional features → OpenSSH Client**.

1. Open **PowerShell** in the cloned project folder:
   ```powershell
   npm install
   ```
2. Run the Windows deployment script:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\deploy\install-ruijie.ps1 -Target "admin@<ROUTER_IP>"
   ```
   Example:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\deploy\install-ruijie.ps1 -Target "admin@192.168.1.1"
   ```
3. Enter the router SSH password (`wifi@cmcc`) when prompted.

> **Alternative on Windows (Git Bash / WSL):** You can also run `./deploy/install-ruijie.sh admin@<ROUTER_IP>` directly inside **Git Bash** or **WSL**.

> **Troubleshooting `scp` on Windows/macOS:** Both deploy scripts already pass `-O` (legacy SCP protocol) and `-o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa`, which are required for OpenWrt Chaos Calmer's Dropbear SSH server.

---

## Accessing the Dashboard

After deployment finishes:
- **Standalone Dashboard:** `http://<ROUTER_IP>:8088/dashboard/`
- **Inside OpenWrt LuCI (`Status → Dashboard`):** `http://<ROUTER_IP>:8088/cgi-bin/luci/admin/status/dashboard`
- **Live API Endpoint (Auth Required):** `http://<ROUTER_IP>:8088/cgi-bin/dashboard-api?action=overview`

Sign in using your OpenWrt **`root`** (LuCI) or **`admin`** (SSH) password.

---

## Optional: Mini Server Telemetry Agent

To stream live CPU, RAM, SoC Temperature, Disk, Uptime, and Docker container counts from your LAN mini servers (Armbian, Debian, Ubuntu, or secondary OpenWrt STBs), run the installer on each node:

- **On Armbian / Debian / Ubuntu (`systemd` + `python3`):**
  ```bash
  curl -fsSL http://<ROUTER_IP>:8088/dashboard/agent/install-agent.sh | sudo sh -s -- <ROUTER_IP>:8088
  ```
- **On OpenWrt STB (`procd` + `python3` or native `ucode` + `uhttpd`):**
  ```sh
  curl -fsSL http://<ROUTER_IP>:8088/dashboard/agent/install-agent.sh | sh -s -- <ROUTER_IP>:8088
  ```

Verify locally on the node:
```sh
curl http://127.0.0.1:9109/metrics
```

---

## Local Development

Create a `.env.local` (or set `VITE_OPENWRT_URL`) pointing to your router:
```bash
VITE_OPENWRT_URL=http://<ROUTER_IP>:8088 npm run dev
```

---

## Commit Message Convention

This repository enforces **[Conventional Commits v1.0.0](https://www.conventionalcommits.org/)** via `.githooks/commit-msg` and `.gitmessage`. See [CONTRIBUTING.md](CONTRIBUTING.md) for rules and local git hook setup.
