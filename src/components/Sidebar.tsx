import React from 'react'
import {
  Activity,
  Bell,
  Camera,
  Cpu,
  ExternalLink,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Router,
  Server,
  Settings,
  Shield,
  Terminal,
  X,
} from 'lucide-react'
import type { NavSection } from '../types/dashboard'

const GITHUB_REPO_URL = 'https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard'

const GitHubMark: React.FC<{ className?: string }> = ({ className = 'h-3.5 w-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
  </svg>
)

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
  collapsed: boolean
  onToggleCollapse: () => void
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
  { id: 'notifications', label: 'Notifications', icon: Bell },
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
  collapsed,
  onToggleCollapse,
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
    { label: 'GitHub Repo', href: GITHUB_REPO_URL, icon: GitHubMark },
  ]

  const renderContent = (isCollapsed: boolean) => (
    <aside
      className={`flex h-full w-full flex-col overflow-x-hidden ${
        isCollapsed ? 'px-2 py-3' : 'p-4'
      }`}
    >
      {/* Brand Identity */}
      <div
        className={`flex shrink-0 items-center pt-0.5 ${
          isCollapsed ? 'mb-3 flex-col gap-2' : 'mb-4 justify-between px-2'
        }`}
      >
        <div
          className={`flex min-w-0 items-center ${isCollapsed ? 'justify-center' : 'gap-3'}`}
          title={isCollapsed ? `${hostname} (${routerIp})` : undefined}
        >
          <div
            className={`flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-500 to-indigo-600 text-white shadow-md shadow-sky-500/25 ${
              isCollapsed ? 'h-9 w-9' : 'h-10 w-10'
            }`}
          >
            <Router className={isCollapsed ? 'h-4.5 w-4.5' : 'h-5 w-5'} />
          </div>
          {!isCollapsed && (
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
          )}
        </div>

        {/* Desktop Collapse / Expand Button */}
        <button
          type="button"
          onClick={onToggleCollapse}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white lg:flex"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>

        {/* Mobile Close Button */}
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
      <div
        className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden ${
          isCollapsed ? 'no-scrollbar' : 'pr-0.5'
        }`}
      >
        {/* Navigation Section */}
        {isCollapsed ? (
          <div className="mx-2 mb-2 border-t border-slate-200/70 dark:border-white/10" />
        ) : (
          <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
            Dashboard
          </div>
        )}
        <nav className={isCollapsed ? 'space-y-1' : 'space-y-0.5'}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const isActive = active === item.id
            const badgeText =
              item.badgeKey === 'servers'
                ? `${onlineServers}/${totalServers}`
                : item.badgeKey === 'cameras'
                  ? `${onlineCameras}/${totalCameras}`
                  : null
            const compactCount =
              item.badgeKey === 'servers'
                ? totalServers
                : item.badgeKey === 'cameras'
                  ? totalCameras
                  : null

            return (
              <button
                key={item.id}
                type="button"
                title={
                  isCollapsed
                    ? badgeText
                      ? `${item.label} (${badgeText})`
                      : item.label
                    : undefined
                }
                aria-label={item.label}
                onClick={() => {
                  onSelect(item.id)
                  onCloseMobile()
                }}
                className={`group relative flex items-center rounded-xl text-[13px] font-medium transition-all ${
                  isCollapsed
                    ? 'mx-auto h-9 w-9 justify-center p-0'
                    : 'w-full justify-between px-3 py-2'
                } ${
                  isActive
                    ? 'bg-sky-500/12 text-sky-700 shadow-[inset_0_0_0_1px_rgba(14,165,233,0.22)] dark:bg-sky-400/15 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-900/[0.04] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white'
                }`}
              >
                <span className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      isActive
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </span>

                {isCollapsed && compactCount !== null && compactCount > 0 && (
                  <span className="font-mono-tabular pointer-events-none absolute top-0.5 right-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-sky-500 px-1 text-[8.5px] leading-none font-bold text-white shadow-xs">
                    {compactCount}
                  </span>
                )}

                {!isCollapsed && badgeText && (
                  <span
                    className={`font-mono-tabular rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      isActive
                        ? 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200'
                        : 'bg-slate-200/70 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* LuCI Direct Shortcuts */}
        {isCollapsed ? (
          <div className="mx-2 my-2 border-t border-slate-200/70 dark:border-white/10" />
        ) : (
          <div className="mt-5 mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
            OpenWrt LuCI
          </div>
        )}
        <div className={isCollapsed ? 'space-y-0.5 pb-1' : 'space-y-0.5 pb-1'}>
          {luciLinks.map((link) => {
            const Icon = link.icon
            return (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                title={isCollapsed ? `${link.label} (OpenWrt LuCI)` : undefined}
                aria-label={link.label}
                className={`group flex items-center rounded-xl text-[12.5px] font-medium text-slate-500 transition-colors hover:bg-slate-900/[0.04] hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-200 ${
                  isCollapsed
                    ? 'mx-auto h-8 w-8 justify-center p-0'
                    : 'justify-between px-3 py-1.5'
                }`}
              >
                <span className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                  <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-sky-500" />
                  {!isCollapsed && <span className="truncate">{link.label}</span>}
                </span>
                {!isCollapsed && (
                  <ExternalLink className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-60" />
                )}
              </a>
            )
          })}
        </div>
      </div>

      {/* Footer Status Card */}
      {isCollapsed ? (
        <div className="glass-inset mt-2 flex shrink-0 flex-col items-center gap-1.5 rounded-2xl py-2">
          <div
            title={
              source === 'live'
                ? `Router Connected (${routerIp} · ${fwTag})`
                : `Standby Telemetry (${routerIp})`
            }
            className="relative flex h-8 w-8 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300"
          >
            <Router className="h-4 w-4" />
            <span className="absolute top-0.5 right-0.5 flex h-2.5 w-2.5">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                  source === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                  source === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </span>
          </div>
          <div className="w-6 border-t border-slate-200/70 dark:border-white/10" />
          <button
            type="button"
            onClick={onLogout}
            title={`Logout (${username || 'admin'})`}
            aria-label="Logout"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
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
              Signed in:{' '}
              <strong className="text-slate-700 dark:text-slate-200">{username || 'admin'}</strong>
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
      )}
    </aside>
  )

  return (
    <>
      {/* Desktop Frosted Sidebar */}
      <div
        className={`glass-panel-strong hidden transition-[width] duration-200 ease-out lg:fixed lg:inset-y-4 lg:left-4 lg:z-30 lg:flex lg:flex-col lg:overflow-hidden lg:rounded-3xl ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-[256px]'
        }`}
      >
        {renderContent(collapsed)}
      </div>

      {/* Mobile Drawer (always expanded) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="glass-panel-strong relative z-10 flex h-full w-[264px] flex-col overflow-hidden shadow-2xl">
            {renderContent(false)}
          </div>
        </div>
      )}
    </>
  )
}
