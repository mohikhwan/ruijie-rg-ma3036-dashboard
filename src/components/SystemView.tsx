import React, { useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Download,
  ExternalLink,
  HardDrive,
  Info,
  Power,
  RefreshCw,
  TerminalSquare,
  Upload,
  XCircle,
} from 'lucide-react'
import type { DashboardSnapshot, SystemLogEntry } from '../types/dashboard'

interface SystemViewProps {
  snapshot: DashboardSnapshot
  routerUrl: string
  searchQuery: string
  onReconnectWan?: () => Promise<void>
  onRebootRouter?: () => Promise<void>
  onExportBackup?: () => Promise<void>
  onImportBackup?: (backup: Record<string, unknown>) => Promise<void>
}

export const SystemView: React.FC<SystemViewProps> = ({
  snapshot,
  routerUrl,
  searchQuery,
  onReconnectWan,
  onRebootRouter,
  onExportBackup,
  onImportBackup,
}) => {
  const [logFilter, setLogFilter] = useState<'all' | SystemLogEntry['level']>('all')
  const [confirmAction, setConfirmAction] = useState<'wan' | 'reboot' | null>(null)
  const [busyAction, setBusyAction] = useState<'wan' | 'reboot' | null>(null)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const baseRouter = routerUrl.replace(/\/+$/, '')

  const filteredProcesses = snapshot.processes.filter((proc) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      proc.command.toLowerCase().includes(q) ||
      String(proc.pid).includes(q) ||
      proc.user.toLowerCase().includes(q)
    )
  })

  const filteredLogs = snapshot.logs.filter((log) => {
    if (logFilter !== 'all' && log.level !== logFilter) return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      log.daemon.toLowerCase().includes(q) ||
      log.message.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-5">
      {/* Router Quick Controls & Backup/Restore Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {(onReconnectWan || onRebootRouter) && (
          <section className="glass-panel flex flex-col justify-between gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:px-5 sm:py-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Router Quick Controls
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Safe maintenance actions on {snapshot.system.model} ({snapshot.system.routerIp})
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {confirmAction === 'wan' ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs">
                  <span className="font-medium text-amber-800 dark:text-amber-300">
                    Reconnect WAN?
                  </span>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction('wan')
                      await onReconnectWan?.()
                      setBusyAction(null)
                      setConfirmAction(null)
                    }}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-500"
                  >
                    {busyAction === 'wan' ? 'Running...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-900/5"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                onReconnectWan && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('wan')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-amber-400/60 hover:text-amber-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reconnect WAN
                  </button>
                )
              )}

              {confirmAction === 'reboot' ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs">
                  <span className="font-medium text-rose-700 dark:text-rose-300">
                    Reboot router now?
                  </span>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction('reboot')
                      await onRebootRouter?.()
                      setBusyAction(null)
                      setConfirmAction(null)
                    }}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-500"
                  >
                    {busyAction === 'reboot' ? 'Rebooting...' : 'Confirm Reboot'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-900/5"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                onRebootRouter && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('reboot')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-500/15 dark:text-rose-400"
                  >
                    <Power className="h-3.5 w-3.5" />
                    Reboot Router
                  </button>
                )
              )}
            </div>
          </section>
        )}

        {/* Backup & Restore Configuration */}
        {(onExportBackup || onImportBackup) && (
          <section className="glass-panel flex flex-col justify-between gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:px-5 sm:py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <Download className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Backup &amp; Restore Configuration
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Export or restore servers, cameras, notifications &amp; settings as JSON
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onExportBackup && (
                <button
                  type="button"
                  disabled={exporting}
                  onClick={async () => {
                    setExporting(true)
                    await onExportBackup()
                    setExporting(false)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exporting ? 'Exporting...' : 'Export JSON'}
                </button>
              )}

              {onImportBackup && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setImporting(true)
                      try {
                        const text = await file.text()
                        const parsed = JSON.parse(text) as Record<string, unknown>
                        await onImportBackup(parsed)
                      } catch {
                        // Invalid JSON handled silently / via toast
                      } finally {
                        setImporting(false)
                        if (fileInputRef.current) fileInputRef.current.value = ''
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {importing ? 'Restoring...' : 'Restore JSON'}
                  </button>
                </>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Storage Mounts */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-sky-500" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Router Storage &amp; Partitions
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                eMMC &amp; tmpfs mounts on {snapshot.system.model}
              </p>
            </div>
          </div>
          <a
            href={`${baseRouter}/cgi-bin/luci/admin/system/mounts`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            Mount Points <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {snapshot.storage.map((mount) => (
            <div key={mount.mount} className="glass-inset rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-white">
                  {mount.mount}
                </span>
                <span className="rounded-md bg-slate-900/[0.05] px-2 py-0.5 font-mono-tabular text-[10px] text-slate-500 dark:bg-white/10 dark:text-slate-300">
                  {mount.filesystem}
                </span>
              </div>
              <p className="font-mono-tabular mt-0.5 text-[11px] text-slate-400">{mount.device}</p>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                  {mount.usedGb} / {mount.totalGb} GB
                </span>
                <span className="font-mono-tabular text-slate-400">{mount.percent}%</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-500"
                  style={{ width: `${mount.percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Running Processes + System Log Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Processes */}
        <section className="glass-panel rounded-3xl p-5 sm:p-6 xl:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Activity className="h-5 w-5 text-indigo-500" />
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Top OpenWrt Processes
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sorted by CPU &amp; resident memory
                </p>
              </div>
            </div>
            <a
              href={`${baseRouter}/cgi-bin/luci/admin/status/processes`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              All Processes <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 text-[11px] uppercase tracking-wider text-slate-400 dark:border-white/10">
                  <th className="pb-2.5 font-semibold">PID</th>
                  <th className="pb-2.5 font-semibold">Command</th>
                  <th className="pb-2.5 text-right font-semibold">CPU</th>
                  <th className="pb-2.5 text-right font-semibold">RAM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-white/[0.06]">
                {filteredProcesses.map((proc) => (
                  <tr key={proc.pid}>
                    <td className="font-mono-tabular py-2.5 pr-3 text-slate-400">{proc.pid}</td>
                    <td className="max-w-[260px] truncate py-2.5 pr-3 font-mono-tabular text-[11.5px] text-slate-800 dark:text-slate-200">
                      {proc.command}
                    </td>
                    <td className="font-mono-tabular py-2.5 pr-3 text-right font-semibold text-sky-600 dark:text-sky-400">
                      {proc.cpuPercent.toFixed(1)}%
                    </td>
                    <td className="font-mono-tabular py-2.5 text-right text-slate-600 dark:text-slate-300">
                      {proc.memMb} MB
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* System Log */}
        <section className="glass-panel rounded-3xl p-5 sm:p-6 xl:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <TerminalSquare className="h-5 w-5 text-emerald-500" />
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  System Log (logread)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Recent daemon &amp; kernel events
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-slate-900/[0.05] p-1 dark:bg-white/[0.06]">
              {(['all', 'info', 'warn', 'err'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLogFilter(lvl)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold uppercase transition-colors ${
                    logFilter === lvl
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-white/15 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {filteredLogs.map((log) => (
              <div
                key={log.id}
                className="glass-inset flex items-start gap-2.5 rounded-2xl p-3 text-xs"
              >
                {log.level === 'err' ? (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                ) : log.level === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                ) : (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-100">
                      {log.daemon}
                    </span>
                    <span className="font-mono-tabular text-[10.5px] text-slate-400">
                      {log.timestamp}
                    </span>
                  </div>
                  <p className="mt-0.5 break-words text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {log.message}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
