param(
    [Parameter(Position = 0)]
    [string]$Target = "admin@192.168.1.1"
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir

$SshOpts = @("-o", "HostKeyAlgorithms=+ssh-rsa", "-o", "PubkeyAcceptedAlgorithms=+ssh-rsa")
$ScpOpts = @("-O", "-o", "HostKeyAlgorithms=+ssh-rsa", "-o", "PubkeyAcceptedAlgorithms=+ssh-rsa")

Write-Host "1/4 Building Ruijie RG-MA3063 Dashboard production bundle..." -ForegroundColor Cyan
Push-Location $RootDir
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }

    Write-Host "    Pre-compressing static JS/CSS assets for uhttpd..." -ForegroundColor Gray
    Get-ChildItem -Path "dist\assets" -File | Where-Object { $_.Extension -in ".js", ".css" } | ForEach-Object {
        $srcPath = $_.FullName
        $gzPath = "$srcPath.gz"
        $inStream = [System.IO.File]::OpenRead($srcPath)
        $outStream = [System.IO.File]::Create($gzPath)
        $gzipStream = New-Object System.IO.Compression.GZipStream($outStream, [System.IO.Compression.CompressionLevel]::Optimal)
        try {
            $inStream.CopyTo($gzipStream)
        } finally {
            $gzipStream.Dispose()
            $outStream.Dispose()
            $inStream.Dispose()
        }
    }

    Write-Host "2/4 Preparing directories on $Target..." -ForegroundColor Cyan
    & ssh @SshOpts $Target "rm -rf /www/dashboard/assets && mkdir -p /www/dashboard/agent /www/cgi-bin /etc/dashboard /usr/sbin /usr/lib/lua/luci/controller/admin /usr/lib/lua/luci/view/dashboard"
    if ($LASTEXITCODE -ne 0) { throw "SSH directory preparation failed" }

    Write-Host "3/4 Uploading SPA bundle, Lua API, alert monitor, LuCI view & node agent..." -ForegroundColor Cyan
    & scp @ScpOpts -r "dist\*" "${Target}:/www/dashboard/"
    & scp @ScpOpts "openwrt\www\favicon.ico" "${Target}:/www/favicon.ico"
    & scp @ScpOpts "openwrt\agent\armlogin-agent.py" "openwrt\agent\armlogin-agent-openwrt.uc" "openwrt\agent\install-agent.sh" "${Target}:/www/dashboard/agent/"
    & scp @ScpOpts "openwrt\www\cgi-bin\dashboard-api" "${Target}:/www/cgi-bin/dashboard-api"
    & scp @ScpOpts "openwrt\usr\sbin\dashboard-alert-monitor" "${Target}:/usr/sbin/dashboard-alert-monitor"
    & scp @ScpOpts "openwrt\usr\lib\lua\luci\controller\admin\dashboard.lua" "${Target}:/usr/lib/lua/luci/controller/admin/dashboard.lua"
    & scp @ScpOpts "openwrt\usr\lib\lua\luci\view\dashboard\overview.htm" "${Target}:/usr/lib/lua/luci/view/dashboard/overview.htm"

    & ssh @SshOpts $Target "[ -f /etc/dashboard/servers.json ]"
    if ($LASTEXITCODE -ne 0) {
        & scp @ScpOpts "openwrt\etc\dashboard\servers.json" "${Target}:/etc/dashboard/servers.json"
    }

    Write-Host "4/4 Setting permissions & reloading LuCI + uhttpd..." -ForegroundColor Cyan
    $remoteCmd = @'
chmod +x /www/cgi-bin/dashboard-api /usr/sbin/dashboard-alert-monitor /www/dashboard/agent/install-agent.sh /www/dashboard/agent/armlogin-agent.py /www/dashboard/agent/armlogin-agent-openwrt.uc
chown -R root:root /www/dashboard /www/favicon.ico /www/cgi-bin/dashboard-api /usr/sbin/dashboard-alert-monitor /etc/dashboard /usr/lib/lua/luci/controller/admin/dashboard.lua /usr/lib/lua/luci/view/dashboard
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache/
/etc/init.d/uhttpd restart
sync
'@ -replace "`r`n", "`n"

    & ssh @SshOpts $Target $remoteCmd
    if ($LASTEXITCODE -ne 0) { throw "Remote activation failed" }

    $HostIp = ($Target -split "@")[-1]
    Write-Host ""
    Write-Host "Deployment complete!" -ForegroundColor Green
    Write-Host "  -> Standalone Dashboard       : http://${HostIp}:8088/dashboard/"
    Write-Host "  -> OpenWrt LuCI Integration   : http://${HostIp}:8088/cgi-bin/luci/admin/status/dashboard"
    Write-Host "  -> Live API Endpoint          : http://${HostIp}:8088/cgi-bin/dashboard-api?action=overview"
} finally {
    Pop-Location
}
