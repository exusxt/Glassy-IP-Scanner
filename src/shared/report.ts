// Pure scan-result report builders shared by the Electron main process (save
// dialog + file write) and the browser demo (Blob download). Keeping the
// serialization here means both builds export byte-identical formats.

import type { ExportFormat, HostResult } from './types'

export const REPORT_APP = 'Glassy IP Scanner'

function escapeCsvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function escapeXml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeMd(value: string | number | null | undefined): string {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

export function buildResultsCsv(hosts: HostResult[]): string {
  const header = [
    'ip',
    'status',
    'hostname',
    'mac',
    'vendor',
    'deviceType',
    'latencyMs',
    'via',
    'openPorts',
    'udpOpenPorts',
    'udpFilteredPorts',
    'gateway',
    'firstSeen',
    'lastSeen'
  ]
  const lines = [header.map(escapeCsvCell).join(',')]
  for (const h of hosts) {
    lines.push(
      [
        h.ip,
        h.status,
        h.hostname,
        h.mac,
        h.vendor,
        h.deviceType,
        h.latencyMs,
        (h.via ?? []).join(' '),
        h.openPorts.join(' '),
        h.udpOpenPorts.join(' '),
        h.udpFilteredPorts.join(' '),
        h.isGateway ? 'yes' : 'no',
        h.firstSeen,
        h.lastSeen
      ]
        .map(escapeCsvCell)
        .join(',')
    )
  }
  return lines.join('\r\n')
}

export function buildResultsJson(hosts: HostResult[], exportedAt = new Date().toISOString()): string {
  return JSON.stringify(
    { app: REPORT_APP, exportedAt, count: hosts.length, hosts },
    null,
    2
  )
}

export function buildResultsXml(hosts: HostResult[], exportedAt = new Date().toISOString()): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<scanResults app="${escapeXml(REPORT_APP)}" exportedAt="${escapeXml(exportedAt)}" count="${hosts.length}">`
  ]
  for (const h of hosts) {
    lines.push('  <host>')
    lines.push(`    <ip>${escapeXml(h.ip)}</ip>`)
    lines.push(`    <status>${escapeXml(h.status)}</status>`)
    lines.push(`    <hostname>${escapeXml(h.hostname)}</hostname>`)
    lines.push(`    <mac>${escapeXml(h.mac)}</mac>`)
    lines.push(`    <vendor>${escapeXml(h.vendor)}</vendor>`)
    lines.push(`    <deviceType>${escapeXml(h.deviceType)}</deviceType>`)
    lines.push(`    <latencyMs>${escapeXml(h.latencyMs)}</latencyMs>`)
    lines.push(`    <via>${escapeXml((h.via ?? []).join(' '))}</via>`)
    lines.push('    <openPorts>')
    for (const port of h.openPorts) lines.push(`      <port>${port}</port>`)
    lines.push('    </openPorts>')
    lines.push('    <udpOpenPorts>')
    for (const port of h.udpOpenPorts) lines.push(`      <port>${port}</port>`)
    lines.push('    </udpOpenPorts>')
    lines.push(`    <gateway>${h.isGateway ? 'true' : 'false'}</gateway>`)
    lines.push(`    <firstSeen>${escapeXml(h.firstSeen)}</firstSeen>`)
    lines.push(`    <lastSeen>${escapeXml(h.lastSeen)}</lastSeen>`)
    lines.push('  </host>')
  }
  lines.push('</scanResults>')
  return lines.join('\n')
}

export function buildResultsHtml(hosts: HostResult[], exportedAt = new Date().toISOString()): string {
  const rows = hosts
    .map((h) => {
      const statusClass = h.status === 'online' ? 'online' : 'offline'
      return `      <tr>
        <td class="mono">${escapeHtml(h.ip)}</td>
        <td><span class="status ${statusClass}">${escapeHtml(h.status)}</span></td>
        <td>${escapeHtml(h.hostname ?? '—')}</td>
        <td class="mono">${escapeHtml(h.mac ?? '—')}</td>
        <td>${escapeHtml(h.vendor ?? '—')}</td>
        <td>${escapeHtml(h.deviceType)}</td>
        <td class="num">${h.latencyMs === null ? '—' : `${h.latencyMs} ms`}</td>
        <td class="mono">${escapeHtml(h.openPorts.join(', ') || '—')}</td>
        <td>${h.isGateway ? 'Yes' : ''}</td>
      </tr>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(REPORT_APP)} — scan report</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; background: #0b1020; color: #e7ecf7;
    font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 24px; letter-spacing: -0.02em; }
  .meta { color: #93a0bd; margin-bottom: 24px; }
  .cards { display: flex; gap: 12px; margin-bottom: 24px; flex-wrap: wrap; }
  .card { background: #131a30; border: 1px solid #253052; border-radius: 12px; padding: 12px 18px; }
  .card b { display: block; font-size: 20px; color: #7dd3fc; }
  .card span { color: #93a0bd; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }
  table { width: 100%; border-collapse: collapse; background: #101728; border: 1px solid #253052; border-radius: 12px; overflow: hidden; }
  th { text-align: left; padding: 10px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #93a0bd; background: #151d35; }
  td { padding: 9px 12px; border-top: 1px solid #1e2846; vertical-align: top; }
  tr:hover td { background: #141c33; }
  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; }
  .num { text-align: right; white-space: nowrap; }
  .status { display: inline-block; padding: 1px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .status.online { background: #103d2c; color: #5eead4; }
  .status.offline { background: #3a1b22; color: #fda4af; }
  footer { margin-top: 20px; color: #6b7897; font-size: 12px; }
  @media print {
    :root { color-scheme: light; }
    body { background: #fff; color: #111; padding: 0; }
    .card, table { background: #fff; border-color: #ddd; }
    th { background: #f3f4f6; color: #444; }
    td { border-color: #e5e7eb; }
    .meta, .card span, footer { color: #555; }
    .card b { color: #0369a1; }
    .status.online { background: #d1fae5; color: #065f46; }
    .status.offline { background: #ffe4e6; color: #9f1239; }
  }
</style>
</head>
<body>
  <h1>${escapeHtml(REPORT_APP)}</h1>
  <p class="meta">Scan report generated ${escapeHtml(new Date(exportedAt).toLocaleString())}</p>
  <div class="cards">
    <div class="card"><b>${hosts.length}</b><span>devices</span></div>
    <div class="card"><b>${hosts.filter((h) => h.status === 'online').length}</b><span>online</span></div>
    <div class="card"><b>${hosts.filter((h) => h.mac).length}</b><span>with MAC</span></div>
  </div>
  <table>
    <thead><tr><th>IP</th><th>Status</th><th>Hostname</th><th>MAC</th><th>Vendor</th><th>Type</th><th>Latency</th><th>Open ports</th><th>Gateway</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
  <footer>Generated by ${escapeHtml(REPORT_APP)}. Offline devices are retained from the monitoring ledger where available.</footer>
</body>
</html>`
}

export function buildResultsMarkdown(hosts: HostResult[], exportedAt = new Date().toISOString()): string {
  const lines = [
    `# ${REPORT_APP} — scan report`,
    '',
    `Generated ${new Date(exportedAt).toLocaleString()} · ${hosts.length} devices · ${hosts.filter((h) => h.status === 'online').length} online`,
    '',
    '| IP | Status | Hostname | MAC | Vendor | Type | Latency | Open ports |',
    '| --- | --- | --- | --- | --- | --- | ---: | --- |'
  ]
  for (const h of hosts) {
    lines.push(
      `| ${escapeMd(h.ip)} | ${escapeMd(h.status)} | ${escapeMd(h.hostname ?? '—')} | ${escapeMd(h.mac ?? '—')} | ${escapeMd(h.vendor ?? '—')} | ${escapeMd(h.deviceType)} | ${h.latencyMs === null ? '—' : `${h.latencyMs} ms`} | ${escapeMd(h.openPorts.join(', ') || '—')} |`
    )
  }
  lines.push('', '<sub>Generated by Glassy IP Scanner.</sub>')
  return lines.join('\n')
}

/** Serializes hosts in the requested export format. */
export function buildResultsReport(format: ExportFormat, hosts: HostResult[], exportedAt?: string): string {
  switch (format) {
    case 'csv':
      return buildResultsCsv(hosts)
    case 'xml':
      return buildResultsXml(hosts, exportedAt)
    case 'html':
      return buildResultsHtml(hosts, exportedAt)
    case 'md':
      return buildResultsMarkdown(hosts, exportedAt)
    default:
      return buildResultsJson(hosts, exportedAt)
  }
}
