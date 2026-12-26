import React, { useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Cable,
  Camera,
  Check,
  Clock,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  HardDrive,
  Laptop,
  MapPin,
  MemoryStick,
  Network,
  Plus,
  Radio,
  Server,
  Settings2,
  ShieldCheck,
  Sparkles,
  Terminal,
  Thermometer,
  Trash2,
  Users,
  Wifi,
  Zap,
} from 'lucide-react'
import type {
  ArmMiniServer,
  DashboardSnapshot,
  IpCamera,
  QuickAppLink,
  SwitchPortInfo,
  TelemetryPoint,
} from '../types/dashboard'
import {
  formatMb,
  formatMbps,
  formatUptime,
  maskIp,
  tempStatus,
} from '../utils/format'
import { DualThroughputChart, Sparkline } from './Charts'
import { ServerCard } from './ServerCard'
import { CameraCard } from './CameraCard'
import { useSortableGrid } from '../hooks/useSortableGrid'

interface OverviewViewProps {
  snapshot: DashboardSnapshot
  history: TelemetryPoint[]
  quickApps: QuickAppLink[]
  hidePublicIp: boolean
  onToggleHideIp: () => void
  onReleaseRam: () => Promise<void>
  releasingRam: boolean
  onOpenNetworkPage: () => void
  onOpenServersPage: (openAdd?: boolean) => void
  onInspectServer: (server: ArmMiniServer) => void
  onEditServer: (server: ArmMiniServer) => void
  onReorderServers: (orderedIds: string[]) => void
  onOpenCamerasPage: (openAdd?: boolean) => void
  onInspectCamera: (camera: IpCamera) => void
  onEditCamera: (camera: IpCamera) => void
  onReorderCameras: (orderedIds: string[]) => void
  searchQuery: string
}

const APP_ICONS: Record<QuickAppLink['icon'], React.FC<{ className?: string }>> = {
  clash: Zap,
  adguard: ShieldCheck,
  yacd: Activity,
  modem: Radio,
  terminal: Terminal,
  files: FolderOpen,
  luci: Settings2,
}

