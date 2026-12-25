import React from 'react'
import {
  Menu,
  Moon,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react'
import type { NavSection } from '../types/dashboard'

interface TopBarProps {
  section: NavSection
  searchQuery: string
  onSearchChange: (value: string) => void
  darkMode: boolean
  onToggleDark: () => void
  onRefresh: () => void
  isRefreshing: boolean
  source: 'live' | 'fallback'
  onOpenMobileMenu: () => void
  lastUpdated: string
  routerModel?: string
  routerIp?: string
}

const SECTION_META: Record<NavSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Router & Homelab Overview',
    subtitle: 'Ruijie RG-MA3036 (IPQ5018) · ArmLogin Mini Server Fleet',
  },
  servers: {
    title: 'Mini Servers (ArmLogin)',
    subtitle: 'LAN mini server node fleet health, metrics & services',
  },
  network: {
    title: 'Network & Connected Clients',
    subtitle: 'WAN (PPPoE) / LAN Bridge interfaces and active DHCP leases',
  },
  system: {
    title: 'System Processes & Logs',
    subtitle: 'Running OpenWrt daemons, storage mounts, and live logread stream',
  },
  settings: {
    title: 'Connection & Deployment',
    subtitle: 'Configure 192.168.20.100:8088 API, quick apps, and LuCI installation',
  },
}

export const TopBar: React.FC<TopBarProps> = ({
  section,
  searchQuery,
  onSearchChange,
  darkMode,
  onToggleDark,
  onRefresh,
  isRefreshing,
  source,
  onOpenMobileMenu,
  lastUpdated,
  routerModel,
  routerIp,
}) => {
  const baseMeta = SECTION_META[section]
  const meta = {
    title: baseMeta.title,
    subtitle:
      section === 'overview' && routerModel
        ? `${routerModel} · ArmLogin Mini Server Fleet`
        : section === 'settings' && routerIp
          ? `Configure ${routerIp} API, quick apps, and LuCI installation`
          : baseMeta.subtitle,
  }

  return (
    <header className="glass-panel sticky top-3 z-20 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900/[0.04] text-slate-700 hover:bg-slate-900/[0.08] dark:bg-white/[0.06] dark:text-slate-200 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white sm:text-base">
            {meta.title}
          </h2>
          <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
            {meta.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        {/* Global Search */}
        <div className="relative hidden md:block">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search servers, IPs, logs..."
            className="w-48 rounded-xl border border-slate-200/80 bg-white/70 py-1.5 pr-3 pl-8 text-xs text-slate-800 placeholder-slate-400 outline-none transition-all focus:w-60 focus:border-sky-400 focus:ring-2 focus:ring-sky-500/15 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-100 dark:placeholder-slate-500"
          />
        </div>

        {/* Status Badge */}
        <div
          title={source === 'live' ? `Connected · Synced ${lastUpdated}` : `Last synced ${lastUpdated}`}
          className="hidden items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/70 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 sm:flex"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              source === 'live'
                ? 'bg-emerald-500 animate-pulse-dot'
                : 'bg-sky-500 animate-pulse-dot'
            }`}
          />
          <span className="font-mono-tabular text-[11px]">{lastUpdated}</span>
        </div>

        {/* Manual Refresh */}
        <button
          type="button"
          onClick={onRefresh}
          title={`Last synced: ${lastUpdated}`}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-600 transition-colors hover:bg-white hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10"
          aria-label="Refresh telemetry"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-sky-500' : ''}`} />
        </button>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={onToggleDark}
          title={darkMode ? 'Switch to Crisp Light Glass' : 'Switch to Dark Glass'}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-600 transition-colors hover:bg-white hover:text-amber-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10"
          aria-label="Toggle color theme"
        >
          {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  )
}
