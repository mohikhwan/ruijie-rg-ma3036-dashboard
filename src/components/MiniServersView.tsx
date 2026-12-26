import React, { useState } from 'react'
import {
  Activity,
  Check,
  Copy,
  Cpu,
  Edit3,
  ExternalLink,
  GripVertical,
  HardDrive,
  Layers,
  LayoutGrid,
  List,
  MemoryStick,
  Plus,
  Radio,
  Server,
  Terminal,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react'
import type { ArmMiniServer, DhcpClient, ServerProbeMode, ServerServiceLink } from '../types/dashboard'
import { formatMb, formatUptime } from '../utils/format'
import { ServerCard } from './ServerCard'
import { useSortableGrid } from '../hooks/useSortableGrid'

interface MiniServersViewProps {
  servers: ArmMiniServer[]
  clients?: DhcpClient[]
  selectedServer: ArmMiniServer | null
  initialEditServer?: ArmMiniServer | null
  openAddOnMount?: boolean
  onClearOpenAdd?: () => void
  onClearInitialEdit?: () => void
  onSelectServer: (server: ArmMiniServer | null) => void
  onSaveServer: (server: ArmMiniServer) => Promise<void>
  onDeleteServer: (id: string) => Promise<void>
  onReorderServers: (orderedIds: string[]) => void
  onPingServer: (server: ArmMiniServer) => Promise<{ reachable: boolean; latencyMs: number; message: string }>
  searchQuery: string
}

interface ServerFormState {
  id?: string
  name: string
  hostname: string
  ip: string
  model: string
  os: string
  role: string
  probeMode: ServerProbeMode
  agentPort: number
  sshUser: string
  sshPort: number
  servicesRaw: string
  tagsRaw: string
  notes: string
}

const EMPTY_FORM: ServerFormState = {
  name: '',
  hostname: '',
  ip: '',
  model: '',
  os: '',
  role: '',
  probeMode: 'agent',
  agentPort: 9109,
  sshUser: 'root',
  sshPort: 22,
  servicesRaw: '',
  tagsRaw: '',
  notes: '',
}

function parseServices(raw: string): ServerServiceLink[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((entry) => {
      const [namePart, portPart] = entry.split(':')
      const port = Number(portPart?.trim()) || 80
      return { name: namePart.trim(), port, protocol: port === 443 ? 'https' : 'http' }
    })
}

export const MiniServersView: React.FC<MiniServersViewProps> = ({
  servers,
  clients = [],
  selectedServer,
  initialEditServer,
  openAddOnMount,
  onClearOpenAdd,
  onClearInitialEdit,
  onSelectServer,
  onSaveServer,
  onDeleteServer,
  onReorderServers,
  onPingServer,
  searchQuery,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid')
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'degraded' | 'offline'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [agentModalOpen, setAgentModalOpen] = useState(false)
  const [form, setForm] = useState<ServerFormState>(EMPTY_FORM)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [pingOutput, setPingOutput] = useState<Record<string, string>>({})
  const [pingingId, setPingingId] = useState<string | null>(null)

  const onlineList = servers.filter((s) => s.status !== 'offline')
  const totalRamUsed = servers.reduce((a, s) => a + s.memUsedMb, 0)
  const totalRamPool = servers.reduce((a, s) => a + s.memTotalMb, 0)
  const totalContainers = servers.reduce((a, s) => a + s.containersRunning, 0)
  const maxTempNode = [...servers].sort((a, b) => b.tempC - a.tempC)[0]

  const filtered = servers.filter((s) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const services = Array.isArray(s.services) ? s.services : []
    return (
      s.name.toLowerCase().includes(q) ||
      s.hostname.toLowerCase().includes(q) ||
      s.ip.includes(q) ||
      s.model.toLowerCase().includes(q) ||
      s.role.toLowerCase().includes(q) ||
      (Array.isArray(s.tags) ? s.tags : []).some((t) => t.toLowerCase().includes(q)) ||
      services.some((svc) => svc.name.toLowerCase().includes(q) || String(svc.port).includes(q))
    )
  })

  const serverSort = useSortableGrid({
    items: filtered,
    enabled: filtered.length > 1,
    onCommitOrder: onReorderServers,
  })

  const openAddModal = () => {
    setForm(EMPTY_FORM)
    setFormOpen(true)
  }

  const openEditModal = (srv: ArmMiniServer) => {
    setForm({
      id: srv.id,
      name: srv.name,
      hostname: srv.hostname,
      ip: srv.ip,
      model: srv.model,
      os: srv.os,
      role: srv.role,
      probeMode: srv.probeMode,
      agentPort: srv.agentPort,
      sshUser: srv.sshUser,
      sshPort: srv.sshPort,
      servicesRaw: (Array.isArray(srv.services) ? srv.services : [])
        .map((svc) => `${svc.name}:${svc.port}`)
        .join(', '),
      tagsRaw: (Array.isArray(srv.tags) ? srv.tags : []).join(', '),
      notes: srv.notes ?? '',
    })
    setFormOpen(true)
  }

  React.useEffect(() => {
    if (initialEditServer) {
      openEditModal(initialEditServer)
      onClearInitialEdit?.()
    }
  }, [initialEditServer, onClearInitialEdit])

  React.useEffect(() => {
    if (openAddOnMount) {
      openAddModal()
      onClearOpenAdd?.()
    }
  }, [openAddOnMount, onClearOpenAdd])

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.ip.trim()) return

    const existing = form.id ? servers.find((s) => s.id === form.id) : undefined
    const nextServer: ArmMiniServer = {
      id: existing?.id ?? `arm-${Date.now()}`,
      name: form.name.trim(),
      hostname: form.hostname.trim() || form.name.toLowerCase().replace(/\s+/g, '-'),
      ip: form.ip.trim(),
      model: form.model.trim() || 'Amlogic S905X',
      arch: existing?.arch ?? 'aarch64 · 4C ARM64',
      os: form.os.trim() || 'Armbian Linux',
      kernel: existing?.kernel ?? '6.6-ophub',
      role: form.role.trim() || 'Mini Server',
      status: existing?.status ?? 'online',
      probeMode: form.probeMode,
      agentPort: Number(form.agentPort) || 9109,
      sshUser: form.sshUser.trim() || 'root',
      sshPort: Number(form.sshPort) || 22,
      latencyMs: existing?.latencyMs ?? 1.5,
      uptimeSeconds: existing?.uptimeSeconds ?? 3600,
      cpuPercent: existing?.cpuPercent ?? 12,
      cpuCores: existing?.cpuCores ?? 4,
      memUsedMb: existing?.memUsedMb ?? 520,
      memTotalMb: existing?.memTotalMb ?? 1940,
      diskUsedGb: existing?.diskUsedGb ?? 6.2,
      diskTotalGb: existing?.diskTotalGb ?? 29.1,
      tempC: existing?.tempC ?? 48,
      load1m: existing?.load1m ?? 0.35,
      containersRunning: existing?.containersRunning ?? 2,
      containersTotal: existing?.containersTotal ?? 2,
      services: parseServices(form.servicesRaw),
      tags: form.tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      lastSeen: new Date().toISOString(),
      notes: form.notes.trim(),
    }

    await onSaveServer(nextServer)
    setFormOpen(false)
    if (selectedServer?.id === nextServer.id) {
      onSelectServer(nextServer)
    }
  }

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1600)
  }

  const handlePing = async (srv: ArmMiniServer) => {
    setPingingId(srv.id)
    const res = await onPingServer(srv)
    setPingOutput((prev) => ({ ...prev, [srv.id]: res.message }))
    setPingingId(null)
  }

  const agentOrigin =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : 'http://192.168.1.1:8088'
  const agentHostPort = agentOrigin.replace(/^https?:\/\//, '')
  const agentCommand = `curl -fsSL ${agentOrigin}/dashboard/agent/install-agent.sh | sh -s -- ${agentHostPort}`
  const agentLinuxCommand = `curl -fsSL ${agentOrigin}/dashboard/agent/install-agent.sh | sudo sh -s -- ${agentHostPort}`
  const agentVerifyCommand = `curl http://127.0.0.1:9109/metrics`

  return (
    <div className="space-y-5">
      {/* CLUSTER SUMMARY BAR */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Server className="h-4 w-4 text-sky-500" />
            Active Nodes
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
              {onlineList.length}
              <span className="text-base font-normal text-slate-400">/{servers.length}</span>
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Online
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <MemoryStick className="h-4 w-4 text-indigo-500" />
            Cluster Memory Pool
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
              {formatMb(totalRamUsed)}
            </span>
            <span className="font-mono-tabular text-xs text-slate-400">
              / {formatMb(totalRamPool)}
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Layers className="h-4 w-4 text-violet-500" />
            Running Containers
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
              {totalContainers}
            </span>
            <span className="text-xs text-slate-400">Docker / systemd</span>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Thermometer className="h-4 w-4 text-amber-500" />
            Peak Thermal
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-white">
              {maxTempNode ? `${maxTempNode.tempC}°C` : '--'}
            </span>
            <span className="truncate text-xs text-slate-400">
              {maxTempNode?.name ?? ''}
            </span>
          </div>
        </div>
      </div>

      {/* TOOLBAR */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'online', 'degraded', 'offline'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition-all ${
                statusFilter === status
                  ? 'bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-950'
                  : 'text-slate-500 hover:bg-slate-900/[0.05] hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAgentModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/75 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <Terminal className="h-3.5 w-3.5" />
            Agent Setup
          </button>

          <div className="flex rounded-xl bg-slate-900/[0.05] p-0.5 dark:bg-white/[0.06]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-1.5 ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-500'
              }`}
              aria-label="Grid view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`rounded-lg p-1.5 ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-500'
              }`}
              aria-label="Table view"
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-sky-500/25 transition-all hover:bg-sky-500 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Server
          </button>
        </div>
      </div>

      {/* GRID VIEW */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {serverSort.orderedItems.map((srv, idx) => (
            <ServerCard
              key={srv.id}
              server={srv}
              cardRef={serverSort.registerRef(srv.id)}
              onSelect={onSelectServer}
              onEdit={openEditModal}
              draggable={filtered.length > 1}
              isDragging={serverSort.draggedId === srv.id}
              onDragStart={serverSort.handleDragStart}
              onDragOver={(_, id) => serverSort.handleDragOver(id)}
              onDrop={() => serverSort.handleDrop()}
              onDragEnd={serverSort.handleDragEnd}
              canMoveUp={idx > 0}
              canMoveDown={idx < serverSort.orderedItems.length - 1}
              onMoveUp={filtered.length > 1 ? () => serverSort.moveItem(srv.id, -1) : undefined}
              onMoveDown={filtered.length > 1 ? () => serverSort.moveItem(srv.id, 1) : undefined}
            />
          ))}
          {serverSort.orderedItems.length > 0 && serverSort.orderedItems.length % 2 === 1 && (
            <button
              type="button"
              onClick={openAddModal}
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
      ) : (
        /* COMPACT TABLE VIEW */
        <section className="glass-panel overflow-x-auto rounded-3xl p-5">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] uppercase tracking-wider text-slate-400 dark:border-white/10">
                <th className="pb-3 font-semibold">Server</th>
                <th className="pb-3 font-semibold">IP / Mode</th>
                <th className="pb-3 font-semibold">CPU</th>
                <th className="pb-3 font-semibold">Memory</th>
                <th className="pb-3 font-semibold">Disk</th>
                <th className="pb-3 font-semibold">Temp</th>
                <th className="pb-3 font-semibold">Ping</th>
                <th className="pb-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {serverSort.orderedItems.map((srv) => (
                <tr
                  key={srv.id}
                  ref={serverSort.registerRef(srv.id)}
                  draggable={filtered.length > 1}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', srv.id)
                    serverSort.handleDragStart(srv.id)
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    serverSort.handleDragOver(srv.id)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    serverSort.handleDrop()
                  }}
                  onDragEnd={serverSort.handleDragEnd}
                  onClick={() => onSelectServer(srv)}
                  className={`cursor-pointer select-none transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] ${
                    serverSort.draggedId === srv.id ? 'bg-sky-50/70 opacity-45 dark:bg-sky-500/15' : ''
                  }`}
                >
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      {filtered.length > 1 && (
                        <span
                          title="Drag to reorder"
                          onClick={(e) => e.stopPropagation()}
                          className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-slate-600"
                        >
                          <GripVertical className="h-3.5 w-3.5" />
                        </span>
                      )}
                      <span
                        className={`h-2 w-2 rounded-full ${
                          srv.status === 'online'
                            ? 'bg-emerald-500'
                            : srv.status === 'degraded'
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{srv.name}</div>
                        <div className="text-[11px] text-slate-400">{srv.model}</div>
                      </div>
                    </div>
                  </td>
                  <td className="font-mono-tabular py-3 pr-4">
                    <div className="font-medium text-sky-700 dark:text-sky-300">{srv.ip}</div>
                    <div className="text-[10px] uppercase text-slate-400">{srv.probeMode}</div>
                  </td>
                  <td className="font-mono-tabular py-3 pr-4 font-semibold">{srv.cpuPercent}%</td>
                  <td className="font-mono-tabular py-3 pr-4">
                    {formatMb(srv.memUsedMb)} / {formatMb(srv.memTotalMb)}
                  </td>
                  <td className="font-mono-tabular py-3 pr-4">
                    {srv.diskUsedGb} / {srv.diskTotalGb} GB
                  </td>
                  <td className="font-mono-tabular py-3 pr-4 font-semibold">{srv.tempC}°C</td>
                  <td className="font-mono-tabular py-3 pr-4">{srv.latencyMs} ms</td>
                  <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => openEditModal(srv)}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-sky-600 hover:bg-sky-500/10 dark:text-sky-400"
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* MINI SERVER TELEMETRY INTEGRATION GUIDE CARD */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                How to Integrate a Mini Server
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Install the zero-dependency telemetry agent on port <code className="font-mono-tabular">9109</code> to stream live CPU, RAM, Disk, Temp &amp; Docker metrics
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Register Node
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {/* Linux / Armbian / Debian / Ubuntu */}
          <div className="glass-inset rounded-2xl p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                1. Armbian / Debian / Ubuntu <span className="font-normal text-slate-400">(systemd + python3)</span>
              </span>
              <button
                type="button"
                onClick={() => handleCopy('guide-linux', agentLinuxCommand)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-sky-600 hover:bg-sky-500/10 dark:text-sky-400"
              >
                {copiedId === 'guide-linux' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl bg-slate-900 px-3 py-2.5 font-mono-tabular text-[11px] text-sky-300">
              <code>{agentLinuxCommand}</code>
            </div>
          </div>

          {/* OpenWrt STB */}
          <div className="glass-inset rounded-2xl p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                2. OpenWrt STB / Node <span className="font-normal text-slate-400">(procd + python3 / ucode)</span>
              </span>
              <button
                type="button"
                onClick={() => handleCopy('guide-openwrt', agentCommand)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-sky-600 hover:bg-sky-500/10 dark:text-sky-400"
              >
                {copiedId === 'guide-openwrt' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl bg-slate-900 px-3 py-2.5 font-mono-tabular text-[11px] text-sky-300">
              <code>{agentCommand}</code>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-white/45 px-3.5 py-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
          <span className="text-slate-600 dark:text-slate-300">
            <strong className="text-slate-800 dark:text-slate-100">3. Verify &amp; Add:</strong> Test locally with{' '}
            <code className="rounded bg-slate-900/[0.06] px-1.5 py-0.5 font-mono-tabular text-[11px] text-sky-700 dark:bg-white/10 dark:text-sky-300">
              {agentVerifyCommand}
            </code>{' '}
            then click <strong>Add Server</strong> and pick the node from LAN Clients (Probe Mode: <code className="font-mono-tabular">Agent :9109</code>).
          </span>
          <button
            type="button"
            onClick={() => handleCopy('guide-verify', agentVerifyCommand)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-900/5 hover:text-sky-600 dark:text-slate-400 dark:hover:bg-white/10"
          >
            {copiedId === 'guide-verify' ? (
              <Check className="h-3 w-3 text-emerald-500" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            Copy Verify
          </button>
        </div>
      </section>

      {/* SLIDE-OVER INSPECTOR DRAWER */}
      {selectedServer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-slate-950/30 backdrop-blur-xs"
            onClick={() => onSelectServer(null)}
          />
          <div className="glass-panel-strong relative z-10 flex h-full w-full max-w-md flex-col justify-between overflow-y-auto p-6 shadow-2xl">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        selectedServer.status === 'online'
                          ? 'bg-emerald-500'
                          : selectedServer.status === 'degraded'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {selectedServer.name}
                    </h3>
                  </div>
                  <p className="font-mono-tabular mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {selectedServer.hostname} · {selectedServer.ip}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectServer(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Action Row */}
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handlePing(selectedServer)}
                  disabled={pingingId === selectedServer.id}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
                >
                  <Radio className="h-3.5 w-3.5" />
                  {pingingId === selectedServer.id ? 'Pinging...' : 'Ping Test'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `ssh-${selectedServer.id}`,
                      `ssh ${selectedServer.sshUser}@${selectedServer.ip}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-sky-400/50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                >
                  {copiedId === `ssh-${selectedServer.id}` ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy SSH
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(selectedServer)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>

              {pingOutput[selectedServer.id] && (
                <div className="mt-3 rounded-xl bg-sky-500/10 px-3 py-2 font-mono-tabular text-xs text-sky-700 dark:text-sky-300">
                  {pingOutput[selectedServer.id]}
                </div>
              )}

              {/* Specs Grid */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">Hardware</div>
                  <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                    {selectedServer.model}
                  </div>
                  <div className="text-[10.5px] text-slate-400">{selectedServer.arch}</div>
                </div>
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">OS &amp; Kernel</div>
                  <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                    {selectedServer.os}
                  </div>
                  <div className="font-mono-tabular text-[10.5px] text-slate-400">
                    {selectedServer.kernel}
                  </div>
                </div>
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">Uptime</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatUptime(selectedServer.uptimeSeconds)}
                  </div>
                </div>
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">Collector Mode</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold uppercase text-slate-800 dark:text-slate-100">
                    {selectedServer.probeMode}{' '}
                    {selectedServer.probeMode === 'agent'
                      ? `(:${selectedServer.agentPort})`
                      : selectedServer.probeMode === 'ssh'
                      ? `(${selectedServer.sshUser}@:${selectedServer.sshPort})`
                      : '(ICMP)'}
                  </div>
                </div>
              </div>

              {/* Live Resource Metrics */}
              <div className="mt-5 space-y-3">
                <div className="glass-inset rounded-2xl p-3.5">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <Cpu className="h-3.5 w-3.5 text-sky-500" /> CPU &amp; Load
                    </span>
                    <span className="font-mono-tabular font-semibold">
                      {selectedServer.cpuPercent}% · load {selectedServer.load1m.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-sky-500"
                      style={{ width: `${selectedServer.cpuPercent}%` }}
                    />
                  </div>
                </div>

                <div className="glass-inset rounded-2xl p-3.5">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <MemoryStick className="h-3.5 w-3.5 text-indigo-500" /> Memory
                    </span>
                    <span className="font-mono-tabular font-semibold">
                      {formatMb(selectedServer.memUsedMb)} / {formatMb(selectedServer.memTotalMb)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{
                        width: `${Math.round(
                          (selectedServer.memUsedMb / Math.max(selectedServer.memTotalMb, 1)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="glass-inset rounded-2xl p-3.5">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 text-slate-500">
                      <HardDrive className="h-3.5 w-3.5 text-emerald-500" /> Root Storage
                    </span>
                    <span className="font-mono-tabular font-semibold">
                      {selectedServer.diskUsedGb} / {selectedServer.diskTotalGb} GB
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.round(
                          (selectedServer.diskUsedGb / Math.max(selectedServer.diskTotalGb, 1)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Web Services */}
              <div className="mt-5">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Hosted Services
                </div>
                <div className="space-y-2">
                  {(Array.isArray(selectedServer.services) ? selectedServer.services : []).map((svc) => (
                    <a
                      key={svc.name}
                      href={`${svc.protocol ?? 'http'}://${selectedServer.ip}:${svc.port}${svc.path ?? ''}`}
                      target="_blank"
                      rel="noreferrer"
                      className="glass-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-sky-400/50 hover:text-sky-600 dark:text-slate-200"
                    >
                      <span className="flex items-center gap-2">
                        <Activity className="h-3.5 w-3.5 text-sky-500" />
                        {svc.name}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-slate-400">
                        :{svc.port}
                        <ExternalLink className="h-3 w-3" />
                      </span>
                    </a>
                  ))}
                </div>
              </div>

              {selectedServer.notes && (
                <div className="mt-5 rounded-2xl glass-inset p-3.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Notes
                  </div>
                  {selectedServer.notes}
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-slate-200/70 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={async () => {
                  await onDeleteServer(selectedServer.id)
                  onSelectServer(null)
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-500/15 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove Mini Server
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT SERVER MODAL */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={() => setFormOpen(false)}
          />
          <form
            onSubmit={handleSubmitForm}
            className="glass-panel-strong relative z-10 w-full max-w-lg rounded-3xl p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {form.id ? 'Edit Mini Server' : 'Add Mini Server'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-900/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!form.id && clients.length > 0 && (
              <div className="mb-4 rounded-2xl border border-sky-500/20 bg-sky-500/[0.06] p-3">
                <label className="block text-xs">
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    Pick from Detected LAN Clients (auto-fill IP)
                  </span>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const picked = clients.find((c) => c.ip === e.target.value)
                      if (!picked) return
                      const suffix = picked.ip.split('.').pop() || ''
                      setForm((prev) => ({
                        ...prev,
                        ip: picked.ip,
                        hostname: picked.hostname !== picked.ip ? picked.hostname : prev.hostname,
                        name: prev.name.trim() || `STB-${suffix}`,
                      }))
                    }}
                    className="font-mono-tabular mt-1.5 w-full rounded-xl border border-sky-500/25 bg-white/90 px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-400 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">-- Select a LAN device --</option>
                    {clients.map((c) => (
                      <option key={`${c.ip}-${c.mac}`} value={c.ip}>
                        {c.hostname} ({c.ip}){c.band ? ` · WiFi ${c.band}` : c.port ? ` · LAN P${c.port}` : ''}
                        {c.active ? ' · Online' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">Display Name</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Mini Server 01"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">IPv4 Address</span>
                <input
                  required
                  value={form.ip}
                  onChange={(e) => setForm({ ...form, ip: e.target.value })}
                  placeholder="192.168.1.101"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">Hardware Model</span>
                <input
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="e.g. Mini PC / Raspberry Pi / ARM64 SBC"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">OS / Distro</span>
                <input
                  value={form.os}
                  onChange={(e) => setForm({ ...form, os: e.target.value })}
                  placeholder="e.g. Debian 12 / Ubuntu / Armbian"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs sm:col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-300">Role / Description</span>
                <input
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  placeholder="Docker, CasaOS, Reverse Proxy..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">Telemetry Probe</span>
                <select
                  value={form.probeMode}
                  onChange={(e) => setForm({ ...form, probeMode: e.target.value as ServerProbeMode })}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900"
                >
                  <option value="agent">HTTP Agent (:9109 — fastest)</option>
                  <option value="ssh">SSH Key Telemetry</option>
                  <option value="ping">ICMP Ping Only</option>
                </select>
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {form.probeMode === 'agent' ? 'Agent Port' : 'SSH User'}
                </span>
                {form.probeMode === 'agent' ? (
                  <input
                    type="number"
                    value={form.agentPort}
                    onChange={(e) => setForm({ ...form, agentPort: Number(e.target.value) })}
                    className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                ) : (
                  <input
                    value={form.sshUser}
                    onChange={(e) => setForm({ ...form, sshUser: e.target.value })}
                    className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                  />
                )}
              </label>

              <label className="block text-xs sm:col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Web Services (Name:Port, comma separated)
                </span>
                <input
                  value={form.servicesRaw}
                  onChange={(e) => setForm({ ...form, servicesRaw: e.target.value })}
                  placeholder="CasaOS:80, Portainer:9000, Jellyfin:8096"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs sm:col-span-2">
                <span className="font-medium text-slate-600 dark:text-slate-300">Notes</span>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional hardware notes, fan/storage details..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-900/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
              >
                Save Mini Server
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AGENT INSTALL GUIDE MODAL */}
      {agentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={() => setAgentModalOpen(false)}
          />
          <div className="glass-panel-strong relative z-10 w-full max-w-xl rounded-3xl p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Install Node Metrics Agent (Zero Dependencies)
              </h3>
              <button
                type="button"
                onClick={() => setAgentModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-900/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Run this 1-line command on any Armbian / Amlogic mini server to expose real-time CPU,
              RAM, SoC temperature, disk, uptime, and Docker container metrics on port{' '}
              <code className="font-mono-tabular font-semibold">9109</code> for your OpenWrt router
              to poll instantly.
            </p>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-slate-900 px-4 py-3 font-mono-tabular text-xs text-sky-300">
              <code className="overflow-x-auto">{agentCommand}</code>
              <button
                type="button"
                onClick={() => handleCopy('agent-cmd', agentCommand)}
                className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
              >
                {copiedId === 'agent-cmd' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
              Prefer not to install an agent? Set a node&apos;s Telemetry Probe to{' '}
              <strong>SSH Key</strong> (copy OpenWrt&apos;s dropbear public key) or{' '}
              <strong>ICMP Ping Only</strong>.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
