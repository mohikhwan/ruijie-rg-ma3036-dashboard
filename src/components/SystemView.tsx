import React, { useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ExternalLink,
  HardDrive,
  Info,
  TerminalSquare,
  XCircle,
} from 'lucide-react'
import type { DashboardSnapshot, SystemLogEntry } from '../types/dashboard'

interface SystemViewProps {
  snapshot: DashboardSnapshot
  routerUrl: string
  searchQuery: string
}

export const SystemView: React.FC<SystemViewProps> = ({
  snapshot,
  routerUrl,
  searchQuery,
}) => {
  const [logFilter, setLogFilter] = useState<'all' | SystemLogEntry['level']>('all')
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

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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
