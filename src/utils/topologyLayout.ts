import type {
  ArmMiniServer,
  DashboardSnapshot,
  DhcpClient,
  IpCamera,
  SwitchPortInfo,
} from '../types/dashboard'

export type TopologyOrientation = 'LR' | 'TB'
export type TopologyFilter = 'all' | 'online' | 'infra' | 'untrusted'

export type TopologyNodeKind =
  | 'internet'
  | 'gateway'
  | 'switch'
  | 'wifi-band'
  | 'server'
  | 'camera'
  | 'client-cluster'
  | 'client'
  | 'unplugged'

export type TopologyNodeStatus = 'online' | 'degraded' | 'offline' | 'idle'
export type TopologyEdgeTone = 'gigabit' | 'fast' | 'wifi' | 'offline'

export interface TopologyNodeData {
  id: string
  kind: TopologyNodeKind
  title: string
  subtitle: string
  badge?: string
  meta?: string
  status: TopologyNodeStatus
  untrusted?: boolean
  matchedSearch?: boolean
  // Rich entity references for the floating Inspector card
  port?: SwitchPortInfo
  server?: ArmMiniServer
  camera?: IpCamera
  client?: DhcpClient
  clusterClients?: DhcpClient[]
  clusterExpanded?: boolean
  band?: '5G' | '2.4G'
  ssid?: string
  avgRssi?: number
  switchDeviceCount?: number
  switchChildren?: { id: string; title: string; subtitle: string; status: TopologyNodeStatus }[]
}

export interface PositionedTopologyNode extends TopologyNodeData {
  x: number
  y: number
  width: number
  height: number
  depth: number
}

export interface TopologyEdge {
  id: string
  sourceId: string
  targetId: string
  label?: string
  tone: TopologyEdgeTone
  animated?: boolean
  path: string
  labelX: number
  labelY: number
}

export interface TopologySummary {
  gateways: number
  switches: number
  onlineServers: number
  totalServers: number
  onlineCameras: number
  totalCameras: number
  activeClients: number
  totalClients: number
  untrustedClients: number
}

export interface TopologyGraphResult {
  nodes: PositionedTopologyNode[]
  edges: TopologyEdge[]
  width: number
  height: number
  summary: TopologySummary
}

interface TreeItem {
  node: TopologyNodeData
  edgeLabel?: string
  edgeTone?: TopologyEdgeTone
  edgeAnimated?: boolean
  children: TreeItem[]
}

function getNodeSize(kind: TopologyNodeKind): { width: number; height: number } {
  switch (kind) {
    case 'internet':
    case 'gateway':
      return { width: 214, height: 84 }
    case 'switch':
    case 'wifi-band':
      return { width: 192, height: 74 }
    case 'server':
    case 'camera':
      return { width: 204, height: 78 }
    case 'client-cluster':
      return { width: 186, height: 68 }
    case 'unplugged':
      return { width: 164, height: 62 }
    case 'client':
    default:
      return { width: 184, height: 66 }
  }
}

function formatLinkSpeedShort(speedMbps?: number): string {
  if (!speedMbps || speedMbps <= 0) return 'Down'
  if (speedMbps >= 1000) return `${speedMbps / 1000}G`
  return `${speedMbps}M`
}

