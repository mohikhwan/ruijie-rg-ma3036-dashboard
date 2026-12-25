export function formatUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (d > 0) return `${d}d ${h}h ${m}m ${sec}s`
  if (h > 0) return `${h}h ${m}m ${sec}s`
  return `${m}m ${sec}s`
}

export function formatShortUptime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d ${h}h`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}

export function formatMb(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`
  }
  return `${Math.round(mb)} MB`
}

export function formatMbps(mbps: number): string {
  if (mbps < 1) {
    return `${Math.round(mbps * 1000)} Kbps`
  }
  return `${mbps.toFixed(1)} Mbps`
}

export function maskIp(ip: string): string {
  const parts = ip.split('.')
  if (parts.length !== 4) return '•••.•••.•••.•••'
  return `${parts[0]}.${parts[1]}.•••.•••`
}

export function tempStatus(tempC: number): {
  label: string
  tone: 'emerald' | 'amber' | 'rose'
} {
  if (tempC >= 70) return { label: 'Hot', tone: 'rose' }
  if (tempC >= 60) return { label: 'Warm', tone: 'amber' }
  return { label: 'Nominal', tone: 'emerald' }
}
