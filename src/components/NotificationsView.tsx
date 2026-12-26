import React, { useEffect, useState } from 'react'
import { Bell, CheckCircle2, Clock, Save, Send, ShieldAlert } from 'lucide-react'
import type { AlertConfig, DashboardSettings } from '../types/dashboard'
import { DEFAULT_ALERT_CONFIG, fetchAlertConfig, saveAlertConfig, sendTestAlert } from '../services/api'

interface NotificationsViewProps {
  settings: DashboardSettings
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({ settings }) => {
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
          ? 'Alerts saved & 24/7 cron monitor enabled (every 5 min).'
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

  const enabledRulesCount = [
    alertCfg.notifyOfflineServers,
    alertCfg.notifyOfflineCameras,
    alertCfg.notifyWanDown,
    alertCfg.notifyNewDevice,
    alertCfg.notifyIspDegraded,
  ].filter(Boolean).length

  return (
    <div className="space-y-5">
      {/* Status Overview Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Monitor Status</span>
            <CheckCircle2
              className={`h-4 w-4 ${alertCfg.enabled ? 'text-emerald-500' : 'text-slate-400'}`}
            />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                alertCfg.enabled ? 'bg-emerald-500 animate-pulse-dot' : 'bg-slate-400'
              }`}
            />
            <span className="text-base font-semibold text-slate-900 dark:text-white">
              {alertCfg.enabled ? 'Active (24/7 Cron)' : 'Paused'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Runs natively on router even when browser is closed
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Delivery Channel</span>
            <Bell className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-base font-semibold capitalize text-slate-900 dark:text-white">
            {alertCfg.provider === 'telegram'
              ? 'Telegram Bot'
              : alertCfg.provider === 'discord'
                ? 'Discord Webhook'
                : 'ntfy Push'}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {alertCfg.provider === 'telegram' && alertCfg.telegramThreadId
              ? `Forum Topic Thread #${alertCfg.telegramThreadId}`
              : 'Deduplicated trigger & recovery notices'}
          </p>
        </div>

        <div className="glass-panel rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Alert Rules</span>
            <Clock className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
              {enabledRulesCount}
            </span>
            <span className="text-xs text-slate-400">/ 5 triggers · every 5m</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Thermal, offline nodes, WAN, ISP loss &amp; intruders
          </p>
        </div>
      </div>

      {/* Main Webhook & Bot Settings Form */}
      <form onSubmit={handleSaveAlerts} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Telegram Bot &amp; Webhook Notifications
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Background Lua monitor (/usr/sbin/dashboard-alert-monitor) checking health every 5 minutes
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/80 bg-white/75 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200">
            <input
              type="checkbox"
              checked={alertCfg.enabled}
              onChange={(e) => setAlertCfg({ ...alertCfg, enabled: e.target.checked })}
              className="h-4 w-4 rounded accent-sky-600"
            />
            Enable 24/7 Monitor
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

        {/* Trigger Checkboxes */}
        <div className="mt-5 border-t border-slate-200/70 pt-4 dark:border-white/10">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
            Alert Triggers
          </div>
          <div className="grid grid-cols-1 gap-2.5 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-3 dark:text-slate-300">
            <label className="glass-inset inline-flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5">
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
            <label className="glass-inset inline-flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5">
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
            <label className="glass-inset inline-flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5">
              <input
                type="checkbox"
                checked={alertCfg.notifyWanDown}
                onChange={(e) => setAlertCfg({ ...alertCfg, notifyWanDown: e.target.checked })}
                className="rounded accent-sky-600"
              />
              Notify WAN Down / Outage
            </label>
            <label className="glass-inset inline-flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5">
              <input
                type="checkbox"
                checked={alertCfg.notifyNewDevice}
                onChange={(e) => setAlertCfg({ ...alertCfg, notifyNewDevice: e.target.checked })}
                className="rounded accent-sky-600"
              />
              Notify New / Unknown Device
            </label>
            <label className="glass-inset inline-flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5">
              <input
                type="checkbox"
                checked={alertCfg.notifyIspDegraded}
                onChange={(e) =>
                  setAlertCfg({ ...alertCfg, notifyIspDegraded: e.target.checked })
                }
                className="rounded accent-sky-600"
              />
              Notify ISP Packet Loss / Latency
            </label>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-white/10">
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
              {savingAlerts ? 'Saving...' : 'Save Notifications'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
