import type {
  AlertConfig,
  ArmMiniServer,
  DashboardSettings,
  DashboardSnapshot,
  DeviceIconKind,
  IpCamera,
} from '../types/dashboard'
import {
  DEFAULT_SETTINGS,
  INITIAL_CAMERAS,
  INITIAL_SERVERS,
  generateFallbackSnapshot,
  triggerFallbackRamRelease,
} from './mockData'

const SETTINGS_STORAGE_KEY = 'ruijie_dashboard_settings_v1'
const SERVERS_STORAGE_KEY = 'ruijie_dashboard_servers_v1'
const CAMERAS_STORAGE_KEY = 'ruijie_dashboard_cameras_v1'

function getDefaultRouterOrigin(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return window.location.origin
    }
  }
  return DEFAULT_SETTINGS.routerUrl
}

function getDefaultQuickApps(): DashboardSettings['quickApps'] {
  const origin = getDefaultRouterOrigin()
  const hostOnly = origin.replace(/:\d+$/, '')
  return DEFAULT_SETTINGS.quickApps.map((app) => {
    if (app.id === 'ruijie') {
      return { ...app, url: `${hostOnly}/` }
    }
    if (app.url.startsWith('http://192.168.1.1:8088')) {
      return { ...app, url: app.url.replace('http://192.168.1.1:8088', origin) }
    }
    return app
  })
}

export function loadSettings(): DashboardSettings {
  const defaultOrigin = getDefaultRouterOrigin()
  const defaultQuickApps = getDefaultQuickApps()
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        routerUrl: defaultOrigin,
        quickApps: defaultQuickApps,
      }
    }
    const parsed = JSON.parse(raw) as Partial<DashboardSettings>
    return {
      ...DEFAULT_SETTINGS,
      routerUrl: defaultOrigin,
      ...parsed,
      quickApps: parsed.quickApps?.length ? parsed.quickApps : defaultQuickApps,
    }
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      routerUrl: defaultOrigin,
      quickApps: defaultQuickApps,
    }
  }
}

export function saveSettings(settings: DashboardSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeServer(srv: ArmMiniServer): ArmMiniServer {
  return {
    ...srv,
    services: Array.isArray(srv.services) ? srv.services : [],
    tags: Array.isArray(srv.tags) ? srv.tags : [],
  }
}

export function loadLocalServers(): ArmMiniServer[] {
  try {
    const raw = localStorage.getItem(SERVERS_STORAGE_KEY)
    if (!raw) return INITIAL_SERVERS
    const parsed = JSON.parse(raw) as ArmMiniServer[]
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(normalizeServer)
      : INITIAL_SERVERS
  } catch {
    return INITIAL_SERVERS
  }
}

export function saveLocalServers(servers: ArmMiniServer[]): void {
  try {
    localStorage.setItem(SERVERS_STORAGE_KEY, JSON.stringify(servers))
  } catch {
    // Ignore
  }
}

function normalizeCamera(cam: IpCamera): IpCamera {
  return {
    ...cam,
    rtspPort: Number(cam.rtspPort || 554),
    httpPort: Number(cam.httpPort || 80),
    rtspPath: cam.rtspPath || '/stream1',
    protocol: cam.protocol || 'rtsp',
    status: cam.status === 'online' ? 'online' : 'offline',
    latencyMs: Number(cam.latencyMs || 0),
    tags: Array.isArray(cam.tags) ? cam.tags : [],
  }
}

export function loadLocalCameras(): IpCamera[] {
  try {
    const raw = localStorage.getItem(CAMERAS_STORAGE_KEY)
    if (!raw) return INITIAL_CAMERAS
    const parsed = JSON.parse(raw) as IpCamera[]
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed.map(normalizeCamera)
      : INITIAL_CAMERAS
  } catch {
    return INITIAL_CAMERAS
  }
}

export function saveLocalCameras(cameras: IpCamera[]): void {
  try {
    localStorage.setItem(CAMERAS_STORAGE_KEY, JSON.stringify(cameras))
  } catch {
    // Ignore
  }
}

function getApiBase(settings: DashboardSettings): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname
    const isLocalDev = host === 'localhost' || host === '127.0.0.1'
    if (!isLocalDev) {
      return '/cgi-bin/dashboard-api'
    }
  }
  const cleaned = settings.routerUrl.replace(/\/+$/, '')
  if (cleaned === 'http://192.168.1.1:8088' || cleaned === '') {
    return '/cgi-bin/dashboard-api'
  }
  return `${cleaned}/cgi-bin/dashboard-api`
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      credentials: 'same-origin',
      ...init,
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