function matchesSearchQuery(node: TopologyNodeData, query: string): boolean {
  if (!query) return false
  const q = query.toLowerCase()
  if (
    node.title.toLowerCase().includes(q) ||
    node.subtitle.toLowerCase().includes(q) ||
    (node.meta && node.meta.toLowerCase().includes(q)) ||
    (node.badge && node.badge.toLowerCase().includes(q))
  ) {
    return true
  }
  if (node.server) {
    if (
      node.server.ip.toLowerCase().includes(q) ||
      node.server.hostname.toLowerCase().includes(q) ||
      node.server.services.some(
        (s) => s.name.toLowerCase().includes(q) || String(s.port).includes(q)
      )
    ) {
      return true
    }
  }
  if (node.camera) {
    if (
      node.camera.ip.toLowerCase().includes(q) ||
      node.camera.location.toLowerCase().includes(q) ||
      node.camera.brand.toLowerCase().includes(q)
    ) {
      return true
    }
  }
  if (node.client) {
    if (
      node.client.ip.toLowerCase().includes(q) ||
      node.client.mac.toLowerCase().includes(q) ||
      node.client.hostname.toLowerCase().includes(q)
    ) {
      return true
    }
  }
  if (node.clusterClients) {
    return node.clusterClients.some(
      (c) =>
        c.hostname.toLowerCase().includes(q) ||
        c.ip.toLowerCase().includes(q) ||
        c.mac.toLowerCase().includes(q)
    )
  }
  return false
}

function portEdgeTone(port?: SwitchPortInfo, childStatus?: TopologyNodeStatus): TopologyEdgeTone {
  if (!port || !port.connected || childStatus === 'offline') return 'offline'
  if (childStatus === 'degraded' || port.speedMbps < 1000) return 'fast'
  return 'gigabit'
}

