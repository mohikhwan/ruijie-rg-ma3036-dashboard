export type NavSection = 'overview' | 'servers' | 'cameras' | 'network' | 'system' | 'settings'
export type ThemeMode = 'light' | 'dark' | 'auto'

export interface IspInfo {
  publicIp: string
  provider: string
  region: string
  country: string
  asn?: string
  latencyMs: number
}

export interface IspTargetProbe {
  id: string
  label: string
  host: string
  avgMs: number
  minMs: number
  maxMs: number
  jitterMs: number
  lossPercent: number
  status: 'healthy' | 'degraded' | 'down'
}

export interface IspHistoryPoint {
  time: string
  avgMs: number
  lossPercent: number
}

export interface WanEventEntry {
  time: string
  event: 'up' | 'down' | 'ip_changed'
  detail: string
}

export interface IspHealthInfo {
  overallStatus: 'healthy' | 'degraded' | 'down'
  avgLatencyMs: number
  avgJitterMs: number
  packetLossPercent: number
  checkedAt: string
  targets: IspTargetProbe[]
  history: IspHistoryPoint[]
  wanEvents: WanEventEntry[]
}

export interface ThermalZone {
  id: string
  label: string
  tempC: number
}

export interface RouterSystemInfo {
  hostname: string
  model: string
  targetPlatform: string
  firmwareVersion: string
  kernelVersion: string
  localTime: string
  uptimeSeconds: number
  temperatureC: number
  thermalZones?: ThermalZone[]
  cpuUsagePercent: number
  cpuCores: number
  loadAverage: [number, number, number]
  routerIp: string
}

export interface MemoryInfo {
  totalMb: number
  usedMb: number
  freeMb: number
  bufferedMb: number
  cachedMb: number
  availableMb: number
}

export interface StorageMount {
  mount: string
  device: string
  filesystem: string
  totalGb: number
  usedGb: number
  percent: number
}

export interface NetworkInterface {
  id: string
  name: string
  device: string
  protocol: string
  status: 'up' | 'down'
  ipv4: string
  gateway?: string
  rxMbps: number
  txMbps: number
  rxTotalGb: number
  txTotalGb: number
  uptimeSeconds: number
  mac?: string
}

export interface SwitchPortInfo {
  id: number
  label: string
  role: 'WAN' | 'LAN' | string
  connected: boolean
  speedMbps: number
  duplex?: 'full' | 'half'
}

export type DeviceIconKind =
  | 'laptop'
  | 'smartphone'
  | 'tablet'
  | 'server'
  | 'camera'
  | 'tv'
  | 'router'
  | 'ap'
  | 'switch'
  | 'nas'
  | 'printer'
  | 'gaming'
  | 'iot'

export interface DhcpClient {
  hostname: string
  alias?: string
  icon?: DeviceIconKind
  notes?: string
  ip: string
  mac: string
  interface: string
  leaseExpires: string
  active: boolean
  trusted?: boolean
  connectionType?: 'wifi' | 'lan'
  band?: string
  ssid?: string
  rssi?: number
  port?: number
  linkSpeedMbps?: number
  uptimeSeconds?: number
  inactiveSeconds?: number
  rxKbps?: number
  txKbps?: number
}

export interface ProcessItem {
  pid: number
  user: string
  command: string
  cpuPercent: number
  memMb: number
  state: string
}

export interface SystemLogEntry {
  id: string
  timestamp: string
  level: 'info' | 'warn' | 'err'
  daemon: string
  message: string
}

export interface TelemetryPoint {
  time: string
  cpu: number
  temp: number
  rxMbps: number
  txMbps: number
  memPercent: number
}

export interface ServerServiceLink {
  name: string
  port: number
  protocol?: 'http' | 'https'
  path?: string
}

export type ServerProbeMode = 'agent' | 'ssh' | 'ping'

export interface ArmMiniServer {
  id: string
  name: string
  hostname: string
  ip: string
  model: string
  arch: string
  os: string
  kernel: string
  role: string
  status: 'online' | 'degraded' | 'offline'
  probeMode: ServerProbeMode
  agentPort: number
  sshUser: string
  sshPort: number
  latencyMs: number
  uptimeSeconds: number
  cpuPercent: number
  cpuCores: number
  memUsedMb: number
  memTotalMb: number
  diskUsedGb: number
  diskTotalGb: number
  tempC: number
  load1m: number
  containersRunning: number
  containersTotal: number
  services: ServerServiceLink[]
  tags: string[]
  lastSeen: string
  notes?: string
}

export type CameraProtocol = 'rtsp' | 'onvif' | 'http'
export type CameraStatus = 'online' | 'offline'

export interface IpCamera {
  id: string
  name: string
  location: string
  ip: string
  brand: string
  model: string
  rtspPort: number
  rtspPath: string
  httpPort: number
  snapshotUrl?: string
  webUrl?: string
  username?: string
  resolution?: string
  protocol: CameraProtocol
  status: CameraStatus
  rtspOpen?: boolean
  latencyMs: number
  lastSeen: string
  tags: string[]
  notes?: string
}

export interface QuickAppLink {
  id: string
  name: string
  subtitle: string
  url: string
  icon: 'clash' | 'adguard' | 'yacd' | 'modem' | 'terminal' | 'files' | 'luci'
  accent: string
  status?: 'active' | 'idle'
}

export interface DashboardSnapshot {
  source: 'live' | 'fallback'
  fetchedAt: string
  isp: IspInfo
  ispHealth?: IspHealthInfo
  system: RouterSystemInfo
  memory: MemoryInfo
  storage: StorageMount[]
  interfaces: NetworkInterface[]
  switchPorts?: SwitchPortInfo[]
  clients: DhcpClient[]
  processes: ProcessItem[]
  logs: SystemLogEntry[]
  conntrack: {
    active: number
    max: number
  }
  servers: ArmMiniServer[]
  cameras: IpCamera[]
}

export interface AlertConfig {
  enabled: boolean
  provider: 'telegram' | 'ntfy' | 'discord'
  telegramBotToken: string
  telegramChatId: string
  telegramThreadId: string
  webhookUrl: string
  tempThresholdC: number
  routerTempThresholdC: number
  packetLossThreshold: number
  ispLatencyThresholdMs: number
  notifyOfflineServers: boolean
  notifyOfflineCameras: boolean
  notifyWanDown: boolean
  notifyNewDevice: boolean
  notifyIspDegraded: boolean
}

export interface DashboardSettings {
  routerUrl: string
  pollIntervalMs: number
  hidePublicIp: boolean
  quickApps: QuickAppLink[]
}
