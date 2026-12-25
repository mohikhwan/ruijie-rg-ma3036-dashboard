#!/usr/bin/env bash
set -euo pipefail

ROUTER_HOST="${1:-192.168.20.110}"
INSTALL_DIR="/usr/local/bin"

echo "[ArmLogin Agent] Installing telemetry agent..."
curl -fsSL "http://${ROUTER_HOST}/dashboard/agent/armlogin-agent.py" -o "${INSTALL_DIR}/armlogin-agent.py"
chmod +x "${INSTALL_DIR}/armlogin-agent.py"

cat <<'EOF' > /etc/systemd/system/armlogin-agent.service
[Unit]
Description=ArmLogin Mini Server Telemetry Agent
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/bin/python3 /usr/local/bin/armlogin-agent.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now armlogin-agent.service
echo "[ArmLogin Agent] Active on port 9109 -> curl http://127.0.0.1:9109/metrics"
