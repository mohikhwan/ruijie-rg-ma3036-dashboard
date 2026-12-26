import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  GitFork,
  Globe,
  Laptop,
  Maximize2,
  Minimize2,
  Network,
  RotateCw,
  Router,
  Server,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Unplug,
  Users,
  Wifi,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type {
  ArmMiniServer,
  DashboardSnapshot,
  DhcpClient,
  IpCamera,
  NavSection,
} from '../types/dashboard'
import {
  buildTopologyGraph,
  type PositionedTopologyNode,
  type TopologyEdgeTone,
  type TopologyFilter,
  type TopologyOrientation,
} from '../utils/topologyLayout'
import {
  formatMb,
  formatMbps,
  formatShortUptime,
  maskIp,
} from '../utils/format'

interface TopologyViewProps {
  snapshot: DashboardSnapshot
  hidePublicIp: boolean
  routerUrl: string
  searchQuery: string
  onSelectSection: (section: NavSection) => void
  onInspectServer: (server: ArmMiniServer) => void
  onInspectCamera: (camera: IpCamera) => void
  onTrustDevice?: (client: DhcpClient) => Promise<void>
  onUntrustDevice?: (mac: string) => Promise<void>
}

const MIN_ZOOM = 0.35
const MAX_ZOOM = 1.85

function edgeStroke(tone: TopologyEdgeTone): {
  color: string
  dash?: string
  width: number
} {
  switch (tone) {
    case 'gigabit':
      return { color: '#0ea5e9', width: 2.2 }
    case 'fast':
      return { color: '#f59e0b', width: 2.1 }
    case 'wifi':
      return { color: '#6366f1', dash: '6 4', width: 1.9 }
    case 'offline':
    default:
      return { color: '#94a3b8', dash: '4 4', width: 1.6 }
  }
}

function statusDotClass(status: PositionedTopologyNode['status']): string {
  switch (status) {
    case 'online':
      return 'bg-emerald-500'
    case 'degraded':
      return 'bg-amber-500'
    case 'offline':
      return 'bg-rose-500'
    case 'idle':
    default:
      return 'bg-slate-400'
  }
}

function nodeAccent(node: PositionedTopologyNode): {
  iconBg: string
  border: string
} {
  if (node.untrusted) {
    return {
      iconBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      border: 'border-amber-400/70 dark:border-amber-400/50',
    }
  }
  switch (node.kind) {
    case 'internet':
      return {
        iconBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
        border:
          node.status === 'offline'
            ? 'border-rose-400/60 dark:border-rose-500/50'
            : 'border-sky-400/45 dark:border-sky-400/35',
      }
    case 'gateway':
      return {
        iconBg: 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-500/25',
        border: 'border-indigo-400/55 dark:border-indigo-400/45',
      }
    case 'switch':
      return {
        iconBg: 'bg-teal-500/15 text-teal-600 dark:text-teal-400',
        border: 'border-teal-400/45 dark:border-teal-400/35',
      }
    case 'wifi-band':
      return {
        iconBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
        border: 'border-indigo-400/40 dark:border-indigo-400/35',
      }
    case 'server':
      return {
        iconBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
        border:
          node.status === 'offline'
            ? 'border-rose-400/55 dark:border-rose-500/45'
            : 'border-violet-400/40 dark:border-violet-400/30',
      }
    case 'camera':
      return {
        iconBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
        border:
          node.status === 'offline'
            ? 'border-rose-400/55 dark:border-rose-500/45'
            : 'border-emerald-400/40 dark:border-emerald-400/30',
      }
    case 'client-cluster':
      return {
        iconBg: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400',
        border: 'border-cyan-400/40 dark:border-cyan-400/30',
      }
    case 'unplugged':
      return {
        iconBg: 'bg-slate-200/70 text-slate-400 dark:bg-white/[0.06] dark:text-slate-500',
        border: 'border-dashed border-slate-300/80 dark:border-white/15',
      }
    case 'client':
    default:
      return {
        iconBg: 'bg-slate-900/[0.05] text-slate-600 dark:bg-white/[0.08] dark:text-slate-300',
        border: 'border-slate-200/80 dark:border-white/12',
      }
  }
}

