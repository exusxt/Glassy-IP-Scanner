// Background monitoring: re-runs a discovery scan on a user-configured
// interval so the monitoring ledger, history and alert feed stay current even
// when nobody presses "Scan". Runs in the main process and reuses the same
// ScanManager as manual scans, so all persistence/alert logic stays in one place.

import type { ScanOptions } from '../shared/types'
import { ScanManager } from './scanner'
import { getSettings } from './settings'

const MONITOR_PORTS = [80, 443]

/** Cheap guard so a corrupt/huge setting can never make expandTarget allocate. */
function plausibleTarget(target: string): boolean {
  const t = target.trim()
  if (!t) return false
  const cidr = t.match(/^\d{1,3}(\.\d{1,3}){3}\/(\d{1,2})$/)
  if (cidr) {
    const bits = Number(cidr[2])
    // /16 is the engine's maximum (65 536 addresses); /15 and wider are refused.
    return bits >= 16 && bits <= 32
  }
  const short = t.match(/^\d{1,3}(\.\d{1,3}){3}-(\d{1,3})$/)
  if (short) return Number(short[3]) >= 0 && Number(short[3]) <= 255
  const full = t.match(/^\d{1,3}(\.\d{1,3}){3}-\d{1,3}(\.\d{1,3}){3}$/)
  if (full) return true
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(t)
}

/**
 * Owns the background-scan interval. reschedule() is called at startup and
 * whenever settings change; it is safe to call repeatedly.
 */
export class MonitorScheduler {
  private timer: NodeJS.Timeout | null = null
  private running = false

  constructor(private readonly scans: ScanManager) {}

  /** Re-reads settings and replaces the existing timer. */
  reschedule(): void {
    this.stop()
    const s = getSettings()
    if (!s.monitorEnabled) return
    if (s.monitorIntervalMinutes < 1) return
    if (!plausibleTarget(s.monitorTarget)) return
    this.timer = setInterval(
      () => void this.run(),
      Math.max(1, s.monitorIntervalMinutes) * 60_000
    )
    this.timer.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private async run(): Promise<void> {
    if (this.running) return
    const status = this.scans.getState().status
    if (status === 'running' || status === 'paused') return

    const s = getSettings()
    if (!s.monitorEnabled || !plausibleTarget(s.monitorTarget)) return

    // Expand first (in start) so an invalid target fails without disturbing
    // the previous scan results.
    const options: ScanOptions = {
      target: s.monitorTarget,
      concurrency: 50,
      timeoutMs: 600,
      retries: 1,
      methods: { icmp: true, tcp: true, arp: true, udp: false },
      tcpPorts: MONITOR_PORTS,
      udpPorts: []
    }

    this.running = true
    try {
      await this.scans.start(options)
    } catch (err) {
      this.scans.emit('event', {
        type: 'log',
        level: 'warn',
        message: `Scheduled scan failed: ${err instanceof Error ? err.message : String(err)}`
      })
    } finally {
      this.running = false
    }
  }
}
