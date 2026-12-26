import React, { useEffect, useState } from 'react'
import {
  Camera,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  GripVertical,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Video,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import type { CameraProtocol, DhcpClient, IpCamera } from '../types/dashboard'
import { CameraCard, buildCameraWebUrl, buildRtspUrl } from './CameraCard'
import { useSortableGrid } from '../hooks/useSortableGrid'

interface CamerasViewProps {
  cameras: IpCamera[]
  clients?: DhcpClient[]
  selectedCamera: IpCamera | null
  initialEditCamera?: IpCamera | null
  openAddOnMount?: boolean
  onClearOpenAdd?: () => void
  onClearInitialEdit?: () => void
  onSelectCamera: (camera: IpCamera | null) => void
  onSaveCamera: (camera: IpCamera) => Promise<void>
  onDeleteCamera: (id: string) => Promise<void>
  onReorderCameras: (orderedIds: string[]) => void
  onPingCamera: (camera: IpCamera) => Promise<{ reachable: boolean; latencyMs: number; message: string }>
  searchQuery: string
}

interface CameraFormState {
  id?: string
  name: string
  location: string
  ip: string
  brand: string
  model: string
  protocol: CameraProtocol
  rtspPort: number
  rtspPath: string
  httpPort: number
  snapshotUrl: string
  webUrl: string
  username: string
  resolution: string
  tagsRaw: string
  notes: string
}

const EMPTY_FORM: CameraFormState = {
  name: '',
  location: '',
  ip: '',
  brand: '',
  model: '',
  protocol: 'rtsp',
  rtspPort: 554,
  rtspPath: '/stream1',
  httpPort: 80,
  snapshotUrl: '',
  webUrl: '',
  username: 'admin',
  resolution: '1080p',
  tagsRaw: 'cctv',
  notes: '',
}

const RTSP_PRESETS = [
  { label: 'Tapo / Generic', path: '/stream1', port: 554 },
  { label: 'Hikvision', path: '/Streaming/Channels/101', port: 554 },
  { label: 'Dahua', path: '/cam/realmonitor?channel=1&subtype=0', port: 554 },
  { label: 'O-KAM / V380', path: '/live/ch00_1', port: 554 },
  { label: 'ONVIF', path: '/onvif1', port: 554 },
]

export const CamerasView: React.FC<CamerasViewProps> = ({
  cameras,
  clients = [],
  selectedCamera,
  initialEditCamera,
  openAddOnMount,
  onClearOpenAdd,
  onClearInitialEdit,
  onSelectCamera,
  onSaveCamera,
  onDeleteCamera,
  onReorderCameras,
  onPingCamera,
  searchQuery,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid')
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<CameraFormState>(EMPTY_FORM)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [pingOutput, setPingOutput] = useState<Record<string, string>>({})
  const [pingingId, setPingingId] = useState<string | null>(null)
  const [snapshotNonce, setSnapshotNonce] = useState(0)
  const [previewError, setPreviewError] = useState(false)

  const onlineList = cameras.filter((c) => c.status === 'online')
  const offlineCount = cameras.length - onlineList.length
  const avgPing =
    onlineList.length > 0
      ? (onlineList.reduce((acc, c) => acc + c.latencyMs, 0) / onlineList.length).toFixed(1)
      : '0.0'
  const rtspCount = cameras.filter((c) => c.protocol === 'rtsp' || c.protocol === 'onvif').length

  const filtered = cameras.filter((cam) => {
    if (statusFilter !== 'all' && cam.status !== statusFilter) return false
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

  const cameraSort = useSortableGrid({
    items: filtered,
    enabled: filtered.length > 1,
    onCommitOrder: onReorderCameras,
  })

  const openAddModal = () => {
    setForm(EMPTY_FORM)
    setFormOpen(true)
  }

  const openEditModal = (cam: IpCamera) => {
    setForm({
      id: cam.id,
      name: cam.name,
      location: cam.location,
      ip: cam.ip,
      brand: cam.brand,
      model: cam.model,
      protocol: cam.protocol,
      rtspPort: cam.rtspPort || 554,
      rtspPath: cam.rtspPath || '/stream1',
      httpPort: cam.httpPort ?? 80,
      snapshotUrl: cam.snapshotUrl ?? '',
      webUrl: cam.webUrl ?? '',
      username: cam.username ?? '',
      resolution: cam.resolution ?? '',
      tagsRaw: (Array.isArray(cam.tags) ? cam.tags : []).join(', '),
      notes: cam.notes ?? '',
    })
    setFormOpen(true)
  }

  useEffect(() => {
    if (initialEditCamera) {
      openEditModal(initialEditCamera)
      onClearInitialEdit?.()
    }
  }, [initialEditCamera, onClearInitialEdit])

  useEffect(() => {
    if (openAddOnMount) {
      openAddModal()
      onClearOpenAdd?.()
    }
  }, [openAddOnMount, onClearOpenAdd])

  useEffect(() => {
    setPreviewError(false)
  }, [selectedCamera?.id, snapshotNonce])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.ip.trim()) return

    const existing = form.id ? cameras.find((c) => c.id === form.id) : undefined
    const tags = form.tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    const payload: IpCamera = {
      id: existing?.id ?? `cam-${Date.now()}`,
      name: form.name.trim(),
      location: form.location.trim(),
      ip: form.ip.trim(),
      brand: form.brand.trim() || 'Generic',
      model: form.model.trim(),
      protocol: form.protocol,
      rtspPort: Number(form.rtspPort) || 554,
      rtspPath: form.rtspPath.trim() || '/stream1',
      httpPort: Number(form.httpPort) || 0,
      snapshotUrl: form.snapshotUrl.trim() || undefined,
      webUrl: form.webUrl.trim() || undefined,
      username: form.username.trim() || undefined,
      resolution: form.resolution.trim() || undefined,
      status: existing?.status ?? 'online',
      latencyMs: existing?.latencyMs ?? 0,
      lastSeen: existing?.lastSeen ?? new Date().toISOString(),
      tags,
      notes: form.notes.trim() || undefined,
    }

    await onSaveCamera(payload)
    setFormOpen(false)
    if (selectedCamera && selectedCamera.id === payload.id) {
      onSelectCamera(payload)
    }
  }

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 1600)
  }

  const runPing = async (cam: IpCamera) => {
    setPingingId(cam.id)
    const res = await onPingCamera(cam)
    setPingOutput((prev) => ({ ...prev, [cam.id]: res.message }))
    setPingingId(null)
  }

  const selectedSnapshotSrc = selectedCamera?.snapshotUrl
    ? `${selectedCamera.snapshotUrl}${selectedCamera.snapshotUrl.includes('?') ? '&' : '?'}t=${snapshotNonce}`
    : null

  return (
    <div className="space-y-5">
      {/* SUMMARY KPI BAR */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Camera className="h-4 w-4 text-sky-500" />
            Online Cameras
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {onlineList.length}{' '}
            <span className="text-sm font-normal text-slate-400">/ {cameras.length}</span>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <WifiOff className="h-4 w-4 text-rose-500" />
            Offline Alerts
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {offlineCount}{' '}
            <span className="text-sm font-normal text-slate-400">unreachable</span>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Wifi className="h-4 w-4 text-emerald-500" />
            Avg LAN Latency
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {avgPing} <span className="text-sm font-normal text-slate-400">ms</span>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Video className="h-4 w-4 text-indigo-500" />
            RTSP / ONVIF Feeds
          </div>
          <div className="font-mono-tabular mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {rtspCount} <span className="text-sm font-normal text-slate-400">streams</span>
          </div>
        </div>
      </div>

      {/* TOOLBAR */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'online', 'offline'] as const).map((status) => (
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
            Add Camera
          </button>
        </div>
      </div>

      {/* EMPTY STATE OR CAMERA LIST */}
      {filtered.length === 0 ? (
        <section className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
            <Camera className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            {cameras.length === 0 ? 'No IP Cameras Added Yet' : 'No Matching Cameras'}
          </h3>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {cameras.length === 0
              ? 'Add your LAN IP cameras (O-KAM, Tapo, Hikvision, Dahua, ONVIF) to monitor live status, ping latency, RTSP URLs, and snapshots.'
              : 'Try adjusting your search query or status filter.'}
          </p>
          {cameras.length === 0 && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Add First IP Camera
            </button>
          )}
        </section>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {cameraSort.orderedItems.map((cam, idx) => (
            <CameraCard
              key={cam.id}
              camera={cam}
              cardRef={cameraSort.registerRef(cam.id)}
              onSelect={onSelectCamera}
              onEdit={openEditModal}
              draggable={filtered.length > 1}
              isDragging={cameraSort.draggedId === cam.id}
              onDragStart={cameraSort.handleDragStart}
              onDragOver={(_, id) => cameraSort.handleDragOver(id)}
              onDrop={() => cameraSort.handleDrop()}
              onDragEnd={cameraSort.handleDragEnd}
              canMoveUp={idx > 0}
              canMoveDown={idx < cameraSort.orderedItems.length - 1}
              onMoveUp={filtered.length > 1 ? () => cameraSort.moveItem(cam.id, -1) : undefined}
              onMoveDown={filtered.length > 1 ? () => cameraSort.moveItem(cam.id, 1) : undefined}
            />
          ))}
          {cameraSort.orderedItems.length > 0 && cameraSort.orderedItems.length % 2 === 1 && (
            <button
              type="button"
              onClick={openAddModal}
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
      ) : (
        <section className="glass-panel overflow-x-auto rounded-3xl p-5">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 text-[11px] uppercase tracking-wider text-slate-400 dark:border-white/10">
                <th className="pb-3 font-semibold">Camera</th>
                <th className="pb-3 font-semibold">Location</th>
                <th className="pb-3 font-semibold">IP / Protocol</th>
                <th className="pb-3 font-semibold">RTSP Endpoint</th>
                <th className="pb-3 font-semibold">Ping</th>
                <th className="pb-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
              {cameraSort.orderedItems.map((cam) => (
                <tr
                  key={cam.id}
                  ref={cameraSort.registerRef(cam.id)}
                  draggable={filtered.length > 1}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', cam.id)
                    cameraSort.handleDragStart(cam.id)
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    cameraSort.handleDragOver(cam.id)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    cameraSort.handleDrop()
                  }}
                  onDragEnd={cameraSort.handleDragEnd}
                  onClick={() => onSelectCamera(cam)}
                  className={`cursor-pointer select-none transition-colors hover:bg-slate-900/[0.025] dark:hover:bg-white/[0.03] ${
                    cameraSort.draggedId === cam.id ? 'bg-sky-50/70 opacity-45 dark:bg-sky-500/15' : ''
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
                          cam.status === 'online' ? 'bg-emerald-500' : 'bg-rose-500'
                        }`}
                      />
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{cam.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {[cam.brand, cam.model].filter(Boolean).join(' ') || 'IP Camera'}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                    {cam.location || '-'}
                  </td>
                  <td className="font-mono-tabular py-3 pr-4">
                    <div className="font-medium text-sky-700 dark:text-sky-300">{cam.ip}</div>
                    <div className="text-[10px] uppercase text-slate-400">{cam.protocol}</div>
                  </td>
                  <td className="max-w-[220px] truncate py-3 pr-4 font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    {buildRtspUrl(cam)}
                  </td>
                  <td className="font-mono-tabular py-3 pr-4 font-semibold">
                    {cam.status === 'online' ? `${cam.latencyMs} ms` : 'Offline'}
                  </td>
                  <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => openEditModal(cam)}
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

      {/* SLIDE-OVER CAMERA INSPECTOR */}
      {selectedCamera && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs"
            onClick={() => onSelectCamera(null)}
          />
          <aside className="glass-panel-strong relative z-10 flex h-full w-full max-w-md flex-col justify-between overflow-y-auto p-6 shadow-2xl">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        selectedCamera.status === 'online' ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {selectedCamera.name}
                    </h3>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-tabular font-medium text-sky-600 dark:text-sky-400">
                      {selectedCamera.ip}
                    </span>
                    {selectedCamera.location && (
                      <>
                        <span>·</span>
                        <MapPin className="h-3 w-3" />
                        <span>{selectedCamera.location}</span>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCamera(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Live Snapshot Preview */}
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Camera Preview
                  </span>
                  {selectedCamera.snapshotUrl && (
                    <button
                      type="button"
                      onClick={() => setSnapshotNonce((n) => n + 1)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                    >
                      <RefreshCw className="h-3 w-3" /> Refresh Snapshot
                    </button>
                  )}
                </div>

                {selectedSnapshotSrc && !previewError ? (
                  <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-950 dark:border-white/10">
                    <img
                      src={selectedSnapshotSrc}
                      alt={selectedCamera.name}
                      onError={() => setPreviewError(true)}
                      className="aspect-video w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="glass-inset flex aspect-video flex-col items-center justify-center rounded-2xl p-4 text-center">
                    <Camera className="h-8 w-8 text-slate-400" />
                    <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                      {selectedCamera.snapshotUrl
                        ? 'Snapshot preview unreachable in browser'
                        : 'No HTTP snapshot URL configured'}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Use the RTSP URL below in VLC, Home Assistant, or Frigate.
                    </p>
                  </div>
                )}
              </div>

              {/* Details Grid */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">Status &amp; Ping</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                    {selectedCamera.status === 'online'
                      ? `Online · ${selectedCamera.latencyMs} ms`
                      : 'Offline'}
                  </div>
                </div>
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">Brand / Model</div>
                  <div className="mt-0.5 truncate font-semibold text-slate-800 dark:text-slate-100">
                    {[selectedCamera.brand, selectedCamera.model].filter(Boolean).join(' ') || '-'}
                  </div>
                </div>
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">Protocol &amp; RTSP Port</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold uppercase text-slate-800 dark:text-slate-100">
                    {selectedCamera.protocol} · :{selectedCamera.rtspPort || 554}{' '}
                    {selectedCamera.rtspOpen === true && (
                      <span className="text-emerald-600 dark:text-emerald-400">(OPEN)</span>
                    )}
                    {selectedCamera.status === 'online' && selectedCamera.rtspOpen === false && (
                      <span className="text-amber-600 dark:text-amber-400">(CLOSED)</span>
                    )}
                  </div>
                </div>
                <div className="glass-inset rounded-2xl p-3">
                  <div className="text-[10.5px] text-slate-400">Resolution</div>
                  <div className="font-mono-tabular mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                    {selectedCamera.resolution || 'Auto'}
                  </div>
                </div>
              </div>

              {/* RTSP Stream Box */}
              <div className="mt-5 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  RTSP Stream &amp; Quick Tools
                </div>

                <div className="glass-inset flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
                  <code className="font-mono-tabular truncate text-[11px] text-slate-700 dark:text-slate-200">
                    {buildRtspUrl(selectedCamera)}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText('rtsp', buildRtspUrl(selectedCamera))}
                    className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-900/5 hover:text-sky-600 dark:hover:bg-white/10"
                    title="Copy RTSP URL"
                  >
                    {copiedKey === 'rtsp' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="glass-inset flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
                  <code className="font-mono-tabular truncate text-[11px] text-slate-500 dark:text-slate-400">
                    ffplay -rtsp_transport tcp &quot;{buildRtspUrl(selectedCamera)}&quot;
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        'ffplay',
                        `ffplay -rtsp_transport tcp "${buildRtspUrl(selectedCamera)}"`
                      )
                    }
                    className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-900/5 hover:text-sky-600 dark:hover:bg-white/10"
                    title="Copy ffplay command"
                  >
                    {copiedKey === 'ffplay' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void runPing(selectedCamera)}
                    disabled={pingingId === selectedCamera.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                  >
                    <Radio className="h-3.5 w-3.5 text-sky-500" />
                    {pingingId === selectedCamera.id ? 'Pinging...' : 'Ping Camera'}
                  </button>

                  {buildCameraWebUrl(selectedCamera) && (
                    <a
                      href={buildCameraWebUrl(selectedCamera) ?? '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-sky-500" />
                      Open Web UI
                    </a>
                  )}
                </div>

                {pingOutput[selectedCamera.id] && (
                  <p className="font-mono-tabular rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[11px] text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                    {pingOutput[selectedCamera.id]}
                  </p>
                )}

                {selectedCamera.notes && (
                  <div className="glass-inset rounded-2xl p-3 text-xs text-slate-600 dark:text-slate-300">
                    <div className="mb-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      Notes
                    </div>
                    {selectedCamera.notes}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={() => openEditModal(selectedCamera)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Camera
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = selectedCamera.id
                  onSelectCamera(null)
                  await onDeleteCamera(id)
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/15 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* ADD / EDIT IP CAMERA MODAL */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/40 backdrop-blur-xs"
            onClick={() => setFormOpen(false)}
          />
          <form
            onSubmit={handleSubmit}
            className="glass-panel-strong relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {form.id ? 'Edit IP Camera' : 'Add IP Camera'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saved persistently to Ruijie RG-MA3063 (/etc/dashboard/cameras.json)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-900/5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!form.id && clients.length > 0 && (
              <div className="mt-4 rounded-2xl border border-sky-500/20 bg-sky-500/[0.06] p-3">
                <label className="block text-xs">
                  <span className="font-semibold text-sky-700 dark:text-sky-300">
                    Pick from Detected LAN Clients (auto-fill IP)
                  </span>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const picked = clients.find((c) => c.ip === e.target.value)
                      if (!picked) return
                      setForm((prev) => ({
                        ...prev,
                        ip: picked.ip,
                        name:
                          prev.name.trim() ||
                          (picked.hostname !== picked.ip ? picked.hostname : `Camera ${picked.ip.split('.').pop()}`),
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

            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Camera Name *</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Front Gate Cam"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Location</span>
                <input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="e.g. Front Yard / Garage / Hallway"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">IP Address *</span>
                <input
                  required
                  value={form.ip}
                  onChange={(e) => setForm({ ...form, ip: e.target.value })}
                  placeholder="192.168.1.150"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Protocol</span>
                <select
                  value={form.protocol}
                  onChange={(e) =>
                    setForm({ ...form, protocol: e.target.value as CameraProtocol })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900"
                >
                  <option value="rtsp">RTSP</option>
                  <option value="onvif">ONVIF</option>
                  <option value="http">HTTP / MJPEG</option>
                </select>
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Brand</span>
                <input
                  value={form.brand}
                  onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  placeholder="e.g. Tapo / Hikvision / Dahua / Ezviz"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Model</span>
                <input
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="e.g. C200 / PTZ Outdoor"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">RTSP Port</span>
                <input
                  type="number"
                  value={form.rtspPort}
                  onChange={(e) => setForm({ ...form, rtspPort: Number(e.target.value) })}
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">RTSP Path</span>
                <input
                  value={form.rtspPath}
                  onChange={(e) => setForm({ ...form, rtspPath: e.target.value })}
                  placeholder="/stream1"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <div className="sm:col-span-2">
                <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  RTSP Path Presets
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RTSP_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        setForm({ ...form, rtspPath: p.path, rtspPort: p.port })
                      }
                      className="rounded-lg border border-slate-200/80 bg-white/70 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Username (optional)</span>
                <input
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="admin"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Resolution</span>
                <input
                  value={form.resolution}
                  onChange={(e) => setForm({ ...form, resolution: e.target.value })}
                  placeholder="1080p / 2K QHD"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">HTTP Web Port</span>
                <input
                  type="number"
                  value={form.httpPort}
                  onChange={(e) => setForm({ ...form, httpPort: Number(e.target.value) })}
                  placeholder="80 (0 to hide)"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Tags (comma separated)</span>
                <input
                  value={form.tagsRaw}
                  onChange={(e) => setForm({ ...form, tagsRaw: e.target.value })}
                  placeholder="outdoor, ptz, roof"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs sm:col-span-2">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Snapshot / MJPEG Preview URL (optional)
                </span>
                <input
                  value={form.snapshotUrl}
                  onChange={(e) => setForm({ ...form, snapshotUrl: e.target.value })}
                  placeholder="http://192.168.1.150/snapshot.jpg"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs sm:col-span-2">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Custom Web UI URL (optional)
                </span>
                <input
                  value={form.webUrl}
                  onChange={(e) => setForm({ ...form, webUrl: e.target.value })}
                  placeholder="http://192.168.1.150:8080"
                  className="font-mono-tabular mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs sm:col-span-2">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Notes</span>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional mounting notes or stream details"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-900/5 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
              >
                {form.id ? 'Save Changes' : 'Add Camera'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
