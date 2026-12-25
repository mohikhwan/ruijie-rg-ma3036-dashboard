import React from 'react'
import {
  Activity,
  Camera,
  Cpu,
  ExternalLink,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Network,
  Router,
  Server,
  Settings,
  Shield,
  Terminal,
  X,
} from 'lucide-react'
import type { NavSection } from '../types/dashboard'

interface SidebarProps {
  active: NavSection
  onSelect: (section: NavSection) => void
  routerIp: string
  hostname: string
  firmwareVersion?: string
  onlineServers: number
  totalServers: number
  onlineCameras: number
  totalCameras: number
  source: 'live' | 'fallback'
  mobileOpen: boolean
  onCloseMobile: () => void
  routerUrl: string
  username?: string
  onLogout: () => void
}

const NAV_ITEMS: {
  id: NavSection
  label: string
  icon: React.FC<{ className?: string }>
  badgeKey?: 'servers' | 'cameras'
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'servers', label: 'Mini Servers', icon: Server, badgeKey: 'servers' },
  { id: 'cameras', label: 'IP Cameras', icon: Camera, badgeKey: 'cameras' },
  { id: 'network', label: 'Network & Clients', icon: Network },
  { id: 'system', label: 'System & Logs', icon: Activity },
  { id: 'settings', label: 'Connection', icon: Settings },
]

export const Sidebar: React.FC<SidebarProps> = ({
  active,
  onSelect,
  routerIp,
  hostname,
  firmwareVersion,
  onlineServers,
  totalServers,
  onlineCameras,
  totalCameras,
  source,
  mobileOpen,
  onCloseMobile,
  routerUrl,
  username,
  onLogout,
}) => {
  const baseRouter = routerUrl.replace(/\/+$/, '')
  const routerHostOnly = baseRouter.replace(/:\d+$/, '')
  const fwTag = firmwareVersion?.match(/\d+\.\d+(?:\.\d+)?/)?.[0] || 'OpenWrt'

  const luciLinks = [
    { label: 'Routing', href: `${baseRouter}/cgi-bin/luci/admin/status/routes`, icon: Network },
    { label: 'Firewall', href: `${baseRouter}/cgi-bin/luci/admin/network/firewall`, icon: Shield },
    { label: 'Interfaces', href: `${baseRouter}/cgi-bin/luci/admin/network/network`, icon: Cpu },
    ...(baseRouter.includes(':8088')
      ? [{ label: 'Ruijie Web', href: `${routerHostOnly}/`, icon: Terminal }]
      : [{ label: 'Terminal', href: `${routerHostOnly}:7681`, icon: Terminal }]),
    { label: 'LuCI Admin', href: `${baseRouter}/cgi-bin/luci/admin/status/overview`, icon: HardDrive },
  ]

  const content = (
    <aside className="flex h-full w-full flex-col p-4">
      {/* Brand Identity */}
      <div className="mb-4 flex shrink-0 items-center justify-between px-2 pt-0.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-600 text-white shadow-md shadow-sky-500/25">
            <Router className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                {hostname}
              </h1>
            </div>
            <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
              {routerIp}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Navigation Region */}
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {/* Navigation Section */}
        <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
          Dashboard
        </div>
        <nav className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = active === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelect(item.id)
                  onCloseMobile()
                }}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
                  isActive
                    ? 'bg-sky-500/12 text-sky-700 shadow-[inset_0_0_0_1px_rgba(14,165,233,0.22)] dark:bg-sky-400/15 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 transition-colors ${
                      isActive
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                    }`}
                  />
                  {item.label}
                </span>
                {item.badgeKey === 'servers' && (
                  <span
                    className={`font-mono-tabular rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isActive
                        ? 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200'
                        : 'bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {onlineServers}/{totalServers}
                  </span>
                )}
                {item.badgeKey === 'cameras' && (
                  <span
                    className={`font-mono-tabular rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isActive
                        ? 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200'
                        : 'bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {onlineCameras}/{totalCameras}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* LuCI Direct Shortcuts */}
        <div className="mt-5 mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
          OpenWrt LuCI
        </div>
        <div className="space-y-0.5 pb-1">
          {luciLinks.map((link) => {
            const Icon = link.icon
            return (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-between rounded-xl px-3 py-1.5 text-[12.5px] font-medium text-slate-500 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-3.5 w-3.5 text-slate-400 group-hover:text-sky-500" />
                  {link.label}
                </span>
                <ExternalLink className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" />
              </a>
            )
          })}
        </div>
      </div>

      {/* Footer Status Card */}
      <div className="glass-inset mt-3 shrink-0 rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                source === 'live'
                  ? 'bg-emerald-500 animate-pulse-dot'
                  : 'bg-amber-500 animate-pulse-dot'
              }`}
            />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {source === 'live' ? 'Router Connected' : 'Standby Telemetry'}
            </span>
          </div>
          <span className="font-mono-tabular text-[10px] font-medium text-slate-400">
            {fwTag}
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {source === 'live'
            ? `Streaming live metrics from ${routerIp} & mini servers.`
            : `Waiting for /cgi-bin/dashboard-api on ${routerIp}.`}
        </p>
        <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2.5 dark:border-white/10">
          <span className="truncate font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
            Signed in: <strong className="text-slate-700 dark:text-slate-200">{username || 'admin'}</strong>
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
          >
            <LogOut className="h-3 w-3" />
            Logout
          </button>
        </div>
      </div>
    </aside>
  )

  return (
    <>
      {/* Desktop Frosted Sidebar */}
      <div className="glass-panel-strong hidden lg:fixed lg:inset-y-4 lg:left-4 lg:z-30 lg:flex lg:w-[256px] lg:flex-col lg:overflow-hidden lg:rounded-3xl">
        {content}
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="glass-panel-strong relative z-10 flex h-full w-[264px] flex-col overflow-hidden shadow-2xl">
            {content}
          </div>
        </div>
      )}
    </>
  )
}
