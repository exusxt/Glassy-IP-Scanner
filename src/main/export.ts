/**
 * Scan-results export. Takes the current HostResult[] from the renderer and
 * writes it to a user-chosen file in CSV, JSON, XML, HTML or Markdown. Runs in
 * the main process so the save dialog and file write stay out of the renderer.
 * The serialization itself lives in src/shared/report.ts so the browser demo
 * produces the same bytes.
 */

import { dialog, type BrowserWindow } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { ExportFormat, ExportResult, HostResult } from '../shared/types'
import { buildResultsReport } from '../shared/report'

const FORMAT_META: Record<ExportFormat, { extension: string; title: string; filter: string }> = {
  csv: { extension: 'csv', title: 'CSV spreadsheet', filter: 'CSV spreadsheet' },
  json: { extension: 'json', title: 'JSON data', filter: 'JSON data' },
  xml: { extension: 'xml', title: 'XML data', filter: 'XML data' },
  html: { extension: 'html', title: 'HTML report', filter: 'HTML report' },
  md: { extension: 'md', title: 'Markdown report', filter: 'Markdown document' }
}

/**
 * Shows a save dialog and writes the scan results in the requested format.
 * `win` is the parent BrowserWindow so the dialog stays modal to the app.
 */
export async function exportScanResults(
  win: BrowserWindow | null,
  hosts: HostResult[],
  format: ExportFormat
): Promise<ExportResult> {
  const meta = FORMAT_META[format]
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
  const options: Electron.SaveDialogOptions = {
    title: `Export scan results as ${meta.title}`,
    defaultPath: `glassy-scan-${stamp}.${meta.extension}`,
    filters: [{ name: meta.filter, extensions: [meta.extension] }]
  }
  const res = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
  if (res.canceled || !res.filePath) return { ok: false, cancelled: true, path: null }

  try {
    mkdirSync(dirname(res.filePath), { recursive: true })
    writeFileSync(res.filePath, buildResultsReport(format, hosts), 'utf8')
    return { ok: true, path: res.filePath, count: hosts.length }
  } catch (err) {
    return {
      ok: false,
      path: res.filePath,
      error: `Could not write the export: ${err instanceof Error ? err.message : String(err)}`
    }
  }
}