function renderNodeIcon(kind: PositionedTopologyNode['kind']): React.ReactNode {
  const cls = 'h-4 w-4'
  switch (kind) {
    case 'internet':
      return <Globe className={cls} />
    case 'gateway':
      return <Router className={cls} />
    case 'switch':
      return <Network className={cls} />
    case 'wifi-band':
      return <Wifi className={cls} />
    case 'server':
      return <Server className={cls} />
    case 'camera':
      return <Camera className={cls} />
    case 'client-cluster':
      return <Users className={cls} />
    case 'unplugged':
      return <Unplug className={cls} />
    case 'client':
    default:
      return <Laptop className={cls} />
  }
}

export const TopologyView: React.FC<TopologyViewProps> = ({
  snapshot,
  hidePublicIp,
  routerUrl,
  searchQuery,
  onSelectSection,
  onInspectServer,
  onInspectCamera,
  onTrustDevice,
  onUntrustDevice,
}) => {
  const [orientation, setOrientation] = useState<TopologyOrientation>('LR')
  const [filter, setFilter] = useState<TopologyFilter>('all')
  const [expandedClusters, setExpandedClusters] = useState<Set<string>>(() => new Set())
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const [transform, setTransform] = useState({ x: 24, y: 24, scale: 0.92 })
  const [isPanning, setIsPanning] = useState(false)
  const dragRef = useRef<{
    startX: number
    startY: number
    origX: number
    origY: number
    moved: boolean
  } | null>(null)
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null)

  const graph = useMemo(
    () =>
      buildTopologyGraph(snapshot, {
        orientation,
        filter,
        expandedClusters,
        searchQuery,
      }),
    [snapshot, orientation, filter, expandedClusters, searchQuery]
  )

  const clusterIds = useMemo(
    () => graph.nodes.filter((n) => n.kind === 'client-cluster').map((n) => n.id),
    [graph.nodes]
  )
  const allClustersExpanded =
    clusterIds.length > 0 && clusterIds.every((id) => expandedClusters.has(id))

  const selectedNode = useMemo(
    () => (selectedNodeId ? graph.nodes.find((n) => n.id === selectedNodeId) ?? null : null),
    [graph.nodes, selectedNodeId]
  )

  const fitToView = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const padX = 28
    const padY = 28
    const availW = Math.max(200, rect.width - padX * 2)
    const availH = Math.max(200, rect.height - padY * 2)
    const scaleX = availW / Math.max(graph.width, 1)
    const scaleY = availH / Math.max(graph.height, 1)
    const nextScale = Math.max(MIN_ZOOM, Math.min(1.08, Math.min(scaleX, scaleY)))
    const nextX = (rect.width - graph.width * nextScale) / 2
    const nextY = (rect.height - graph.height * nextScale) / 2
    setTransform({ x: nextX, y: nextY, scale: nextScale })
  }, [graph.width, graph.height])

  // Auto-fit when orientation, filter, or cluster expansion changes layout dimensions
  const layoutSig = `${orientation}|${filter}|${graph.width}x${graph.height}`
  const prevSigRef = useRef<string>('')
  useEffect(() => {
    if (prevSigRef.current !== layoutSig) {
      prevSigRef.current = layoutSig
      const raf = requestAnimationFrame(() => fitToView())
      return () => cancelAnimationFrame(raf)
    }
  }, [layoutSig, fitToView])

  // Refit on window resize
  useEffect(() => {
    const onResize = () => fitToView()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [fitToView])

  const zoomBy = useCallback((factor: number) => {
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const cx = rect.width / 2
    const cy = rect.height / 2
    setTransform((prev) => {
      const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.scale * factor))
      const ratio = nextScale / prev.scale
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      }
    })
  }, [])

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault()
    const el = containerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    const factor = e.deltaY < 0 ? 1.1 : 0.91
    setTransform((prev) => {
      const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.scale * factor))
      const ratio = nextScale / prev.scale
      return {
        scale: nextScale,
        x: px - (px - prev.x) * ratio,
        y: py - (py - prev.y) * ratio,
      }
    })
  }

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('[data-topo-interactive="true"]')) return
    setIsPanning(true)
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.x,
      origY: transform.y,
      moved: false,
    }
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true
    setTransform((prev) => ({ ...prev, x: d.origX + dx, y: d.origY + dy }))
  }

  const handleMouseUp = () => {
    if (dragRef.current && !dragRef.current.moved) {
      setSelectedNodeId(null)
    }
    dragRef.current = null
    setIsPanning(false)
  }

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-topo-interactive="true"]')) return
    if (e.touches.length === 1) {
      const t = e.touches[0]
      dragRef.current = {
        startX: t.clientX,
        startY: t.clientY,
        origX: transform.x,
        origY: transform.y,
        moved: false,
      }
      pinchRef.current = null
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      pinchRef.current = { dist: Math.hypot(dx, dy), scale: transform.scale }
      dragRef.current = null
    }
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1 && dragRef.current) {
      const t = e.touches[0]
      const dx = t.clientX - dragRef.current.startX
      const dy = t.clientY - dragRef.current.startY
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true
      setTransform((prev) => ({
        ...prev,
        x: dragRef.current!.origX + dx,
        y: dragRef.current!.origY + dy,
      }))
    } else if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX
      const dy = e.touches[0].clientY - e.touches[1].clientY
      const nextDist = Math.hypot(dx, dy)
      if (pinchRef.current.dist > 0) {
        const nextScale = Math.max(
          MIN_ZOOM,
          Math.min(MAX_ZOOM, pinchRef.current.scale * (nextDist / pinchRef.current.dist))
        )
        setTransform((prev) => ({ ...prev, scale: nextScale }))
      }
    }
  }

  const handleTouchEnd = () => {
    dragRef.current = null
    pinchRef.current = null
  }

  const toggleCluster = (clusterId: string) => {
    setExpandedClusters((prev) => {
      const next = new Set(prev)
      if (next.has(clusterId)) next.delete(clusterId)
      else next.add(clusterId)
      return next
    })
  }

  const toggleAllClusters = () => {
    if (allClustersExpanded) {
      setExpandedClusters(new Set())
    } else {
      setExpandedClusters(new Set(clusterIds))
    }
  }

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600)
  }

  const wanIface = snapshot.interfaces.find((i) => i.id === 'wan') ?? snapshot.interfaces[0]
  const baseRouter = routerUrl.replace(/\/+$/, '')

  return (
    <div className="space-y-4">
      {/* Top Summary Counter Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="glass-panel rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Gateway</span>
            <Router className="h-3.5 w-3.5 text-sky-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {graph.summary.gateways}
            </span>
            <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {snapshot.system.hostname}
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>L2 Switches</span>
            <Network className="h-3.5 w-3.5 text-teal-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {graph.summary.switches}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">auto-inferred</span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Mini Servers</span>
            <Server className="h-3.5 w-3.5 text-violet-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {graph.summary.onlineServers}
            </span>
            <span className="font-mono-tabular text-xs text-slate-400">
              / {graph.summary.totalServers} online
            </span>
          </div>
        </div>

        <div className="glass-panel rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>IP Cameras</span>
            <Camera className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {graph.summary.onlineCameras}
            </span>
            <span className="font-mono-tabular text-xs text-slate-400">
              / {graph.summary.totalCameras} online
            </span>
          </div>
        </div>

        <div className="glass-panel col-span-2 rounded-2xl px-4 py-3 sm:col-span-1">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Active Clients</span>
            <Users className="h-3.5 w-3.5 text-indigo-500" />
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-1.5">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                {graph.summary.activeClients}
              </span>
              <span className="font-mono-tabular text-xs text-slate-400">
                / {graph.summary.totalClients}
              </span>
            </div>
            {graph.summary.untrustedClients > 0 && (
              <button
                type="button"
                onClick={() => setFilter((f) => (f === 'untrusted' ? 'all' : 'untrusted'))}
                className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
              >
                <ShieldAlert className="h-2.5 w-2.5" />
                {graph.summary.untrustedClients} New
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Topology Canvas Container */}
      <section className="glass-panel relative overflow-hidden rounded-3xl">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/70 px-4 py-3 dark:border-white/10">
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/[0.04] p-1 dark:bg-white/[0.06]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'online', label: 'Online' },
                { id: 'infra', label: 'Infra Only' },
                {
                  id: 'untrusted',
                  label:
                    graph.summary.untrustedClients > 0
                      ? `Untrusted (${graph.summary.untrustedClients})`
                      : 'Untrusted',
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Canvas Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {clusterIds.length > 0 && (
              <button
                type="button"
                onClick={toggleAllClusters}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-sky-400"
              >
                {allClustersExpanded ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Collapse Clients
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    Expand Clients
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'LR' ? 'TB' : 'LR'))}
              title={`Switch to ${orientation === 'LR' ? 'Vertical (Top-Down)' : 'Horizontal (Left-Right)'} layout`}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-sky-400"
            >
              <RotateCw className="h-3.5 w-3.5" />
              {orientation === 'LR' ? 'Horizontal' : 'Vertical'}
            </button>

            <div className="flex items-center rounded-xl border border-slate-200/80 bg-white/75 p-0.5 dark:border-white/10 dark:bg-white/[0.06]">
              <button
                type="button"
                onClick={() => zoomBy(0.86)}
                title="Zoom Out"
                aria-label="Zoom Out"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-900/[0.05] dark:text-slate-300 dark:hover:bg-white/10"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-tabular min-w-[42px] text-center text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                {Math.round(transform.scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => zoomBy(1.16)}
                title="Zoom In"
                aria-label="Zoom In"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-900/[0.05] dark:text-slate-300 dark:hover:bg-white/10"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={fitToView}
              title="Fit topology to viewport"
              className="rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-sky-400"
            >
              Fit
            </button>
          </div>
        </div>

        {/* Interactive Viewport */}
        <div
          ref={containerRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`topology-dot-grid relative h-[540px] w-full touch-none select-none overflow-hidden sm:h-[620px] ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Transformed World Layer */}
          <div
            style={{
              width: graph.width,
              height: graph.height,
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
              transformOrigin: '0 0',
            }}
            className="relative"
          >
            {/* SVG Edges Layer */}
            <svg
              width={graph.width}
              height={graph.height}
              className="pointer-events-none absolute inset-0 overflow-visible"
            >
              {graph.edges.map((edge) => {
                const st = edgeStroke(edge.tone)
                const isSelectedEdge =
                  selectedNodeId !== null &&
                  (edge.sourceId === selectedNodeId || edge.targetId === selectedNodeId)
                return (
                  <g key={edge.id}>
                    <path
                      d={edge.path}
                      fill="none"
                      stroke={st.color}
                      strokeOpacity={isSelectedEdge ? 0.95 : edge.tone === 'offline' ? 0.45 : 0.65}
                      strokeWidth={isSelectedEdge ? st.width + 1 : st.width}
                      strokeDasharray={st.dash}
                      strokeLinecap="round"
                    />
                    {edge.animated && (
                      <path
                        d={edge.path}
                        fill="none"
                        stroke="#38bdf8"
                        strokeOpacity={0.85}
                        strokeWidth={2.2}
                        strokeDasharray="6 14"
                        strokeLinecap="round"
                        className="topology-edge-flow"
                      />
                    )}
                  </g>
                )
              })}
            </svg>

            {/* Edge Midpoint Labels */}
            {graph.edges.map((edge) =>
              edge.label ? (
                <div
                  key={`lbl-${edge.id}`}
                  style={{
                    left: edge.labelX,
                    top: edge.labelY,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`pointer-events-none absolute rounded-full border px-2 py-0.5 font-mono-tabular text-[9.5px] font-semibold shadow-xs backdrop-blur-md ${
                    edge.tone === 'gigabit'
                      ? 'border-sky-400/40 bg-white/92 text-sky-700 dark:border-sky-400/35 dark:bg-slate-900/92 dark:text-sky-300'
                      : edge.tone === 'fast'
                        ? 'border-amber-400/45 bg-white/92 text-amber-700 dark:border-amber-400/35 dark:bg-slate-900/92 dark:text-amber-300'
                        : edge.tone === 'wifi'
                          ? 'border-indigo-400/40 bg-white/92 text-indigo-700 dark:border-indigo-400/35 dark:bg-slate-900/92 dark:text-indigo-300'
                          : 'border-slate-300/70 bg-white/90 text-slate-400 dark:border-white/15 dark:bg-slate-900/90 dark:text-slate-500'
                  }`}
                >
                  {edge.label}
                </div>
              ) : null
            )}

            {/* HTML Glassmorphic Nodes Layer */}
            {graph.nodes.map((node) => {
              const accent = nodeAccent(node)
              const isSelected = selectedNodeId === node.id
              const displaySubtitle =
                node.kind === 'internet' && hidePublicIp ? maskIp(node.subtitle) : node.subtitle
              return (
                <div
                  key={node.id}
                  data-topo-interactive="true"
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedNodeId(node.id)
                  }}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                  }}
                  className={`absolute flex cursor-pointer flex-col justify-between rounded-2xl border bg-white/92 px-3 py-2.5 shadow-md backdrop-blur-md transition-all hover:-translate-y-0.5 hover:shadow-lg dark:bg-slate-900/90 ${
                    accent.border
                  } ${
                    isSelected
                      ? 'ring-2 ring-sky-500 ring-offset-2 ring-offset-white/60 dark:ring-sky-400 dark:ring-offset-slate-950'
                      : node.matchedSearch
                        ? 'ring-2 ring-amber-400'
                        : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div
                        className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${accent.iconBg}`}
                      >
                        {renderNodeIcon(node.kind)}
                        <span
                          className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${statusDotClass(
                            node.status
                          )}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[12px] font-semibold leading-tight text-slate-900 dark:text-white">
                          {node.title}
                        </div>
                        <div className="font-mono-tabular mt-0.5 truncate text-[10px] text-slate-500 dark:text-slate-400">
                          {displaySubtitle}
                        </div>
                      </div>
                    </div>

                    {node.kind === 'client-cluster' ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleCluster(node.id)
                        }}
                        title={node.clusterExpanded ? 'Collapse clients' : 'Expand clients'}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cyan-500/12 text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300"
                      >
                        {node.clusterExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                    ) : node.badge ? (
                      <span
                        className={`font-mono-tabular shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold ${
                          node.untrusted
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : node.status === 'offline'
                              ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-900/[0.05] text-slate-600 dark:bg-white/10 dark:text-slate-300'
                        }`}
                      >
                        {node.badge}
                      </span>
                    ) : null}
                  </div>

                  {node.meta && (
                    <div className="font-mono-tabular truncate text-[9.5px] text-slate-500 dark:text-slate-400">
                      {node.meta}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Floating Glassmorphic Node Inspector Popover */}
          {selectedNode && (
            <div
              data-topo-interactive="true"
              className="glass-navbar absolute right-3 bottom-3 left-3 z-20 max-h-[62%] overflow-y-auto rounded-2xl bg-white/[0.97] p-4 shadow-2xl dark:bg-slate-900/[0.97] sm:left-auto sm:w-80"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      nodeAccent(selectedNode).iconBg
                    }`}
                  >
                    {renderNodeIcon(selectedNode.kind)}
                  </div>
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedNode.title}
                    </h4>
                    <p className="font-mono-tabular truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {selectedNode.kind === 'internet' && hidePublicIp
                        ? maskIp(selectedNode.subtitle)
                        : selectedNode.subtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  aria-label="Close inspector"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 space-y-2.5 text-xs">
                {/* Internet / ISP Inspector */}
                {selectedNode.kind === 'internet' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="glass-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400">Live Throughput</div>
                        <div className="font-mono-tabular mt-1 flex items-center gap-2 font-semibold">
                          <span className="flex items-center gap-0.5 text-sky-600 dark:text-sky-400">
                            <ArrowDown className="h-3 w-3" />
                            {wanIface ? formatMbps(wanIface.rxMbps) : '0 Mbps'}
                          </span>
                          <span className="flex items-center gap-0.5 text-indigo-600 dark:text-indigo-400">
                            <ArrowUp className="h-3 w-3" />
                            {wanIface ? formatMbps(wanIface.txMbps) : '0 Mbps'}
                          </span>
                        </div>
                      </div>
                      <div className="glass-inset rounded-xl p-2.5">
                        <div className="text-[10px] text-slate-400">ISP Health</div>
                        <div className="font-mono-tabular mt-1 font-semibold text-slate-800 dark:text-slate-100">
                          {snapshot.ispHealth
                            ? `${snapshot.ispHealth.avgLatencyMs}ms · ${snapshot.ispHealth.packetLossPercent}% loss`
                            : `${snapshot.isp.latencyMs}ms`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        {snapshot.isp.region}, {snapshot.isp.country}
                      </span>
                      {snapshot.isp.asn && (
                        <span className="font-mono-tabular">{snapshot.isp.asn}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectSection('network')}
                      className="w-full rounded-xl bg-sky-600 px-3 py-1.5 text-center text-[11px] font-semibold text-white hover:bg-sky-500"
                    >
                      Open ISP Health &amp; WAN Traffic
                    </button>
                  </>
                )}

                {/* Gateway Router Inspector */}
                {selectedNode.kind === 'gateway' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="glass-inset rounded-xl p-2">
                        <div className="text-[10px] text-slate-400">CPU / Temp</div>
                        <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                          {snapshot.system.cpuUsagePercent}% · {snapshot.system.temperatureC}°C
                        </div>
                      </div>
                      <div className="glass-inset rounded-xl p-2">
                        <div className="text-[10px] text-slate-400">RAM / Uptime</div>
                        <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                          {formatMb(snapshot.memory.usedMb)} ·{' '}
                          {formatShortUptime(snapshot.system.uptimeSeconds)}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {snapshot.system.model} · {snapshot.system.firmwareVersion}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectSection('overview')}
                        className="flex-1 rounded-xl bg-slate-900/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-200"
                      >
                        Overview
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSection('system')}
                        className="flex-1 rounded-xl bg-slate-900/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-200"
                      >
                        System
                      </button>
                      <a
                        href={`${baseRouter}/cgi-bin/luci/admin/status/overview`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                      >
                        LuCI
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </>
                )}

                {/* Unmanaged Switch Inspector */}
                {selectedNode.kind === 'switch' && (
                  <>
                    <div className="glass-inset rounded-xl p-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                      Auto-inferred unmanaged L2 switch on{' '}
                      <strong className="font-mono-tabular">{selectedNode.port?.label}</strong> (
                      {selectedNode.port?.speedMbps} Mbps · {selectedNode.switchDeviceCount} downstream
                      devices).
                    </div>
                    {selectedNode.switchChildren && selectedNode.switchChildren.length > 0 && (
                      <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                        {selectedNode.switchChildren.map((ch) => (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              const exists = graph.nodes.some((n) => n.id === ch.id)
                              if (exists) setSelectedNodeId(ch.id)
                            }}
                            className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[11px] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass(ch.status)}`} />
                              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                {ch.title}
                              </span>
                            </span>
                            <span className="font-mono-tabular shrink-0 text-[10px] text-slate-400">
                              {ch.subtitle}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {/* WiFi Band Inspector */}
                {selectedNode.kind === 'wifi-band' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="glass-inset rounded-xl p-2">
                        <div className="text-[10px] text-slate-400">SSID</div>
                        <div className="mt-0.5 truncate font-semibold text-slate-800 dark:text-slate-100">
                          {selectedNode.ssid}
                        </div>
                      </div>
                      <div className="glass-inset rounded-xl p-2">
                        <div className="text-[10px] text-slate-400">Avg Signal</div>
                        <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                          {selectedNode.avgRssi !== undefined ? `${selectedNode.avgRssi} dBm` : '—'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectSection('network')}
                      className="w-full rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
                    >
                      View WiFi Clients in Network
                    </button>
                  </>
                )}

                {/* Mini Server Inspector */}
                {selectedNode.kind === 'server' && selectedNode.server && (
                  <>
                    <div className="grid grid-cols-3 gap-1.5 text-center">
                      <div className="glass-inset rounded-xl p-2">
                        <div className="text-[9.5px] text-slate-400">CPU</div>
                        <div className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                          {selectedNode.server.cpuPercent}%
                        </div>
                      </div>
                      <div className="glass-inset rounded-xl p-2">
                        <div className="text-[9.5px] text-slate-400">RAM</div>
                        <div className="font-mono-tabular font-bold text-slate-900 dark:text-white">
                          {Math.round(
                            (selectedNode.server.memUsedMb /
                              Math.max(selectedNode.server.memTotalMb, 1)) *
                              100
                          )}
                          %
                        </div>
                      </div>
                      <div className="glass-inset rounded-xl p-2">
                        <div className="text-[9.5px] text-slate-400">Temp</div>
                        <div className="font-mono-tabular font-bold text-amber-600 dark:text-amber-400">
                          {selectedNode.server.tempC}°C
                        </div>
                      </div>
                    </div>
                    {selectedNode.server.services.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNode.server.services.map((svc) => (
                          <a
                            key={`${svc.name}-${svc.port}`}
                            href={`${svc.protocol || 'http'}://${selectedNode.server!.ip}:${svc.port}${svc.path || ''}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900/[0.05] px-2 py-1 text-[10.5px] font-medium text-sky-700 hover:bg-sky-500/15 dark:bg-white/[0.08] dark:text-sky-300"
                          >
                            {svc.name} :{svc.port}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspectServer(selectedNode.server!)}
                      className="w-full rounded-xl bg-violet-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-violet-500"
                    >
                      Open in Mini Servers
                    </button>
                  </>
                )}

                {/* IP Camera Inspector */}
                {selectedNode.kind === 'camera' && selectedNode.camera && (() => {
                  const cam = selectedNode.camera
                  const auth = cam.username ? `${cam.username}@` : ''
                  const rtspUrl = `rtsp://${auth}${cam.ip}:${cam.rtspPort}${cam.rtspPath}`
                  return (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="glass-inset rounded-xl p-2">
                          <div className="text-[10px] text-slate-400">RTSP Port</div>
                          <div className="font-mono-tabular mt-0.5 font-semibold text-emerald-600 dark:text-emerald-400">
                            :{cam.rtspPort} {cam.rtspOpen ? 'OK' : cam.status === 'online' ? 'Checking' : 'Closed'}
                          </div>
                        </div>
                        <div className="glass-inset rounded-xl p-2">
                          <div className="text-[10px] text-slate-400">Ping / Res</div>
                          <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                            {cam.latencyMs}ms · {cam.resolution || 'HD'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText('rtsp', rtspUrl)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-200"
                        >
                          {copiedKey === 'rtsp' ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          Copy RTSP
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText('ffplay', `ffplay -rtsp_transport tcp "${rtspUrl}"`)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-200"
                        >
                          {copiedKey === 'ffplay' ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Terminal className="h-3 w-3" />
                          )}
                          ffplay
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectCamera(cam)}
                        className="w-full rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                      >
                        Open in IP Cameras
                      </button>
                    </>
                  )
                })()}

                {/* Client Cluster Inspector */}
                {selectedNode.kind === 'client-cluster' && selectedNode.clusterClients && (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleCluster(selectedNode.id)}
                      className="w-full rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                    >
                      {selectedNode.clusterExpanded
                        ? 'Collapse Cluster on Canvas'
                        : `Expand ${selectedNode.clusterClients.length} Devices on Canvas`}
                    </button>
                    <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                      {selectedNode.clusterClients.map((c) => (
                        <div
                          key={`${c.mac}-${c.ip}`}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                  c.active ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                                {c.hostname || c.ip}
                              </span>
                            </div>
                            <div className="font-mono-tabular pl-3 text-[10px] text-slate-400">
                              {c.ip}
                              {c.rssi !== undefined ? ` · ${c.rssi} dBm` : ''}
                            </div>
                          </div>
                          {c.trusted === false && onTrustDevice && (
                            <button
                              type="button"
                              onClick={() => void onTrustDevice(c)}
                              className="shrink-0 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-500"
                            >
                              Trust
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Individual Client Inspector */}
                {selectedNode.kind === 'client' && selectedNode.client && (() => {
                  const c = selectedNode.client
                  return (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="glass-inset rounded-xl p-2">
                          <div className="text-[10px] text-slate-400">Connection</div>
                          <div className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                            {c.connectionType === 'wifi'
                              ? `WiFi ${c.band || ''}`
                              : c.port
                                ? `LAN Port ${c.port}`
                                : 'Wired LAN'}
                          </div>
                        </div>
                        <div className="glass-inset rounded-xl p-2">
                          <div className="text-[10px] text-slate-400">Uptime / Signal</div>
                          <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                            {c.active && c.uptimeSeconds
                              ? formatShortUptime(c.uptimeSeconds)
                              : c.inactiveSeconds
                                ? `Idle ${formatShortUptime(c.inactiveSeconds)}`
                                : '—'}
                            {c.rssi !== undefined ? ` · ${c.rssi}dBm` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between font-mono-tabular text-[10.5px] text-slate-400">
                        <span>{c.mac}</span>
                        <span>{c.linkSpeedMbps ? `${c.linkSpeedMbps} Mbps` : c.leaseExpires}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {c.trusted === false && onTrustDevice ? (
                          <button
                            type="button"
                            onClick={() => void onTrustDevice(c)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Trust Device
                          </button>
                        ) : c.trusted === true && onUntrustDevice ? (
                          <button
                            type="button"
                            onClick={() => void onUntrustDevice(c.mac)}
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900/[0.06] px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-900/10 dark:bg-white/10 dark:text-slate-300"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                            Trusted (Revoke)
                          </button>
                        ) : null}
                      </div>
                    </>
                  )
                })()}

                {/* Unplugged Port Inspector */}
                {selectedNode.kind === 'unplugged' && selectedNode.port && (
                  <div className="glass-inset rounded-xl p-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Physical switch port <strong>{selectedNode.port.label}</strong> ({selectedNode.port.role})
                    currently reports{' '}
                    <strong>{selectedNode.port.connected ? 'link up (no learned MACs yet)' : 'no cable connected'}</strong>.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Legend Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 px-4 py-2.5 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full bg-sky-500" />
              1 Gbps Wired
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full bg-amber-500" />
              100M / Degraded
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-indigo-500" />
              WiFi Link
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-slate-400" />
              Offline / Down
            </span>
          </div>
          <span className="hidden items-center gap-1 text-[10.5px] text-slate-400 sm:inline-flex">
            <GitFork className="h-3 w-3" />
            Drag to pan · Scroll to zoom · Click node to inspect
          </span>
        </div>
      </section>
    </div>
  )
}
