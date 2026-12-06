import type { AppSettings } from './types'

/**
 * Fresh-install settings. Kept in shared code so the main process, renderer,
 * demo and backup parser all agree on the shape when older files are read.
 */
export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoUpdate: false,
  skipUpdateVersion: null,
  monitorEnabled: false,
  monitorTarget: '',
  monitorIntervalMinutes: 30,
  notificationsEnabled: false,
  webhookUrl: null
}
