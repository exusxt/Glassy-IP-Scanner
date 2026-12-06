/**
 * Settings screen: update preferences, background monitoring (scheduled scans,
 * desktop notifications and webhook alerts), backup/restore, the danger zone and
 * documentation links. All values live in the single AppSettings record so a
 * backup carries them to another machine.
 */
import { Archive, BookOpen, Github, RefreshCw, Settings2, Trash2, Undo2, Upload } from 'lucide-react'
import type { AppSettings, UpdateState } from '../../../shared/types'
import { MAX_TARGET_HOSTS } from '../../../shared/limits'
import { Badge, Button, Checkbox, Field, Input, Panel, Select } from '../components/ui'
import { countTargetHosts } from '../lib'

const WIKI_URL = 'https://github.com/exusxt/Glassy-IP-Scanner/wiki'
const HOMEPAGE_URL = 'https://github.com/exusxt/Glassy-IP-Scanner'

const INTERVALS = [
  { value: 5, label: 'Every 5 minutes' },
  { value: 15, label: 'Every 15 minutes' },
  { value: 30, label: 'Every 30 minutes' },
  { value: 60, label: 'Every hour' },
  { value: 120, label: 'Every 2 hours' },
  { value: 360, label: 'Every 6 hours' },
  { value: 720, label: 'Every 12 hours' },
  { value: 1440, label: 'Once a day' }
]

function statusLabel(state: UpdateState): { text: string; tone: 'default' | 'good' | 'warn' | 'accent' } | null {
  switch (state.phase) {
    case 'checking':
      return { text: 'Checking for updates…', tone: 'default' }
    case 'available':
      return { text: `Version ${state.version} available`, tone: 'accent' }
    case 'downloading':
      return { text: `Downloading ${state.version}… ${state.progress}%`, tone: 'accent' }
    case 'downloaded':
      return { text: `${state.version} downloaded — restart to install`, tone: 'good' }
    case 'not-available':
      return { text: "You're up to date", tone: 'good' }
    case 'error':
      return state.error ? { text: `Update check failed: ${state.error}`, tone: 'warn' } : { text: 'Update check failed', tone: 'warn' }
    default:
      return null
  }
}

