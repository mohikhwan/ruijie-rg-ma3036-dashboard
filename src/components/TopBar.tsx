import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ExternalLink,
  Laptop,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Network,
  RefreshCw,
  Search,
  Server,
  Sun,
  TerminalSquare,
  X,
} from 'lucide-react'
import type {
  ArmMiniServer,
  DashboardSnapshot,
  IpCamera,
  NavSection,
  QuickAppLink,
  ThemeMode,
} from '../types/dashboard'

interface TopBarProps {
  section: NavSection
  searchQuery: string
  onSearchChange: (value: string) => void
  themeMode: ThemeMode
  resolvedDark: boolean
  onChangeTheme: (mode: ThemeMode) => void
  onRefresh: () => void
  isRefreshing: boolean
  source: 'live' | 'fallback'
  onOpenMobileMenu: () => void
  lastUpdated: string
  routerModel?: string
  routerIp?: string
  snapshot: DashboardSnapshot
  quickApps: QuickAppLink[]
  onSelectSection: (section: NavSection) => void
  onInspectServer: (server: ArmMiniServer) => void
  onInspectCamera: (camera: IpCamera) => void
  onLogout: () => void
  username?: string
}

const SECTION_META: Record<NavSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Router & Homelab Overview',
    subtitle: 'Ruijie RG-MA3063 (IPQ5018) · Mini Server Fleet',
  },
  servers: {
    title: 'Mini Servers',
    subtitle: 'LAN mini server fleet health, metrics & hosted services',
  },
  cameras: {
    title: 'IP Cameras (CCTV)',
    subtitle: 'LAN IP cameras, RTSP/ONVIF streams & live reachability',
  },
  network: {
    title: 'Network & Connected Clients',
    subtitle: 'WAN (PPPoE) / LAN Bridge interfaces and active DHCP leases',
  },
  system: {
    title: 'System Processes & Logs',
    subtitle: 'Router quick controls, backup/restore, storage mounts & live logread',
  },
  notifications: {
    title: 'Notifications & Alerts',
    subtitle: '24/7 Telegram Bot, ntfy & Discord webhook alert monitor',
  },
  settings: {
    title: 'Connection & Shortcuts',
    subtitle: 'Configure OpenWrt router API, refresh interval, and quick apps',
  },
}

const READ_ALERTS_KEY = 'ruijie_read_alerts_v1'

function loadReadAlertIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_ALERTS_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function saveReadAlertIds(ids: string[]): void {
  try {
    localStorage.setItem(READ_ALERTS_KEY, JSON.stringify(ids))
  } catch {
    // Ignore storage quota errors
  }
}

