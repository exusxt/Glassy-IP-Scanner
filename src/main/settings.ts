// Tiny JSON-backed settings store living in the app's userData directory.
// Loaded lazily and cached; every write is atomic-ish (write temp then rename).

import { app } from 'electron'
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { AppSettings } from '../shared/types'
import { DEFAULT_APP_SETTINGS } from '../shared/defaults'

const DEFAULTS: AppSettings = DEFAULT_APP_SETTINGS

let cache: AppSettings | null = null

/** Coerces a possibly-old/corrupt settings object back into the current shape. */
function normalize(raw: Partial<AppSettings>): AppSettings {
  const interval = Number(raw.monitorIntervalMinutes)
  const webhook = typeof raw.webhookUrl === 'string' ? raw.webhookUrl.trim() : ''
  return {
    autoUpdate: raw.autoUpdate === true,
    skipUpdateVersion: typeof raw.skipUpdateVersion === 'string' ? raw.skipUpdateVersion : null,
    monitorEnabled: raw.monitorEnabled === true,
    monitorTarget: typeof raw.monitorTarget === 'string' ? raw.monitorTarget.trim() : '',
    monitorIntervalMinutes: Number.isFinite(interval)
      ? Math.min(1440, Math.max(0, Math.round(interval)))
      : DEFAULTS.monitorIntervalMinutes,
    notificationsEnabled: raw.notificationsEnabled === true,
    webhookUrl: webhook ? webhook : null
  }
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function getSettings(): AppSettings {
  if (cache) return cache
  try {
    const parsed = JSON.parse(readFileSync(settingsPath(), 'utf8')) as Partial<AppSettings>
    cache = normalize({ ...DEFAULTS, ...parsed })
  } catch {
    cache = normalize({ ...DEFAULTS })
  }
  return cache
}

export function setSettings(patch: Partial<AppSettings>): AppSettings {
  const next: AppSettings = normalize({ ...getSettings(), ...patch })
  try {
    const dir = dirname(settingsPath())
    mkdirSync(dir, { recursive: true })
    const tmp = `${settingsPath()}.tmp`
    writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8')
    renameSync(tmp, settingsPath())
  } catch {
    // Settings are best-effort; never crash the app over a write failure.
  }
  cache = next
  return next
}

/** Resets the settings store to its defaults (used by "clear all data"). */
export function resetSettings(): AppSettings {
  return setSettings({ ...DEFAULTS })
}