export function SettingsScreen({
  version,
  settings,
  onSettingsChange,
  onClearSkip,
  updateState,
  onCheckNow,
  onBackupAllData,
  onRestoreAllData,
  onClearAllData
}: {
  version: string
  settings: AppSettings
  onSettingsChange: (patch: Partial<AppSettings>) => void
  onClearSkip: () => void
  updateState: UpdateState
  onCheckNow: () => void
  onBackupAllData: () => void
  onRestoreAllData: () => void
  onClearAllData: () => void
}): React.JSX.Element {
  const status = statusLabel(updateState)
  const busy = updateState.phase === 'checking' || updateState.phase === 'downloading'
  const targetCount = settings.monitorTarget.trim() ? countTargetHosts(settings.monitorTarget) : null
  const targetInvalid = settings.monitorTarget.trim() !== '' && (targetCount === null || targetCount === 0)
  const targetTooLarge = targetCount !== null && targetCount > MAX_TARGET_HOSTS
  const scheduleReady = Boolean(settings.monitorEnabled && settings.monitorTarget.trim() && !targetInvalid && !targetTooLarge)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Settings2 className="h-5 w-5 text-glassy-accent" />
        <h2 className="text-lg font-bold text-glassy-text">Settings</h2>
      </div>

      <Panel>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-glassy-text">Background monitoring</h3>
            <p className="mt-0.5 text-xs text-glassy-muted">
              Scan on a schedule and store the results in history and the monitoring ledger — even while you are on
              another screen.
            </p>
          </div>
          <Badge tone={scheduleReady ? 'good' : 'default'}>{scheduleReady ? 'Scheduled' : 'Off'}</Badge>
        </div>

        <div className="space-y-3">
          <Checkbox
            label="Watch network on a schedule"
            hint="Runs a quiet discovery scan (ICMP, TCP 80/443 and ARP) on the interval below. Manual scans and the schedule never run at the same time."
            checked={settings.monitorEnabled}
            onChange={(v) => onSettingsChange({ monitorEnabled: v })}
          />

          <div className="grid gap-3 md:grid-cols-2">
            <Field
              label="Target"
              hint={
                targetInvalid
                  ? 'Enter a valid IPv4 address, CIDR or range.'
                  : targetTooLarge
                    ? `Too large (max ${MAX_TARGET_HOSTS.toLocaleString()} addresses).`
                    : 'The same formats as the Scanner screen, e.g. 192.168.1.0/24.'
              }
            >
              <Input
                value={settings.monitorTarget}
                onChange={(e) => onSettingsChange({ monitorTarget: e.target.value })}
                placeholder="192.168.1.0/24"
                spellCheck={false}
                className={targetInvalid || targetTooLarge ? '!border-glassy-bad/70' : ''}
              />
            </Field>

            <Field label="Interval" hint="Scheduled scans start at this interval after the app starts.">
              <Select
                value={settings.monitorIntervalMinutes}
                onChange={(e) => onSettingsChange({ monitorIntervalMinutes: Number(e.target.value) })}
              >
                {INTERVALS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Checkbox
            label="Desktop notifications"
            hint="Show a system notification for new, returning or missing devices while the window is in the background."
            checked={settings.notificationsEnabled}
            onChange={(v) => onSettingsChange({ notificationsEnabled: v })}
          />

          <Field
            label="Webhook URL"
            hint="Optional. Network changes are POSTed as JSON to a generic endpoint, or as a message to a Slack/Discord webhook."
          >
            <Input
              type="url"
              value={settings.webhookUrl ?? ''}
              onChange={(e) => onSettingsChange({ webhookUrl: e.target.value || null })}
              placeholder="https://hooks.slack.com/services/…"
              spellCheck={false}
            />
          </Field>

          {settings.monitorEnabled && !scheduleReady ? (
            <div className="rounded-xl border border-glassy-warn/40 bg-glassy-warn/10 p-3 text-xs text-glassy-warn">
              {targetInvalid || targetTooLarge || !settings.monitorTarget.trim()
                ? 'Set a valid target before the schedule can start.'
                : 'The schedule needs an interval of at least one minute.'}
            </div>
          ) : null}
        </div>
      </Panel>

      <Panel>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-glassy-text">Updates</h3>
            <p className="mt-0.5 text-xs text-glassy-muted">Built-in updater using the GitHub Releases feed.</p>
          </div>
          <Badge tone="accent">v{version}</Badge>
        </div>

        <div className="space-y-3">
          <Checkbox
            label="Automatic updates"
            hint="Automatically download new versions and install them when you quit. Off by default — updates will ask before doing anything."
            checked={settings.autoUpdate}
            onChange={(v) => onSettingsChange({ autoUpdate: v })}
          />

          <div className="flex items-center gap-3">
            <Button variant="outline" onClick={onCheckNow} disabled={busy}>
              <RefreshCw className={busy ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
              Check for updates
            </Button>
            {status ? <Badge tone={status.tone}>{status.text}</Badge> : null}
          </div>

          {settings.skipUpdateVersion ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-glassy-border bg-glassy-panel/60 p-3">
              <p className="text-xs text-glassy-muted">
                You skipped version <span className="font-mono text-glassy-text">{settings.skipUpdateVersion}</span>. It
                won&apos;t be offered again until you allow it.
              </p>
              <Button variant="ghost" size="sm" onClick={onClearSkip}>
                <Undo2 className="h-3.5 w-3.5" /> Allow again
              </Button>
            </div>
          ) : null}
        </div>
      </Panel>

      <Panel>
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-glassy-text">Backup &amp; Restore</h3>
          <p className="mt-0.5 text-xs text-glassy-muted">
            Write all locally stored data to a single JSON file, or restore it on this machine — or any other.
          </p>
        </div>

        <div className="mb-3 flex flex-wrap gap-3">
          <Button variant="outline" onClick={onBackupAllData}>
            <Archive className="h-4 w-4" /> Back up all data
          </Button>
          <Button variant="outline" onClick={onRestoreAllData}>
            <Upload className="h-4 w-4" /> Restore from backup
          </Button>
        </div>

        <div className="rounded-xl border border-glassy-border bg-glassy-panel/60 p-3">
          <p className="text-[11px] text-glassy-muted">A backup includes:</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] text-glassy-muted">
            <li>App settings (updates, monitoring, notifications and webhook)</li>
            <li>Device profiles (custom names, notes, tags, favorites, type overrides)</li>
            <li>Map connections and cached SNMP switch tables</li>
            <li>Known-device ledger (first/last-seen history)</li>
            <li>Scan history</li>
          </ul>
        </div>
      </Panel>

      <Panel>
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-glassy-text">Danger zone</h3>
          <p className="mt-0.5 text-xs text-glassy-muted">
            Restore the app to a fresh-install state. Everything listed under Backup &amp; Restore is permanently
            deleted, current scan results are cleared and settings and the theme reset to their defaults.
          </p>
        </div>

        <Button variant="danger" onClick={onClearAllData}>
          <Trash2 className="h-4 w-4" /> Clear all data and settings
        </Button>
      </Panel>

      <Panel>
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-glassy-text">About &amp; documentation</h3>
          <p className="mt-0.5 text-xs text-glassy-muted">
            Guides, feature documentation and troubleshooting live in the project wiki.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => void window.api.openExternal(WIKI_URL)}>
            <BookOpen className="h-4 w-4" /> Open documentation wiki
          </Button>
          <Button variant="outline" onClick={() => void window.api.openExternal(HOMEPAGE_URL)}>
            <Github className="h-4 w-4" /> GitHub homepage
          </Button>
        </div>
      </Panel>
    </div>
  )
}
