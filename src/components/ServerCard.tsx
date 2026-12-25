import React, { useState } from 'react'
import { Check, ChevronDown, ChevronUp, Edit3, ExternalLink, GripVertical, Terminal } from 'lucide-react'
import type { ArmMiniServer } from '../types/dashboard'
import { formatShortUptime, tempStatus } from '../utils/format'
import { RingGauge } from './Charts'

interface ServerCardProps {
  server: ArmMiniServer
  onSelect: (server: ArmMiniServer) => void
  onEdit?: (server: ArmMiniServer) => void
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

export const ServerCard: React.FC<ServerCardProps> = ({
  server: srv,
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
  const [copied, setCopied] = useState(false)

  const memPct = Math.round((srv.memUsedMb / Math.max(srv.memTotalMb, 1)) * 100)
  const diskPct = Math.round((srv.diskUsedGb / Math.max(srv.diskTotalGb, 1)) * 100)
  const tInfo = tempStatus(srv.tempC)
  const sshCmd = `ssh ${srv.sshUser}@${srv.ip}${srv.sshPort !== 22 ? ` -p ${srv.sshPort}` : ''}`

  const handleCopySsh = () => {
    navigator.clipboard?.writeText(sshCmd)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <article
      ref={cardRef}
      draggable={draggable}
      onDragStart={(e) => {
        if (!draggable) return
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', srv.id)
        onDragStart?.(srv.id)
      }}
      onDragOver={(e) => {
        if (!draggable) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        onDragOver?.(e, srv.id)
      }}
      onDrop={(e) => {
        if (!draggable) return
        e.preventDefault()
        onDrop?.(srv.id)
      }}
      onDragEnd={() => {
        if (!draggable) return
        onDragEnd?.()
      }}
      onClick={() => onSelect(srv)}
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
                srv.status === 'online'
                  ? 'bg-emerald-500'
                  : srv.status === 'degraded'
                  ? 'bg-amber-500 animate-pulse-dot'
                  : 'bg-rose-500'
              }`}
            />
            <h3 className="truncate text-[15px] font-semibold text-slate-900 dark:text-white sm:text-base">
              {srv.name}
            </h3>
            <span className="shrink-0 whitespace-nowrap rounded-lg bg-slate-900/[0.05] px-2 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase text-slate-500 dark:bg-white/10 dark:text-slate-300">
              {srv.probeMode}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            <span className="font-mono-tabular font-medium text-sky-700 dark:text-sky-400">
              {srv.ip}
            </span>{' '}
            · {srv.model} · {srv.os}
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
                aria-label="Move card up"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-900/[0.05] hover:text-sky-600 disabled:opacity-25 dark:hover:bg-white/10"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={onMoveDown}
                title="Move down"
                aria-label="Move card down"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-900/[0.05] hover:text-sky-600 disabled:opacity-25 dark:hover:bg-white/10"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleCopySsh}
            title={`Copy: ${sshCmd}`}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-900/[0.05] hover:text-sky-600 dark:text-slate-400 dark:hover:bg-white/10"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Terminal className="h-3.5 w-3.5" />
            )}
          </button>
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(srv)}
              title="Edit mini server"
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-900/[0.05] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Telemetry Tray: stacked & balanced on mobile, side-by-side on desktop */}
      <div className="glass-inset mt-4 flex flex-col gap-3.5 rounded-2xl p-3.5 sm:mt-5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4">
        <div className="grid grid-cols-3 justify-items-center gap-2 sm:flex sm:items-center sm:gap-4">
          <RingGauge
            percent={srv.cpuPercent}
            color={srv.cpuPercent > 75 ? '#f59e0b' : '#0ea5e9'}
            size={58}
            strokeWidth={5}
            sublabel="CPU"
          />
          <RingGauge
            percent={memPct}
            color="#6366f1"
            size={58}
            strokeWidth={5}
            sublabel="RAM"
          />
          <RingGauge
            percent={diskPct}
            color="#10b981"
            size={58}
            strokeWidth={5}
            sublabel="DISK"
          />
        </div>

        {/* Temp / Ping / Uptime: 3-col stat bar on mobile, right-aligned rows on sm+ */}
        <div className="grid grid-cols-3 divide-x divide-slate-200/70 border-t border-slate-200/70 pt-3 text-center text-xs dark:divide-white/10 dark:border-white/10 sm:block sm:space-y-1 sm:divide-x-0 sm:border-t-0 sm:pt-0 sm:text-right">
          <div className="flex flex-col items-center gap-0.5 px-1 sm:flex-row sm:items-center sm:justify-end sm:gap-1.5 sm:px-0">
            <span className="text-[10.5px] text-slate-400 sm:text-xs">Temp</span>
            <span
              className={`font-mono-tabular font-semibold ${
                tInfo.tone === 'emerald'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : tInfo.tone === 'amber'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {srv.tempC}°C
            </span>
          </div>

          <div className="flex flex-col items-center gap-0.5 px-1 sm:flex-row sm:items-center sm:justify-end sm:gap-1.5 sm:px-0">
            <span className="text-[10.5px] text-slate-400 sm:text-xs">Ping</span>
            <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
              {srv.latencyMs} ms
            </span>
          </div>

          <div className="flex flex-col items-center gap-0.5 px-1 sm:flex-row sm:items-center sm:justify-end sm:gap-1.5 sm:px-0">
            <span className="text-[10.5px] text-slate-400 sm:text-xs">Uptime</span>
            <span className="font-mono-tabular font-medium text-slate-600 dark:text-slate-300">
              {formatShortUptime(srv.uptimeSeconds)}
            </span>
          </div>
        </div>
      </div>

      {/* Services & Container Count */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 sm:mt-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Array.isArray(srv.services) ? srv.services : []).map((svc) => (
            <a
              key={`${srv.id}-${svc.name}`}
              href={`${svc.protocol ?? 'http'}://${srv.ip}:${svc.port}${svc.path ?? ''}`}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
            >
              {svc.name}
              <span className="font-mono-tabular text-[10px] text-slate-400">
                :{svc.port}
              </span>
              <ExternalLink className="h-2.5 w-2.5 opacity-60" />
            </a>
          ))}
        </div>
        <span className="font-mono-tabular text-[11px] text-slate-400">
          {srv.containersRunning}/{srv.containersTotal} containers
        </span>
      </div>
    </article>
  )
}
