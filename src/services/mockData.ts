import type {
  ArmMiniServer,
  DashboardSettings,
  DashboardSnapshot,
  IpCamera,
  QuickAppLink,
} from '../types/dashboard'

export const DEFAULT_QUICK_APPS: QuickAppLink[] = [
  {
    id: 'ruijie',
    name: 'Ruijie eWeb',
    subtitle: 'Vendor UI',
    url: 'http://192.168.20.100/',
    icon: 'modem',
    accent: 'from-sky-500 to-indigo-500',
    status: 'active',
  },
  {
    id: 'luci',
    name: 'Classic LuCI',
    subtitle: 'Full Admin',
    url: 'http://192.168.20.100:8088/cgi-bin/luci/admin/status/overview',
    icon: 'luci',
    accent: 'from-rose-500 to-pink-500',
    status: 'active',
  },
  {
    id: 'network',
    name: 'Interfaces',
    subtitle: 'WAN / LAN',
    url: 'http://192.168.20.100:8088/cgi-bin/luci/admin/network/network',
    icon: 'yacd',
    accent: 'from-violet-500 to-purple-500',
    status: 'active',
  },
  {
    id: 'firewall',
    name: 'Firewall',
    subtitle: 'Traffic Rules',
    url: 'http://192.168.20.100:8088/cgi-bin/luci/admin/network/firewall',
    icon: 'adguard',
    accent: 'from-emerald-500 to-teal-500',
    status: 'active',
  },
  {
    id: 'dhcp',
    name: 'DHCP & DNS',
    subtitle: 'Leases',
    url: 'http://192.168.20.100:8088/cgi-bin/luci/admin/network/dhcp',
    icon: 'clash',
    accent: 'from-amber-500 to-orange-500',
    status: 'active',
  },
  {
    id: 'syslog',
    name: 'System Logs',
    subtitle: 'Logread',
    url: 'http://192.168.20.100:8088/cgi-bin/luci/admin/status/syslog',
    icon: 'terminal',
    accent: 'from-slate-700 to-slate-900',
    status: 'active',
  },
  {
    id: 'system',
    name: 'System Config',
    subtitle: 'Startup / Admin',
    url: 'http://192.168.20.100:8088/cgi-bin/luci/admin/system/system',
    icon: 'files',
    accent: 'from-blue-500 to-cyan-500',
    status: 'active',
  },
]

export const DEFAULT_SETTINGS: DashboardSettings = {
  routerUrl: 'http://192.168.20.100:8088',
  pollIntervalMs: 3000,
  hidePublicIp: false,
  quickApps: DEFAULT_QUICK_APPS,
}

export const INITIAL_SERVERS: ArmMiniServer[] = []
export const INITIAL_CAMERAS: IpCamera[] = []

export function triggerFallbackRamRelease(): number {
  return 0
}

export function generateFallbackSnapshot(
  savedServers: ArmMiniServer[],
  savedCameras: IpCamera[] = []
): DashboardSnapshot {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  const localTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`

  return {
    source: 'fallback',
    fetchedAt: now.toISOString(),
    isp: {
      publicIp: 'Loading...',
      provider: 'Connecting to Ruijie RG-MA3036...',
      region: '-',
      country: '-',
      asn: '',
      latencyMs: 0,
    },
    system: {
      hostname: 'OpenWrt',
      model: 'Ruijie RG-MA3036 (IPQ5018)',
      targetPlatform: 'ipq/ipq50xx',
      firmwareVersion: 'OpenWrt Chaos Calmer 15.05.1',
      kernelVersion: '4.4.60',
      localTime,
      uptimeSeconds: 0,
      temperatureC: 0,
      cpuUsagePercent: 0,
      cpuCores: 2,
      loadAverage: [0, 0, 0],
      routerIp: '192.168.20.100',
    },
    memory: {
      totalMb: 185,
      usedMb: 0,
      freeMb: 0,
      bufferedMb: 0,
      cachedMb: 0,
      availableMb: 0,
    },
    storage: [],
    interfaces: [],
    clients: [],
    processes: [],
    logs: [],
    conntrack: {
      active: 0,
      max: 16384,
    },
    servers: savedServers,
    cameras: savedCameras,
  }
}