export function buildTopologyGraph(
  snapshot: DashboardSnapshot,
  options: {
    orientation: TopologyOrientation
    filter: TopologyFilter
    expandedClusters: Set<string>
    searchQuery: string
  }
): TopologyGraphResult {
  const { orientation, filter, expandedClusters, searchQuery } = options
  const q = searchQuery.trim().toLowerCase()

  const clients = snapshot.clients ?? []
  const servers = snapshot.servers ?? []
  const cameras = snapshot.cameras ?? []
  const wanIface = snapshot.interfaces.find((i) => i.id === 'wan') ?? snapshot.interfaces[0]

  const switchPorts: SwitchPortInfo[] =
    snapshot.switchPorts && snapshot.switchPorts.length > 0
      ? [...snapshot.switchPorts].sort((a, b) => a.id - b.id)
      : [
          {
            id: 1,
            label: 'Port 1',
            role: 'WAN',
            connected: wanIface?.status === 'up',
            speedMbps: wanIface?.status === 'up' ? 1000 : 0,
            duplex: wanIface?.status === 'up' ? 'full' : undefined,
          },
          { id: 2, label: 'Port 2', role: 'LAN', connected: false, speedMbps: 0 },
          { id: 3, label: 'Port 3', role: 'LAN', connected: false, speedMbps: 0 },
          { id: 4, label: 'Port 4', role: 'LAN', connected: false, speedMbps: 0 },
        ]

  const wanPort = switchPorts.find((p) => p.role.toUpperCase() === 'WAN') ?? switchPorts[0]
  const lanPorts = switchPorts.filter((p) => p.id !== wanPort?.id)

  // Correlate registered servers & cameras with live clients by IP
  const clientByIp = new Map<string, DhcpClient>()
  for (const c of clients) {
    clientByIp.set(c.ip.trim(), c)
  }

  const serverIps = new Set(servers.map((s) => s.ip.trim()))
  const cameraIps = new Set(cameras.map((c) => c.ip.trim()))

  type PlacedDevice =
    | { kind: 'server'; server: ArmMiniServer; client?: DhcpClient }
    | { kind: 'camera'; camera: IpCamera; client?: DhcpClient }
    | { kind: 'client'; client: DhcpClient }

  const portBuckets = new Map<number, PlacedDevice[]>()
  for (const p of lanPorts) portBuckets.set(p.id, [])

  const wifiBuckets: Record<'5G' | '2.4G', PlacedDevice[]> = {
    '5G': [],
    '2.4G': [],
  }
  const unmappedDevices: PlacedDevice[] = []

  const placeDevice = (dev: PlacedDevice, linkedClient?: DhcpClient) => {
    if (linkedClient?.connectionType === 'wifi') {
      const band: '5G' | '2.4G' = linkedClient.band === '5G' ? '5G' : '2.4G'
      wifiBuckets[band].push(dev)
      return
    }
    if (linkedClient?.port && portBuckets.has(linkedClient.port)) {
      portBuckets.get(linkedClient.port)!.push(dev)
      return
    }
    if (linkedClient?.connectionType === 'lan') {
      const firstUpPort = lanPorts.find((p) => p.connected) ?? lanPorts[0]
      if (firstUpPort) {
        portBuckets.get(firstUpPort.id)!.push(dev)
        return
      }
    }
    unmappedDevices.push(dev)
  }

  // Filter predicates
  const includeServer = (s: ArmMiniServer) => {
    if (filter === 'online' && s.status === 'offline') return false
    if (filter === 'untrusted') {
      const c = clientByIp.get(s.ip.trim())
      return c?.trusted === false
    }
    return true
  }

  const includeCamera = (cam: IpCamera) => {
    if (filter === 'online' && cam.status !== 'online') return false
    if (filter === 'untrusted') {
      const c = clientByIp.get(cam.ip.trim())
      return c?.trusted === false
    }
    return true
  }

  const includeRegularClient = (c: DhcpClient) => {
    if (filter === 'infra') return false
    if (filter === 'online' && !c.active) return false
    if (filter === 'untrusted' && c.trusted !== false) return false
    return true
  }

  for (const srv of servers) {
    if (!includeServer(srv)) continue
    const linked = clientByIp.get(srv.ip.trim())
    placeDevice({ kind: 'server', server: srv, client: linked }, linked)
  }

  for (const cam of cameras) {
    if (!includeCamera(cam)) continue
    const linked = clientByIp.get(cam.ip.trim())
    placeDevice({ kind: 'camera', camera: cam, client: linked }, linked)
  }

  for (const c of clients) {
    const ip = c.ip.trim()
    if (serverIps.has(ip) || cameraIps.has(ip)) continue
    if (!includeRegularClient(c)) continue
    placeDevice({ kind: 'client', client: c }, c)
  }

  const makeServerItem = (
    srv: ArmMiniServer,
    linkedClient: DhcpClient | undefined,
    edgeLabel: string | undefined,
    edgeTone: TopologyEdgeTone
  ): TreeItem => {
    const status: TopologyNodeStatus =
      srv.status === 'online' ? 'online' : srv.status === 'degraded' ? 'degraded' : 'offline'
    const node: TopologyNodeData = {
      id: `server-${srv.id}`,
      kind: 'server',
      title: srv.name,
      subtitle: srv.ip,
      badge: srv.probeMode.toUpperCase(),
      meta:
        status === 'offline'
          ? 'Unreachable'
          : `CPU ${srv.cpuPercent}% · ${srv.tempC}°C${
              srv.containersTotal > 0 ? ` · ${srv.containersRunning}/${srv.containersTotal} ctr` : ''
            }`,
      status,
      untrusted: linkedClient?.trusted === false,
      server: srv,
      client: linkedClient,
    }
    node.matchedSearch = matchesSearchQuery(node, q)
    return {
      node,
      edgeLabel,
      edgeTone: status === 'offline' ? 'offline' : status === 'degraded' ? 'fast' : edgeTone,
      children: [],
    }
  }

  const makeCameraItem = (
    cam: IpCamera,
    linkedClient: DhcpClient | undefined,
    edgeLabel: string | undefined,
    edgeTone: TopologyEdgeTone
  ): TreeItem => {
    const isOnline = cam.status === 'online'
    const status: TopologyNodeStatus = !isOnline
      ? 'offline'
      : cam.rtspOpen === false
        ? 'degraded'
        : 'online'
    const node: TopologyNodeData = {
      id: `camera-${cam.id}`,
      kind: 'camera',
      title: cam.name,
      subtitle: cam.ip,
      badge: cam.rtspOpen ? `:${cam.rtspPort} OK` : cam.resolution || 'RTSP',
      meta: isOnline
        ? `${cam.location || cam.brand} · ${cam.latencyMs}ms`
        : `${cam.location || cam.brand} · Offline`,
      status,
      untrusted: linkedClient?.trusted === false,
      camera: cam,
      client: linkedClient,
    }
    node.matchedSearch = matchesSearchQuery(node, q)
    return {
      node,
      edgeLabel,
      edgeTone: status === 'offline' ? 'offline' : edgeTone,
      children: [],
    }
  }

  const makeClientItem = (
    c: DhcpClient,
    edgeLabel: string | undefined,
    edgeTone: TopologyEdgeTone
  ): TreeItem => {
    const status: TopologyNodeStatus = c.active ? 'online' : 'idle'
    const isWifi = c.connectionType === 'wifi'
    const node: TopologyNodeData = {
      id: `client-${c.mac}-${c.ip}`,
      kind: 'client',
      title: c.hostname || c.ip,
      subtitle: c.ip,
      badge: c.trusted === false ? 'NEW' : isWifi && c.rssi !== undefined ? `${c.rssi} dBm` : undefined,
      meta: isWifi
        ? c.linkSpeedMbps
          ? `${c.linkSpeedMbps} Mbps · ${c.active ? 'Online' : 'Idle'}`
          : c.active
            ? 'WiFi Online'
            : 'WiFi Idle'
        : c.linkSpeedMbps
          ? `${c.linkSpeedMbps} Mbps · ${c.active ? 'Online' : 'Idle'}`
          : c.active
            ? 'Wired Online'
            : 'Wired Idle',
      status,
      untrusted: c.trusted === false,
      client: c,
    }
    node.matchedSearch = matchesSearchQuery(node, q)
    return {
      node,
      edgeLabel,
      edgeTone: !c.active ? 'offline' : edgeTone,
      children: [],
    }
  }

  const makeClusterOrClients = (
    clusterId: string,
    labelPrefix: string,
    groupClients: DhcpClient[],
    edgeTone: TopologyEdgeTone
  ): TreeItem[] => {
    if (groupClients.length === 0) return []
    // Always show individual leaves when 1 client, untrusted filter, or search matches inside
    const forceExpand =
      groupClients.length === 1 ||
      filter === 'untrusted' ||
      expandedClusters.has(clusterId) ||
      (q.length > 0 &&
        groupClients.some(
          (c) =>
            c.hostname.toLowerCase().includes(q) ||
            c.ip.toLowerCase().includes(q) ||
            c.mac.toLowerCase().includes(q)
        ))

    if (forceExpand && groupClients.length === 1) {
      return [makeClientItem(groupClients[0], undefined, edgeTone)]
    }

    const activeCnt = groupClients.filter((c) => c.active).length
    const untrustedCnt = groupClients.filter((c) => c.trusted === false).length
    const clusterNode: TopologyNodeData = {
      id: clusterId,
      kind: 'client-cluster',
      title: `${groupClients.length} ${labelPrefix}`,
      subtitle: `${activeCnt} online · ${groupClients.length - activeCnt} idle`,
      badge: untrustedCnt > 0 ? `${untrustedCnt} New` : forceExpand ? 'Expanded' : 'Expand',
      meta: forceExpand ? 'Click to collapse' : 'Click to inspect devices',
      status: activeCnt > 0 ? 'online' : 'idle',
      untrusted: untrustedCnt > 0,
      clusterClients: groupClients,
      clusterExpanded: forceExpand,
    }
    clusterNode.matchedSearch = matchesSearchQuery(clusterNode, q)

    const childLeaves = forceExpand
      ? groupClients.map((c) => makeClientItem(c, undefined, edgeTone))
      : []

    return [
      {
        node: clusterNode,
        edgeTone: activeCnt > 0 ? edgeTone : 'offline',
        children: childLeaves,
      },
    ]
  }

  const gatewayChildren: TreeItem[] = []
  let inferredSwitchCount = 0

  // 1. Physical LAN Ports (Port 2, Port 3, Port 4)
  for (const port of lanPorts) {
    const devices = portBuckets.get(port.id) ?? []
    const speedLabel = formatLinkSpeedShort(port.speedMbps)
    const portLabel = `LAN ${port.id} · ${speedLabel}`
    const baseTone: TopologyEdgeTone = !port.connected
      ? 'offline'
      : port.speedMbps >= 1000
        ? 'gigabit'
        : 'fast'

    if (devices.length === 0) {
      if (filter === 'all' || filter === 'infra') {
        const unpluggedNode: TopologyNodeData = {
          id: `port-${port.id}-empty`,
          kind: 'unplugged',
          title: port.connected ? `${port.label} Active` : `${port.label} Unplugged`,
          subtitle: port.connected ? `Link ${speedLabel} · No MACs` : 'No cable detected',
          badge: speedLabel,
          status: port.connected ? 'idle' : 'offline',
          port,
        }
        gatewayChildren.push({
          node: unpluggedNode,
          edgeLabel: portLabel,
          edgeTone: port.connected ? baseTone : 'offline',
          children: [],
        })
      }
      continue
    }

    // Single device directly connected to this physical port
    if (devices.length === 1) {
      const only = devices[0]
      if (only.kind === 'server') {
        gatewayChildren.push(makeServerItem(only.server, only.client, portLabel, baseTone))
      } else if (only.kind === 'camera') {
        gatewayChildren.push(makeCameraItem(only.camera, only.client, portLabel, baseTone))
      } else {
        gatewayChildren.push(makeClientItem(only.client, portLabel, baseTone))
      }
      continue
    }

    // Multiple wired devices on the same LAN port -> Auto-infer Unmanaged Switch (Ruijie Cloud parity!)
    inferredSwitchCount += 1
    const switchId = `switch-port-${port.id}`
    const swServers = devices.filter((d): d is Extract<PlacedDevice, { kind: 'server' }> => d.kind === 'server')
    const swCameras = devices.filter((d): d is Extract<PlacedDevice, { kind: 'camera' }> => d.kind === 'camera')
    const swClients = devices
      .filter((d): d is Extract<PlacedDevice, { kind: 'client' }> => d.kind === 'client')
      .map((d) => d.client)

    const swChildren: TreeItem[] = [
      ...swServers.map((d) => makeServerItem(d.server, d.client, undefined, baseTone)),
      ...swCameras.map((d) => makeCameraItem(d.camera, d.client, undefined, baseTone)),
      ...makeClusterOrClients(`cluster-port-${port.id}`, 'LAN Clients', swClients, baseTone),
    ]

    const switchNode: TopologyNodeData = {
      id: switchId,
      kind: 'switch',
      title: `Unmanaged Switch`,
      subtitle: `Uplink ${port.label} · ${speedLabel}`,
      badge: `${devices.length} dev`,
      meta: 'Auto-inferred L2 switch',
      status: port.connected ? 'online' : 'offline',
      port,
      switchDeviceCount: devices.length,
      switchChildren: [
        ...swServers.map((d) => ({
          id: `server-${d.server.id}`,
          title: d.server.name,
          subtitle: d.server.ip,
          status: (d.server.status === 'online'
            ? 'online'
            : d.server.status === 'degraded'
              ? 'degraded'
              : 'offline') as TopologyNodeStatus,
        })),
        ...swCameras.map((d) => ({
          id: `camera-${d.camera.id}`,
          title: d.camera.name,
          subtitle: d.camera.ip,
          status: (d.camera.status === 'online' ? 'online' : 'offline') as TopologyNodeStatus,
        })),
        ...swClients.map((c) => ({
          id: `client-${c.mac}-${c.ip}`,
          title: c.hostname || c.ip,
          subtitle: c.ip,
          status: (c.active ? 'online' : 'idle') as TopologyNodeStatus,
        })),
      ],
    }
    switchNode.matchedSearch = matchesSearchQuery(switchNode, q)

    gatewayChildren.push({
      node: switchNode,
      edgeLabel: portLabel,
      edgeTone: portEdgeTone(port, switchNode.status),
      edgeAnimated: port.connected && port.speedMbps >= 1000,
      children: swChildren,
    })
  }

  // 2. WiFi 5G & 2.4G Radio Branches
  for (const band of ['5G', '2.4G'] as const) {
    const items = wifiBuckets[band]
    if (items.length === 0) continue

    const bandServers = items.filter((d): d is Extract<PlacedDevice, { kind: 'server' }> => d.kind === 'server')
    const bandCameras = items.filter((d): d is Extract<PlacedDevice, { kind: 'camera' }> => d.kind === 'camera')
    const bandClients = items
      .filter((d): d is Extract<PlacedDevice, { kind: 'client' }> => d.kind === 'client')
      .map((d) => d.client)

    const allLinked = items
      .map((d) => (d.kind === 'client' ? d.client : d.client))
      .filter((c): c is DhcpClient => Boolean(c))
    const ssid = allLinked.find((c) => c.ssid)?.ssid || `WiFi ${band}`
    const rssiVals = allLinked.map((c) => c.rssi).filter((r): r is number => typeof r === 'number')
    const avgRssi =
      rssiVals.length > 0 ? Math.round(rssiVals.reduce((a, b) => a + b, 0) / rssiVals.length) : undefined

    const activeInBand =
      bandServers.filter((d) => d.server.status !== 'offline').length +
      bandCameras.filter((d) => d.camera.status === 'online').length +
      bandClients.filter((c) => c.active).length

    const bandChildren: TreeItem[] = [
      ...bandServers.map((d) => makeServerItem(d.server, d.client, undefined, 'wifi')),
      ...bandCameras.map((d) => makeCameraItem(d.camera, d.client, undefined, 'wifi')),
      ...makeClusterOrClients(`cluster-wifi-${band}`, `${band} Clients`, bandClients, 'wifi'),
    ]

    if (bandChildren.length === 0) continue

    const bandNode: TopologyNodeData = {
      id: `wifi-${band}`,
      kind: 'wifi-band',
      title: `WiFi ${band}`,
      subtitle: ssid,
      badge: `${activeInBand}/${items.length}`,
      meta: avgRssi !== undefined ? `Avg RSSI ${avgRssi} dBm` : `${band} Radio`,
      status: activeInBand > 0 ? 'online' : 'idle',
      band,
      ssid,
      avgRssi,
    }
    bandNode.matchedSearch = matchesSearchQuery(bandNode, q)

    gatewayChildren.push({
      node: bandNode,
      edgeLabel: `WiFi ${band}`,
      edgeTone: activeInBand > 0 ? 'wifi' : 'offline',
      children: bandChildren,
    })
  }

  // 3. Unmapped registered servers/cameras (e.g. offline static nodes not in ARP/laninfos)
  if (unmappedDevices.length > 0) {
    for (const dev of unmappedDevices) {
      if (dev.kind === 'server') {
        gatewayChildren.push(makeServerItem(dev.server, dev.client, 'LAN', 'fast'))
      } else if (dev.kind === 'camera') {
        gatewayChildren.push(makeCameraItem(dev.camera, dev.client, 'LAN', 'fast'))
      } else {
        gatewayChildren.push(makeClientItem(dev.client, 'LAN', 'fast'))
      }
    }
  }

  // Gateway Root Node
  const memPct = Math.round((snapshot.memory.usedMb / Math.max(snapshot.memory.totalMb, 1)) * 100)
  const gatewayNode: TopologyNodeData = {
    id: 'gateway-router',
    kind: 'gateway',
    title: snapshot.system.hostname || 'RG-MA3036',
    subtitle: snapshot.system.routerIp,
    badge: 'Gateway',
    meta: `CPU ${snapshot.system.cpuUsagePercent}% · RAM ${memPct}% · ${snapshot.system.temperatureC}°C`,
    status: snapshot.system.temperatureC >= 80 ? 'degraded' : 'online',
  }
  gatewayNode.matchedSearch = matchesSearchQuery(gatewayNode, q)

  // Internet / ISP Root Node
  const ispHealthStatus = snapshot.ispHealth?.overallStatus
  const internetStatus: TopologyNodeStatus =
    wanIface?.status === 'down' || ispHealthStatus === 'down'
      ? 'offline'
      : ispHealthStatus === 'degraded'
        ? 'degraded'
        : 'online'

  const internetNode: TopologyNodeData = {
    id: 'internet-isp',
    kind: 'internet',
    title: snapshot.isp.provider || 'Internet / ISP',
    subtitle: snapshot.isp.publicIp || 'WAN Uplink',
    badge:
      internetStatus === 'offline'
        ? 'DOWN'
        : `${snapshot.ispHealth?.avgLatencyMs ?? snapshot.isp.latencyMs} ms`,
    meta:
      snapshot.ispHealth !== undefined
        ? `Loss ${snapshot.ispHealth.packetLossPercent}% · Jitter ${snapshot.ispHealth.avgJitterMs}ms`
        : `${snapshot.isp.region}, ${snapshot.isp.country}`,
    status: internetStatus,
  }
  internetNode.matchedSearch = matchesSearchQuery(internetNode, q)

  const wanSpeedLabel = formatLinkSpeedShort(wanPort?.speedMbps || (wanIface?.status === 'up' ? 1000 : 0))
  const rootTree: TreeItem = {
    node: internetNode,
    children: [
      {
        node: gatewayNode,
        edgeLabel: `WAN · ${wanSpeedLabel}`,
        edgeTone:
          internetStatus === 'offline'
            ? 'offline'
            : internetStatus === 'degraded' || (wanPort?.speedMbps ?? 1000) < 1000
              ? 'fast'
              : 'gigabit',
        edgeAnimated: internetStatus !== 'offline',
        children: gatewayChildren,
      },
    ],
  }

  // Deterministic Recursive Subtree Layout (supports LR and TB seamlessly)
  const LEVEL_GAP = orientation === 'LR' ? 116 : 92
  const SIBLING_GAP = orientation === 'LR' ? 20 : 24
  const PADDING = 48

  const subtreeSpan = new Map<string, number>()

  function measure(item: TreeItem): number {
    const sz = getNodeSize(item.node.kind)
    const ownSpan = orientation === 'LR' ? sz.height : sz.width
    if (item.children.length === 0) {
      subtreeSpan.set(item.node.id, ownSpan)
      return ownSpan
    }
    let childrenTotal = 0
    for (let i = 0; i < item.children.length; i++) {
      childrenTotal += measure(item.children[i])
      if (i > 0) childrenTotal += SIBLING_GAP
    }
    const span = Math.max(ownSpan, childrenTotal)
    subtreeSpan.set(item.node.id, span)
    return span
  }

  const totalSpan = measure(rootTree)

  // Compute max primary dimension per depth level for crisp vertical/horizontal column alignment
  const maxDimByDepth = new Map<number, number>()
  function collectDepthDims(item: TreeItem, depth: number) {
    const sz = getNodeSize(item.node.kind)
    const primary = orientation === 'LR' ? sz.width : sz.height
    maxDimByDepth.set(depth, Math.max(maxDimByDepth.get(depth) ?? 0, primary))
    for (const ch of item.children) collectDepthDims(ch, depth + 1)
  }
  collectDepthDims(rootTree, 0)

  const depthOffsets = new Map<number, number>()
  let cursor = PADDING
  const maxDepth = Math.max(...Array.from(maxDimByDepth.keys()), 0)
  for (let d = 0; d <= maxDepth; d++) {
    depthOffsets.set(d, cursor)
    cursor += (maxDimByDepth.get(d) ?? 180) + LEVEL_GAP
  }
  const totalPrimary = cursor - LEVEL_GAP + PADDING

  const positionedNodes: PositionedTopologyNode[] = []
  const nodeById = new Map<string, PositionedTopologyNode>()
  const rawEdges: {
    sourceId: string
    targetId: string
    label?: string
    tone: TopologyEdgeTone
    animated?: boolean
  }[] = []

  function place(item: TreeItem, depth: number, spanStart: number) {
    const sz = getNodeSize(item.node.kind)
    const span = subtreeSpan.get(item.node.id) ?? (orientation === 'LR' ? sz.height : sz.width)
    const colStart = depthOffsets.get(depth) ?? PADDING
    const colPrimary = maxDimByDepth.get(depth) ?? (orientation === 'LR' ? sz.width : sz.height)

    let x: number
    let y: number
    if (orientation === 'LR') {
      x = colStart + (colPrimary - sz.width) / 2
      y = spanStart + (span - sz.height) / 2
    } else {
      x = spanStart + (span - sz.width) / 2
      y = colStart + (colPrimary - sz.height) / 2
    }

    const positioned: PositionedTopologyNode = {
      ...item.node,
      x,
      y,
      width: sz.width,
      height: sz.height,
      depth,
    }
    positionedNodes.push(positioned)
    nodeById.set(positioned.id, positioned)

    if (item.children.length > 0) {
      let childrenTotal = 0
      for (let i = 0; i < item.children.length; i++) {
        childrenTotal += subtreeSpan.get(item.children[i].node.id) ?? 0
        if (i > 0) childrenTotal += SIBLING_GAP
      }
      let childOffset = spanStart + (span - childrenTotal) / 2
      for (const ch of item.children) {
        const chSpan = subtreeSpan.get(ch.node.id) ?? 0
        rawEdges.push({
          sourceId: item.node.id,
          targetId: ch.node.id,
          label: ch.edgeLabel,
          tone: ch.edgeTone ?? 'gigabit',
          animated: ch.edgeAnimated,
        })
        place(ch, depth + 1, childOffset)
        childOffset += chSpan + SIBLING_GAP
      }
    }
  }

  place(rootTree, 0, PADDING)

  const edges: TopologyEdge[] = rawEdges.map((e) => {
    const src = nodeById.get(e.sourceId)!
    const dst = nodeById.get(e.targetId)!

    let x1: number
    let y1: number
    let x2: number
    let y2: number
    let path: string
    let labelX: number
    let labelY: number

    if (orientation === 'LR') {
      x1 = src.x + src.width
      y1 = src.y + src.height / 2
      x2 = dst.x
      y2 = dst.y + dst.height / 2
      const dx = Math.max(36, (x2 - x1) * 0.5)
      path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
      labelX = (x1 + x2) / 2
      labelY = (y1 + y2) / 2
    } else {
      x1 = src.x + src.width / 2
      y1 = src.y + src.height
      x2 = dst.x + dst.width / 2
      y2 = dst.y
      const dy = Math.max(32, (y2 - y1) * 0.5)
      path = `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`
      labelX = (x1 + x2) / 2
      labelY = (y1 + y2) / 2
    }

    return {
      id: `${e.sourceId}->${e.targetId}`,
      sourceId: e.sourceId,
      targetId: e.targetId,
      label: e.label,
      tone: e.tone,
      animated: e.animated,
      path,
      labelX,
      labelY,
    }
  })

  const canvasWidth = orientation === 'LR' ? totalPrimary : totalSpan + PADDING * 2
  const canvasHeight = orientation === 'LR' ? totalSpan + PADDING * 2 : totalPrimary

  const summary: TopologySummary = {
    gateways: 1,
    switches: inferredSwitchCount,
    onlineServers: servers.filter((s) => s.status !== 'offline').length,
    totalServers: servers.length,
    onlineCameras: cameras.filter((c) => c.status === 'online').length,
    totalCameras: cameras.length,
    activeClients: clients.filter((c) => c.active).length,
    totalClients: clients.length,
    untrustedClients: clients.filter((c) => c.trusted === false).length,
  }

  return {
    nodes: positionedNodes,
    edges,
    width: canvasWidth,
    height: canvasHeight,
    summary,
  }
}
