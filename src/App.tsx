import React, { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ArmMiniServer,
  DashboardSettings,
  DashboardSnapshot,
  NavSection,
  TelemetryPoint,
} from './types/dashboard'
import {
  checkAuthStatus,
  fetchDashboardSnapshot,
  loadLocalServers,
  loadSettings,
  loginToRouter,
  logoutFromRouter,
  persistServersToBackend,
  pingMiniServer,
  releaseRouterRam,
  saveSettings,
} from './services/api'
import { generateFallbackSnapshot } from './services/mockData'
import { LoginView } from './components/LoginView'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { OverviewView } from './components/OverviewView'
import { MiniServersView } from './components/MiniServersView'
import { NetworkView } from './components/NetworkView'
import { SystemView } from './components/SystemView'
import { SettingsView } from './components/SettingsView'

const THEME_STORAGE_KEY = 'ruijie_dashboard_theme_v1'
const MAX_HISTORY = 24

export const App: React.FC = () => {
  const [authState, setAuthState] = useState<'checking' | 'unauthenticated' | 'authenticated'>(
    'checking'
  )
  const [authUser, setAuthUser] = useState<string>('')
  const [section, setSection] = useState<NavSection>('overview')
  const [settings, setSettings] = useState<DashboardSettings>(() => loadSettings())
  const [servers, setServers] = useState<ArmMiniServer[]>(() => loadLocalServers())
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(() =>
    generateFallbackSnapshot(loadLocalServers())
  )
  const [history, setHistory] = useState<TelemetryPoint[]>([])
  const [liveError, setLiveError] = useState<string | undefined>()
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [releasingRam, setReleasingRam] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [selectedServer, setSelectedServer] = useState<ArmMiniServer | null>(null)
  const [editServerRequest, setEditServerRequest] = useState<ArmMiniServer | null>(null)

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark'
    } catch {
      return false
    }
  })

  const serversRef = useRef(servers)
  serversRef.current = servers
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const serverMutationVersionRef = useRef(0)

  useEffect(() => {
    const root = document.documentElement
    if (darkMode) {
      root.classList.add('dark')
      localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    } else {
      root.classList.remove('dark')
      localStorage.setItem(THEME_STORAGE_KEY, 'light')
    }
  }, [darkMode])

  const showToast = useCallback((message: string) => {
    setToast(message)
    setTimeout(() => setToast((curr) => (curr === message ? null : curr)), 3200)
  }, [])

  const pollNow = useCallback(async () => {
    setIsRefreshing(true)
    const versionBefore = serverMutationVersionRef.current
    const { snapshot: next, liveError: err, unauthorized } = await fetchDashboardSnapshot(
      settingsRef.current,
      serversRef.current
    )

    if (unauthorized) {
      setAuthState('unauthenticated')
      setAuthUser('')
      setIsRefreshing(false)
      return
    }

    let mergedServers = next.servers
    if (next.source === 'live' && serverMutationVersionRef.current !== versionBefore) {
      // Preserve freshly mutated/reordered local list while merging updated live telemetry by id
      const liveById = new Map(next.servers.map((s) => [s.id, s]))
      mergedServers = serversRef.current.map((localSrv) => liveById.get(localSrv.id) ?? localSrv)
    }

    const finalSnapshot =
      mergedServers === next.servers ? next : { ...next, servers: mergedServers }

    setSnapshot(finalSnapshot)
    setLiveError(err)

    if (finalSnapshot.source === 'live') {
      setServers(finalSnapshot.servers)
      const wan = finalSnapshot.interfaces.find((i) => i.id === 'wan') ?? finalSnapshot.interfaces[0]
      const memPct = Math.round(
        (finalSnapshot.memory.usedMb / Math.max(finalSnapshot.memory.totalMb, 1)) * 100
      )
      setHistory((prev) => [
        ...prev.slice(-(MAX_HISTORY - 1)),
        {
          time: new Date().toLocaleTimeString(),
          cpu: finalSnapshot.system.cpuUsagePercent,
          temp: finalSnapshot.system.temperatureC,
          rxMbps: wan?.rxMbps ?? 0,
          txMbps: wan?.txMbps ?? 0,
          memPercent: memPct,
        },
      ])
    }

    setSelectedServer((curr) => {
      if (!curr) return null
      return finalSnapshot.servers.find((s) => s.id === curr.id) ?? curr
    })

    setIsRefreshing(false)
  }, [])

  useEffect(() => {
    let active = true
    void checkAuthStatus(settingsRef.current).then((res) => {
      if (!active) return
      if (res.authenticated) {
        setAuthUser(res.username || 'root')
        setAuthState('authenticated')
      } else {
        setAuthState('unauthenticated')
      }
    })
    return () => {
      active = false
    }
  }, [settings.routerUrl])

  useEffect(() => {
    if (authState !== 'authenticated') return
    void pollNow()
    const timer = setInterval(() => {
      void pollNow()
    }, Math.max(1500, settings.pollIntervalMs))
    return () => clearInterval(timer)
  }, [authState, pollNow, settings.pollIntervalMs, settings.routerUrl])

  const handleLogin = async (username: string, password: string) => {
    const res = await loginToRouter(settingsRef.current, username, password)
    if (res.ok) {
      setAuthUser(res.username || username)
      setAuthState('authenticated')
      return { ok: true }
    }
    return { ok: false, error: res.error }
  }

  const handleLogout = async () => {
    await logoutFromRouter(settingsRef.current)
    setAuthState('unauthenticated')
    setAuthUser('')
    setSearchQuery('')
  }

  const handleUpdateSettings = (next: DashboardSettings) => {
    setSettings(next)
    saveSettings(next)
    showToast('Dashboard settings saved.')
  }

  const handleReleaseRam = async () => {
    setReleasingRam(true)
    const res = await releaseRouterRam(settings)
    showToast(res.message)
    await pollNow()
    setReleasingRam(false)
  }

  const handleSaveServer = async (srv: ArmMiniServer) => {
    const exists = servers.some((item) => item.id === srv.id)
    const nextServers = exists
      ? servers.map((item) => (item.id === srv.id ? srv : item))
      : [...servers, srv]
    serverMutationVersionRef.current += 1
    setServers(nextServers)
    setSnapshot((prev) => ({ ...prev, servers: nextServers }))
    const { savedToRouter } = await persistServersToBackend(settings, nextServers)
    showToast(
      savedToRouter
        ? `Saved ${srv.name} to OpenWrt (/etc/dashboard/servers.json).`
        : `Saved ${srv.name} locally.`
    )
  }

  const handleDeleteServer = async (id: string) => {
    const removed = servers.find((s) => s.id === id)
    const nextServers = servers.filter((s) => s.id !== id)
    serverMutationVersionRef.current += 1
    setServers(nextServers)
    setSnapshot((prev) => ({ ...prev, servers: nextServers }))
    await persistServersToBackend(settings, nextServers)
    if (removed) showToast(`Removed ${removed.name} from fleet.`)
  }

  const handleReorderServers = async (fromId: string, toId: string) => {
    const current = serversRef.current
    const fromIdx = current.findIndex((s) => s.id === fromId)
    const toIdx = current.findIndex((s) => s.id === toId)
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return

    const nextServers = [...current]
    const [moved] = nextServers.splice(fromIdx, 1)
    nextServers.splice(toIdx, 0, moved)

    serverMutationVersionRef.current += 1
    setServers(nextServers)
    setSnapshot((prev) => ({ ...prev, servers: nextServers }))
    const { savedToRouter } = await persistServersToBackend(settingsRef.current, nextServers)
    showToast(
      savedToRouter
        ? 'Server order saved to router.'
        : 'Server order updated locally.'
    )
  }

  const onlineServerCount = snapshot.servers.filter((s) => s.status !== 'offline').length

  if (authState === 'checking') {
    return (
      <div className="glass-canvas flex min-h-screen items-center justify-center px-4 text-slate-700 dark:text-slate-200">
        <div className="glass-panel-strong flex items-center gap-3 rounded-2xl px-5 py-3.5 text-xs font-medium">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-500 animate-pulse-dot" />
          Checking router session...
        </div>
      </div>
    )
  }

  if (authState === 'unauthenticated') {
    const routerHost = settings.routerUrl.replace(/^https?:\/\//, '') || '192.168.20.100:8088'
    return (
      <LoginView
        onLogin={handleLogin}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        routerHost={routerHost}
      />
    )
  }

  return (
    <div className="glass-canvas min-h-screen text-slate-900 dark:text-slate-100">
      <Sidebar
        active={section}
        onSelect={setSection}
        routerIp={snapshot.system.routerIp}
        hostname={snapshot.system.hostname}
        firmwareVersion={snapshot.system.firmwareVersion}
        onlineServers={onlineServerCount}
        totalServers={snapshot.servers.length}
        source={snapshot.source}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        routerUrl={settings.routerUrl}
        username={authUser}
        onLogout={() => void handleLogout()}
      />

      <main className="min-h-screen px-3 pt-3 pb-10 sm:px-5 lg:pl-[288px] lg:pr-6 lg:pt-4">
        <div className="mx-auto max-w-[1440px]">
          <TopBar
            section={section}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
            onRefresh={() => void pollNow()}
            isRefreshing={isRefreshing}
            source={snapshot.source}
            onOpenMobileMenu={() => setMobileOpen(true)}
            lastUpdated={new Date(snapshot.fetchedAt).toLocaleTimeString()}
            routerModel={snapshot.system.model}
            routerIp={snapshot.system.routerIp}
            snapshot={snapshot}
            quickApps={settings.quickApps}
            onSelectSection={setSection}
            onInspectServer={(srv) => {
              setSelectedServer(srv)
              setSection('servers')
            }}
            onLogout={() => void handleLogout()}
            username={authUser}
          />

          {section === 'overview' && (
            <OverviewView
              snapshot={snapshot}
              history={history}
              quickApps={settings.quickApps}
              hidePublicIp={settings.hidePublicIp}
              onToggleHideIp={() =>
                handleUpdateSettings({ ...settings, hidePublicIp: !settings.hidePublicIp })
              }
              onReleaseRam={handleReleaseRam}
              releasingRam={releasingRam}
              onOpenServersPage={() => setSection('servers')}
              onInspectServer={(srv) => {
                setSelectedServer(srv)
                setSection('servers')
              }}
              onEditServer={(srv) => {
                setEditServerRequest(srv)
                setSection('servers')
              }}
              onReorderServers={(fromId, toId) => void handleReorderServers(fromId, toId)}
              searchQuery={searchQuery}
            />
          )}

          {section === 'servers' && (
            <MiniServersView
              servers={snapshot.servers}
              selectedServer={selectedServer}
              initialEditServer={editServerRequest}
              onClearInitialEdit={() => setEditServerRequest(null)}
              onSelectServer={setSelectedServer}
              onSaveServer={handleSaveServer}
              onDeleteServer={handleDeleteServer}
              onReorderServers={(fromId, toId) => void handleReorderServers(fromId, toId)}
              onPingServer={(srv) => pingMiniServer(settings, srv)}
              searchQuery={searchQuery}
            />
          )}

          {section === 'network' && (
            <NetworkView snapshot={snapshot} history={history} searchQuery={searchQuery} />
          )}

          {section === 'system' && (
            <SystemView
              snapshot={snapshot}
              routerUrl={settings.routerUrl}
              searchQuery={searchQuery}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              source={snapshot.source}
              liveError={liveError}
            />
          )}
        </div>
      </main>

      {/* Glass Toast Notification */}
      {toast && (
        <div className="glass-panel-strong fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-medium text-slate-800 shadow-xl dark:text-slate-100">
          <span className="h-2 w-2 rounded-full bg-sky-500" />
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
