#!/bin/sh
set -eu

ROUTER_HOST="${1:-192.168.1.1:8088}"
AGENT_PORT="${ARMLOGIN_AGENT_PORT:-9109}"
BASE_URL="http://${ROUTER_HOST}/dashboard/agent"

echo "[Mini Server Agent] Installing telemetry agent from ${BASE_URL}..."

download_file() {
  src="$1"
  dst="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$src" -o "$dst"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$dst" "$src"
  else
    echo "[Mini Server Agent] Error: neither curl nor wget is installed." >&2
    exit 1
  fi
}

# Detect OpenWrt (procd) vs Armbian/Debian/Ubuntu (systemd)
if [ -f /etc/openwrt_release ] || { [ -f /etc/rc.common ] && ! command -v systemctl >/dev/null 2>&1; }; then
  echo "[Mini Server Agent] Detected OpenWrt (procd) environment."

  if command -v python3 >/dev/null 2>&1; then
    PYTHON_BIN="$(command -v python3)"
    mkdir -p /usr/bin
    download_file "${BASE_URL}/armlogin-agent.py" /usr/bin/armlogin-agent.py
    chmod +x /usr/bin/armlogin-agent.py

    cat <<EOF > /etc/init.d/armlogin-agent
#!/bin/sh /etc/rc.common
START=95
STOP=10
USE_PROCD=1

start_service() {
  procd_open_instance
  procd_set_param env ARMLOGIN_AGENT_PORT=${AGENT_PORT}
  procd_set_param command ${PYTHON_BIN} /usr/bin/armlogin-agent.py
  procd_set_param respawn
  procd_close_instance
}
EOF
  elif command -v ucode >/dev/null 2>&1 && command -v uhttpd >/dev/null 2>&1; then
    echo "[Mini Server Agent] python3 not found; using native OpenWrt ucode + uhttpd on port ${AGENT_PORT}."
    mkdir -p /usr/share/armlogin-agent
    download_file "${BASE_URL}/armlogin-agent-openwrt.uc" /usr/share/armlogin-agent/metrics
    chmod +x /usr/share/armlogin-agent/metrics

    cat <<EOF > /etc/init.d/armlogin-agent
#!/bin/sh /etc/rc.common
START=95
STOP=10
USE_PROCD=1

start_service() {
  procd_open_instance
  procd_set_param command /usr/sbin/uhttpd -f -p 0.0.0.0:${AGENT_PORT} -h /usr/share/armlogin-agent -x / -I metrics
  procd_set_param respawn
  procd_close_instance
}
EOF
  else
    echo "[Mini Server Agent] Error: OpenWrt requires either python3 or (ucode + uhttpd)." >&2
    exit 1
  fi

  chmod +x /etc/init.d/armlogin-agent
  /etc/init.d/armlogin-agent enable
  /etc/init.d/armlogin-agent restart
  echo "[Mini Server Agent] Active on OpenWrt port ${AGENT_PORT} -> curl http://127.0.0.1:${AGENT_PORT}/metrics"
  exit 0
fi

# Standard Linux / Armbian / Debian / Ubuntu (systemd)
INSTALL_DIR="/usr/local/bin"
mkdir -p "${INSTALL_DIR}"
download_file "${BASE_URL}/armlogin-agent.py" "${INSTALL_DIR}/armlogin-agent.py"
chmod +x "${INSTALL_DIR}/armlogin-agent.py"

cat <<EOF > /etc/systemd/system/armlogin-agent.service
[Unit]
Description=Mini Server Telemetry Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
Environment=ARMLOGIN_AGENT_PORT=${AGENT_PORT}
ExecStart=/usr/bin/python3 ${INSTALL_DIR}/armlogin-agent.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now armlogin-agent.service
echo "[Mini Server Agent] Active on port ${AGENT_PORT} -> curl http://127.0.0.1:${AGENT_PORT}/metrics"
