import React, { useState } from 'react'
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  GripVertical,
  MapPin,
  Radio,
  Video,
} from 'lucide-react'
import type { IpCamera } from '../types/dashboard'

interface CameraCardProps {
  camera: IpCamera
  onSelect: (camera: IpCamera) => void
  onEdit?: (camera: IpCamera) => void
  cardRef?: (el: HTMLElement | null) => void
  draggable?: boolean
  isDragging?: boolean
  onDragStart?: (id: string) => void
  onDragOver?: (e: React.DragEvent, id: string) => void
  onDrop?: (id: string) => void
  onDragEnd?: () => void
  canMoveUp?: boolean
  canMoveDown?: boolean
  onMoveUp?: () => void
  onMoveDown?: () => void
}

export function buildRtspUrl(cam: IpCamera): string {
  const path = cam.rtspPath
    ? cam.rtspPath.startsWith('/')
      ? cam.rtspPath
      : `/${cam.rtspPath}`
    : '/stream1'
  const auth = cam.username ? `${cam.username}@` : ''
  return `rtsp://${auth}${cam.ip}:${cam.rtspPort || 554}${path}`
}

export function buildCameraWebUrl(cam: IpCamera): string | null {
  if (cam.webUrl?.trim()) return cam.webUrl.trim()
  if (cam.httpPort && cam.httpPort > 0) {
    return `http://${cam.ip}${cam.httpPort === 80 ? '' : `:${cam.httpPort}`}`
  }
  return null
}

