#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-admin@192.168.20.100}"
SSH_OPTS="-o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa"
SCP_OPTS="-O -o HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedAlgorithms=+ssh-rsa"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "1/4 Building Ruijie RG-MA3036 Dashboard production bundle..."
cd "${ROOT_DIR}"
npm run build
echo "    Pre-compressing static JS/CSS assets for uhttpd..."
find dist/assets -type f \( -name '*.js' -o -name '*.css' \) -exec gzip -9 -k -f {} +

echo "2/4 Preparing directories on ${TARGET}..."
ssh ${SSH_OPTS} "${TARGET}" 'rm -rf /www/dashboard/assets && mkdir -p /www/dashboard/agent /www/cgi-bin /etc/dashboard /usr/sbin /usr/lib/lua/luci/controller/admin /usr/lib/lua/luci/view/dashboard'

echo "3/4 Uploading SPA bundle, native Lua API, classic LuCI view & mini-server agent..."
scp ${SCP_OPTS} -r dist/* "${TARGET}:/www/dashboard/"
scp ${SCP_OPTS} openwrt/agent/armlogin-agent.py openwrt/agent/armlogin-agent-openwrt.uc openwrt/agent/install-agent.sh "${TARGET}:/www/dashboard/agent/"
scp ${SCP_OPTS} openwrt/www/favicon.ico "${TARGET}:/www/favicon.ico"
scp ${SCP_OPTS} openwrt/www/cgi-bin/dashboard-api "${TARGET}:/www/cgi-bin/dashboard-api"
scp ${SCP_OPTS} openwrt/usr/sbin/dashboard-alert-monitor "${TARGET}:/usr/sbin/dashboard-alert-monitor"
scp ${SCP_OPTS} openwrt/usr/lib/lua/luci/controller/admin/dashboard.lua "${TARGET}:/usr/lib/lua/luci/controller/admin/dashboard.lua"
scp ${SCP_OPTS} openwrt/usr/lib/lua/luci/view/dashboard/overview.htm "${TARGET}:/usr/lib/lua/luci/view/dashboard/overview.htm"

ssh ${SSH_OPTS} "${TARGET}" '[ -f /etc/dashboard/servers.json ]' || scp ${SCP_OPTS} openwrt/etc/dashboard/servers.json "${TARGET}:/etc/dashboard/servers.json"

echo "4/4 Setting permissions & reloading LuCI + uhttpd..."
ssh ${SSH_OPTS} "${TARGET}" '
  chmod +x /www/cgi-bin/dashboard-api /usr/sbin/dashboard-alert-monitor /www/dashboard/agent/install-agent.sh /www/dashboard/agent/armlogin-agent.py /www/dashboard/agent/armlogin-agent-openwrt.uc
  chown -R root:root /www/dashboard /www/favicon.ico /www/cgi-bin/dashboard-api /usr/sbin/dashboard-alert-monitor /etc/dashboard /usr/lib/lua/luci/controller/admin/dashboard.lua /usr/lib/lua/luci/view/dashboard
  rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/
  /etc/init.d/uhttpd restart
  sync
'

HOST_IP="${TARGET#*@}"
echo ""
echo "Deployment complete!"
echo "  -> Standalone Dashboard       : http://${HOST_IP}:8088/dashboard/"
echo "  -> OpenWrt LuCI Integration   : http://${HOST_IP}:8088/cgi-bin/luci/admin/status/dashboard"
echo "  -> Live API Endpoint          : http://${HOST_IP}:8088/cgi-bin/dashboard-api?action=overview"
