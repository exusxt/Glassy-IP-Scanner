// Electron main-process entry point: app lifecycle, the frameless window and
// the IPC surface that exposes the Node scanning engine to the renderer.

import { app, BrowserWindow, ipcMain, nativeImage, Notification, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type {
  DataBackupCounts,
  DeviceProfile,
  ExportFormat,
  ExportResult,
  HostResult,
  MonitorEvent,
  PortScanOptions,
  ScanEvent,
  ScanOptions,
  ScanState,
  ScanSummary
} from '../shared/types'
import { appVersion } from './app-version'
import { exportScanResults } from './export'
import { backupAllData, backupMapSettings, clearAllData, restoreAllData, restoreMapSettings } from './backup'
import { getDevices, setDeviceProfile } from './devices'
import { clearHistory, diffScans, getHistory, recordScan as recordScanHistory } from './history'
import { getKnownDevices, getKnownHosts, getMonitorEvents, recordScan as recordScanMonitor } from './monitor'
import { MonitorScheduler } from './monitor-scheduler'
import { getSettings, setSettings } from './settings'
import { listInterfaces, readArpTable, ScanManager } from './scanner'
import {
  clearTopologyBindings,
  getTopology,
  refreshSwitchTables,
  setTopologyBinding
} from './topology'
import { initUpdater, syncUpdaterSettings } from './updater'
import { sendWakeOnLan } from './wol'

let mainWindow: BrowserWindow | null = null

/** Single scan manager shared across the app; serializes scans. */
const scanManager = new ScanManager()
/** Runs the optional background discovery schedule in Settings. */
const monitorScheduler = new MonitorScheduler(scanManager)
// After every scan, previously-detected devices inside the scanned range that
// were not reachable come back as offline results from the monitoring ledger,
// so the table and network map keep showing them with their saved metadata.
scanManager.setKnownHostsProvider(getKnownHosts)

/**
 * After a scan finds switches, quietly re-read their SNMP MAC tables in the
 * background and push the fresh topology so the map updates without a manual
 * refresh. Non-blocking; SNMP reads never hold up the UI.
 */
async function autoRefreshTopology(hosts: HostResult[]): Promise<void> {
  const switchIps = hosts.filter((h) => h.status === 'online' && h.deviceType === 'switch').map((h) => h.ip)
  if (switchIps.length === 0) return
  const data = await refreshSwitchTables(switchIps, 1200)
  mainWindow?.webContents.send('topology:updated', data)
}

/** Window icon shared by the title bar and taskbar; falls back to undefined. */
function windowIcon(): Electron.NativeImage | undefined {
  for (const name of ['icon.ico', 'icon.png']) {
    const candidate = join(app.getAppPath(), 'build', name)
    if (existsSync(candidate)) {
      const image = nativeImage.createFromPath(candidate)
      if (!image.isEmpty()) return image
    }
  }
  return undefined
}

/** Human label for alerts/notifications. */
function alertLabel(ev: MonitorEvent): string {
  return ev.device.hostname || ev.device.vendor || ev.device.ip
}

/** One-line description of a monitor alert. */
function alertLine(ev: MonitorEvent): string {
  const verb = ev.type === 'new' ? 'New device' : ev.type === 'online' ? 'Back online' : 'Offline'
  return `${verb}: ${alertLabel(ev)} (${ev.device.ip})`
}

/**
 * Desktop notification + optional webhook for scan changes. Notifications are
 * only shown while the window is unfocused so a foreground manual scan does
 * not duplicate the in-app alert feed. Webhooks always fire when configured.
 */
async function announceChanges(alerts: MonitorEvent[], summary: ScanSummary): Promise<void> {
  if (alerts.length === 0) return
  const settings = getSettings()

  if (settings.notificationsEnabled && Notification.isSupported() && !mainWindow?.isFocused()) {
    const counts = {
      new: alerts.filter((a) => a.type === 'new').length,
      online: alerts.filter((a) => a.type === 'online').length,
      offline: alerts.filter((a) => a.type === 'offline').length
    }
    const parts = [
      counts.new ? `${counts.new} new` : '',
      counts.online ? `${counts.online} back online` : '',
      counts.offline ? `${counts.offline} offline` : ''
    ].filter(Boolean)
    const body = `${parts.join(', ')} — ${alerts.slice(0, 3).map(alertLine).join('; ')}`.slice(0, 400)
    const notification = new Notification({
      title: 'Glassy IP Scanner — network changed',
      body,
      icon: windowIcon()
    })
    notification.on('click', () => {
      mainWindow?.show()
      mainWindow?.focus()
    })
    notification.show()
  }

  const url = settings.webhookUrl?.trim()
  if (!url || !/^https?:\/\//i.test(url)) return
  const text = `Glassy IP Scanner — ${alerts.length} change(s) on ${summary.target}: ${alerts
    .slice(0, 8)
    .map(alertLine)
    .join('; ')}`.slice(0, 1900)
  const payload = /discord(app)?\.com\/api\/webhooks/i.test(url)
    ? { content: text }
    : /hooks\.slack\.com/i.test(url)
      ? { text }
      : { app: 'Glassy IP Scanner', event: 'scan', summary, alerts }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000)
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
  } catch (err) {
    mainWindow?.webContents.send('scan:event', {
      type: 'log',
      level: 'warn',
      message: `Webhook failed: ${err instanceof Error ? err.message : String(err)}`
    })
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 940,
    minHeight: 620,
    title: 'Glassy IP Scanner',
    backgroundColor: '#0b1020',
    icon: windowIcon(),
    frame: false,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('maximize', () => mainWindow?.webContents.send('win:maximized', true))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('win:maximized', false))

  initUpdater(mainWindow)

  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  // Stream every scan event to the renderer as it happens. When a scan
  // completes cleanly, persist it to the scan history and reconcile the
  // monitoring ledger, pushing any new-device / online / offline alerts.
  scanManager.on('event', (ev: ScanEvent) => {
    mainWindow?.webContents.send('scan:event', ev)
    if (ev.type === 'done' && !ev.cancelled) {
      const state = scanManager.getState()
      recordScanHistory(ev.summary, state.hosts)
      const alerts = recordScanMonitor(ev.summary, state.hosts)
      for (const alert of alerts) {
        mainWindow?.webContents.send('monitor:event', alert)
      }
      void announceChanges(alerts, ev.summary)
      void autoRefreshTopology(state.hosts)
    }
  })

  // Network information.
  ipcMain.handle('scan:interfaces', () => listInterfaces())
  ipcMain.handle('scan:arpTable', () => readArpTable().then((map) => Array.from(map.entries())))

  // Scan control.
  ipcMain.handle('scan:start', async (_e, options: ScanOptions): Promise<ScanState> => {
    await scanManager.start(options)
    return scanManager.getState()
  })
  ipcMain.handle('scan:pause', (): ScanState => {
    scanManager.pause()
    return scanManager.getState()
  })
  ipcMain.handle('scan:resume', (): ScanState => {
    scanManager.resume()
    return scanManager.getState()
  })
  ipcMain.handle('scan:cancel', (): ScanState => {
    scanManager.cancel()
    return scanManager.getState()
  })
  ipcMain.handle('scan:state', (): ScanState => scanManager.getState())
  ipcMain.handle('scan:ports', async (_e, options: PortScanOptions): Promise<void> => {
    const startedMs = Date.now()
    const before = new Map(
      scanManager.getState().hosts.map((h) => [h.ip, JSON.stringify([h.openPorts, h.udpOpenPorts])])
    )
    await scanManager.scanPorts(options)
    const state = scanManager.getState()
    const changed = state.hosts.some(
      (h) => before.get(h.ip) !== JSON.stringify([h.openPorts, h.udpOpenPorts])
    )
    if (!changed) return
    const online = state.hosts.filter((h) => h.status === 'online').length
    if (online === 0) return
    // Port scans are snapshots too: storing one lets the History screen diff
    // open-service changes between two points in time.
    const portLabel =
      options.ports.length <= 10
        ? options.ports.join(', ')
        : `${options.ports.slice(0, 10).join(', ')} +${options.ports.length - 10}`
    const finishedMs = Date.now()
    recordScanHistory(
      {
        target: `Port scan · ${options.protocol.toUpperCase()} · ${portLabel}`,
        startedAt: new Date(startedMs).toISOString(),
        finishedAt: new Date(finishedMs).toISOString(),
        durationMs: finishedMs - startedMs,
        total: options.ips.length,
        online
      },
      state.hosts
    )
  })

  // Device profiles (names, notes, tags, favorites), keyed by MAC.
  ipcMain.handle('devices:get', (): ReturnType<typeof getDevices> => getDevices())
  ipcMain.handle('devices:set', (_e, key: string, patch: Partial<DeviceProfile>): ReturnType<typeof setDeviceProfile> =>
    setDeviceProfile(key, patch)
  )

  // Scan history + comparison (Phase 3).
  ipcMain.handle('history:list', (): ReturnType<typeof getHistory> => getHistory())
  ipcMain.handle('history:clear', (): boolean => {
    clearHistory()
    return true
  })
  ipcMain.handle('history:diff', (_e, aId: string, bId: string): ReturnType<typeof diffScans> => diffScans(aId, bId))

  // Device monitoring (Phase 3): known-device ledger + new/online/offline alerts.
  ipcMain.handle('monitor:events', (): ReturnType<typeof getMonitorEvents> => getMonitorEvents())
  ipcMain.handle('monitor:devices', (): ReturnType<typeof getKnownDevices> => getKnownDevices())

  // Switch-aware topology (Phase 3): manual device→switch bindings + SNMP tables.
  ipcMain.handle('topology:get', (): ReturnType<typeof getTopology> => getTopology())
  ipcMain.handle('topology:setBinding', (_e, key: string, switchIp: string | null): ReturnType<typeof setTopologyBinding> =>
    setTopologyBinding(key, switchIp)
  )
  ipcMain.handle('topology:clear', (): ReturnType<typeof clearTopologyBindings> => clearTopologyBindings())
  ipcMain.handle('topology:refresh', async (_e, switchIps: string[]): Promise<ReturnType<typeof getTopology>> => {
    const data = await refreshSwitchTables(switchIps, 1200)
    mainWindow?.webContents.send('topology:updated', data)
    return data
  })

  // Map settings backup / restore (device profiles + topology, via file dialog).
  ipcMain.handle('map:backup', () => backupMapSettings(mainWindow))
  ipcMain.handle('map:restore', () => restoreMapSettings(mainWindow))

  // Full data backup / restore (settings, profiles, topology, ledger, history).
  ipcMain.handle('data:backup', () => backupAllData(mainWindow))
  ipcMain.handle('data:restore', () => {
    const result = restoreAllData(mainWindow)
    syncUpdaterSettings()
    monitorScheduler.reschedule()
    return result
  })

  // Wipe every local store (settings, profiles, topology, ledger, history) and
  // the in-memory scan results, so a fresh install state is restored.
  ipcMain.handle('data:clear', (): DataBackupCounts => {
    const counts = clearAllData()
    // reset() aborts any in-flight scan, so it cannot repopulate the stores
    // (or record history) after the wipe.
    scanManager.reset()
    syncUpdaterSettings()
    monitorScheduler.reschedule()
    return counts
  })

  // Settings live here (rather than in the updater) so a change can also
  // reschedule background monitoring.
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', (_e, patch: Parameters<typeof setSettings>[0]): ReturnType<typeof setSettings> => {
    const next = setSettings(patch)
    syncUpdaterSettings()
    monitorScheduler.reschedule()
    return next
  })

  // Scan-results export (CSV / JSON / XML / HTML / Markdown via save dialog).
  ipcMain.handle('export:results', (_e, hosts: HostResult[], format: ExportFormat): Promise<ExportResult> =>
    exportScanResults(mainWindow, hosts, format)
  )

  // Wake-on-LAN: send a magic packet for a device's MAC.
  ipcMain.handle('wol:send', (_e, mac: string): Promise<boolean> => sendWakeOnLan(mac))

  // Open an external http(s) URL in the default browser (https/http only, so
  // the renderer can never ask the OS to launch an arbitrary handler).
  ipcMain.handle('app:openExternal', (_e, url: string): boolean => {
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
      void shell.openExternal(url)
      return true
    } catch {
      return false
    }
  })

  // App + window helpers.
  ipcMain.handle('app:getVersion', () => appVersion())
  ipcMain.handle('win:minimize', () => mainWindow?.minimize())
  ipcMain.handle('win:toggleMaximize', () => {
    if (!mainWindow) return false
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
    return mainWindow.isMaximized()
  })
  ipcMain.handle('win:isMaximized', () => mainWindow?.isMaximized() ?? false)
  ipcMain.handle('win:close', () => mainWindow?.close())
}

// Two instances would clobber the same JSON stores in userData, so keep a
// single instance and focus the existing window instead.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      createWindow()
      return
    }
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('com.glassy.ipscanner')
    registerIpc()
    createWindow()
    monitorScheduler.reschedule()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  monitorScheduler.stop()
  scanManager.cancel()
})
