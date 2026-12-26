import React, { useEffect, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Cable,
  Clock,
  Globe,
  Network,
  Pencil,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react'
import type {
  DashboardSnapshot,
  DeviceIconKind,
  DhcpClient,
  TelemetryPoint,
} from '../types/dashboard'
import type { SaveDeviceMetaPayload } from '../services/api'
import {
  DEVICE_ICON_OPTIONS,
  getClientDisplayName,
  resolveClientIcon,
} from '../utils/deviceIcons'
import { formatMbps, formatShortUptime } from '../utils/format'
import { DualThroughputChart, Sparkline } from './Charts'

interface NetworkViewProps {
  snapshot: DashboardSnapshot
  history: TelemetryPoint[]
  searchQuery: string
  onTrustDevice?: (client: DhcpClient) => Promise<void>
  onUntrustDevice?: (mac: string) => Promise<void>
  onTrustAllDevices?: () => Promise<void>
  onSaveDeviceMeta?: (payload: SaveDeviceMetaPayload) => Promise<boolean>
}

type ClientFilter = 'all' | 'online' | 'untrusted' | '5G' | '2.4G' | 'lan'

function rssiTone(rssi?: number): string {
  if (rssi === undefined) return 'text-slate-400'
  if (rssi >= -60) return 'text-emerald-600 dark:text-emerald-400'
  if (rssi >= -72) return 'text-amber-600 dark:text-amber-400'
  return 'text-rose-600 dark:text-rose-400'
}

export const NetworkView: React.FC<NetworkViewProps> = ({
  snapshot,
  history,
  searchQuery,
  onTrustDevice,
  onUntrustDevice,
  onTrustAllDevices,
  onSaveDeviceMeta,
}) => {
  const [clientFilter, setClientFilter] = useState<ClientFilter>('all')
  const [trustingAll, setTrustingAll] = useState(false)
  const [editingClient, setEditingClient] = useState<DhcpClient | null>(null)
  const [aliasInput, setAliasInput] = useState('')
  const [iconInput, setIconInput] = useState<DeviceIconKind | ''>('')
  const [notesInput, setNotesInput] = useState('')
  const [savingMeta, setSavingMeta] = useState(false)
  const { interfaces, clients } = snapshot

  const openEditModal = (client: DhcpClient) => {
    setEditingClient(client)
    setAliasInput(client.alias || '')
    setIconInput(client.icon || '')
    setNotesInput(client.notes || '')
  }

  useEffect(() => {
    if (!editingClient) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingClient(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editingClient])

  const handleSubmitMeta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingClient || !onSaveDeviceMeta) return
    setSavingMeta(true)
    const ok = await onSaveDeviceMeta({
      mac: editingClient.mac,
      alias: aliasInput.trim(),
      icon: iconInput || undefined,
      notes: notesInput.trim(),
    })
    setSavingMeta(false)
    if (ok) setEditingClient(null)
  }

  const handleClearMeta = async () => {
    if (!editingClient || !onSaveDeviceMeta) return
    setSavingMeta(true)
    const ok = await onSaveDeviceMeta({
      mac: editingClient.mac,
      clear: true,
    })
    setSavingMeta(false)
    if (ok) setEditingClient(null)
  }

  const filteredInterfaces = interfaces.filter((iface) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      iface.name.toLowerCase().includes(q) ||
      iface.device.toLowerCase().includes(q) ||
      iface.ipv4.toLowerCase().includes(q) ||
      iface.protocol.toLowerCase().includes(q)
    )
  })

  const filteredClients = clients.filter((c) => {
    if (clientFilter === 'online' && !c.active) return false
    if (clientFilter === 'untrusted' && c.trusted !== false) return false
    if (clientFilter === '5G' && c.band !== '5G') return false
    if (clientFilter === '2.4G' && c.band !== '2.4G') return false
    if (clientFilter === 'lan' && c.connectionType !== 'lan') return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      c.hostname.toLowerCase().includes(q) ||
      (c.alias ?? '').toLowerCase().includes(q) ||
      (c.notes ?? '').toLowerCase().includes(q) ||
      c.ip.includes(q) ||
      c.mac.toLowerCase().includes(q) ||
      (c.ssid ?? '').toLowerCase().includes(q) ||
      (c.band ?? '').toLowerCase().includes(q)
    )
  })

  const activeCount = clients.filter((c) => c.active).length
  const untrustedCount = clients.filter((c) => c.trusted === false).length
  const wanIface = interfaces.find((i) => i.id === 'wan')

  return (
    <div className="space-y-5">
      {/* Live Aggregate WAN Chart */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Real-Time WAN Traffic
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Router Up <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">{formatShortUptime(snapshot.system.uptimeSeconds)}</span>
              {wanIface && (
                <>
                  {' '}· WAN Up{' '}
                  <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                    {formatShortUptime(wanIface.uptimeSeconds)}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 font-medium text-sky-600 dark:text-sky-400">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              Download (Rx)
            </span>
            <span className="flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" />
              Upload (Tx)
            </span>
          </div>
        </div>
        <DualThroughputChart
          rxValues={history.map((h) => h.rxMbps)}
          txValues={history.map((h) => h.txMbps)}
          height={150}
        />
      </section>

      {/* ISP Health Monitor (Multi-Target Latency, Jitter, Loss & WAN Events) */}
      {snapshot.ispHealth && (
        <section className="glass-panel rounded-3xl p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                <Globe className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    ISP Health Monitor
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold capitalize ${
                      snapshot.ispHealth.overallStatus === 'healthy'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : snapshot.ispHealth.overallStatus === 'degraded'
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {snapshot.ispHealth.overallStatus}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {snapshot.isp.provider} · 24/7 cron &amp; live multi-target probe · Checked{' '}
                  <span className="font-mono-tabular">{snapshot.ispHealth.checkedAt}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs">
              <span className="rounded-xl bg-slate-900/[0.04] px-2.5 py-1 text-slate-700 dark:bg-white/[0.06] dark:text-slate-200">
                Avg <strong>{snapshot.ispHealth.avgLatencyMs} ms</strong>
              </span>
              <span className="rounded-xl bg-slate-900/[0.04] px-2.5 py-1 text-slate-700 dark:bg-white/[0.06] dark:text-slate-200">
                Jitter <strong>{snapshot.ispHealth.avgJitterMs} ms</strong>
              </span>
              <span
                className={`rounded-xl px-2.5 py-1 font-semibold ${
                  snapshot.ispHealth.packetLossPercent === 0
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                }`}
              >
                Loss {snapshot.ispHealth.packetLossPercent}%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(snapshot.ispHealth.targets ?? []).map((t) => (
              <div key={t.id} className="glass-inset rounded-2xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.label}
                    </div>
                    <div className="font-mono-tabular text-[11px] text-slate-400">{t.host}</div>
                  </div>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      t.status === 'healthy'
                        ? 'bg-emerald-500'
                        : t.status === 'degraded'
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                    }`}
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200/70 border-t border-slate-200/70 pt-2 text-center font-mono-tabular dark:divide-white/10 dark:border-white/10">
                  <div>
                    <div className="text-[10px] text-slate-400">Avg</div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {t.status === 'down' ? '—' : `${t.avgMs}ms`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Jitter</div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {t.status === 'down' ? '—' : `${t.jitterMs}ms`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Loss</div>
                    <div
                      className={`text-xs font-semibold ${
                        t.lossPercent === 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {t.lossPercent}%
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Latency Trend */}
            <div className="glass-inset rounded-2xl p-3.5 lg:col-span-6">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <Activity className="h-3.5 w-3.5 text-sky-500" />
                  ISP Latency Trend
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {(snapshot.ispHealth.history ?? []).length} samples
                </span>
              </div>
              <Sparkline
                values={(snapshot.ispHealth.history ?? []).map((p) => p.avgMs)}
                color={snapshot.ispHealth.overallStatus === 'healthy' ? '#0ea5e9' : '#f59e0b'}
                height={52}
              />
            </div>

            {/* WAN Outage / Reconnect Log */}
            <div className="glass-inset rounded-2xl p-3.5 lg:col-span-6">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-indigo-500" />
                  WAN Link Event History
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {(snapshot.ispHealth.wanEvents ?? []).length} events
                </span>
              </div>
              <div className="max-h-[82px] space-y-1.5 overflow-y-auto pr-1 text-[11px]">
                {(snapshot.ispHealth.wanEvents ?? []).length === 0 ? (
                  <p className="text-slate-400">No WAN interruptions recorded.</p>
                ) : (
                  (snapshot.ispHealth.wanEvents ?? []).slice(0, 6).map((ev, idx) => (
                    <div key={`${ev.time}-${idx}`} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            ev.event === 'up'
                              ? 'bg-emerald-500'
                              : ev.event === 'down'
                              ? 'bg-rose-500'
                              : 'bg-sky-500'
                          }`}
                        />
                        <span className="truncate text-slate-700 dark:text-slate-200">{ev.detail}</span>
                      </span>
                      <span className="font-mono-tabular shrink-0 text-[10px] text-slate-400">
                        {ev.time}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Interfaces Bento Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filteredInterfaces.map((iface) => (
          <div key={iface.id} className="glass-panel glass-panel-hover rounded-3xl p-5">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  {iface.id === 'wwan' ? (
                    <Radio className="h-5 w-5" />
                  ) : iface.id === 'lan' ? (
                    <Wifi className="h-5 w-5" />
                  ) : (
                    <Network className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {iface.name}
                    </h4>
                    <span className="font-mono-tabular rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-white/10 dark:text-slate-300">
                      {iface.device}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{iface.protocol}</p>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  iface.status === 'up'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    iface.status === 'up' ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                {iface.status.toUpperCase()}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400">IPv4 Address</div>
                <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                  {iface.ipv4}
                </div>
                {iface.gateway && (
                  <div className="font-mono-tabular mt-0.5 text-[10.5px] text-slate-400">
                    GW {iface.gateway}
                  </div>
                )}
              </div>

              <div className="glass-inset rounded-2xl p-3">
                <div className="text-[10.5px] text-slate-400">Live Rate</div>
                <div className="mt-0.5 flex items-center gap-3 font-mono-tabular font-semibold">
                  <span className="flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                    <ArrowDown className="h-3 w-3" />
                    {formatMbps(iface.rxMbps)}
                  </span>
                  <span className="flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400">
                    <ArrowUp className="h-3 w-3" />
                    {formatMbps(iface.txMbps)}
                  </span>
                </div>
                <div className="font-mono-tabular mt-0.5 text-[10.5px] text-slate-400">
                  Up {formatShortUptime(iface.uptimeSeconds)}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Total Rx: <strong className="font-mono-tabular">{iface.rxTotalGb} GB</strong> · Tx:{' '}
                <strong className="font-mono-tabular">{iface.txTotalGb} GB</strong>
              </span>
              {iface.mac && <span className="font-mono-tabular text-slate-400">{iface.mac}</span>}
            </div>
          </div>
        ))}
      </div>

      {/* DHCP Leases & Active Clients Table */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Connected Clients &amp; WiFi / LAN Topology
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeCount} active / {clients.length} total devices on{' '}
              <span className="font-mono-tabular">
                {snapshot.interfaces.find((i) => i.id === 'lan')?.ipv4 || snapshot.system.routerIp}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {untrustedCount > 0 && onTrustAllDevices && (
              <button
                type="button"
                disabled={trustingAll}
                onClick={async () => {
                  setTrustingAll(true)
                  await onTrustAllDevices()
                  setTrustingAll(false)
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-300"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {trustingAll ? 'Trusting...' : `Trust All (${untrustedCount})`}
              </button>
            )}

            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'online', label: 'Online' },
                  { id: 'untrusted', label: untrustedCount > 0 ? `Untrusted (${untrustedCount})` : 'Untrusted' },
                  { id: '5G', label: 'WiFi 5G' },
                  { id: '2.4G', label: 'WiFi 2.4G' },
                  { id: 'lan', label: 'Wired LAN' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setClientFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    clientFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] uppercase tracking-wider text-slate-400 dark:border-white/10">
                <th className="pb-3 font-semibold">Device</th>
                <th className="pb-3 font-semibold">IPv4 / MAC</th>
                <th className="pb-3 font-semibold">Connection</th>
                <th className="pb-3 font-semibold">Signal / Link</th>
                <th className="pb-3 font-semibold">Uptime</th>
                <th className="pb-3 font-semibold">Lease</th>
                <th className="pb-3 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {filteredClients.map((client) => {
                const Icon = resolveClientIcon(client)
                const displayName = getClientDisplayName(client)
                const hasAlias = Boolean(client.alias && client.alias.trim() !== '' && client.alias.trim() !== client.hostname)
                const isWifi = client.connectionType === 'wifi'
                return (
                  <tr
                    key={`${client.ip}-${client.mac}`}
                    className="group transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03]"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.04] text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                          <Icon className="h-4 w-4" />
                          <span
                            className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                              client.active ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="max-w-[175px] truncate font-semibold text-slate-800 dark:text-slate-100">
                              {displayName}
                            </span>
                            {client.trusted === false && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                <ShieldAlert className="h-2.5 w-2.5" />
                                New
                              </span>
                            )}
                          </div>
                          {(hasAlias || client.notes) && (
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-400">
                              {hasAlias && (
                                <span className="font-mono-tabular max-w-[140px] truncate">
                                  {client.hostname}
                                </span>
                              )}
                              {hasAlias && client.notes && <span>·</span>}
                              {client.notes && (
                                <span className="max-w-[140px] truncate text-slate-500 dark:text-slate-400">
                                  {client.notes}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="font-mono-tabular py-3 pr-4">
                      <div className="font-medium text-sky-700 dark:text-sky-300">{client.ip}</div>
                      <div className="text-[10.5px] text-slate-400">{client.mac}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {isWifi ? (
                        <div className="flex flex-col">
                          <span className="inline-flex w-fit items-center gap-1 rounded-lg bg-sky-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 dark:text-sky-300">
                            <Wifi className="h-3 w-3" />
                            WiFi {client.band || ''}
                          </span>
                          {client.ssid && (
                            <span className="mt-0.5 text-[10.5px] text-slate-400">{client.ssid}</span>
                          )}
                        </div>
                      ) : client.connectionType === 'lan' ? (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300">
                          <Cable className="h-3 w-3" />
                          LAN{client.port ? ` Port ${client.port}` : ''}
                        </span>
                      ) : (
                        <span className="font-mono-tabular text-slate-500">{client.interface}</span>
                      )}
                    </td>
                    <td className="font-mono-tabular py-3 pr-4">
                      {isWifi && client.rssi !== undefined ? (
                        <div>
                          <span className={`font-semibold ${rssiTone(client.rssi)}`}>
                            {client.rssi} dBm
                          </span>
                          {client.linkSpeedMbps ? (
                            <div className="text-[10.5px] text-slate-400">
                              {client.linkSpeedMbps} Mbps
                            </div>
                          ) : null}
                        </div>
                      ) : client.linkSpeedMbps ? (
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {client.linkSpeedMbps} Mbps
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="font-mono-tabular py-3 pr-4">
                      {client.active && client.uptimeSeconds !== undefined && client.uptimeSeconds > 0 ? (
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {formatShortUptime(client.uptimeSeconds)}
                        </span>
                      ) : !client.active && client.inactiveSeconds !== undefined && client.inactiveSeconds > 0 ? (
                        <span className="text-[11px] text-slate-400">
                          Idle {formatShortUptime(client.inactiveSeconds)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-medium ${
                          client.leaseExpires === 'Static Lease'
                            ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                            : 'bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                        }`}
                      >
                        {client.leaseExpires}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onSaveDeviceMeta && (
                          <button
                            type="button"
                            onClick={() => openEditModal(client)}
                            title="Rename device / choose icon"
                            aria-label={`Edit alias and icon for ${displayName}`}
                            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-900/5 hover:text-sky-600 dark:hover:bg-white/10 dark:hover:text-sky-400"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {client.trusted === false && onTrustDevice ? (
                          <button
                            type="button"
                            onClick={() => void onTrustDevice(client)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Trust
                          </button>
                        ) : client.trusted === true && onUntrustDevice ? (
                          <button
                            type="button"
                            onClick={() => void onUntrustDevice(client.mac)}
                            title="Trusted device (click to mark untrusted)"
                            className="rounded-lg p-1 text-emerald-600 hover:bg-slate-900/5 dark:text-emerald-400 dark:hover:bg-white/10"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            client.active
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-200/70 text-slate-500 dark:bg-white/10 dark:text-slate-400'
                          }`}
                        >
                          {client.active ? 'Online' : 'Idle'}
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Device Alias & Category Icon Modal */}
      {editingClient && (() => {
        const PreviewIcon = resolveClientIcon({
          hostname: editingClient.hostname,
          alias: aliasInput || undefined,
          icon: iconInput || undefined,
        })
        const hasExistingMeta = Boolean(
          editingClient.alias || editingClient.icon || editingClient.notes
        )
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
              onClick={() => setEditingClient(null)}
            />
            <form
              onSubmit={(e) => void handleSubmitMeta(e)}
              className="glass-panel-strong relative z-10 w-full max-w-md rounded-3xl bg-white/[0.97] p-5 shadow-2xl dark:bg-slate-900/[0.97] sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 ring-1 ring-sky-500/20 dark:text-sky-400">
                    <PreviewIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      Rename &amp; Tag Device
                    </h4>
                    <p className="font-mono-tabular truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {editingClient.ip} · {editingClient.mac}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  aria-label="Close modal"
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {/* Friendly Alias Input */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Friendly Alias
                    </label>
                    {aliasInput && (
                      <button
                        type="button"
                        onClick={() => setAliasInput('')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset to DHCP ({editingClient.hostname})
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={48}
                    autoFocus
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    placeholder={`e.g. Living Room TV (DHCP: ${editingClient.hostname})`}
                    className="w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/15 dark:border-white/12 dark:bg-white/[0.06] dark:text-white"
                  />
                </div>

                {/* Category Icon Grid */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Device Category Icon
                    </label>
                    <span className="text-[10.5px] text-slate-400">
                      {iconInput ? DEVICE_ICON_OPTIONS.find((o) => o.id === iconInput)?.label : 'Auto-detected'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">
                    <button
                      type="button"
                      onClick={() => setIconInput('')}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[10px] font-medium transition-colors ${
                        iconInput === ''
                          ? 'border-sky-400 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          : 'border-slate-200/80 bg-white/60 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
                      }`}
                    >
                      <Sparkles className="h-4 w-4" />
                      <span className="truncate">Auto</span>
                    </button>
                    {DEVICE_ICON_OPTIONS.map((opt) => {
                      const OptIcon = opt.icon
                      const active = iconInput === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setIconInput(opt.id)}
                          className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[10px] font-medium transition-colors ${
                            active
                              ? 'border-sky-400 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                              : 'border-slate-200/80 bg-white/60 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300'
                          }`}
                        >
                          <OptIcon className="h-4 w-4" />
                          <span className="w-full truncate text-center">{opt.label.split(' /')[0]}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Optional Notes */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Short Note <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={notesInput}
                    onChange={(e) => setNotesInput(e.target.value)}
                    placeholder="e.g. Living Room, Work Laptop, Kids iPad"
                    className="w-full rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/15 dark:border-white/12 dark:bg-white/[0.06] dark:text-white"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-4 dark:border-white/10">
                {hasExistingMeta ? (
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={() => void handleClearMeta()}
                    className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-400"
                  >
                    Clear All
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingClient(null)}
                    className="rounded-xl px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingMeta}
                    className="rounded-xl bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-500 disabled:opacity-60"
                  >
                    {savingMeta ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )
      })()}
    </div>
  )
}
