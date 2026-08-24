/**
 * Browser implementation of window.api for the GitHub Pages live preview.
 * Implements the exact Api contract from src/preload/index.ts against an
 * in-memory fake network (see demo-data.ts), so the REAL renderer components
 * run unmodified: scans stream progress/host/log events like the Electron
 * engine, the port scanner fills in services, monitoring raises alerts, file
 * downloads are produced client-side via Blobs.
 */

import type {
  DataBackupCounts,
  DeviceProfile,
  ExportFormat,
  HostResult,
  KnownDevice,
  MapRestoreResult,
  MonitorEvent,
  PortScanOptions,
  ScanEvent,
  ScanOptions,
  ScanState,
  ScanStatus,
  ScanSummary,
  TopologyData,
  UpdateState
} from '../shared/types'
import {
  ARP_TABLE,
  DEVICES,
  INTERFACES,
  initialHistory,
  initialHosts,
  initialLedger,
  initialMonitorEvents,
  initialProfiles,
  initialTopology,
  portsFor
} from './demo-data'
import pkg from '../../package.json'

type ScanListener = (ev: ScanEvent) => void
type MonitorListener = (ev: MonitorEvent) => void
type TopologyListener = (data: TopologyData) => void
type UpdateListener = (state: UpdateState) => void
type MaximizeListener = (maximized: boolean) => void

// ---------------------------------------------------------------------------
// Mutable demo stores
// ---------------------------------------------------------------------------

let settings = { autoUpdate: false, skipUpdateVersion: null as string | null }
let profiles = initialProfiles()
let ledger = initialLedger()
let events = initialMonitorEvents()
let history = initialHistory()
let topology = initialTopology()
let eventId = Math.max(...events.map((e) => e.id)) + 1
let scanSeq = 1

interface ScannerStore {
  status: ScanStatus
  summary: ScanSummary | null
  hosts: HostResult[]
}
let scanner: ScannerStore = { status: 'idle', summary: null, hosts: [] }

function resetStores(): void {
  settings = { autoUpdate: false, skipUpdateVersion: null }
  profiles = initialProfiles()
  ledger = initialLedger()
  events = initialMonitorEvents()
  history = initialHistory()
  topology = initialTopology()
  eventId = Math.max(...events.map((e) => e.id)) + 1
  scanSeq = 1
  stopTicking()
  scanner = { status: 'idle', summary: null, hosts: [] }
}

function norm(mac: string): string {
  return mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase()
}

function deviceKeyOf(h: HostResult): string {
  return h.mac ? norm(h.mac) : h.ip
}

function snapshot(): ScanState {
  return { status: scanner.status, summary: scanner.summary, hosts: [...scanner.hosts] }
}

// ---------------------------------------------------------------------------
// Event subscriptions
// ---------------------------------------------------------------------------

const scanListeners = new Set<ScanListener>()
const monitorListeners = new Set<MonitorListener>()
const topologyListeners = new Set<TopologyListener>()
const updateListeners = new Set<UpdateListener>()
const maximizeListeners = new Set<MaximizeListener>()

function emitScan(ev: ScanEvent): void {
  for (const l of scanListeners) l(ev)
}
function emitLog(level: 'info' | 'warn' | 'error', message: string): void {
  emitScan({ type: 'log', level, message })
}
function pushMonitor(ev: MonitorEvent): void {
  events = [...events, ev]
  for (const l of monitorListeners) l(ev)
}
function pushTopology(data: TopologyData): void {
  topology = data
  for (const l of topologyListeners) l(data)
}
let updateState: UpdateState = { phase: 'idle', version: null, progress: 0, error: null, autoUpdate: settings.autoUpdate }
function pushUpdate(patch: Partial<UpdateState>): void {
  updateState = { ...updateState, ...patch }
  for (const l of updateListeners) l(updateState)
}

// ---------------------------------------------------------------------------
// Simulated discovery scan
// ---------------------------------------------------------------------------

