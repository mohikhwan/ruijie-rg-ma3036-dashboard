import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type {
  ArmMiniServer,
  DashboardSettings,
  DashboardSnapshot,
  DhcpClient,
  IpCamera,
  NavSection,
  TelemetryPoint,
  ThemeMode,
} from './types/dashboard'
import {
  checkAuthStatus,
  exportDashboardBackup,
  fetchDashboardSnapshot,
  importDashboardBackup,
  loadLocalCameras,
  loadLocalServers,
  loadSettings,
  loginToRouter,
  logoutFromRouter,
  persistCamerasToBackend,
  persistServersToBackend,
  pingIpAddress,
  pingMiniServer,
  rebootRouterDevice,
  reconnectRouterWan,
  releaseRouterRam,
  saveClientDeviceMeta,
  saveSettings,
  trustAllClientDevices,
  trustClientDevice,
  untrustClientDevice,
} from './services/api'
import type { SaveDeviceMetaPayload } from './services/api'
import { generateFallbackSnapshot } from './services/mockData'
import { LoginView } from './components/LoginView'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { OverviewView } from './components/OverviewView'

const MiniServersView = lazy(() =>
  import('./components/MiniServersView').then((m) => ({ default: m.MiniServersView }))
)
const CamerasView = lazy(() =>
  import('./components/CamerasView').then((m) => ({ default: m.CamerasView }))
)
const NetworkView = lazy(() =>
  import('./components/NetworkView').then((m) => ({ default: m.NetworkView }))
)
const SystemView = lazy(() =>
  import('./components/SystemView').then((m) => ({ default: m.SystemView }))
)
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
)

const THEME_STORAGE_KEY = 'ruijie_dashboard_theme_v1'
const SIDEBAR_COLLAPSED_KEY = 'ruijie_dashboard_sidebar_collapsed_v1'
const MAX_HISTORY = 24

