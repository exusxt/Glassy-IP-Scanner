/**
 * Renderer entry component: the top-level app shell. Applies the active theme,
 * shows the gallery background for glass themes, owns the shared scan state
 * (hosts, progress, logs) subscribed from the main process, and routes between
 * the feature screens behind the frameless title bar and sidebar.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Shuffle } from 'lucide-react'
import type { AppSettings, DeviceProfile, DeviceProfiles, HostResult, KnownDevice, MonitorEvent, NetworkInterface, ScanEvent, ScanProgress, ScanState, ScanStatus, ScanSummary, TopologyData } from '../../shared/types'
import { DEFAULT_APP_SETTINGS } from '../../shared/defaults'
import { applyTheme, deviceKey, isGalleryTheme, THEMES, type ThemeId } from './lib'
import { BACKGROUNDS } from './backgrounds'
import { useUpdater } from './updater'
import { TitleBar } from './components/TitleBar'
import { Header } from './components/Header'
import { Sidebar, type ScreenId } from './components/Sidebar'
import { UpdateDialog } from './components/UpdateDialog'
import { Button } from './components/ui'
import { OverviewScreen } from './screens/OverviewScreen'
import { ScannerScreen } from './screens/ScannerScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { MapScreen } from './screens/MapScreen'
import { ConsoleScreen } from './screens/ConsoleScreen'
import { SettingsScreen } from './screens/SettingsScreen'

const THEME_KEY = 'glassy-ip-scanner-theme'

function loadTheme(): ThemeId {
  const saved = window.localStorage.getItem(THEME_KEY)
  return saved && saved in THEMES ? (saved as ThemeId) : 'gallery'
}

export interface ScanLogLine {
  id: number
  level: 'info' | 'warn' | 'error'
  message: string
}

let logIdCounter = 0

export default function App(): React.JSX.Element {
  const [theme, setTheme] = useState<ThemeId>(loadTheme)
  const [version, setVersion] = useState('')
  const [maximized, setMaximized] = useState(false)
  const [screen, setScreen] = useState<ScreenId>('overview')
  const [galleryBg, setGalleryBg] = useState<string | null>(null)
  const [initialTarget, setInitialTarget] = useState<string | null>(null)

  const [interfaces, setInterfaces] = useState<NetworkInterface[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [status, setStatus] = useState<ScanStatus>('idle')
  const [hosts, setHosts] = useState<HostResult[]>([])
  const [progress, setProgress] = useState<ScanProgress | null>(null)
  const [summary, setSummary] = useState<ScanSummary | null>(null)
  const [logs, setLogs] = useState<ScanLogLine[]>([])
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_APP_SETTINGS })
  const [devices, setDevices] = useState<DeviceProfiles>({})
  const [monitorEvents, setMonitorEvents] = useState<MonitorEvent[]>([])
  const [knownDevices, setKnownDevices] = useState<KnownDevice[]>([])
  const [topology, setTopology] = useState<TopologyData>({ switchTables: {}, bindings: {} })
  const updater = useUpdater()
  const hostsRef = useRef<HostResult[]>([])

  const saveSettings = useCallback((patch: Partial<AppSettings>): void => {
    void window.api.setSettings(patch).then(setSettings).catch(() => undefined)
  }, [])

  const updateDevice = useCallback((key: string, patch: Partial<DeviceProfile>): void => {
    void window.api.setDeviceProfile(key, patch).then(setDevices).catch(() => undefined)
  }, [])

  // A new scan starts from a clean slate: stale hosts/summary from the previous
  // target must never be mixed with the live results.
  const resetScan = useCallback((): void => {
    hostsRef.current = []
    setHosts([])
    setProgress(null)
    setSummary(null)
  }, [])

  // Applies a full scanner snapshot returned by start/pause/resume/cancel. The
  // final snapshot also carries the known-but-offline devices folded in by the
  // main process. While running, the live event stream owns the host list.
  const applyScanState = useCallback((state: ScanState): void => {
    setStatus(state.status)
    if (state.status === 'running' || state.status === 'paused') return
    setProgress(null)
    setSummary(state.summary)
    hostsRef.current = state.hosts
    setHosts(state.hosts)
  }, [])

  const setBinding = useCallback((key: string, switchIp: string | null): void => {
    void window.api.setTopologyBinding(key, switchIp).then(setTopology).catch(() => undefined)
  }, [])

  const clearBindings = useCallback((): void => {
    void window.api.clearTopologyBindings().then(setTopology).catch(() => undefined)
  }, [])

  const refreshTopology = useCallback((switchIps: string[]): void => {
    void window.api.refreshTopology(switchIps).then(setTopology).catch(() => undefined)
  }, [])

  const backupMapSettings = useCallback(async (): Promise<void> => {
    const res = await window.api.backupMapSettings().catch(() => null)
    if (!res) {
      window.alert('Could not create the settings backup.')
      return
    }
    if (!res.ok) {
      if (res.error && !res.cancelled) window.alert(res.error)
      return
    }
    window.alert(
      `Backup saved to:\n${res.path}\n\n${res.devicesCount ?? 0} device profile(s) · ${res.bindingsCount ?? 0} connection(s)`
    )
  }, [])

  const restoreMapSettings = useCallback(async (): Promise<void> => {
    if (!window.confirm('Restore the backup? This replaces your current device names, types and connection settings. This cannot be undone.')) {
      return
    }
    const res = await window.api.restoreMapSettings().catch(() => null)
    if (!res) {
      window.alert('Could not restore the settings backup.')
      return
    }
    if (!res.ok) {
      if (res.error && !res.cancelled) window.alert(res.error)
      return
    }
    setDevices(res.devices)
    setTopology({ switchTables: res.switchTables, bindings: res.bindings })
    window.alert(`Settings restored from:\n${res.path}\n\n${res.devicesCount} device profile(s) · ${res.bindingsCount} connection(s)`)
  }, [])

  const backupAllData = useCallback(async (): Promise<void> => {
    const res = await window.api.backupAllData().catch(() => null)
    if (!res) {
      window.alert('Could not create the backup.')
      return
    }
    if (!res.ok) {
      if (res.error && !res.cancelled) window.alert(res.error)
      return
    }
    const c = res.counts
    window.alert(
      `Backup saved to:\n${res.path}\n\n` +
        `${c?.devices ?? 0} device profile(s) · ${c?.bindings ?? 0} connection(s) · ` +
        `${c?.switchTables ?? 0} switch table(s) · ${c?.knownDevices ?? 0} known device(s) · ${c?.historyEntries ?? 0} scan(s)`
    )
  }, [])

  const restoreAllData = useCallback(async (): Promise<void> => {
    if (!window.confirm('Restore this backup? It replaces ALL local data — device profiles, map connections, the known-device ledger, scan history and app settings. This cannot be undone.')) {
      return
    }
    const res = await window.api.restoreAllData().catch(() => null)
    if (!res) {
      window.alert('Could not restore the backup.')
      return
    }
    if (!res.ok) {
      if (res.error && !res.cancelled) window.alert(res.error)
      return
    }
    if (res.settings) setSettings(res.settings)
    if (res.devices) setDevices(res.devices)
    if (res.topology) setTopology(res.topology)
    if (res.knownDevices) setKnownDevices(res.knownDevices)
    if (res.monitorEvents) setMonitorEvents(res.monitorEvents)
    const c = res.counts
    window.alert(
      `Backup restored from:\n${res.path}\n\n` +
        `${c?.devices ?? 0} device profile(s) · ${c?.bindings ?? 0} connection(s) · ` +
        `${c?.knownDevices ?? 0} known device(s) · ${c?.historyEntries ?? 0} scan(s)`
    )
  }, [])

  const clearAllData = useCallback(async (): Promise<void> => {
    if (
      !window.confirm(
        'Clear ALL data and settings? This permanently deletes device profiles, map connections and cached switch ' +
          'tables, the known-device ledger, scan history and the current scan results, and resets app settings and ' +
          'the theme to defaults. This cannot be undone.'
      )
    ) {
      return
    }
    const counts = await window.api.clearAllData().catch(() => null)
    if (!counts) {
      window.alert('Could not clear the app data.')
      return
    }
    // Reset every in-memory view so it matches the now-empty stores.
    setSettings({ ...DEFAULT_APP_SETTINGS })
    setDevices({})
    setTopology({ switchTables: {}, bindings: {} })
    setKnownDevices([])
    setMonitorEvents([])
    setHosts([])
    hostsRef.current = []
    setSummary(null)
    setStatus('idle')
    setProgress(null)
    setLogs([])
    setTheme('gallery')
    window.alert(
      `All data cleared:\n\n` +
        `${counts.devices} device profile(s) · ${counts.bindings} connection(s) · ${counts.switchTables} switch ` +
        `table(s) · ${counts.knownDevices} known device(s) · ${counts.historyEntries} scan(s)\n\n` +
        `Settings and the theme were reset to defaults.`
    )
  }, [])

  // Hosts with each device's manual type override applied, so a corrected
  // classification (e.g. a Netgear switch read as a router) shows everywhere:
  // table, icons, filters, colors and the network map.
  const effectiveHosts = useMemo(() => {
    if (Object.keys(devices).length === 0) return hosts
    return hosts.map((h) => {
      const key = deviceKey(h.mac, h.ip)
      const override = devices[key]?.deviceType
      return override && override !== h.deviceType ? { ...h, deviceType: override } : h
    })
  }, [hosts, devices])

  const refreshInterfaces = useCallback(async (): Promise<void> => {
    setRefreshing(true)
    try {
      setInterfaces(await window.api.listInterfaces())
    } catch {
      setInterfaces([])
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void refreshInterfaces()
    window.api.getVersion().then(setVersion).catch(() => undefined)
    window.api.windowIsMaximized().then(setMaximized).catch(() => undefined)
    window.api.getSettings().then(setSettings).catch(() => undefined)
    window.api.scanState().then((s) => {
      setStatus(s.status)
      setHosts(s.hosts)
      setSummary(s.summary)
      hostsRef.current = s.hosts
    })
    window.api.getDevices().then(setDevices).catch(() => undefined)
    window.api.getMonitorEvents().then(setMonitorEvents).catch(() => undefined)
    window.api.getKnownDevices().then(setKnownDevices).catch(() => undefined)
    window.api.getTopology().then(setTopology).catch(() => undefined)
    const offMax = window.api.onWindowMaximized(setMaximized)
    const offMonitor = window.api.onMonitorEvent((ev) => {
      setKnownDevices((prev) => {
        const next = prev.filter((d) => d.key !== ev.device.key)
        next.push(ev.device)
        return next
      })
      setMonitorEvents((prev) => (prev.some((e) => e.id === ev.id) ? prev : [...prev, ev]))
    })
    const offTopology = window.api.onTopologyUpdated(setTopology)
    return () => {
      offMax()
      offMonitor()
      offTopology()
    }
  }, [refreshInterfaces])

  useEffect(() => {
    applyTheme(theme)
    window.localStorage.setItem(THEME_KEY, theme)
  }, [theme])

  useEffect(() => {
    if (!isGalleryTheme(theme)) {
      setGalleryBg(null)
      return
    }
    setGalleryBg(BACKGROUNDS.length > 0 ? BACKGROUNDS[Math.floor(Math.random() * BACKGROUNDS.length)] : null)
  }, [theme])

  useEffect(() => {
    const off = window.api.onScanEvent((ev: ScanEvent) => {
      switch (ev.type) {
        case 'started': {
          hostsRef.current = []
          setHosts([])
          setProgress(null)
          setSummary(null)
          setStatus('running')
          break
        }
        case 'progress': {
          setProgress(ev.progress)
          break
        }
        case 'host': {
          hostsRef.current = [...hostsRef.current.filter((h) => h.ip !== ev.host.ip), ev.host]
          setHosts(hostsRef.current)
          break
        }
        case 'done': {
          setSummary(ev.summary)
          setStatus(ev.cancelled ? 'cancelled' : 'finished')
          setProgress((p) => (p ? { ...p, done: ev.summary.total, online: ev.summary.online } : p))
          break
        }
        case 'log': {
          setLogs((prev) => [...prev.slice(-199), { id: ++logIdCounter, level: ev.level, message: ev.message }])
          break
        }
        case 'portProgress':
        case 'portDone':
          // Port-scan progress is tracked locally in the Scanner screen; the
          // 'host' events for updated open ports are handled above.
          break
      }
    })
    return off
  }, [])

  const shuffleBg = (): void => {
    setGalleryBg((prev) => {
      if (BACKGROUNDS.length === 0) return prev
      if (BACKGROUNDS.length === 1) return BACKGROUNDS[0]
      let next = prev
      while (next === prev) {
        next = BACKGROUNDS[Math.floor(Math.random() * BACKGROUNDS.length)]
      }
      return next
    })
  }

  const scanning = status === 'running' || status === 'paused'

  const screenEl = useMemo(() => {
    switch (screen) {
      case 'overview':
        return (
          <OverviewScreen
            interfaces={interfaces}
            hosts={effectiveHosts}
            summary={summary}
            status={status}
            progress={progress}
            alerts={monitorEvents}
            knownDevices={knownDevices}
            onGoScan={(target) => {
              setInitialTarget(target ?? null)
              setScreen('scanner')
            }}
            onGoMap={() => setScreen('map')}
          />
        )
      case 'scanner':
        return (
          <ScannerScreen
            interfaces={interfaces}
            status={status}
            progress={progress}
            summary={summary}
            hosts={effectiveHosts}
            devices={devices}
            onUpdateDevice={updateDevice}
            initialTarget={initialTarget}
            onTargetConsumed={() => setInitialTarget(null)}
            onStatusChange={setStatus}
            onScanStarted={resetScan}
            onScanState={applyScanState}
          />
        )
      case 'history':
        return <HistoryScreen devices={devices} />
      case 'map':
        return (
          <MapScreen
            hosts={effectiveHosts}
            devices={devices}
            topology={topology}
            onSetBinding={setBinding}
            onClearBindings={clearBindings}
            onRefreshTopology={refreshTopology}
            onUpdateDevice={updateDevice}
            onBackupSettings={backupMapSettings}
            onRestoreSettings={restoreMapSettings}
            onGoScan={(target) => {
              setInitialTarget(target ?? null)
              setScreen('scanner')
            }}
          />
        )
      case 'console':
        return <ConsoleScreen logs={logs} />
      case 'settings':
        return (
          <SettingsScreen
            version={version}
            settings={settings}
            onSettingsChange={saveSettings}
            onClearSkip={() => saveSettings({ skipUpdateVersion: null })}
            updateState={updater.state}
            onCheckNow={() => void updater.checkNow()}
            onBackupAllData={() => void backupAllData()}
            onRestoreAllData={() => void restoreAllData()}
            onClearAllData={() => void clearAllData()}
          />
        )
    }
  }, [screen, interfaces, effectiveHosts, summary, status, progress, logs, version, settings, devices, monitorEvents, knownDevices, topology, updateDevice, setBinding, clearBindings, refreshTopology, backupMapSettings, restoreMapSettings, backupAllData, restoreAllData, clearAllData, updater.state, updater.checkNow, saveSettings])

  return (
    <div className="relative flex h-screen flex-col overflow-hidden">
      {isGalleryTheme(theme) && galleryBg ? (
        <>
          <img src={galleryBg} alt="" className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 z-0" style={{ background: THEMES[theme].vars['--glassy-gallery-overlay'] }} />
        </>
      ) : null}

      <div className="relative z-40 shrink-0">
        <TitleBar
          version={version}
          theme={theme}
          maximized={maximized}
          onThemeChange={setTheme}
          onMinimize={() => void window.api.windowMinimize()}
          onToggleMaximize={() => void window.api.windowToggleMaximize().then(setMaximized)}
          onClose={() => void window.api.windowClose()}
        />
      </div>

      <div className="relative z-10 flex min-h-0 flex-1">
        <Sidebar active={screen} onNavigate={setScreen} />

        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5">
          <Header
            interfaceCount={interfaces.length}
            onlineCount={effectiveHosts.filter((h) => h.status === 'online').length}
            refreshing={refreshing}
            onRefresh={() => void refreshInterfaces()}
          />
          <main className="flex-1">{screenEl}</main>
          <footer className="mt-6 flex items-center justify-between border-t border-glassy-border pt-4">
            <div className="truncate text-[11px] text-glassy-muted">
              {scanning ? (
                <span className="text-glassy-accent">
                  {status === 'paused' ? 'Scan paused' : 'Scanning'} · {progress ? `${progress.done}/${progress.total} probed` : ''}
                </span>
              ) : summary ? (
                <span>
                  Last scan: <span className="font-mono text-glassy-text">{summary.target}</span> · {summary.online} device(s) in{' '}
                  {(summary.durationMs / 1000).toFixed(1)}s
                </span>
              ) : (
                'Ready — pick a network and start scanning'
              )}
            </div>
            <div className="flex items-center gap-2">
              {isGalleryTheme(theme) ? (
                <Button variant="outline" size="sm" onClick={shuffleBg} title="Shuffle background">
                  <Shuffle className="h-3.5 w-3.5" /> Shuffle
                </Button>
              ) : null}
            </div>
          </footer>
        </div>
      </div>

      <UpdateDialog
        state={updater.state}
        manual={updater.manualCheck}
        onDownload={() => void updater.download()}
        onLater={() => undefined}
        onSkip={(v) => void updater.skip(v)}
        onRestart={() => void updater.install()}
        onManualDone={updater.clearManualCheck}
      />
    </div>
  )
}