/** Rough address-count estimate so the progress bar matches the target box. */
function estimateTotal(target: string): number {
  const m = target.trim().match(/\/(\d{1,2})$/)
  if (m) {
    const bits = Number(m[1])
    if (bits >= 0 && bits <= 32) return Math.max(1, Math.min(254, 2 ** (32 - bits) - 2))
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(target.trim())) return 1
  return 64
}

const TICK_MS = 340
/** The guest phone joins mid-sweep and raises a live "new device" alert. */
const GUEST_IP = '192.168.1.63'

interface SweepPlan {
  timer: ReturnType<typeof setInterval> | null
  queue: HostResult[]
  startedAt: number
  target: string
  total: number
  done: number
  online: number
  guestSeen: boolean
}
let sweep: SweepPlan | null = null

function stopTicking(): void {
  if (sweep?.timer) clearInterval(sweep.timer)
  if (sweep) sweep.timer = null
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function finishSweep(cancelled: boolean): void {
  stopTicking()
  const plan = sweep
  sweep = null
  if (!plan) return
  if (cancelled) {
    scanner.status = 'cancelled'
    emitLog('warn', 'Scan cancelled.')
    return
  }
  const finishedAt = new Date().toISOString()
  scanner.status = 'finished'
  scanner.summary = {
    target: plan.target,
    startedAt: new Date(plan.startedAt).toISOString(),
    finishedAt,
    durationMs: Date.now() - plan.startedAt,
    total: plan.total,
    online: plan.online
  }
  emitScan({ type: 'done', summary: scanner.summary })
  emitLog('info', `Scan finished — ${plan.online} device(s) online of ${plan.total} addresses.`)

  // Record the scan in history, exactly like the main process does.
  const entryId = `demo-live-${scanSeq++}`
  history = [
    ...history.slice(-49),
    {
      id: entryId,
      target: plan.target,
      startedAt: new Date(plan.startedAt).toISOString(),
      finishedAt,
      durationMs: Date.now() - plan.startedAt,
      total: plan.total,
      online: plan.online,
      devices: scanner.hosts
        .filter((h) => h.status === 'online')
        .map((h) => ({
          key: deviceKeyOf(h),
          ip: h.ip,
          mac: h.mac,
          hostname: h.hostname,
          vendor: h.vendor,
          deviceType: h.deviceType,
          openPorts: [...h.openPorts]
        }))
    }
  ]
}

function tick(): void {
  const plan = sweep
  if (!plan || !plan.timer) return
  const next = plan.queue.shift()
  if (!next) {
    finishSweep(false)
    return
  }

  // The guest phone is brand-new: raise a live "new device" alert.
  if (next.ip === GUEST_IP && !plan.guestSeen) {
    plan.guestSeen = true
    const known: KnownDevice = {
      key: deviceKeyOf(next),
      ip: next.ip,
      mac: next.mac,
      hostname: next.hostname,
      vendor: next.vendor,
      deviceType: next.deviceType,
      firstSeen: new Date().toISOString(),
      lastSeen: new Date().toISOString(),
      lastState: 'online'
    }
    ledger = [...ledger.filter((d) => d.key !== known.key), known]
    pushMonitor({ id: ++eventId, type: 'new', device: known, at: new Date().toISOString() })
    emitLog('info', `New device joined: ${next.hostname} (${next.ip}).`)
  } else if (next.status === 'offline') {
    emitLog('info', `${next.hostname} did not answer — shown as offline.`)
  }

  scanner.hosts = [...scanner.hosts.filter((h) => h.ip !== next.ip), next]
  plan.done += 1
  if (next.status === 'online') plan.online += 1
  emitScan({ type: 'host', host: next })
  emitScan({ type: 'progress', progress: { total: plan.total, done: plan.done, online: plan.online } })
}

async function startScan(options: ScanOptions): Promise<ScanState> {
  if (sweep) return snapshot()

  const total = estimateTotal(options.target)
  const methods = Object.entries(options.methods)
    .filter(([, on]) => on)
    .map(([name]) => name.toUpperCase())
  const now = Date.now()

  scanner.hosts = []
  scanner.summary = null
  scanner.status = 'running'

  const online = shuffle(initialHosts().filter((h) => h.status === 'online'))
  const offline = initialHosts().filter((h) => h.status === 'offline')
  const guest = initialHosts().find((h) => h.ip === GUEST_IP) ?? null
  const insertAt = Math.max(1, Math.floor(online.length * 0.6))
  const queue = [...online.slice(0, insertAt), ...(guest ? [guest] : []), ...online.slice(insertAt), ...offline]

  sweep = {
    timer: null,
    queue,
    startedAt: now,
    target: options.target,
    total,
    done: 0,
    online: 0,
    guestSeen: false
  }

  emitLog('info', `Starting discovery sweep on ${options.target} (${methods.join(', ') || 'no methods'}).`)
  emitLog('info', `ARP snapshot captured — ${Math.min(DEVICES.length, 14)} neighbor entries.`)
  emitScan({ type: 'progress', progress: { total, done: 0, online: 0 } })

  sweep.timer = setInterval(tick, TICK_MS)
  return snapshot()
}

// ---------------------------------------------------------------------------
// Simulated standalone port scan
// ---------------------------------------------------------------------------

async function runPortScan(options: PortScanOptions): Promise<void> {
  const ips = options.ips.filter((ip) => scanner.hosts.some((h) => h.ip === ip && h.status === 'online'))
  let openTotal = 0

  for (let i = 0; i < ips.length; i++) {
    emitScan({ type: 'portProgress', progress: { scanned: i, total: ips.length, currentIp: ips[i] } })
    await new Promise((r) => setTimeout(r, 150))
    const found = portsFor(ips[i])
    openTotal += options.protocol === 'udp' ? found.udpOpen.length : found.open.length
  }
  emitScan({ type: 'portDone', scanned: ips.length, open: openTotal })
  emitLog(
    'info',
    `Port scan (${options.protocol.toUpperCase()}) finished — ${openTotal} open service(s) on ${ips.length} host(s).`
  )

  for (const ip of ips) {
    const found = portsFor(ip)
    scanner.hosts = scanner.hosts.map((h) => {
      if (h.ip !== ip) return h
      if (options.protocol === 'udp') {
        const openSet = new Set(found.udpOpen)
        return {
          ...h,
          udpOpenPorts: found.udpOpen,
          udpClosedPorts: [],
          udpFilteredPorts: options.ports.filter((p: number) => !openSet.has(p))
        }
      }
      return { ...h, openPorts: found.open }
    })
    const updated = scanner.hosts.find((h) => h.ip === ip)
    if (updated) emitScan({ type: 'host', host: updated })
  }
}

// ---------------------------------------------------------------------------
// Scan-history comparison (mirrors the main-process logic)
// ---------------------------------------------------------------------------

function describeChanges(a: { ip: string; hostname: string | null; deviceType: string; openPorts: number[] }, b: typeof a): string[] {
  const changes: string[] = []
  if (a.ip !== b.ip) changes.push(`IP ${a.ip} → ${b.ip}`)
  if ((a.hostname ?? '') !== (b.hostname ?? '')) changes.push(`Hostname ${a.hostname ?? '—'} → ${b.hostname ?? '—'}`)
  if (a.deviceType !== b.deviceType) changes.push(`Type ${a.deviceType} → ${b.deviceType}`)
  const pa = [...a.openPorts].sort((x, y) => x - y).join(',')
  const pb = [...b.openPorts].sort((x, y) => x - y).join(',')
  if (pa !== pb) changes.push(`Open ports changed (${a.openPorts.length} → ${b.openPorts.length})`)
  return changes
}

// ---------------------------------------------------------------------------
// Client-side file downloads (stand-ins for the native save dialogs)
// ---------------------------------------------------------------------------

function downloadText(name: string, mime: string, text: string): string {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5_000)
  return `Downloads/${name}`
}