export const App: React.FC = () => {
  const [authState, setAuthState] = useState<'checking' | 'unauthenticated' | 'authenticated'>(
    'checking'
  )
  const [authUser, setAuthUser] = useState<string>('')
  const [section, setSection] = useState<NavSection>('overview')
  const [settings, setSettings] = useState<DashboardSettings>(() => loadSettings())
  const [servers, setServers] = useState<ArmMiniServer[]>(() => loadLocalServers())
  const [cameras, setCameras] = useState<IpCamera[]>(() => loadLocalCameras())
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(() =>
    generateFallbackSnapshot(loadLocalServers(), loadLocalCameras())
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
  const [selectedCamera, setSelectedCamera] = useState<IpCamera | null>(null)
  const [editCameraRequest, setEditCameraRequest] = useState<IpCamera | null>(null)
  const [openAddCameraRequest, setOpenAddCameraRequest] = useState(false)

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY)
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved
      return 'auto'
    } catch {
      return 'auto'
    }
  })

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  const darkMode = themeMode === 'auto' ? systemPrefersDark : themeMode === 'dark'

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
    } catch {
      return false
    }
  })

  const handleToggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }, [])

  const serversRef = useRef(servers)
  serversRef.current = servers
  const camerasRef = useRef(cameras)
  camerasRef.current = cameras
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const serverMutationVersionRef = useRef(0)
  const cameraMutationVersionRef = useRef(0)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches)
    setSystemPrefersDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', darkMode)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode)
    } catch {
      // Ignore storage errors
    }
  }, [darkMode, themeMode])

  const showToast = useCallback((message: string) => {
    setToast(message)
    setTimeout(() => setToast((curr) => (curr === message ? null : curr)), 3200)
  }, [])

  const pollNow = useCallback(async (forceRefresh = false) => {
    setIsRefreshing(true)
    const versionBefore = serverMutationVersionRef.current
    const camVersionBefore = cameraMutationVersionRef.current
    const { snapshot: next, liveError: err, unauthorized } = await fetchDashboardSnapshot(
      settingsRef.current,
      serversRef.current,
      camerasRef.current,
      forceRefresh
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

    let mergedCameras = next.cameras
    if (next.source === 'live' && cameraMutationVersionRef.current !== camVersionBefore) {
      const liveCamById = new Map(next.cameras.map((c) => [c.id, c]))
      mergedCameras = camerasRef.current.map((localCam) => liveCamById.get(localCam.id) ?? localCam)
    }

    const finalSnapshot =
      mergedServers === next.servers && mergedCameras === next.cameras
        ? next
        : { ...next, servers: mergedServers, cameras: mergedCameras }

    setSnapshot(finalSnapshot)
    setLiveError(err)

    if (finalSnapshot.source === 'live') {
      setServers(finalSnapshot.servers)
      setCameras(finalSnapshot.cameras)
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

    setSelectedCamera((curr) => {
      if (!curr) return null
      return finalSnapshot.cameras.find((c) => c.id === curr.id) ?? curr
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
    void pollNow(false)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollNow(false)
      }
    }, Math.max(1500, settings.pollIntervalMs))

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollNow(false)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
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

  const reorderByOrderedIds = <T extends { id: string }>(
    fullList: T[],
    orderedSubsetIds: string[]
  ): T[] => {
    const subsetSet = new Set(orderedSubsetIds)
    const byId = new Map(fullList.map((item) => [item.id, item]))
    const reorderedSubset = orderedSubsetIds
      .map((id) => byId.get(id))
      .filter((item): item is T => Boolean(item))
    let subIdx = 0
    return fullList.map((item) =>
      subsetSet.has(item.id) ? reorderedSubset[subIdx++] ?? item : item
    )
  }

  const handleReorderServers = async (orderedIds: string[]) => {
    const current = serversRef.current
    const nextServers = reorderByOrderedIds(current, orderedIds)
    if (nextServers.map((s) => s.id).join(',') === current.map((s) => s.id).join(',')) return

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

  const handleSaveCamera = async (cam: IpCamera) => {
    const exists = cameras.some((item) => item.id === cam.id)
    const nextCameras = exists
      ? cameras.map((item) => (item.id === cam.id ? cam : item))
      : [...cameras, cam]
    cameraMutationVersionRef.current += 1
    setCameras(nextCameras)
    setSnapshot((prev) => ({ ...prev, cameras: nextCameras }))
    const { savedToRouter } = await persistCamerasToBackend(settings, nextCameras)
    showToast(
      savedToRouter
        ? `Saved ${cam.name} to OpenWrt (/etc/dashboard/cameras.json).`
        : `Saved ${cam.name} locally.`
    )
  }

  const handleDeleteCamera = async (id: string) => {
    const removed = cameras.find((c) => c.id === id)
    const nextCameras = cameras.filter((c) => c.id !== id)
    cameraMutationVersionRef.current += 1
    setCameras(nextCameras)
    setSnapshot((prev) => ({ ...prev, cameras: nextCameras }))
    await persistCamerasToBackend(settings, nextCameras)
    if (removed) showToast(`Removed ${removed.name} from IP cameras.`)
  }

  const handleReorderCameras = async (orderedIds: string[]) => {
    const current = camerasRef.current
    const nextCameras = reorderByOrderedIds(current, orderedIds)
    if (nextCameras.map((c) => c.id).join(',') === current.map((c) => c.id).join(',')) return

    cameraMutationVersionRef.current += 1
    setCameras(nextCameras)
    setSnapshot((prev) => ({ ...prev, cameras: nextCameras }))
    const { savedToRouter } = await persistCamerasToBackend(settingsRef.current, nextCameras)
    showToast(
      savedToRouter ? 'Camera order saved to router.' : 'Camera order updated locally.'
    )
  }

  const handleReconnectWan = async () => {
    const res = await reconnectRouterWan(settingsRef.current)
    showToast(res.message)
  }

  const handleRebootRouter = async () => {
    const res = await rebootRouterDevice(settingsRef.current)
    showToast(res.message)
  }

  const handleExportBackup = async () => {
    const data = await exportDashboardBackup(settingsRef.current)
    if (!data) {
      showToast('Failed to export backup from router.')
      return
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ruijie-rg-ma3036-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Dashboard backup downloaded.')
  }

  const handleImportBackup = async (backup: Record<string, unknown>) => {
    const res = await importDashboardBackup(settingsRef.current, backup)
    if (!res.ok) {
      showToast(res.error || 'Backup restore failed.')
      return
    }
    if (backup.settings && typeof backup.settings === 'object') {
      const nextSettings = {
        ...settingsRef.current,
        ...(backup.settings as Partial<DashboardSettings>),
      }
      setSettings(nextSettings)
      saveSettings(nextSettings)
    }
    await pollNow(true)
    showToast('Backup restored to router & dashboard.')
  }

  const handleTrustDevice = async (client: DhcpClient) => {
    const res = await trustClientDevice(settingsRef.current, client.mac, client.hostname, client.ip)
    if (res.ok) {
      showToast(`Trusted ${client.hostname} (${client.mac}).`)
      await pollNow(false)
    }
  }

  const handleUntrustDevice = async (mac: string) => {
    const res = await untrustClientDevice(settingsRef.current, mac)
    if (res.ok) {
      showToast(`Marked ${mac} as untrusted.`)
      await pollNow(false)
    }
  }

  const handleTrustAllDevices = async () => {
    const res = await trustAllClientDevices(settingsRef.current)
    if (res.ok) {
      showToast(`Trusted all ${res.count ?? ''} current LAN/WiFi devices.`)
      await pollNow(false)
    }
  }

  const handleSaveDeviceMeta = async (payload: SaveDeviceMetaPayload): Promise<boolean> => {
    const res = await saveClientDeviceMeta(settingsRef.current, payload)
    if (!res.ok) {
      showToast(res.error || 'Failed to save device alias.')
      return false
    }
    const cleanAlias = payload.clear ? undefined : payload.alias?.trim() || undefined
    const cleanIcon = payload.clear ? undefined : payload.icon || undefined
    const cleanNotes = payload.clear ? undefined : payload.notes?.trim() || undefined
    const targetMac = payload.mac.toUpperCase()
    setSnapshot((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.mac.toUpperCase() === targetMac
          ? { ...c, alias: cleanAlias, icon: cleanIcon, notes: cleanNotes }
          : c
      ),
    }))
    showToast(
      cleanAlias
        ? `Saved device alias "${cleanAlias}".`
        : payload.clear || (!cleanAlias && !cleanIcon && !cleanNotes)
          ? `Reset device metadata for ${payload.mac}.`
          : `Updated device icon & notes for ${payload.mac}.`
    )
    void pollNow(false)
    return true
  }

  const onlineServerCount = snapshot.servers.filter((s) => s.status !== 'offline').length
  const onlineCameraCount = snapshot.cameras.filter((c) => c.status === 'online').length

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
    const routerHost = settings.routerUrl.replace(/^https?:\/\//, '') || '192.168.1.1:8088'
    return (
      <LoginView
        onLogin={handleLogin}
        themeMode={themeMode}
        onChangeTheme={setThemeMode}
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
        onlineCameras={onlineCameraCount}
        totalCameras={snapshot.cameras.length}
        source={snapshot.source}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
        routerUrl={settings.routerUrl}
        username={authUser}
        onLogout={() => void handleLogout()}
      />

      <main
        className={`min-h-screen px-3 pt-3 pb-10 transition-[padding] duration-200 ease-out sm:px-5 lg:pr-6 lg:pt-4 ${
          sidebarCollapsed ? 'lg:pl-[104px]' : 'lg:pl-[288px]'
        }`}
      >
        <div className="mx-auto max-w-[1440px]">
          <TopBar
            section={section}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            themeMode={themeMode}
            resolvedDark={darkMode}
            onChangeTheme={setThemeMode}
            onRefresh={() => void pollNow(true)}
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
            onInspectCamera={(cam) => {
              setSelectedCamera(cam)
              setSection('cameras')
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
              onOpenNetworkPage={() => setSection('network')}
              onOpenServersPage={() => setSection('servers')}
              onInspectServer={(srv) => {
                setSelectedServer(srv)
                setSection('servers')
              }}
              onEditServer={(srv) => {
                setEditServerRequest(srv)
                setSection('servers')
              }}
              onReorderServers={(orderedIds) => void handleReorderServers(orderedIds)}
              onOpenCamerasPage={(openAdd) => {
                if (openAdd) setOpenAddCameraRequest(true)
                setSection('cameras')
              }}
              onInspectCamera={(cam) => {
                setSelectedCamera(cam)
                setSection('cameras')
              }}
              onEditCamera={(cam) => {
                setEditCameraRequest(cam)
                setSection('cameras')
              }}
              onReorderCameras={(orderedIds) => void handleReorderCameras(orderedIds)}
              searchQuery={searchQuery}
            />
          )}

          <Suspense
            fallback={
              <div className="glass-panel flex items-center justify-center rounded-3xl py-16 text-xs text-slate-500 dark:text-slate-400">
                Loading view...
              </div>
            }
          >
            {section === 'servers' && (
              <MiniServersView
                servers={snapshot.servers}
                clients={snapshot.clients}
                selectedServer={selectedServer}
                initialEditServer={editServerRequest}
                onClearInitialEdit={() => setEditServerRequest(null)}
                onSelectServer={setSelectedServer}
                onSaveServer={handleSaveServer}
                onDeleteServer={handleDeleteServer}
                onReorderServers={(orderedIds) => void handleReorderServers(orderedIds)}
                onPingServer={(srv) => pingMiniServer(settings, srv)}
                searchQuery={searchQuery}
              />
            )}

            {section === 'cameras' && (
              <CamerasView
                cameras={snapshot.cameras}
                clients={snapshot.clients}
                selectedCamera={selectedCamera}
                initialEditCamera={editCameraRequest}
                openAddOnMount={openAddCameraRequest}
                onClearOpenAdd={() => setOpenAddCameraRequest(false)}
                onClearInitialEdit={() => setEditCameraRequest(null)}
                onSelectCamera={setSelectedCamera}
                onSaveCamera={handleSaveCamera}
                onDeleteCamera={handleDeleteCamera}
                onReorderCameras={(orderedIds) => void handleReorderCameras(orderedIds)}
                onPingCamera={(cam) => pingIpAddress(settings, cam.ip)}
                searchQuery={searchQuery}
              />
            )}

            {section === 'network' && (
              <NetworkView
                snapshot={snapshot}
                history={history}
                searchQuery={searchQuery}
                onTrustDevice={handleTrustDevice}
                onUntrustDevice={handleUntrustDevice}
                onTrustAllDevices={handleTrustAllDevices}
                onSaveDeviceMeta={handleSaveDeviceMeta}
              />
            )}

            {section === 'system' && (
              <SystemView
                snapshot={snapshot}
                routerUrl={settings.routerUrl}
                searchQuery={searchQuery}
                onReconnectWan={handleReconnectWan}
                onRebootRouter={handleRebootRouter}
              />
            )}

            {section === 'settings' && (
              <SettingsView
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                source={snapshot.source}
                liveError={liveError}
              />
            )}
          </Suspense>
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