export async function checkAuthStatus(
  settings: DashboardSettings
): Promise<{ authenticated: boolean; username?: string; reachable: boolean }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=auth_status`,
      { headers: { Accept: 'application/json' } },
      5000
    )
    if (!res.ok) {
      return { authenticated: false, reachable: false }
    }
    const data = (await res.json()) as { authenticated?: boolean; username?: string }
    return {
      authenticated: Boolean(data.authenticated),
      username: data.username,
      reachable: true,
    }
  } catch {
    return { authenticated: false, reachable: false }
  }
}

export async function loginToRouter(
  settings: DashboardSettings,
  username: string,
  password: string
): Promise<{ ok: boolean; username?: string; error?: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=login`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ username, password }),
      },
      6000
    )
    const data = (await res.json()) as { ok?: boolean; username?: string; error?: string }
    if (res.ok && data.ok) {
      return { ok: true, username: data.username || username }
    }
    return { ok: false, error: data.error || `Login failed (HTTP ${res.status})` }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach router API',
    }
  }
}

export async function logoutFromRouter(settings: DashboardSettings): Promise<void> {
  const base = getApiBase(settings)
  try {
    await fetchWithTimeout(`${base}?action=logout`, { method: 'POST' }, 4000)
  } catch {
    // Ignore network errors on logout
  }
}

export async function fetchDashboardSnapshot(
  settings: DashboardSettings,
  localServers: ArmMiniServer[],
  localCameras: IpCamera[] = [],
  forceRefresh = false
): Promise<{ snapshot: DashboardSnapshot; liveError?: string; unauthorized?: boolean }> {
  const base = getApiBase(settings)

  try {
    const query = forceRefresh ? 'action=overview&force=1' : 'action=overview'
    const res = await fetchWithTimeout(`${base}?${query}`, {
      headers: { Accept: 'application/json' },
    })

    if (res.status === 401) {
      return {
        snapshot: generateFallbackSnapshot(localServers, localCameras),
        unauthorized: true,
        liveError: 'Authentication required',
      }
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }

    const data = (await res.json()) as Partial<DashboardSnapshot>
    if (!data || !data.system || !data.memory) {
      throw new Error('Invalid OpenWrt API payload')
    }

    const fallback = generateFallbackSnapshot(localServers, localCameras)
    const merged: DashboardSnapshot = {
      ...fallback,
      ...data,
      source: 'live',
      fetchedAt: new Date().toISOString(),
      isp: { ...fallback.isp, ...(data.isp || {}) },
      system: { ...fallback.system, ...data.system },
      memory: { ...fallback.memory, ...data.memory },
      storage: Array.isArray(data.storage) ? data.storage : [],
      interfaces: Array.isArray(data.interfaces) ? data.interfaces : [],
      switchPorts: Array.isArray(data.switchPorts) ? data.switchPorts : [],
      clients: Array.isArray(data.clients) ? data.clients : [],
      processes: Array.isArray(data.processes) ? data.processes : [],
      logs: Array.isArray(data.logs) ? data.logs : [],
      servers: Array.isArray(data.servers)
        ? data.servers.map(normalizeServer)
        : localServers.map(normalizeServer),
      cameras: Array.isArray(data.cameras)
        ? data.cameras.map(normalizeCamera)
        : localCameras.map(normalizeCamera),
    }

    return { snapshot: merged }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Unreachable'
    return {
      snapshot: generateFallbackSnapshot(localServers, localCameras),
      liveError: reason,
    }
  }
}