function csvField(v: string | number | null): string {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function buildResultsCsv(hosts: HostResult[]): string {
  const header = ['ip', 'status', 'hostname', 'mac', 'vendor', 'latencyMs', 'deviceType', 'openPorts', 'udpOpenPorts', 'udpFilteredPorts', 'firstSeen', 'lastSeen']
  const rows = hosts.map((h) =>
    [
      h.ip,
      h.status,
      h.hostname,
      h.mac,
      h.vendor,
      h.latencyMs,
      h.deviceType,
      h.openPorts.join(';'),
      h.udpOpenPorts.join(';'),
      h.udpFilteredPorts.join(';'),
      h.firstSeen,
      h.lastSeen
    ]
      .map(csvField)
      .join(',')
  )
  return [header.join(','), ...rows].join('\n')
}

// ---------------------------------------------------------------------------
// The Api implementation
// ---------------------------------------------------------------------------

export const mockApi: Window['api'] = {
  // Network info.
  listInterfaces: async () => INTERFACES,
  arpTable: async () => ARP_TABLE,

  // Scan control.
  scan: (options) => startScan(options),
  scanPause: async () => {
    if (scanner.status === 'running') {
      scanner.status = 'paused'
      stopTicking()
    }
    return snapshot()
  },
  scanResume: async () => {
    if (scanner.status === 'paused' && sweep) {
      scanner.status = 'running'
      sweep.timer = setInterval(tick, TICK_MS)
    }
    return snapshot()
  },
  scanCancel: async () => {
    if (scanner.status === 'running' || scanner.status === 'paused') finishSweep(true)
    return snapshot()
  },
  scanState: async () => snapshot(),

  // Port scanning.
  scanPorts: (options) => runPortScan(options),

  // Device profiles.
  getDevices: async () => ({ ...profiles }),
  setDeviceProfile: async (key, patch) => {
    const existing: Partial<DeviceProfile> = profiles[key] ?? {}
    profiles = { ...profiles, [key]: { customName: null, notes: null, tags: [], favorite: false, deviceType: null, ...existing, ...patch } }
    return { ...profiles }
  },

  // Scan history + comparison.
  getHistory: async () => history,
  clearHistory: async () => {
    history = []
    return true
  },
  diffScans: async (aId, bId) => {
    const a = history.find((h) => h.id === aId)
    const b = history.find((h) => h.id === bId)
    if (!a || !b) return null
    const byKeyA = new Map(a.devices.map((d) => [d.key, d]))
    const byKeyB = new Map(b.devices.map((d) => [d.key, d]))
    const added = b.devices.filter((d) => !byKeyA.has(d.key))
    const removed = a.devices.filter((d) => !byKeyB.has(d.key))
    const changed = b.devices.flatMap((d) => {
      const prev = byKeyA.get(d.key)
      if (!prev) return []
      const changes = describeChanges(prev, d)
      return changes.length > 0 ? [{ key: d.key, from: prev, to: d, changes }] : []
    })
    const unchanged = b.devices.filter((d) => byKeyA.has(d.key) && !changed.some((c) => c.key === d.key)).length
    return { added, removed, changed, unchanged }
  },

  // Device monitoring.
  getMonitorEvents: async () => events,
  getKnownDevices: async () => [...ledger].sort((x, y) => y.lastSeen.localeCompare(x.lastSeen)),

  // Switch-aware topology.
  getTopology: async () => topology,
  setTopologyBinding: async (key, switchIp) => {
    const bindings = { ...topology.bindings }
    if (switchIp) bindings[key] = switchIp
    else delete bindings[key]
    pushTopology({ ...topology, bindings })
    return topology
  },
  clearTopologyBindings: async () => {
    pushTopology({ ...topology, bindings: {} })
    return topology
  },
  refreshTopology: async (switchIps) => {
    await new Promise((r) => setTimeout(r, 900))
    const tables = { ...topology.switchTables }
    for (const ip of switchIps) {
      tables[ip] = tables[ip] ? { ...tables[ip], at: new Date().toISOString() } : { ip, macs: [], at: new Date().toISOString(), ok: false, community: null }
    }
    pushTopology({ ...topology, switchTables: tables })
    return topology
  },

  // Map settings backup / restore.
  backupMapSettings: async () => {
    const payload = { app: 'Glassy IP Scanner', version: 1, savedAt: new Date().toISOString(), devices: profiles, topology }
    const path = downloadText('glassy-map-backup.json', 'application/json', JSON.stringify(payload, null, 2))
    return { ok: true, path, devicesCount: Object.keys(profiles).length, bindingsCount: Object.keys(topology.bindings).length }
  },
  restoreMapSettings: async () => {
    const empty: MapRestoreResult = { ok: false, cancelled: true, path: null, devices: {}, bindings: {}, switchTables: {}, devicesCount: 0, bindingsCount: 0 }
    return empty
  },

  // Full data backup / restore.
  backupAllData: async () => {
    const counts = countStores()
    const payload = { app: 'Glassy IP Scanner', version: 2, savedAt: new Date().toISOString(), settings, devices: profiles, topology, ledger, monitorEvents: events, history }
    const path = downloadText('glassy-ip-scanner-backup.json', 'application/json', JSON.stringify(payload, null, 2))
    return { ok: true, path, counts }
  },
  restoreAllData: async () => ({ ok: false, cancelled: true, path: null }),

  clearAllData: async () => {
    const counts = countStores()
    resetStores()
    pushUpdate({ autoUpdate: false })
    return counts
  },

  // Scan-results export.
  exportScanResults: async (hosts: HostResult[], format: ExportFormat) => {
    if (hosts.length === 0) return { ok: false, error: 'Nothing to export yet.', path: null }
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
    if (format === 'csv') {
      const path = downloadText(`glassy-scan-${stamp}.csv`, 'text/csv', buildResultsCsv(hosts))
      return { ok: true, path, count: hosts.length }
    }
    const path = downloadText(`glassy-scan-${stamp}.json`, 'application/json', JSON.stringify(hosts, null, 2))
    return { ok: true, path, count: hosts.length }
  },

  // Wake-on-LAN (nothing to wake in the browser — report success anyway).
  wakeDevice: async () => {
    await new Promise((r) => setTimeout(r, 400))
    return true
  },

  // Open an external http(s) URL in a new browser tab.
  openExternal: async (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer')
    return true
  },

  // App + window helpers (window chrome is inert in the browser).
  getVersion: async () => pkg.version,
  windowMinimize: async () => undefined,
  windowToggleMaximize: async () => false,
  windowIsMaximized: async () => false,
  windowClose: async () => undefined,

  // Updater + settings.
  checkForUpdates: async () => {
    pushUpdate({ phase: 'checking', version: null, error: null })
    await new Promise((r) => setTimeout(r, 1_400))
    pushUpdate({ phase: 'not-available', version: null })
  },
  downloadUpdate: async () => undefined,
  installUpdate: async () => undefined,
  skipUpdate: async (version: string) => {
    settings = { ...settings, skipUpdateVersion: version }
  },
  clearSkipVersion: async () => {
    settings = { ...settings, skipUpdateVersion: null }
  },
  getUpdateState: async () => updateState,
  getSettings: async () => ({ ...settings }),
  setSettings: async (patch) => {
    settings = { ...settings, ...patch }
    pushUpdate({ autoUpdate: settings.autoUpdate })
    return { ...settings }
  },

  // Subscriptions.
  onWindowMaximized: (cb) => {
    maximizeListeners.add(cb)
    return () => maximizeListeners.delete(cb)
  },
  onScanEvent: (cb) => {
    scanListeners.add(cb)
    return () => scanListeners.delete(cb)
  },
  onUpdateState: (cb) => {
    updateListeners.add(cb)
    return () => updateListeners.delete(cb)
  },
  onMonitorEvent: (cb) => {
    monitorListeners.add(cb)
    return () => monitorListeners.delete(cb)
  },
  onTopologyUpdated: (cb) => {
    topologyListeners.add(cb)
    return () => topologyListeners.delete(cb)
  }
}

function countStores(): DataBackupCounts {
  return {
    devices: Object.keys(profiles).length,
    bindings: Object.keys(topology.bindings).length,
    switchTables: Object.keys(topology.switchTables).length,
    knownDevices: ledger.length,
    historyEntries: history.length
  }
}

/** Installs the mock before the React tree mounts. */
export function installMockApi(): void {
  window.api = mockApi
}
