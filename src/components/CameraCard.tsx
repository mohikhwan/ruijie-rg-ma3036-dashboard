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
                cam.status === 'online' ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
            />
            <h3 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white sm:text-base">
              {cam.name}
            </h3>
            <span className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900/[0.05] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase text-slate-500 dark:bg-white/10 dark:text-slate-300">
              {cam.protocol}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            <span className="font-mono-tabular font-medium text-sky-700 dark:text-sky-400">
              {cam.ip}
            </span>
            {cam.location && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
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

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1" onClick={(e) => e.stopPropagation()}>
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

      {/* Snapshot Preview or Stream Status Tray */}
      {cam.snapshotUrl && !imgError ? (
        <div className="relative mt-3.5 overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-950/90 dark:border-white/10">
          <img
            src={cam.snapshotUrl}
            alt={cam.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-36 w-full object-cover"
          />
          <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5 rounded-lg bg-slate-950/70 px-2 py-0.5 font-mono-tabular text-[10px] font-medium text-white backdrop-blur-md">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                cam.status === 'online' ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            {cam.status === 'online' ? `${cam.latencyMs} ms` : 'Offline'}
            {cam.resolution ? ` · ${cam.resolution}` : ''}
          </div>
        </div>
      ) : (
        <div className="glass-inset mt-3.5 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                cam.status === 'online'
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
              }`}
            >
              <Camera className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <span>{cam.status === 'online' ? 'Stream Reachable' : 'Camera Offline'}</span>
                {cam.resolution && (
                  <span className="rounded-md bg-slate-900/[0.05] px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-slate-500 dark:bg-white/10 dark:text-slate-300">
                    {cam.resolution}
                  </span>
                )}
              </div>
              <p className="truncate font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                {rtspUrl}
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <div className="font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-200">
              {cam.status === 'online' ? `${cam.latencyMs} ms` : '--'}
            </div>
            <div className="font-mono-tabular text-[10px] text-slate-400">
              :{cam.rtspPort || 554}
            </div>
          </div>
        </div>
      )}

      {/* Footer Tags & Quick Actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 font-mono-tabular text-[11px] font-medium ${
              cam.rtspOpen === true
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : cam.status === 'online' && cam.rtspOpen === false
                ? 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-slate-200/80 bg-white/75 text-slate-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300'
            }`}
          >
            <Video className="h-3 w-3" />
            RTSP :{cam.rtspPort || 554}
            {cam.rtspOpen === true ? ' OK' : cam.status === 'online' && cam.rtspOpen === false ? ' Closed' : ''}
          </span>
          {tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-xl bg-slate-900/[0.04] px-2 py-0.5 text-[10.5px] font-medium text-slate-500 dark:bg-white/[0.06] dark:text-slate-400"
            >
              #{tag}
            </span>
          ))}
        </div>

        <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-slate-400">
          <Radio className="h-3 w-3" />
          {cam.status === 'online' ? `${cam.latencyMs} ms` : 'Unreachable'}
        </span>
      </div>
    </article>
  )
}