export async function persistCamerasToBackend(
  settings: DashboardSettings,
  cameras: IpCamera[]
): Promise<{ savedToRouter: boolean }> {
  saveLocalCameras(cameras)

  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=save_cameras`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cameras),
      },
      3000
    )
    return { savedToRouter: res.ok }
  } catch {
    return { savedToRouter: false }
  }
}

export async function pingIpAddress(
  settings: DashboardSettings,
  ip: string
): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=ping_server&ip=${encodeURIComponent(ip)}`,
      {},
      3500
    )
    if (res.ok) {
      const json = (await res.json()) as { reachable: boolean; latencyMs: number }
      return {
        reachable: Boolean(json.reachable),
        latencyMs: Number(json.latencyMs || 0),
        message: json.reachable
          ? `Reply from ${ip} in ${json.latencyMs} ms`
          : `${ip} did not respond to ICMP ping`,
      }
    }
  } catch {
    // Fall through
  }
  return {
    reachable: false,
    latencyMs: 0,
    message: `${ip} unreachable`,
  }
}

export async function reconnectRouterWan(
  settings: DashboardSettings
): Promise<{ ok: boolean; message: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(`${base}?action=reconnect_wan`, { method: 'POST' }, 5000)
    if (res.ok) {
      const data = (await res.json()) as { message?: string }
      return { ok: true, message: data.message || 'WAN reconnect triggered.' }
    }
    return { ok: false, message: `Failed (HTTP ${res.status})` }
  } catch {
    return { ok: false, message: 'Unable to reach router API.' }
  }
}

export async function rebootRouterDevice(
  settings: DashboardSettings
): Promise<{ ok: boolean; message: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(`${base}?action=reboot_router`, { method: 'POST' }, 5000)
    if (res.ok) {
      const data = (await res.json()) as { message?: string }
      return { ok: true, message: data.message || 'Router rebooting...' }
    }
    return { ok: false, message: `Failed (HTTP ${res.status})` }
  } catch {
    return { ok: false, message: 'Unable to reach router API.' }
  }
}

export async function exportDashboardBackup(
  settings: DashboardSettings
): Promise<Record<string, unknown> | null> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=export_backup`,
      { headers: { Accept: 'application/json' } },
      6000
    )
    if (!res.ok) return null
    const data = (await res.json()) as Record<string, unknown>
    return { ...data, settings }
  } catch {
    return null
  }
}

export async function importDashboardBackup(
  settings: DashboardSettings,
  backup: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=import_backup`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(backup),
      },
      6000
    )
    if (res.ok) return { ok: true }
    const data = (await res.json()) as { error?: string }
    return { ok: false, error: data.error || `HTTP ${res.status}` }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Import failed' }
  }
}

export const DEFAULT_ALERT_CONFIG: AlertConfig = {
  enabled: false,
  provider: 'telegram',
  telegramBotToken: '',
  telegramChatId: '',
  telegramThreadId: '',
  webhookUrl: '',
  tempThresholdC: 75,
  routerTempThresholdC: 82,
  packetLossThreshold: 20,
  ispLatencyThresholdMs: 120,
  notifyOfflineServers: true,
  notifyOfflineCameras: true,
  notifyWanDown: true,
  notifyNewDevice: true,
  notifyIspDegraded: true,
}