const Rj45PortIcon: React.FC<{ connected: boolean; size?: 'sm' | 'md' }> = ({
  connected,
  size = 'md',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={`${size === 'sm' ? 'h-3.5 w-3.5' : 'h-6 w-6'} ${
      connected
        ? 'text-sky-600 dark:text-sky-400'
        : 'text-slate-400 dark:text-slate-500'
    }`}
    aria-hidden="true"
  >
    <path d="M9 4h6v2h2.5c.83 0 1.5.67 1.5 1.5v11c0 .83-.67 1.5-1.5 1.5h-11c-.83 0-1.5-.67-1.5-1.5v-11C5 6.67 5.67 6 6.5 6H9V4z" />
  </svg>
)

function formatPortSpeed(port: SwitchPortInfo): string {
  if (!port.connected || !port.speedMbps) return 'Down'
  if (port.speedMbps >= 1000) return `${port.speedMbps / 1000} Gbps`
  return `${port.speedMbps} Mbps`
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  snapshot,
  history,
  quickApps,
  hidePublicIp,
  onToggleHideIp,
  onReleaseRam,
  releasingRam,
  onOpenNetworkPage,
  onOpenServersPage,
  onInspectServer,
  onEditServer,
  onReorderServers,
  onOpenCamerasPage,
  onInspectCamera,
  onEditCamera,
  onReorderCameras,
  searchQuery,
}) => {
  const [copiedIp, setCopiedIp] = useState(false)

  const { isp, system, memory, storage, interfaces, conntrack, servers, cameras = [], clients = [] } = snapshot
  const wan = interfaces.find((i) => i.id === 'wan') ?? interfaces[0]
  const rootMount = storage[0]

  const totalClientsCount = clients.length
  const onlineClientsCount = clients.filter((c) => c.active).length
  const idleClientsCount = Math.max(0, totalClientsCount - onlineClientsCount)
  const onlineClientsPct =
    totalClientsCount > 0 ? Math.round((onlineClientsCount / totalClientsCount) * 100) : 0
  const wifi5gOnlineCount = clients.filter(
    (c) => c.active && c.connectionType === 'wifi' && c.band === '5G'
  ).length
  const wifi24gOnlineCount = clients.filter(
    (c) => c.active && c.connectionType === 'wifi' && c.band !== '5G'
  ).length
  const lanOnlineCount = clients.filter((c) => c.active && c.connectionType === 'lan').length

  const switchPorts: SwitchPortInfo[] =
    snapshot.switchPorts && snapshot.switchPorts.length > 0
      ? snapshot.switchPorts
      : [
          { id: 1, label: 'Port 1', role: 'WAN', connected: wan?.status === 'up', speedMbps: wan?.status === 'up' ? 1000 : 0 },
          { id: 2, label: 'Port 2', role: 'LAN', connected: false, speedMbps: 0 },
          { id: 3, label: 'Port 3', role: 'LAN', connected: false, speedMbps: 0 },
          { id: 4, label: 'Port 4', role: 'LAN', connected: false, speedMbps: 0 },
        ]

  const memUsedPct = Math.round((memory.usedMb / Math.max(memory.totalMb, 1)) * 100)
  const memBufPct = Math.round((memory.bufferedMb / Math.max(memory.totalMb, 1)) * 100)
  const memCachePct = Math.round((memory.cachedMb / Math.max(memory.totalMb, 1)) * 100)
  const tempInfo = tempStatus(system.temperatureC)

  const cpuSeries = history.map((h) => h.cpu)
  const tempSeries = history.map((h) => h.temp)
  const rxSeries = history.map((h) => h.rxMbps)
  const txSeries = history.map((h) => h.txMbps)

  const onlineServers = servers.filter((s) => s.status !== 'offline')
  const totalContainers = servers.reduce((acc, s) => acc + s.containersRunning, 0)
  const avgServerTemp =
    onlineServers.length > 0
      ? Math.round(onlineServers.reduce((acc, s) => acc + s.tempC, 0) / onlineServers.length)
      : 0

  const filteredServers = servers.filter((srv) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const services = Array.isArray(srv.services) ? srv.services : []
    const tags = Array.isArray(srv.tags) ? srv.tags : []
    return (
      srv.name.toLowerCase().includes(q) ||
      srv.hostname.toLowerCase().includes(q) ||
      srv.ip.includes(q) ||
      srv.model.toLowerCase().includes(q) ||
      srv.role.toLowerCase().includes(q) ||
      tags.some((t) => t.toLowerCase().includes(q)) ||
      services.some((svc) => svc.name.toLowerCase().includes(q) || String(svc.port).includes(q))
    )
  })

  const onlineCameras = cameras.filter((c) => c.status === 'online')
  const filteredCameras = cameras.filter((cam) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const tags = Array.isArray(cam.tags) ? cam.tags : []
    return (
      cam.name.toLowerCase().includes(q) ||
      cam.location.toLowerCase().includes(q) ||
      cam.ip.includes(q) ||
      cam.brand.toLowerCase().includes(q) ||
      cam.model.toLowerCase().includes(q) ||
      tags.some((t) => t.toLowerCase().includes(q))
    )
  })

  const serverSort = useSortableGrid({
    items: filteredServers,
    enabled: filteredServers.length > 1,
    onCommitOrder: onReorderServers,
  })

  const cameraSort = useSortableGrid({
    items: filteredCameras,
    enabled: filteredCameras.length > 1,
    onCommitOrder: onReorderCameras,
  })

  const handleCopyIp = () => {
    navigator.clipboard?.writeText(isp.publicIp)
    setCopiedIp(true)
    setTimeout(() => setCopiedIp(false), 1600)
  }

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* HERO BENTO ROW: LEFT (ISP + LAN CLIENTS + INTERFACE DETAILS) | RIGHT (OPENWRT GATEWAY + 2x2 VITALS) */}
      <div className="grid grid-cols-1 gap-3.5 sm:gap-5 xl:grid-cols-12 xl:items-stretch">
        {/* Left Column Stack */}
        <div className="flex flex-col gap-3.5 xl:col-span-5">
          {/* 1. ISP & WAN Live Card */}
          <section className="glass-panel rounded-3xl p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/15 to-indigo-500/15 text-sky-600 ring-1 ring-sky-500/20 dark:text-sky-400">
                  <Globe className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    ISP &amp; WAN Uplink
                  </span>
                  <h3 className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-white sm:text-base">
                    {isp.provider}
                  </h3>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-500/20 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse-dot" />
                {isp.latencyMs} ms
              </span>
            </div>

            {/* Public IP Highlight Box */}
            <div className="glass-inset mt-3 flex items-center justify-between rounded-2xl px-3.5 py-2.5">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Public IPv4
                </div>
                <div className="font-mono-tabular mt-0.5 text-base font-semibold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                  {hidePublicIp ? maskIp(isp.publicIp) : isp.publicIp}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleHideIp}
                  className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                  title={hidePublicIp ? 'Show Public IP' : 'Mask Public IP'}
                >
                  {hidePublicIp ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleCopyIp}
                  className="rounded-xl p-1.5 text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-white/10"
                  title="Copy Public IP"
                >
                  {copiedIp ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Region & Country pills */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 rounded-xl bg-slate-900/[0.04] px-2.5 py-1 dark:bg-white/[0.06]">
                <MapPin className="h-3 w-3 text-sky-500" />
                {isp.region}, {isp.country}
              </span>
              {isp.asn && (
                <span className="font-mono-tabular rounded-xl bg-slate-900/[0.04] px-2 py-1 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
                  {isp.asn}
                </span>
              )}
              {snapshot.ispHealth && (
                <span
                  className={`font-mono-tabular rounded-xl px-2 py-1 font-semibold ${
                    snapshot.ispHealth.packetLossPercent === 0
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  Loss {snapshot.ispHealth.packetLossPercent}% · Jitter {snapshot.ispHealth.avgJitterMs}ms
                </span>
              )}
              {wan && (
                <span className="font-mono-tabular rounded-xl bg-slate-900/[0.04] px-2 py-1 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
                  {wan.device} · {wan.protocol}
                </span>
              )}
            </div>

            {/* Compact Live WAN Throughput Chart */}
            <div className="mt-3 border-t border-slate-200/70 pt-3 dark:border-white/10">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3.5">
                  <span className="flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400">
                    <ArrowDown className="h-3.5 w-3.5" />
                    <span className="font-mono-tabular font-semibold">
                      {wan ? formatMbps(wan.rxMbps) : '0 Mbps'}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400">
                    <ArrowUp className="h-3.5 w-3.5" />
                    <span className="font-mono-tabular font-semibold">
                      {wan ? formatMbps(wan.txMbps) : '0 Mbps'}
                    </span>
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">Live WAN</span>
              </div>
              <DualThroughputChart rxValues={rxSeries} txValues={txSeries} height={48} />
            </div>
          </section>

          {/* 2. LAN Clients Overview Card (Rich Visual Telemetry) */}
          <section className="glass-panel rounded-3xl p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/15 to-sky-500/15 text-indigo-600 ring-1 ring-indigo-500/20 dark:text-indigo-400">
                  <Users className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      LAN Clients
                    </h3>
                    <span className="font-mono-tabular rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      {onlineClientsPct}% active
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">Connected WiFi &amp; wired devices</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenNetworkPage}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-sky-600 transition-colors hover:bg-sky-500/12 dark:bg-white/[0.06] dark:text-sky-400"
              >
                View All
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {/* 3 Tinted KPI Tiles */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="glass-inset rounded-2xl px-3 py-2.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Total</span>
                  <Laptop className="h-3 w-3 text-slate-400" />
                </div>
                <div className="font-mono-tabular mt-1 text-xl font-bold leading-none text-slate-900 dark:text-white">
                  {totalClientsCount}
                </div>
                <div className="mt-1 text-[10px] text-slate-400">Devices</div>
              </div>

              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.07] px-3 py-2.5 dark:border-emerald-400/20 dark:bg-emerald-500/[0.09]">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  <span>Online</span>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse-dot" />
                </div>
                <div className="font-mono-tabular mt-1 text-xl font-bold leading-none text-emerald-600 dark:text-emerald-400">
                  {onlineClientsCount}
                </div>
                <div className="mt-1 text-[10px] text-emerald-700/70 dark:text-emerald-300/70">Active now</div>
              </div>

              <div className="glass-inset rounded-2xl px-3 py-2.5">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Idle</span>
                  <span className="h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-600" />
                </div>
                <div className="font-mono-tabular mt-1 text-xl font-bold leading-none text-slate-500 dark:text-slate-300">
                  {idleClientsCount}
                </div>
                <div className="mt-1 text-[10px] text-slate-400">Offline / sleep</div>
              </div>
            </div>

            {/* Active Share Bar + Connection Breakdown */}
            <div className="mt-3">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                <div
                  className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                  style={{ width: `${onlineClientsPct}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                <span className="inline-flex items-center gap-1 rounded-lg bg-sky-500/10 px-2 py-0.5 font-mono-tabular font-medium text-sky-700 dark:text-sky-300">
                  <Wifi className="h-3 w-3" />
                  5G: {wifi5gOnlineCount}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/10 px-2 py-0.5 font-mono-tabular font-medium text-cyan-700 dark:text-cyan-300">
                  <Wifi className="h-3 w-3" />
                  2.4G: {wifi24gOnlineCount}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2 py-0.5 font-mono-tabular font-medium text-indigo-700 dark:text-indigo-300">
                  <Cable className="h-3 w-3" />
                  Wired: {lanOnlineCount}
                </span>
              </div>
            </div>
          </section>

          {/* 3. Interface Details (Physical Switch Ports) Card */}
          <section className="glass-panel flex flex-1 flex-col justify-between rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  <Network className="h-4 w-4" />
                </div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Interface Details
                </h3>
              </div>

              <div className="flex items-center gap-2.5 text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="flex h-4.5 w-4.5 items-center justify-center rounded-md border border-sky-400/60 bg-sky-500/10">
                    <Rj45PortIcon connected={true} size="sm" />
                  </span>
                  Connected
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="flex h-4.5 w-4.5 items-center justify-center rounded-md border border-slate-300/80 bg-slate-200/40 dark:border-white/15 dark:bg-white/[0.04]">
                    <Rj45PortIcon connected={false} size="sm" />
                  </span>
                  Disconnected
                </span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2">
              {switchPorts.map((port) => {
                const isWan = port.role.toUpperCase() === 'WAN'
                return (
                  <div
                    key={port.id}
                    title={`${port.label} (${port.role}) · ${
                      port.connected
                        ? `${formatPortSpeed(port)}${port.duplex ? ` ${port.duplex}-duplex` : ''}`
                        : 'Disconnected'
                    }`}
                    className="glass-inset flex flex-col items-center rounded-2xl px-1.5 py-2.5 text-center transition-colors hover:border-sky-400/40"
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                        port.connected
                          ? 'border-sky-400/60 bg-sky-500/12 shadow-xs shadow-sky-500/15 dark:border-sky-400/45 dark:bg-sky-400/15'
                          : 'border-slate-300/70 bg-slate-200/40 dark:border-white/10 dark:bg-white/[0.04]'
                      }`}
                    >
                      <Rj45PortIcon connected={port.connected} size="md" />
                    </div>
                    <div className="mt-1.5 text-[11px] font-semibold leading-tight text-slate-800 dark:text-slate-100">
                      {port.label}
                    </div>
                    <span
                      className={`mt-0.5 text-[9px] font-bold uppercase tracking-wider ${
                        isWan
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {isWan ? 'WAN' : port.role}
                    </span>
                    <span
                      className={`font-mono-tabular mt-1 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${
                        port.connected
                          ? port.speedMbps >= 1000
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-200/60 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500'
                      }`}
                    >
                      {formatPortSpeed(port)}
                    </span>
                  </div>
                )
              })}
            </div>
          </section>
        </div>

        {/* Right Column Stack: OpenWrt Gateway (Natural Compact Height) + 2x2 Vital Telemetry Cards */}
        <div className="flex flex-col gap-3.5 xl:col-span-7">
          {/* OpenWrt Gateway Card */}
          <section className="glass-panel rounded-3xl p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    OpenWrt Gateway
                  </span>
                  <span className="rounded-full bg-sky-500/12 px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                    {system.targetPlatform}
                  </span>
                </div>
                <h3 className="mt-0.5 text-base font-semibold tracking-tight text-slate-900 dark:text-white sm:text-lg">
                  {system.model}{' '}
                  <span className="font-normal text-slate-400 dark:text-slate-500">
                    · {system.hostname}
                  </span>
                </h3>
              </div>

              <button
                type="button"
                onClick={onReleaseRam}
                disabled={releasingRam}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {releasingRam ? 'Releasing...' : 'Release RAM'}
              </button>
            </div>

            {/* Compact Apple System-Settings Grid (Zero vertical stretching) */}
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400 dark:text-slate-500">Firmware</div>
                <div className="mt-0.5 text-[13px] font-semibold leading-snug text-slate-900 dark:text-white">
                  {system.firmwareVersion}
                </div>
                <div className="font-mono-tabular mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                  {system.targetPlatform}
                </div>
              </div>

              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400 dark:text-slate-500">Kernel</div>
                <div className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {system.kernelVersion}
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                  {system.cpuCores}-Core ARM
                </div>
              </div>

              <div className="glass-inset rounded-2xl p-3">
                <div className="flex items-center gap-1 text-[10.5px] text-slate-400 dark:text-slate-500">
                  <Clock className="h-3 w-3" /> Uptime
                </div>
                <div className="font-mono-tabular mt-0.5 text-[13px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatUptime(system.uptimeSeconds)}
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                  Stable · 0 reboots
                </div>
              </div>

              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400 dark:text-slate-500">Local Time</div>
                <div className="font-mono-tabular mt-0.5 text-[12.5px] font-semibold text-slate-900 dark:text-white">
                  {system.localTime}
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                  WIB (UTC+7)
                </div>
              </div>

              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400 dark:text-slate-500">Load Average</div>
                <div className="font-mono-tabular mt-0.5 text-[13px] font-semibold text-slate-900 dark:text-white">
                  {system.loadAverage.map((n) => n.toFixed(2)).join(' · ')}
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                  1m · 5m · 15m
                </div>
              </div>

              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400 dark:text-slate-500">Gateway IP</div>
                <div className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {system.routerIp}
                </div>
                <div className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                  {onlineClientsCount} online / {totalClientsCount} clients
                </div>
              </div>
            </div>

            {/* macOS Style Quick Services Dock */}
            <div className="mt-3.5 border-t border-slate-200/70 pt-3.5 dark:border-white/10">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Router Services &amp; Shortcuts
                </span>
                <span className="text-[10.5px] text-slate-400">Quick Launch</span>
              </div>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {quickApps.map((app) => {
                  const Icon = APP_ICONS[app.icon] || Sparkles
                  return (
                    <a
                      key={app.id}
                      href={app.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group glass-inset flex flex-col items-center rounded-2xl px-1.5 py-2 text-center transition-all hover:-translate-y-0.5 hover:border-sky-400/40 hover:bg-white/80 dark:hover:bg-white/10"
                    >
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br ${app.accent} text-white shadow-sm transition-transform group-hover:scale-105`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="mt-1 line-clamp-1 text-[10.5px] font-semibold text-slate-800 dark:text-slate-200">
                        {app.name}
                      </span>
                      <span className="hidden line-clamp-1 text-[9px] text-slate-400 sm:block">
                        {app.subtitle}
                      </span>
                    </a>
                  )
                })}
              </div>
            </div>
          </section>

          {/* 4 VITAL TELEMETRY CARDS (2x2 Grid — Balanced with Left Column) */}
          <div className="grid flex-1 grid-cols-2 gap-3 sm:gap-3.5">
            {/* CPU */}
            <div className="glass-panel glass-panel-hover flex flex-col justify-between rounded-3xl p-3.5 sm:p-4">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <Cpu className="h-3.5 w-3.5 text-sky-500" />
                    CPU Usage
                  </span>
                  <span className="font-mono-tabular text-[10.5px] text-slate-400">
                    {system.cpuCores} cores
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono-tabular text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                    {system.cpuUsagePercent}%
                  </span>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    {system.cpuUsagePercent < 50 ? 'Smooth' : system.cpuUsagePercent < 80 ? 'Busy' : 'Heavy'}
                  </span>
                </div>
              </div>
              <div className="mt-2.5">
                <Sparkline values={cpuSeries} color="#0ea5e9" max={100} height={34} />
              </div>
            </div>

            {/* Temperature */}
            <div className="glass-panel glass-panel-hover flex flex-col justify-between rounded-3xl p-3.5 sm:p-4">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <Thermometer className="h-3.5 w-3.5 text-amber-500" />
                    SoC Temp
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      tempInfo.tone === 'emerald'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : tempInfo.tone === 'amber'
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {tempInfo.label}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono-tabular text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                    {system.temperatureC}°C
                  </span>
                  <span className="hidden text-[10.5px] text-slate-400 sm:inline">
                    {system.thermalZones && system.thermalZones.length > 1
                      ? `${system.thermalZones.length} sensors`
                      : 'zone0'}
                  </span>
                </div>
                {system.thermalZones && system.thermalZones.length > 1 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {system.thermalZones.map((z) => (
                      <span
                        key={z.id}
                        className="rounded-md bg-slate-900/[0.04] px-1.5 py-0.5 font-mono-tabular text-[9.5px] font-medium text-slate-600 dark:bg-white/[0.06] dark:text-slate-300"
                      >
                        {z.label.split(' ')[0]} {z.tempC}°
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="mt-2">
                <Sparkline
                  values={tempSeries}
                  color={tempInfo.tone === 'rose' ? '#f43f5e' : '#f59e0b'}
                  min={35}
                  max={85}
                  height={28}
                />
              </div>
            </div>

            {/* Memory */}
            <div className="glass-panel glass-panel-hover flex flex-col justify-between rounded-3xl p-3.5 sm:p-4">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <MemoryStick className="h-3.5 w-3.5 text-indigo-500" />
                    Memory
                  </span>
                  <span className="font-mono-tabular text-[10.5px] text-slate-400">
                    {formatMb(memory.totalMb)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono-tabular text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                    {memUsedPct}%
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    {formatMb(memory.usedMb)}
                  </span>
                </div>
              </div>

              <div className="mt-2.5">
                <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                  <div
                    className="bg-indigo-500 transition-all duration-500"
                    style={{ width: `${memUsedPct}%` }}
                    title={`Used: ${memory.usedMb} MB`}
                  />
                  <div
                    className="bg-sky-400 transition-all duration-500"
                    style={{ width: `${memCachePct}%` }}
                    title={`Cached: ${memory.cachedMb} MB`}
                  />
                  <div
                    className="bg-teal-400 transition-all duration-500"
                    style={{ width: `${memBufPct}%` }}
                    title={`Buffered: ${memory.bufferedMb} MB`}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    Used
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                    Cache {memory.cachedMb}M
                  </span>
                  <span className="hidden items-center gap-1 sm:flex">
                    <span className="h-1.5 w-1.5 rounded-full bg-slate-300 dark:bg-white/25" />
                    Free {memory.freeMb}M
                  </span>
                </div>
              </div>
            </div>

            {/* Conntrack & Storage */}
            <div className="glass-panel glass-panel-hover flex flex-col justify-between rounded-3xl p-3.5 sm:p-4">
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
                    Conntrack
                  </span>
                  <span className="font-mono-tabular text-[10.5px] text-slate-400">
                    {Math.round((conntrack.active / conntrack.max) * 100)}% table
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="font-mono-tabular text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                    {conntrack.active.toLocaleString()}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    / {conntrack.max.toLocaleString()}
                  </span>
                </div>
              </div>

              {rootMount && (
                <div className="mt-2.5">
                  <div className="mb-1 flex items-center justify-between text-[10px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      Root <span className="font-mono-tabular">({rootMount.mount})</span>
                    </span>
                    <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                      {rootMount.usedGb}/{rootMount.totalGb} GB
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                      style={{ width: `${rootMount.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MINI SERVERS OVERVIEW SECTION */}
      <section className="space-y-4">
        <div className="glass-panel flex flex-col gap-3.5 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
          <div className="flex items-start gap-3 sm:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 text-indigo-600 ring-1 ring-indigo-500/20 dark:text-indigo-400">
              <Server className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white sm:text-base">
                  Mini Servers
                </h3>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-500/12 px-2.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {onlineServers.length}/{servers.length} Online
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Homelab mini server cluster · {totalContainers} running containers · Avg{' '}
                <span className="font-mono-tabular">{avgServerTemp}°C</span>
                {filteredServers.length > 1 && (
                  <span className="ml-2 hidden text-[11px] text-slate-400 sm:inline">
                    · Drag cards to reorder
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenServersPage(false)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-all hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10 sm:w-auto"
          >
            Manage Servers
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {serverSort.orderedItems.map((srv, idx) => (
            <ServerCard
              key={srv.id}
              server={srv}
              cardRef={serverSort.registerRef(srv.id)}
              onSelect={onInspectServer}
              onEdit={onEditServer}
              draggable={filteredServers.length > 1}
              isDragging={serverSort.draggedId === srv.id}
              onDragStart={serverSort.handleDragStart}
              onDragOver={(_, id) => serverSort.handleDragOver(id)}
              onDrop={() => serverSort.handleDrop()}
              onDragEnd={serverSort.handleDragEnd}
              canMoveUp={idx > 0}
              canMoveDown={idx < serverSort.orderedItems.length - 1}
              onMoveUp={filteredServers.length > 1 ? () => serverSort.moveItem(srv.id, -1) : undefined}
              onMoveDown={filteredServers.length > 1 ? () => serverSort.moveItem(srv.id, 1) : undefined}
            />
          ))}
          {serverSort.orderedItems.length > 0 && serverSort.orderedItems.length % 2 === 1 && (
            <button
              type="button"
              onClick={() => onOpenServersPage(true)}
              className="hidden min-h-[196px] flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-300/60 bg-white/25 p-6 text-slate-400 transition-all hover:border-sky-400/45 hover:bg-white/45 hover:text-sky-600 dark:border-white/[0.08] dark:bg-white/[0.015] dark:text-slate-500 dark:hover:border-sky-400/35 dark:hover:bg-white/[0.04] dark:hover:text-sky-400 lg:flex"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.04]">
                <Plus className="h-5 w-5" />
              </span>
              <span className="text-xs font-medium">Add Mini Server</span>
              <span className="text-[11px] opacity-75">Connect another LAN node or SBC</span>
            </button>
          )}
        </div>
      </section>

      {/* IP CAMERAS OVERVIEW SECTION */}
      <section className="space-y-4">
        <div className="glass-panel flex flex-col gap-3.5 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
          <div className="flex items-start gap-3 sm:items-center">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/15 to-cyan-500/15 text-sky-600 ring-1 ring-sky-500/20 dark:text-sky-400">
              <Camera className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white sm:text-base">
                  IP Cameras (CCTV)
                </h3>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-500/12 px-2.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {onlineCameras.length}/{cameras.length} Online
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                LAN CCTV streams, RTSP endpoints &amp; live camera status
                {filteredCameras.length > 1 && (
                  <span className="ml-2 hidden text-[11px] text-slate-400 sm:inline">
                    · Drag cards to reorder
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenCamerasPage(false)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-all hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10 sm:w-auto"
          >
            Manage Cameras
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {filteredCameras.length === 0 ? (
          <div className="glass-panel flex flex-col items-center justify-between gap-3 rounded-3xl px-5 py-6 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900/[0.04] text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {cameras.length === 0 ? 'No IP cameras configured yet' : 'No cameras match your search'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {cameras.length === 0
                    ? 'Add LAN CCTV cameras to monitor online status, latency, RTSP URLs, and snapshots.'
                    : 'Clear the search filter to see all cameras.'}
                </p>
              </div>
            </div>
            {cameras.length === 0 && (
              <button
                type="button"
                onClick={() => onOpenCamerasPage(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Add IP Camera
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {cameraSort.orderedItems.map((cam, idx) => (
              <CameraCard
                key={cam.id}
                camera={cam}
                cardRef={cameraSort.registerRef(cam.id)}
                onSelect={onInspectCamera}
                onEdit={onEditCamera}
                draggable={filteredCameras.length > 1}
                isDragging={cameraSort.draggedId === cam.id}
                onDragStart={cameraSort.handleDragStart}
                onDragOver={(_, id) => cameraSort.handleDragOver(id)}
                onDrop={() => cameraSort.handleDrop()}
                onDragEnd={cameraSort.handleDragEnd}
                canMoveUp={idx > 0}
                canMoveDown={idx < cameraSort.orderedItems.length - 1}
                onMoveUp={filteredCameras.length > 1 ? () => cameraSort.moveItem(cam.id, -1) : undefined}
                onMoveDown={filteredCameras.length > 1 ? () => cameraSort.moveItem(cam.id, 1) : undefined}
              />
            ))}
            {cameraSort.orderedItems.length > 0 && cameraSort.orderedItems.length % 2 === 1 && (
              <button
                type="button"
                onClick={() => onOpenCamerasPage(true)}
                className="hidden min-h-[196px] flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-slate-300/60 bg-white/25 p-6 text-slate-400 transition-all hover:border-sky-400/45 hover:bg-white/45 hover:text-sky-600 dark:border-white/[0.08] dark:bg-white/[0.015] dark:text-slate-500 dark:hover:border-sky-400/35 dark:hover:bg-white/[0.04] dark:hover:text-sky-400 lg:flex"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900/[0.03] dark:bg-white/[0.04]">
                  <Plus className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium">Add IP Camera</span>
                <span className="text-[11px] opacity-75">Monitor another RTSP / CCTV feed</span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
