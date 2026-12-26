import React, { useEffect, useRef, useState } from 'react'
import { Bell, Check, Copy, Download, RotateCcw, Save, Send, Server, Terminal, Upload, Wifi } from 'lucide-react'
import type { AlertConfig, DashboardSettings } from '../types/dashboard'
import { DEFAULT_QUICK_APPS } from '../services/mockData'
import { DEFAULT_ALERT_CONFIG, fetchAlertConfig, saveAlertConfig, sendTestAlert } from '../services/api'

interface SettingsViewProps {
  settings: DashboardSettings
  onUpdateSettings: (next: DashboardSettings) => void
  onExportBackup: () => Promise<void>
  onImportBackup: (backup: Record<string, unknown>) => Promise<void>
  source: 'live' | 'fallback'
  liveError?: string
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  source,
  liveError,
}) => {
  const [draft, setDraft] = useState<DashboardSettings>(settings)
  const [savedNotice, setSavedNotice] = useState(false)
  const [copiedDeploy, setCopiedDeploy] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [alertCfg, setAlertCfg] = useState<AlertConfig>(DEFAULT_ALERT_CONFIG)
  const [savingAlerts, setSavingAlerts] = useState(false)
  const [testingAlert, setTestingAlert] = useState(false)
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null)

  useEffect(() => {
    void fetchAlertConfig(settings).then(setAlertCfg)
  }, [settings])

  const handleSaveAlerts = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingAlerts(true)
    setAlertFeedback(null)
    const res = await saveAlertConfig(settings, alertCfg)
    setAlertFeedback(
      res.ok
        ? alertCfg.enabled
          ? 'Alerts saved & cron monitor enabled (every 5 min).'
          : 'Alerts saved (cron monitor paused).'
        : 'Failed to save alert settings.'
    )
    setSavingAlerts(false)
  }

  const handleTestAlert = async () => {
    setTestingAlert(true)
    setAlertFeedback(null)
    await saveAlertConfig(settings, alertCfg)
    const res = await sendTestAlert(settings)
    setAlertFeedback(res.ok ? `Test sent: ${res.message}` : `Error: ${res.message}`)
    setTestingAlert(false)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    onUpdateSettings(draft)
    setSavedNotice(true)
    setTimeout(() => setSavedNotice(false), 1800)
  }

  const currentOrigin =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
      ? window.location.origin
      : settings.routerUrl.replace(/\/+$/, '') || 'http://192.168.1.1:8088'
  const currentHost = currentOrigin.replace(/^https?:\/\//, '').replace(/:\d+$/, '')
  const deployCmd = `./deploy/install-ruijie.sh admin@${currentHost}`

  const copyDeploy = () => {
    navigator.clipboard?.writeText(deployCmd)
    setCopiedDeploy(true)
    setTimeout(() => setCopiedDeploy(false), 1600)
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

      {/* Alerts & Webhook Notifications Card */}
      <form onSubmit={handleSaveAlerts} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Thermal &amp; Offline Alerts (Cron Webhook)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Runs on router every 5 min · Sends Telegram, ntfy, or Discord alerts on overheat or offline nodes
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={alertCfg.enabled}
              onChange={(e) => setAlertCfg({ ...alertCfg, enabled: e.target.checked })}
              className="h-4 w-4 rounded accent-sky-600"
            />
            Enable Monitor
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Provider</span>
            <select
              value={alertCfg.provider}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, provider: e.target.value as AlertConfig['provider'] })
              }
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-slate-900"
            >
              <option value="telegram">Telegram Bot</option>
              <option value="ntfy">ntfy.sh / Self-hosted ntfy</option>
              <option value="discord">Discord Webhook</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Mini Server Temp Alert (°C)
            </span>
            <input
              type="number"
              min={50}
              max={95}
              value={alertCfg.tempThresholdC}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, tempThresholdC: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Router Temp Alert (°C)
            </span>
            <input
              type="number"
              min={60}
              max={100}
              value={alertCfg.routerTempThresholdC}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, routerTempThresholdC: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              ISP Packet Loss Alert (%)
            </span>
            <input
              type="number"
              min={5}
              max={100}
              value={alertCfg.packetLossThreshold}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, packetLossThreshold: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <label className="block text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              ISP High Latency Alert (ms)
            </span>
            <input
              type="number"
              min={30}
              max={1000}
              value={alertCfg.ispLatencyThresholdMs}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, ispLatencyThresholdMs: Number(e.target.value) })
              }
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
            />
          </label>

          <div className="hidden md:block" />

          {alertCfg.provider === 'telegram' ? (
            <>
              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Telegram Bot Token
                </span>
                <input
                  type="password"
                  value={alertCfg.telegramBotToken}
                  onChange={(e) =>
                    setAlertCfg({ ...alertCfg, telegramBotToken: e.target.value })
                  }
                  placeholder="123456:ABC-DEF..."
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Telegram Chat ID
                </span>
                <input
                  value={alertCfg.telegramChatId}
                  onChange={(e) =>
                    setAlertCfg({ ...alertCfg, telegramChatId: e.target.value })
                  }
                  placeholder="-100123456789"
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Message Thread ID <span className="font-normal text-slate-400">(optional)</span>
                </span>
                <input
                  value={alertCfg.telegramThreadId}
                  onChange={(e) =>
                    setAlertCfg({ ...alertCfg, telegramThreadId: e.target.value })
                  }
                  placeholder="e.g. 42 (Forum Topic)"
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
                />
              </label>
            </>
          ) : (
            <label className="block text-xs md:col-span-3">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                {alertCfg.provider === 'discord' ? 'Discord Webhook URL' : 'ntfy Topic URL'}
              </span>
              <input
                value={alertCfg.webhookUrl}
                onChange={(e) => setAlertCfg({ ...alertCfg, webhookUrl: e.target.value })}
                placeholder={
                  alertCfg.provider === 'discord'
                    ? 'https://discord.com/api/webhooks/...'
                    : 'https://ntfy.sh/ruijie-homelab-alerts'
                }
                className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs outline-none focus:border-sky-400 dark:border-white/10 dark:bg-white/[0.06]"
              />
            </label>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={alertCfg.notifyOfflineServers}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, notifyOfflineServers: e.target.checked })
              }
              className="rounded accent-sky-600"
            />
            Notify Mini Server Offline
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={alertCfg.notifyOfflineCameras}
              onChange={(e) =>
                setAlertCfg({ ...alertCfg, notifyOfflineCameras: e.target.checked })
              }
              className="rounded accent-sky-600"
            />
            Notify IP Camera Offline
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={alertCfg.notifyWanDown}
              onChange={(e) => setAlertCfg({ ...alertCfg, notifyWanDown: e.target.checked })}
              className="rounded accent-sky-600"
            />
            Notify WAN Down
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={alertCfg.notifyNewDevice}
              onChange={(e) => setAlertCfg({ ...alertCfg, notifyNewDevice: e.target.checked })}
              className="rounded accent-sky-600"
            />
            Notify New / Unknown Device (Intruder)
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={alertCfg.notifyIspDegraded}
              onChange={(e) => setAlertCfg({ ...alertCfg, notifyIspDegraded: e.target.checked })}
              className="rounded accent-sky-600"
            />
            Notify ISP Packet Loss / High Latency
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {alertFeedback || 'Deduplicated: alerts once on trigger and once on recovery.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testingAlert}
              onClick={() => void handleTestAlert()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <Send className="h-3.5 w-3.5" />
              {testingAlert ? 'Sending...' : 'Send Test'}
            </button>
            <button
              type="submit"
              disabled={savingAlerts}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-500"
            >
              <Save className="h-3.5 w-3.5" />
              {savingAlerts ? 'Saving...' : 'Save Alerts'}
            </button>
          </div>
        </div>
      </form>

      {/* Backup & Restore Card */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Backup &amp; Restore Configuration
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Export or restore mini servers, IP cameras, alerts, and dashboard settings as JSON
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={async () => {
                setExporting(true)
                await onExportBackup()
                setExporting(false)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? 'Exporting...' : 'Export JSON'}
            </button>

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
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-sky-400/50 hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
            >
              <Upload className="h-3.5 w-3.5" />
              {importing ? 'Restoring...' : 'Restore JSON'}
            </button>
          </div>
        </div>
      </section>

      {/* Deploy onto Ruijie RG-MA3063 Card */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Deploy Directly to Ruijie RG-MA3063 ({currentHost})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Installs the Dashboard SPA, native Lua/ubus collector, and LuCI menu entry
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-slate-900 px-4 py-3 font-mono-tabular text-xs text-sky-300">
          <code>{deployCmd}</code>
          <button
            type="button"
            onClick={copyDeploy}
            className="shrink-0 rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
          >
            {copiedDeploy ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="glass-inset rounded-2xl p-3.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
              <Server className="h-3.5 w-3.5 text-sky-500" /> Standalone URL
            </div>
            <p className="font-mono-tabular mt-1 text-[11px] text-slate-500">
              {currentOrigin}/dashboard/
            </p>
          </div>
          <div className="glass-inset rounded-2xl p-3.5">
            <div className="font-semibold text-slate-800 dark:text-slate-100">Inside OpenWrt LuCI</div>
            <p className="font-mono-tabular mt-1 text-[11px] text-slate-500">
              Status → Dashboard
            </p>
          </div>
          <div className="glass-inset rounded-2xl p-3.5">
            <div className="font-semibold text-slate-800 dark:text-slate-100">Mini Servers Config</div>
            <p className="font-mono-tabular mt-1 text-[11px] text-slate-500">
              /etc/dashboard/servers.json
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