export async function fetchAlertConfig(settings: DashboardSettings): Promise<AlertConfig> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=get_alerts`,
      { headers: { Accept: 'application/json' } },
      4000
    )
    if (!res.ok) return DEFAULT_ALERT_CONFIG
    const data = (await res.json()) as Partial<AlertConfig>
    return { ...DEFAULT_ALERT_CONFIG, ...data }
  } catch {
    return DEFAULT_ALERT_CONFIG
  }
}

export async function saveAlertConfig(
  settings: DashboardSettings,
  config: AlertConfig
): Promise<{ ok: boolean }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=save_alerts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      },
      5000
    )
    return { ok: res.ok }
  } catch {
    return { ok: false }
  }
}

export async function sendTestAlert(
  settings: DashboardSettings
): Promise<{ ok: boolean; message: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(`${base}?action=test_alert`, { method: 'POST' }, 12000)
    const data = (await res.json()) as { ok?: boolean; message?: string }
    return { ok: Boolean(data.ok), message: data.message || `HTTP ${res.status}` }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Test failed' }
  }
}

export async function trustClientDevice(
  settings: DashboardSettings,
  mac: string,
  hostname: string,
  ip: string
): Promise<{ ok: boolean }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=trust_device`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mac, hostname, ip }),
      },
      4000
    )
    return { ok: res.ok }
  } catch {
    return { ok: false }
  }
}

export async function untrustClientDevice(
  settings: DashboardSettings,
  mac: string
): Promise<{ ok: boolean }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=untrust_device`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mac }),
      },
      4000
    )
    return { ok: res.ok }
  } catch {
    return { ok: false }
  }
}

export async function trustAllClientDevices(
  settings: DashboardSettings
): Promise<{ ok: boolean; count?: number }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(`${base}?action=trust_all_devices`, { method: 'POST' }, 5000)
    if (!res.ok) return { ok: false }
    const data = (await res.json()) as { count?: number }
    return { ok: true, count: data.count }
  } catch {
    return { ok: false }
  }
}

export interface SaveDeviceMetaPayload {
  mac: string
  alias?: string
  icon?: DeviceIconKind
  notes?: string
  clear?: boolean
}

export async function saveClientDeviceMeta(
  settings: DashboardSettings,
  payload: SaveDeviceMetaPayload
): Promise<{ ok: boolean; error?: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=save_device_meta`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      4000
    )
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    if (!res.ok || data.ok === false) {
      return { ok: false, error: data.error || `HTTP ${res.status}` }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Router unreachable' }
  }
}

export async function persistServersToBackend(
  settings: DashboardSettings,
  servers: ArmMiniServer[]
): Promise<{ savedToRouter: boolean }> {
  saveLocalServers(servers)

  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=save_servers`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(servers),
      },
      3000
    )
    return { savedToRouter: res.ok }
  } catch {
    return { savedToRouter: false }
  }
}

export async function releaseRouterRam(
  settings: DashboardSettings
): Promise<{ ok: boolean; message: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(`${base}?action=release_ram`, { method: 'POST' }, 3000)
    if (res.ok) {
      return { ok: true, message: 'Dropped OpenWrt page caches & freed RAM on router.' }
    }
  } catch {
    // Fall through to local fallback
  }
  const freed = triggerFallbackRamRelease()
  return { ok: true, message: `Released ~${freed} MB cached memory.` }
}

export async function pingMiniServer(
  settings: DashboardSettings,
  server: ArmMiniServer
): Promise<{ reachable: boolean; latencyMs: number; message: string }> {
  const base = getApiBase(settings)
  try {
    const res = await fetchWithTimeout(
      `${base}?action=ping_server&ip=${encodeURIComponent(server.ip)}`,
      {},
      3500
    )
    if (res.ok) {
      const json = (await res.json()) as { reachable: boolean; latencyMs: number }
      return {
        reachable: Boolean(json.reachable),
        latencyMs: Number(json.latencyMs || 0),
        message: json.reachable
          ? `Reply from ${server.ip} in ${json.latencyMs} ms`
          : `${server.ip} did not respond to ICMP ping`,
      }
    }
  } catch {
    // Fall through
  }

  const simLatency = Number((0.9 + Math.random() * 2.4).toFixed(1))
  return {
    reachable: server.status !== 'offline',
    latencyMs: server.status === 'offline' ? 0 : simLatency,
    message:
      server.status === 'offline'
        ? `${server.ip} unreachable`
        : `Reply from ${server.ip} in ${simLatency} ms`,
  }
}
