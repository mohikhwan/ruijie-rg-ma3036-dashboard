import React, { useState } from 'react'
import { Check, RotateCcw, Save, Wifi } from 'lucide-react'
import type { DashboardSettings } from '../types/dashboard'
import { DEFAULT_QUICK_APPS } from '../services/mockData'

interface SettingsViewProps {
  settings: DashboardSettings
  onUpdateSettings: (next: DashboardSettings) => void
  source: 'live' | 'fallback'
  liveError?: string
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  source,
  liveError,
}) => {
  const [draft, setDraft] = useState<DashboardSettings>(settings)
  const [savedNotice, setSavedNotice] = useState(false)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    onUpdateSettings(draft)
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 1800)
  }

  return (
    <div className="space-y-5">
      {/* Router API Connection Settings */}
      <form onSubmit={handleSave} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                OpenWrt API Connection
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Status:{' '}
                <strong className="text-slate-700 dark:text-slate-200">
                  {source === 'live' ? 'Connected to OpenWrt' : 'Awaiting Router API'}
                </strong>
                {liveError ? ` · ${liveError}` : ''}
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-500"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {savedNotice ? 'Saved' : 'Save Settings'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">OpenWrt Router URL</span>
            <input
              value={draft.routerUrl}
              onChange={(e) => setDraft({ ...draft, routerUrl: e.target.value })}
              placeholder="http://192.168.1.1:8088"
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Refresh Interval</span>
            <select
              value={draft.pollIntervalMs}
              onChange={(e) => setDraft({ ...draft, pollIntervalMs: Number(e.target.value) })}
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900"
            >
              <option value={2000}>Every 2 seconds</option>
              <option value={3000}>Every 3 seconds</option>
              <option value={5000}>Every 5 seconds</option>
              <option value={10000}>Every 10 seconds</option>
            </select>
          </label>
        </div>

        {/* Editable Quick Apps */}
        <div className="mt-6 border-t border-slate-200/70 pt-5 dark:border-white/10">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Quick Services Dock URLs
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize links for Ruijie eWeb, LuCI Admin, Interfaces, Firewall, and Logs
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDraft({ ...draft, quickApps: DEFAULT_QUICK_APPS })}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-900/5"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {draft.quickApps.map((app, idx) => (
              <div key={app.id} className="glass-inset flex items-center gap-3 rounded-2xl p-3">
                <div className="w-28 shrink-0">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {app.name}
                  </div>
                  <div className="text-[10.5px] text-slate-400">{app.subtitle}</div>
                </div>
                <input
                  value={app.url}
                  onChange={(e) => {
                    const nextApps = [...draft.quickApps]
                    nextApps[idx] = { ...app, url: e.target.value }
                    setDraft({ ...draft, quickApps: nextApps })
                  }}
                  className="font-mono-tabular w-full rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-1.5 text-[11px] outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </div>
            ))}
          </div>
        </div>
      </form>
    </div>
  )
}
