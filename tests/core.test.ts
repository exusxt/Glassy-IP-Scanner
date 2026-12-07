import { describe, expect, it } from 'vitest'
import { canonicalDeviceKey, canonicalMac, canonicalStoredKey } from '../src/shared/device-key'
import { expandTarget } from '../src/main/scanner'
import { buildResultsReport } from '../src/shared/report'
import type { HostResult } from '../src/shared/types'

function host(overrides: Partial<HostResult> = {}): HostResult {
  return {
    ip: '192.168.1.20',
    status: 'online',
    hostname: 'living-room-tv',
    mac: 'AA:BB:CC:DD:EE:FF',
    vendor: 'Acme & Sons <TV>',
    latencyMs: 4,
    via: ['arp', 'icmp'],
    deviceType: 'tv',
    openPorts: [80, 443],
    udpOpenPorts: [5353],
    udpClosedPorts: [],
    udpFilteredPorts: [],
    firstSeen: '2026-01-01T00:00:00.000Z',
    lastSeen: '2026-01-02T00:00:00.000Z',
    ...overrides
  }
}

describe('canonical device identity', () => {
  it('normalizes MAC separators and case', () => {
    expect(canonicalMac('aa:bb:cc:dd:ee:ff')).toBe('AABBCCDDEEFF')
    expect(canonicalMac('AA-BB-CC-DD-EE-FF')).toBe('AABBCCDDEEFF')
    expect(canonicalMac('aabb.ccdd.eeff')).toBe('AABBCCDDEEFF')
    expect(canonicalMac(null)).toBeNull()
    expect(canonicalMac('nope')).toBeNull()
  })

  it('falls back to the IP when no MAC is known', () => {
    expect(canonicalDeviceKey('aa:bb:cc:dd:ee:ff', '192.168.1.20')).toBe('AABBCCDDEEFF')
    expect(canonicalDeviceKey(null, ' 192.168.1.20 ')).toBe('192.168.1.20')
  })

  it('migrates legacy stored keys', () => {
    expect(canonicalStoredKey('aa:bb:cc:dd:ee:ff')).toBe('AABBCCDDEEFF')
    expect(canonicalStoredKey('aabbccddeeff')).toBe('AABBCCDDEEFF')
    expect(canonicalStoredKey('192.168.1.20')).toBe('192.168.1.20')
  })
})

describe('scan target expansion', () => {
  it('handles a single host and short ranges', () => {
    expect(expandTarget('192.168.1.5')).toEqual(['192.168.1.5'])
    expect(expandTarget('192.168.1.10-12')).toEqual(['192.168.1.10', '192.168.1.11', '192.168.1.12'])
  })

  it('excludes network/broadcast for normal IPv4 subnets', () => {
    expect(expandTarget('192.168.1.0/30')).toEqual(['192.168.1.1', '192.168.1.2'])
    expect(expandTarget('192.168.1.0/31')).toEqual(['192.168.1.0', '192.168.1.1'])
    expect(expandTarget('192.168.1.7/32')).toEqual(['192.168.1.7'])
  })

  it('rejects an incomplete CIDR prefix instead of reading it as /0', () => {
    expect(expandTarget('192.168.1.0/')).toEqual([])
    expect(expandTarget('192.168.1.0/ ')).toEqual([])
  })

  it('rejects reversed ranges and oversized targets before allocating', () => {
    expect(expandTarget('192.168.1.20-10')).toEqual([])
    expect(() => expandTarget('10.0.0.0/15')).toThrow(/maximum/i)
    expect(() => expandTarget('10.0.0.0/8')).toThrow(/maximum/i)
  })
})

describe('scan result reports', () => {
  it('escapes XML and includes port data', () => {
    const xml = buildResultsReport('xml', [host()], '2026-01-01T00:00:00.000Z')
    expect(xml).toContain('Acme &amp; Sons &lt;TV&gt;')
    expect(xml).toContain('<port>443</port>')
    expect(xml).toContain('count="1"')
    expect(xml).not.toContain('<TV>')
  })

  it('builds HTML with escaped values and status classes', () => {
    const html = buildResultsReport('html', [host(), host({ ip: '192.168.1.21', status: 'offline', mac: null })])
    expect(html).toContain('Acme &amp; Sons &lt;TV&gt;')
    expect(html).toContain('status online')
    expect(html).toContain('status offline')
    expect(html).not.toContain('<TV>')
  })

  it('builds CSV with proper quoting', () => {
    const csv = buildResultsReport('csv', [host({ hostname: 'tv, "main"' })])
    expect(csv).toContain('"tv, ""main"""')
    expect(csv.split('\r\n')).toHaveLength(2)
  })

  it('builds a Markdown table and escapes pipes', () => {
    const md = buildResultsReport('md', [host({ hostname: 'tv|main' })])
    expect(md).toContain('tv\\|main')
    expect(md).toContain('| IP | Status |')
  })
})
