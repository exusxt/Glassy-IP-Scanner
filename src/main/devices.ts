// Tiny JSON-backed device profile store (Phase 2) living in the app's
// userData directory, keyed by the normalized MAC address. Same pattern as the
// settings store: lazy-loaded, cached, written atomically (tmp + rename).

import { app } from 'electron'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { DeviceProfile, DeviceProfiles } from '../shared/types'
import { canonicalStoredKey } from '../shared/device-key'

const DEFAULTS: DeviceProfile = {
  customName: null,
  notes: null,
  tags: [],
  favorite: false,
  deviceType: null
}

let cache: DeviceProfiles | null = null

function devicesPath(): string {
  return join(app.getPath('userData'), 'devices.json')
}

export function getDevices(): DeviceProfiles {
  if (cache) return cache
  try {
    const parsed = JSON.parse(readFileSync(devicesPath(), 'utf8')) as Partial<DeviceProfiles>
    cache = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object') continue
      const canonical = canonicalStoredKey(key)
      if (!canonical) continue
      // Migrate legacy raw/lowercase MAC keys so a profile saved by an older
      // version keeps matching the device after the key format was unified.
      const existing = cache[canonical]
      cache[canonical] = existing
        ? { ...DEFAULTS, ...(value as Partial<DeviceProfile>), ...existing }
        : { ...DEFAULTS, ...(value as Partial<DeviceProfile>) }
    }
  } catch {
    cache = {}
  }
  return cache
}

function persist(): void {
  if (!cache) return
  try {
    const dir = dirname(devicesPath())
    mkdirSync(dir, { recursive: true })
    const tmp = `${devicesPath()}.tmp`
    writeFileSync(tmp, JSON.stringify(cache, null, 2), 'utf8')
    renameSync(tmp, devicesPath())
  } catch {
    // Profiles are best-effort; never crash the app over a write failure.
  }
}

export function setDeviceProfile(key: string, patch: Partial<DeviceProfile>): DeviceProfiles {
  const next = getDevices()
  const canonical = canonicalStoredKey(key) || key
  next[canonical] = { ...(next[canonical] ?? { ...DEFAULTS }), ...patch }
  cache = next
  persist()
  return next
}

/**
 * Replaces the entire profile store (used when restoring a settings backup).
 * Entries are normalized against the defaults so a malformed backup can never
 * crash later reads.
 */
export function replaceDevices(profiles: DeviceProfiles): DeviceProfiles {
  cache = {}
  for (const [key, value] of Object.entries(profiles)) {
    const canonical = canonicalStoredKey(key)
    if (canonical && value && typeof value === 'object') {
      cache[canonical] = { ...DEFAULTS, ...(value as Partial<DeviceProfile>) }
    }
  }
  persist()
  return cache
}