export const TopBar: React.FC<TopBarProps> = ({
  section,
  searchQuery,
  onSearchChange,
  themeMode,
  resolvedDark,
  onChangeTheme,
  onRefresh,
  isRefreshing,
  source,
  onOpenMobileMenu,
  lastUpdated,
  routerModel,
  routerIp,
  snapshot,
  quickApps,
  onSelectSection,
  onInspectServer,
  onInspectCamera,
  onLogout,
  username,
}) => {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [themeMenuOpen, setThemeMenuOpen] = useState(false)
  const [readAlertIds, setReadAlertIds] = useState<string[]>(() => loadReadAlertIds())
  const headerRef = useRef<HTMLElement>(null)
  const desktopSearchRef = useRef<HTMLInputElement>(null)

  const activeAlerts = useMemo(() => {
    const list: { id: string; title: string; detail: string; severity: 'warn' | 'crit'; target: NavSection }[] = []
    if (snapshot.system.temperatureC >= 80) {
      list.push({
        id: 'router-temp',
        title: `Router high temp (${snapshot.system.temperatureC}°C)`,
        detail: snapshot.system.model,
        severity: 'crit',
        target: 'overview',
      })
    }
    for (const s of snapshot.servers) {
      if (s.status === 'offline') {
        list.push({
          id: `srv-off-${s.id}`,
          title: `${s.name} is offline`,
          detail: s.ip,
          severity: 'crit',
          target: 'servers',
        })
      } else if (s.tempC >= 75) {
        list.push({
          id: `srv-temp-${s.id}`,
          title: `${s.name} hot (${s.tempC}°C)`,
          detail: `${s.ip} · Check cooling`,
          severity: 'warn',
          target: 'servers',
        })
      }
    }
    for (const c of snapshot.cameras ?? []) {
      if (c.status === 'offline') {
        list.push({
          id: `cam-off-${c.id}`,
          title: `${c.name} is offline`,
          detail: c.ip,
          severity: 'crit',
          target: 'cameras',
        })
      }
    }
    if (snapshot.ispHealth) {
      if (snapshot.ispHealth.overallStatus === 'down') {
        list.push({
          id: 'isp-down',
          title: 'ISP uplink unreachable (100% loss)',
          detail: snapshot.isp.provider,
          severity: 'crit',
          target: 'network',
        })
      } else if (snapshot.ispHealth.packetLossPercent >= 20) {
        list.push({
          id: 'isp-loss',
          title: `ISP packet loss ${snapshot.ispHealth.packetLossPercent}%`,
          detail: `Avg ${snapshot.ispHealth.avgLatencyMs}ms · Jitter ${snapshot.ispHealth.avgJitterMs}ms`,
          severity: 'warn',
          target: 'network',
        })
      }
    }
    for (const cl of snapshot.clients ?? []) {
      if (cl.active && cl.trusted === false) {
        list.push({
          id: `new-dev-${cl.mac}`,
          title: `New / untrusted device: ${cl.hostname}`,
          detail: `${cl.ip} · ${cl.mac}${cl.band ? ` · WiFi ${cl.band}` : ''}`,
          severity: 'warn',
          target: 'network',
        })
      }
    }
    return list
  }, [snapshot])

  // Drop read state for alerts that have resolved so future recurrences notify again
  useEffect(() => {
    const activeIds = new Set(activeAlerts.map((a) => a.id))
    setReadAlertIds((prev) => {
      const pruned = prev.filter((id) => activeIds.has(id))
      if (pruned.length !== prev.length) {
        saveReadAlertIds(pruned)
        return pruned
      }
      return prev
    })
  }, [activeAlerts])

  const unreadAlerts = useMemo(
    () => activeAlerts.filter((a) => !readAlertIds.includes(a.id)),
    [activeAlerts, readAlertIds]
  )

  const markAllAlertsRead = () => {
    const allIds = activeAlerts.map((a) => a.id)
    setReadAlertIds(allIds)
    saveReadAlertIds(allIds)
  }

  const baseMeta = SECTION_META[section]
  const meta = {
    title: baseMeta.title,
    subtitle:
      section === 'overview' && routerModel
        ? `${routerModel} · Mini Server Fleet`
        : section === 'settings' && routerIp
          ? `Configure ${routerIp} API, quick apps, and LuCI installation`
          : baseMeta.subtitle,
  }

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
        setAlertsOpen(false)
        setThemeMenuOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false)
        setAlertsOpen(false)
        setThemeMenuOpen(false)
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setDropdownOpen(true)
        if (window.innerWidth < 768) {
          setMobileSearchOpen(true)
        } else {
          desktopSearchRef.current?.focus()
          desktopSearchRef.current?.select()
        }
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [])

  const trimmedQuery = searchQuery.trim().toLowerCase()

  const searchResults = useMemo(() => {
    if (!trimmedQuery) {
      return {
        servers: [],
        cameras: [],
        clients: [],
        interfaces: [],
        processes: [],
        logs: [],
        apps: [],
        total: 0,
      }
    }
    const servers = snapshot.servers
      .filter((s) => {
        const services = Array.isArray(s.services) ? s.services : []
        const tags = Array.isArray(s.tags) ? s.tags : []
        return (
          s.name.toLowerCase().includes(trimmedQuery) ||
          s.hostname.toLowerCase().includes(trimmedQuery) ||
          s.ip.toLowerCase().includes(trimmedQuery) ||
          s.model.toLowerCase().includes(trimmedQuery) ||
          s.role.toLowerCase().includes(trimmedQuery) ||
          tags.some((t) => t.toLowerCase().includes(trimmedQuery)) ||
          services.some(
            (svc) =>
              svc.name.toLowerCase().includes(trimmedQuery) ||
              String(svc.port).includes(trimmedQuery)
          )
        )
      })
      .slice(0, 5)

    const cameras = (snapshot.cameras ?? [])
      .filter((c) => {
        const tags = Array.isArray(c.tags) ? c.tags : []
        return (
          c.name.toLowerCase().includes(trimmedQuery) ||
          c.location.toLowerCase().includes(trimmedQuery) ||
          c.ip.toLowerCase().includes(trimmedQuery) ||
          c.brand.toLowerCase().includes(trimmedQuery) ||
          c.model.toLowerCase().includes(trimmedQuery) ||
          tags.some((t) => t.toLowerCase().includes(trimmedQuery))
        )
      })
      .slice(0, 5)

    const clients = snapshot.clients
      .filter(
        (c) =>
          c.hostname.toLowerCase().includes(trimmedQuery) ||
          c.ip.toLowerCase().includes(trimmedQuery) ||
          c.mac.toLowerCase().includes(trimmedQuery)
      )
      .slice(0, 5)

    const interfaces = snapshot.interfaces
      .filter(
        (i) =>
          i.name.toLowerCase().includes(trimmedQuery) ||
          i.device.toLowerCase().includes(trimmedQuery) ||
          i.ipv4.toLowerCase().includes(trimmedQuery) ||
          i.protocol.toLowerCase().includes(trimmedQuery)
      )
      .slice(0, 4)

    const processes = snapshot.processes
      .filter(
        (p) =>
          p.command.toLowerCase().includes(trimmedQuery) ||
          String(p.pid).includes(trimmedQuery) ||
          p.user.toLowerCase().includes(trimmedQuery)
      )
      .slice(0, 4)

    const logs = snapshot.logs
      .filter(
        (l) =>
          l.daemon.toLowerCase().includes(trimmedQuery) ||
          l.message.toLowerCase().includes(trimmedQuery)
      )
      .slice(0, 4)

    const apps = quickApps
      .filter(
        (a) =>
          a.name.toLowerCase().includes(trimmedQuery) ||
          a.subtitle.toLowerCase().includes(trimmedQuery)
      )
      .slice(0, 4)

    const total =
      servers.length +
      cameras.length +
      clients.length +
      interfaces.length +
      processes.length +
      logs.length +
      apps.length

    return { servers, cameras, clients, interfaces, processes, logs, apps, total }
  }, [trimmedQuery, snapshot, quickApps])

  const showResults = dropdownOpen && trimmedQuery.length > 0

  return (
    <header
      ref={headerRef}
      className="glass-navbar sticky top-2 z-30 mb-5 rounded-2xl px-3 py-2.5 sm:top-3 sm:px-5 sm:py-3"
    >
      <div className="flex flex-nowrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900/[0.04] text-slate-700 hover:bg-slate-900/[0.08] dark:bg-white/[0.06] dark:text-slate-200 lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white sm:text-base">
              {meta.title}
            </h2>
            <p className="hidden truncate text-xs text-slate-500 dark:text-slate-400 sm:block">
              {meta.subtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {/* Desktop Global Search */}
          <div className="relative hidden md:block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={desktopSearchRef}
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                onSearchChange(e.target.value)
                setDropdownOpen(true)
              }}
              placeholder="Search servers, IPs, logs..."
              className="w-52 rounded-xl border border-slate-200/90 bg-slate-100/80 py-1.5 pr-12 pl-8 text-xs text-slate-800 placeholder-slate-400 outline-none transition-all focus:w-64 focus:border-sky-400 focus:bg-white focus:ring-2 focus:ring-sky-500/15 dark:border-white/12 dark:bg-white/[0.08] dark:text-slate-100 dark:placeholder-slate-400 dark:focus:bg-white/[0.12]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('')
                  setDropdownOpen(false)
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-md border border-slate-200/90 bg-slate-100/80 px-1.5 py-0.5 font-mono-tabular text-[10px] font-medium text-slate-400 dark:border-white/10 dark:bg-white/[0.06]">
                ⌘K
              </kbd>
            )}
          </div>

          {/* Mobile Search Toggle */}
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((open) => !open)
              setDropdownOpen(true)
            }}
            title="Search servers, clients, logs"
            className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors md:hidden ${
              mobileSearchOpen || searchQuery
                ? 'border-sky-400/60 bg-sky-500/12 text-sky-600 dark:text-sky-400'
                : 'border-slate-200/80 bg-white/70 text-slate-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300'
            }`}
            aria-label="Toggle search"
          >
            <Search className="h-3.5 w-3.5" />
          </button>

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

          {/* Active Alerts Bell */}
          <button
            type="button"
            onClick={() => {
              const nextOpen = !alertsOpen
              setAlertsOpen(nextOpen)
              setDropdownOpen(false)
              setThemeMenuOpen(false)
              if (nextOpen && activeAlerts.length > 0) {
                markAllAlertsRead()
              }
            }}
            title={
              unreadAlerts.length > 0
                ? `${unreadAlerts.length} unread alert(s)`
                : activeAlerts.length > 0
                ? `${activeAlerts.length} active alert(s) (read)`
                : 'No active alerts'
            }
            className={`relative flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
              unreadAlerts.length > 0
                ? 'border-amber-400/60 bg-amber-500/12 text-amber-600 dark:text-amber-400'
                : 'border-slate-200/80 bg-white/70 text-slate-600 hover:bg-white hover:text-sky-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300'
            }`}
            aria-label="System alerts"
          >
            <Bell className="h-3.5 w-3.5" />
            {unreadAlerts.length > 0 && (
              <span className="font-mono-tabular absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold text-white">
                {unreadAlerts.length}
              </span>
            )}
          </button>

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

          {/* Theme Switcher (Light / Dark / Auto) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setThemeMenuOpen((o) => !o)
                setAlertsOpen(false)
                setDropdownOpen(false)
              }}
              title={
                themeMode === 'auto'
                  ? `Theme: Auto (${resolvedDark ? 'Dark' : 'Light'})`
                  : `Theme: ${themeMode === 'dark' ? 'Dark' : 'Light'}`
              }
              className={`flex h-8 items-center justify-center gap-1 rounded-xl border px-2 transition-colors ${
                themeMenuOpen
                  ? 'border-sky-400/60 bg-sky-500/12 text-sky-600 dark:text-sky-400'
                  : 'border-slate-200/80 bg-white/70 text-slate-600 hover:bg-white hover:text-amber-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/10'
              }`}
              aria-label="Choose color theme"
              aria-expanded={themeMenuOpen}
            >
              {themeMode === 'auto' ? (
                <Monitor className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
              ) : themeMode === 'dark' ? (
                <Moon className="h-3.5 w-3.5 text-indigo-400" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-500" />
              )}
              {themeMode === 'auto' && (
                <span className="hidden text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 sm:inline">
                  Auto
                </span>
              )}
            </button>

            {themeMenuOpen && (
              <div className="glass-navbar absolute right-0 top-full z-40 mt-2 w-44 rounded-2xl bg-white/[0.98] p-1.5 shadow-2xl dark:bg-slate-900/[0.98]">
                {(
                  [
                    { id: 'light', label: 'Light', sub: 'Crisp Light Glass', icon: Sun },
                    { id: 'dark', label: 'Dark', sub: 'Deep Slate Glass', icon: Moon },
                    {
                      id: 'auto',
                      label: 'Auto',
                      sub: `System (${resolvedDark ? 'Dark' : 'Light'})`,
                      icon: Monitor,
                    },
                  ] as const
                ).map((opt) => {
                  const OptIcon = opt.icon
                  const selected = themeMode === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeTheme(opt.id)
                        setThemeMenuOpen(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                        selected
                          ? 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300'
                          : 'text-slate-700 hover:bg-slate-900/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <OptIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          <span className="block font-semibold leading-tight">{opt.label}</span>
                          <span className="block text-[10px] text-slate-400">{opt.sub}</span>
                        </span>
                      </span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-sky-500" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* GitHub Repository Link */}
          <a
            href="https://github.com/mohikhwan/ruijie-rg-ma3063-dashboard"
            target="_blank"
            rel="noreferrer"
            title="GitHub Repository (ruijie-rg-ma3063-dashboard)"
            aria-label="Open GitHub repository"
            className="hidden h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white sm:flex"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
            </svg>
          </a>

          {/* Logout */}
          <button
            type="button"
            onClick={onLogout}
            title={username ? `Sign out (${username})` : 'Sign out'}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 text-slate-600 transition-colors hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-rose-400"
            aria-label="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable Mobile Search Bar */}
      {mobileSearchOpen && (
        <div className="relative mt-2.5 md:hidden">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              onSearchChange(e.target.value)
              setDropdownOpen(true)
            }}
            placeholder="Search servers, IPs, ports, clients, logs..."
            className="w-full rounded-xl border border-slate-200/80 bg-white/80 py-2 pr-8 pl-8 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-500/15 dark:border-white/10 dark:bg-white/[0.08] dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('')
                setDropdownOpen(false)
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Active Alerts Dropdown */}
      {alertsOpen && (
        <div className="glass-navbar absolute right-0 top-full z-40 mt-2 w-full max-w-sm rounded-2xl bg-white/[0.98] p-3 shadow-2xl dark:bg-slate-900/[0.98]">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Active Health Alerts ({activeAlerts.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onSelectSection('notifications')
                setAlertsOpen(false)
              }}
              className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Configure Alerts
            </button>
          </div>
          {activeAlerts.length === 0 ? (
            <p className="rounded-xl bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              All router sensors, mini servers, and IP cameras look healthy.
            </p>
          ) : (
            <div className="space-y-1.5">
              {activeAlerts.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(a.target)
                    setAlertsOpen(false)
                  }}
                  className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]"
                >
                  <AlertTriangle
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      a.severity === 'crit' ? 'text-rose-500' : 'text-amber-500'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">{a.title}</div>
                    <div className="text-[11px] text-slate-400">{a.detail}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Global Search Quick-Jump Results Panel */}
      {showResults && (
        <div className="glass-navbar absolute right-0 left-0 top-full z-40 mt-2 max-h-[65vh] overflow-y-auto rounded-2xl bg-white/[0.98] p-3 shadow-2xl dark:bg-slate-900/[0.98]">
          <div className="mb-2 flex items-center justify-between px-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {searchResults.total > 0
                ? `${searchResults.total} matching item${searchResults.total === 1 ? '' : 's'} across dashboard`
                : `No matches for "${searchQuery.trim()}"`}
            </span>
            <button
              type="button"
              onClick={() => setDropdownOpen(false)}
              className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Close
            </button>
          </div>

          {searchResults.servers.length > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Mini Servers
              </div>
              <div className="space-y-1">
                {searchResults.servers.map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      onInspectServer(srv)
                      setDropdownOpen(false)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-sky-500/10"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Server className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                        {srv.name}
                      </span>
                      <span className="font-mono-tabular shrink-0 text-[11px] text-sky-600 dark:text-sky-400">
                        {srv.ip}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10.5px] text-slate-400">
                      {srv.tempC}°C · {srv.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchResults.cameras.length > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                IP Cameras
              </div>
              <div className="space-y-1">
                {searchResults.cameras.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => {
                      onInspectCamera(cam)
                      setDropdownOpen(false)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-sky-500/10"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Camera className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                      <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                        {cam.name}
                      </span>
                      <span className="font-mono-tabular shrink-0 text-[11px] text-sky-600 dark:text-sky-400">
                        {cam.ip}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10.5px] text-slate-400">
                      {cam.location || cam.brand} · {cam.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchResults.clients.length > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                LAN Clients
              </div>
              <div className="space-y-1">
                {searchResults.clients.map((c) => (
                  <button
                    key={`${c.ip}-${c.mac}`}
                    type="button"
                    onClick={() => {
                      onSelectSection('network')
                      setDropdownOpen(false)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-sky-500/10"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Laptop className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {c.hostname}
                      </span>
                      <span className="font-mono-tabular shrink-0 text-[11px] text-slate-500">
                        {c.ip}
                      </span>
                    </span>
                    <span className="font-mono-tabular hidden shrink-0 text-[10.5px] text-slate-400 sm:inline">
                      {c.mac}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchResults.interfaces.length > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Network Interfaces
              </div>
              <div className="space-y-1">
                {searchResults.interfaces.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={() => {
                      onSelectSection('network')
                      setDropdownOpen(false)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-sky-500/10"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Network className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {i.name} ({i.device})
                      </span>
                    </span>
                    <span className="font-mono-tabular shrink-0 text-[11px] text-slate-400">
                      {i.ipv4}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchResults.processes.length > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Processes
              </div>
              <div className="space-y-1">
                {searchResults.processes.map((p) => (
                  <button
                    key={p.pid}
                    type="button"
                    onClick={() => {
                      onSelectSection('system')
                      setDropdownOpen(false)
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-sky-500/10"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Activity className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span className="truncate font-mono-tabular text-[11px] text-slate-700 dark:text-slate-200">
                        {p.command}
                      </span>
                    </span>
                    <span className="font-mono-tabular shrink-0 text-[10.5px] text-slate-400">
                      PID {p.pid}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchResults.logs.length > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                System Logs
              </div>
              <div className="space-y-1">
                {searchResults.logs.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onSelectSection('system')
                      setDropdownOpen(false)
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:bg-sky-500/10"
                  >
                    <TerminalSquare className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span className="shrink-0 font-mono-tabular text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {l.daemon}
                    </span>
                    <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {l.message}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchResults.apps.length > 0 && (
            <div>
              <div className="mb-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Shortcuts
              </div>
              <div className="space-y-1">
                {searchResults.apps.map((app) => (
                  <a
                    key={app.id}
                    href={app.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition-colors hover:bg-sky-500/10"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {app.name} <span className="text-slate-400">· {app.subtitle}</span>
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </header>
  )
}