export const CameraCard: React.FC<CameraCardProps> = ({
  camera: cam,
  onSelect,
  onEdit,
  cardRef,
  draggable = false,
  isDragging = false,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
}) => {
  const [copiedRtsp, setCopiedRtsp] = useState(false)
  const [imgError, setImgError] = useState(false)

  const rtspUrl = buildRtspUrl(cam)
  const webUrl = buildCameraWebUrl(cam)
  const tags = Array.isArray(cam.tags) ? cam.tags : []
  const isOnline = cam.status === 'online'
  const rtspPort = cam.rtspPort || 554
  const protoLabel = (cam.protocol || 'rtsp').toUpperCase()

  const handleCopyRtsp = () => {
    navigator.clipboard?.writeText(rtspUrl)
    setCopiedRtsp(true)
    setTimeout(() => setCopiedRtsp(false), 1600)
  }

  return (
    <article
      ref={cardRef}
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) return
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', cam.id)
        onDragStart?.(cam.id)
      }}
      onDragOver={(e) => {
        if (!draggable) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        onDragOver?.(e, cam.id)
      }}
      onDrop={(e) => {
        if (!draggable) return
        e.preventDefault()
        onDrop?.(cam.id)
      }}
      onDragEnd={() => {
        if (!draggable) return
        onDragEnd?.()
      }}
      onClick={() => onSelect(cam)}
      className={`glass-panel glass-panel-hover cursor-pointer select-none rounded-3xl p-4 sm:p-5 ${
        isDragging
          ? 'scale-[0.985] opacity-40 ring-2 ring-sky-400/75 border-dashed border-sky-400/70 bg-sky-500/[0.06]'
          : ''
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {draggable && (
              <span
                title="Drag to reorder"
                onClick={(e) => e.stopPropagation()}
                className="-ml-1 inline-flex shrink-0 cursor-grab items-center text-slate-300 transition-colors hover:text-slate-500 active:cursor-grabbing dark:text-slate-600 dark:hover:text-slate-300"
              >
                <GripVertical className="h-4 w-4" />
              </span>
            )}
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                isOnline ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
            <h3 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white sm:text-base">
              {cam.name}
            </h3>
            {cam.resolution && (
              <span className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900/[0.05] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-300">
                {cam.resolution}
              </span>
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            <span className="font-mono-tabular font-medium text-sky-700 dark:text-sky-400">
              {cam.ip}
            </span>
            {cam.location && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="h-3 w-3 text-slate-400" />
                  {cam.location}
                </span>
              </>
            )}
            {(cam.brand || cam.model) && (
              <>
                <span>·</span>
                <span>{[cam.brand, cam.model].filter(Boolean).join(' ')}</span>
              </>
            )}
          </p>
        </div>

        <div
          className="flex shrink-0 items-center gap-0.5 sm:gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {(onMoveUp || onMoveDown) && (
            <div className="mr-0.5 flex items-center lg:hidden">
              <button
                type="button"
                disabled={!canMoveUp}
                onClick={onMoveUp}
                title="Move up"
                aria-label="Move camera up"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-900/[0.05] hover:text-sky-600 disabled:opacity-25 dark:hover:bg-white/10"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={onMoveDown}
                title="Move down"
                aria-label="Move camera down"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-900/[0.05] hover:text-sky-600 disabled:opacity-25 dark:hover:bg-white/10"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleCopyRtsp}
            title={`Copy RTSP: ${rtspUrl}`}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-900/[0.05] hover:text-sky-600 dark:text-slate-400 dark:hover:bg-white/10"
          >
            {copiedRtsp ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          {webUrl && (
            <a
              href={webUrl}
              target="_blank"
              rel="noreferrer"
              title={`Open ${webUrl}`}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-900/[0.05] hover:text-sky-600 dark:text-slate-400 dark:hover:bg-white/10"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(cam)}
              title="Edit IP camera"
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-900/[0.05] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Optional Snapshot Preview */}
      {cam.snapshotUrl && !imgError && (
        <div className="relative mt-3.5 overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-950/90 dark:border-white/10">
          <img
            src={cam.snapshotUrl}
            alt={cam.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-36 w-full object-cover"
          />
        </div>
      )}

      {/* Unified Stream & Status Tray (Zero Duplicate Metrics) */}
      <div className="glass-inset mt-3.5 rounded-2xl p-3.5">
        {/* Stream URL Row */}
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
              isOnline
                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
            }`}
          >
            <Camera className="h-4 w-4" />
          </div>
          <code className="min-w-0 flex-1 truncate font-mono-tabular text-[11.5px] text-slate-700 dark:text-slate-200">
            {rtspUrl}
          </code>
        </div>

        {/* 3-Column Non-Duplicated Stats Bar */}
        <div className="mt-3 grid grid-cols-3 divide-x divide-slate-200/70 border-t border-slate-200/70 pt-2.5 text-center dark:divide-white/10 dark:border-white/10">
          <div className="px-1">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Status
            </div>
            <div
              className={`mt-0.5 text-xs font-semibold ${
                isOnline
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {isOnline ? 'Online' : 'Offline'}
            </div>
          </div>

          <div className="px-1">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              {protoLabel} Port
            </div>
            <div
              className={`mt-0.5 inline-flex items-center justify-center gap-1 font-mono-tabular text-xs font-semibold ${
                cam.rtspOpen === true
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isOnline && cam.rtspOpen === false
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Video className="h-3 w-3 shrink-0" />
              <span>
                :{rtspPort}
                {cam.rtspOpen === true ? ' OK' : isOnline && cam.rtspOpen === false ? ' Closed' : ''}
              </span>
            </div>
          </div>

          <div className="px-1">
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Ping
            </div>
            <div className="mt-0.5 inline-flex items-center justify-center gap-1 font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Radio className="h-3 w-3 shrink-0 text-sky-500" />
              <span>{isOnline ? `${cam.latencyMs} ms` : '—'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Tags / Notes */}
      {(tags.length > 0 || cam.notes) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {tags.slice(0, 4).map((tag) => (
              <span
                key={tag}
                className="rounded-xl bg-slate-900/[0.04] px-2.5 py-0.5 text-[10.5px] font-medium text-slate-500 dark:bg-white/[0.06] dark:text-slate-400"
              >
                #{tag}
              </span>
            ))}
          </div>
          {cam.notes && (
            <span className="max-w-[200px] truncate text-[11px] text-slate-400">
              {cam.notes}
            </span>
          )}
        </div>
      )}
    </article>
  )
}
