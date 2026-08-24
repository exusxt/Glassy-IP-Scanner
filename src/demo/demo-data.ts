/**
 * Fabricated demo network for the browser-hosted live preview (GitHub Pages).
 * A believable home LAN: gateway, managed switch, wired + wireless clients,
 * smart-home gear, plus a couple of devices that went offline recently. Every
 * timestamp is generated relative to "now" so the activity feeds always look
 * fresh. All names, MACs and vendors are fictional.
 */

import type {
  DeviceProfile,
  DeviceProfiles,
  HistoryDevice,
  HistoryEntry,
  HostResult,
  KnownDevice,
  MonitorEvent,
  NetworkInterface,
  SwitchTable,
  TopologyData
} from '../shared/types'

/** ISO timestamp `ms` before the page was loaded. */
function ago(ms: number): string {
  return new Date(Date.now() - ms).toISOString()
}
const H = 3_600_000
const D = 24 * H

/** A fictional device on the demo network. */
interface DemoDevice {
  ip: string
  mac: string
  hostname: string
  vendor: string
  deviceType: HostResult['deviceType']
  latencyMs: number
  /** TCP ports reported after the simulated port scan (TCP preset "Common"). */
  tcpPorts: number[]
  /** UDP service ports that answer the protocol-aware probes. */
  udpOpenPorts: number[]
  online: boolean
  firstSeenDaysAgo: number
  lastSeenHoursAgo: number
}

/**
 * The full cast. OUI prefixes are plausible-but-fictional continuations of
 * real vendor blocks; nothing here maps to an actual device.
 */
export const DEVICES: DemoDevice[] = [
  { ip: '192.168.1.1', mac: '38:10:D5:2A:9C:04', hostname: 'fritz.box', vendor: 'AVM GmbH', deviceType: 'router', latencyMs: 1.2, tcpPorts: [53, 80, 443], udpOpenPorts: [53, 123, 1900], online: true, firstSeenDaysAgo: 214, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.2', mac: '50:C7:BF:71:33:E8', hostname: 'tl-sg108e', vendor: 'TP-Link Systems Inc.', deviceType: 'switch', latencyMs: 2.1, tcpPorts: [80], udpOpenPorts: [], online: true, firstSeenDaysAgo: 198, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.10', mac: 'F0:18:98:44:C1:7A', hostname: 'MacBook-Pro-van-Lukas', vendor: 'Apple Inc.', deviceType: 'laptop', latencyMs: 8.4, tcpPorts: [], udpOpenPorts: [5353], online: true, firstSeenDaysAgo: 96, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.11', mac: 'A4:83:E7:19:F6:B2', hostname: 'Lukas-iPhone', vendor: 'Apple Inc.', deviceType: 'phone', latencyMs: 12.7, tcpPorts: [], udpOpenPorts: [5353], online: true, firstSeenDaysAgo: 121, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.12', mac: 'DC:71:44:83:0E:5D', hostname: 'Galaxy-S24', vendor: 'Samsung Electronics Co.,Ltd', deviceType: 'phone', latencyMs: 15.3, tcpPorts: [], udpOpenPorts: [5353], online: true, firstSeenDaysAgo: 64, lastSeenHoursAgo: 1 },
  { ip: '192.168.1.13', mac: 'A4:83:E7:52:AA:91', hostname: 'iPad-Air', vendor: 'Apple Inc.', deviceType: 'tablet', latencyMs: 14.1, tcpPorts: [], udpOpenPorts: [5353], online: true, firstSeenDaysAgo: 88, lastSeenHoursAgo: 3 },
  { ip: '192.168.1.20', mac: '04:D4:C4:66:12:9F', hostname: 'DESKTOP-KQ41Z7', vendor: 'ASUSTeK Computer Inc.', deviceType: 'computer', latencyMs: 2.8, tcpPorts: [135, 445, 3389], udpOpenPorts: [], online: true, firstSeenDaysAgo: 152, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.21', mac: '00:11:32:9C:4B:22', hostname: 'synology-ds220', vendor: 'Synology Incorporated', deviceType: 'nas', latencyMs: 3.6, tcpPorts: [22, 445, 5000, 5001, 32400], udpOpenPorts: [], online: true, firstSeenDaysAgo: 187, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.30', mac: 'B4:B5:2F:31:77:C4', hostname: 'HP-M404DN', vendor: 'HP Inc.', deviceType: 'printer', latencyMs: 6.2, tcpPorts: [80, 631, 9100], udpOpenPorts: [161], online: true, firstSeenDaysAgo: 176, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.31', mac: '00:17:88:74:D2:18', hostname: 'hue-bridge', vendor: 'Philips Lighting', deviceType: 'smart-device', latencyMs: 5.4, tcpPorts: [80], udpOpenPorts: [1900], online: true, firstSeenDaysAgo: 143, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.32', mac: 'C0:56:E3:28:61:B7', hostname: 'cam-driveway', vendor: 'Hikvision Digital Technology', deviceType: 'camera', latencyMs: 7.9, tcpPorts: [80, 554, 8000], udpOpenPorts: [], online: true, firstSeenDaysAgo: 92, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.33', mac: 'DC:A6:32:5F:08:D3', hostname: 'raspberrypi', vendor: 'Raspberry Pi Trading Ltd', deviceType: 'rpi', latencyMs: 4.7, tcpPorts: [22, 53, 80], udpOpenPorts: [53], online: true, firstSeenDaysAgo: 77, lastSeenHoursAgo: 0 },
  { ip: '192.168.1.40', mac: '60:57:18:93:2C:A6', hostname: 'Living-Room-TV', vendor: 'Samsung Electronics Co.,Ltd', deviceType: 'tv', latencyMs: 9.8, tcpPorts: [8001], udpOpenPorts: [1900], online: true, firstSeenDaysAgo: 165, lastSeenHoursAgo: 2 },
  { ip: '192.168.1.41', mac: '94:9F:3E:47:B8:10', hostname: 'Sonos-One', vendor: 'Sonos, Inc.', deviceType: 'speaker', latencyMs: 11.2, tcpPorts: [], udpOpenPorts: [1900, 5353], online: true, firstSeenDaysAgo: 130, lastSeenHoursAgo: 1 },
  { ip: '192.168.1.50', mac: '30:F9:ED:62:19:44', hostname: 'PS5-872416', vendor: 'Sony Interactive Entertainment', deviceType: 'console', latencyMs: 5.1, tcpPorts: [], udpOpenPorts: [], online: true, firstSeenDaysAgo: 41, lastSeenHoursAgo: 4 },
  { ip: '192.168.1.63', mac: 'F0:18:98:07:3E:96', hostname: 'Gast-iPhone', vendor: 'Apple Inc.', deviceType: 'phone', latencyMs: 21.6, tcpPorts: [], udpOpenPorts: [5353], online: true, firstSeenDaysAgo: 0, lastSeenHoursAgo: 0 },
  // Recently gone dark — these render dimmed with dashed outlines.
  { ip: '192.168.1.60', mac: '18:03:73:AA:52:F1', hostname: 'XPS-13-alt', vendor: 'Dell Inc.', deviceType: 'laptop', latencyMs: 0, tcpPorts: [], udpOpenPorts: [], online: false, firstSeenDaysAgo: 210, lastSeenHoursAgo: 58 },
  { ip: '192.168.1.61', mac: 'AC:84:C6:19:37:02', hostname: 'smart-plug-3', vendor: 'TP-Link Systems Inc.', deviceType: 'smart-device', latencyMs: 0, tcpPorts: [], udpOpenPorts: [], online: false, firstSeenDaysAgo: 118, lastSeenHoursAgo: 27 }
]

export const INTERFACES: NetworkInterface[] = [
  { name: 'Ethernet', ip: '192.168.1.10', netmask: '255.255.255.0', cidr: '192.168.1.0/24', mac: 'F0:18:98:44:C1:7B', internal: false },
  { name: 'Wi-Fi', ip: '192.168.1.11', netmask: '255.255.255.0', cidr: '192.168.1.0/24', mac: 'F0:18:98:44:C1:7C', internal: false },
  { name: 'lo', ip: '127.0.0.1', netmask: '255.0.0.0', cidr: '127.0.0.0/8', mac: null, internal: true }
]

export const ARP_TABLE: Array<[string, string]> = DEVICES.map((d) => [d.ip, d.mac])

/** Normalized (separator-free) MAC — same convention as the app's deviceKey. */
function norm(mac: string): string {
  return mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase()
}

function toHost(d: DemoDevice, withUdp = false): HostResult {
  return {
    ip: d.ip,
    status: d.online ? 'online' : 'offline',
    hostname: d.hostname,
    mac: d.mac,
    vendor: d.vendor,
    latencyMs: d.online ? d.latencyMs : null,
    via: d.online ? ['icmp', 'arp'] : [],
    deviceType: d.deviceType,
    isGateway: d.ip === '192.168.1.1',
    openPorts: [],
    udpOpenPorts: withUdp && d.online ? [...d.udpOpenPorts] : [],
    udpClosedPorts: [],
    udpFilteredPorts: [],
    firstSeen: ago(d.firstSeenDaysAgo * D),
    lastSeen: ago(d.lastSeenHoursAgo * H)
  }
}

/** The guest phone only appears once a simulated scan discovers it. */
export const GUEST_IP = '192.168.1.63'

/** The host list a fresh scan reports (no ports yet — run the port scanner). */
export function initialHosts(): HostResult[] {
  return DEVICES.filter((d) => d.ip !== GUEST_IP).map((d) => toHost(d))
}

/** Port-scan results per IP for the simulated standalone port scan. */
export function portsFor(ip: string): { open: number[]; udpOpen: number[]; udpFiltered: number[] } {
  const d = DEVICES.find((x) => x.ip === ip)
  if (!d) return { open: [], udpOpen: [], udpFiltered: [] }
  return { open: [...d.tcpPorts], udpOpen: [...d.udpOpenPorts], udpFiltered: [] }
}

// ---------------------------------------------------------------------------
// Device profiles
// ---------------------------------------------------------------------------

function profile(p: Partial<DeviceProfile>): DeviceProfile {
  return { customName: null, notes: null, tags: [], favorite: false, deviceType: null, ...p }
}

export function initialProfiles(): DeviceProfiles {
  return {
    [norm('00:11:32:9C:4B:22')]: profile({ customName: 'Media NAS', tags: ['media', 'plex'], favorite: true }),
    [norm('F0:18:98:44:C1:7A')]: profile({ tags: ['work'], favorite: true }),
    [norm('04:D4:C4:66:12:9F')]: profile({ customName: 'Office PC' }),
    [norm('B4:B5:2F:31:77:C4')]: profile({ notes: 'Toner was replaced on Aug 12.' }),
    [norm('DC:A6:32:5F:08:D3')]: profile({ customName: 'Pi-hole', tags: ['dns', 'adblock'] }),
    [norm('30:F9:ED:62:19:44')]: profile({ customName: 'PlayStation 5' }),
    [norm('60:57:18:93:2C:A6')]: profile({ notes: 'Kids room TV box.' })
  }
}

// ---------------------------------------------------------------------------
// Monitoring ledger + seeded alert feed
// ---------------------------------------------------------------------------

function toKnown(d: DemoDevice): KnownDevice {
  return {
    key: norm(d.mac),
    ip: d.ip,
    mac: d.mac,
    hostname: d.hostname,
    vendor: d.vendor,
    deviceType: d.deviceType,
    firstSeen: ago(d.firstSeenDaysAgo * D),
    lastSeen: ago(d.lastSeenHoursAgo * H),
    lastState: d.online ? 'online' : 'offline'
  }
}

export function initialLedger(): KnownDevice[] {
  return DEVICES.filter((d) => d.ip !== GUEST_IP).map(toKnown)
}

export function initialMonitorEvents(): MonitorEvent[] {
  const ps5 = DEVICES.find((d) => d.ip === '192.168.1.50') as DemoDevice
  const plug = DEVICES.find((d) => d.ip === '192.168.1.61') as DemoDevice
  const galaxy = DEVICES.find((d) => d.ip === '192.168.1.12') as DemoDevice
  return [
    { id: 3, type: 'new', device: toKnown(ps5), at: ago(41 * D) },
    { id: 4, type: 'offline', device: toKnown(plug), at: ago(27 * H) },
    { id: 5, type: 'online', device: toKnown(galaxy), at: ago(1 * H) }
  ]
}

// ---------------------------------------------------------------------------
// Scan history (three snapshots with small, explainable changes)
// ---------------------------------------------------------------------------

function snapshot(ips: string[]): HistoryEntry['devices'] {
  return ips.flatMap((ip) => {
    const d = DEVICES.find((x) => x.ip === ip)
    if (!d || !d.online) return []
    const dev: HistoryDevice = {
      key: norm(d.mac),
      ip: d.ip,
      mac: d.mac,
      hostname: d.hostname,
      vendor: d.vendor,
      deviceType: d.deviceType,
      openPorts: []
    }
    return [dev]
  })
}

const ALL_ONLINE = DEVICES.filter((d) => d.online && d.ip !== '192.168.1.63').map((d) => d.ip)
const WITHOUT_PS5 = ALL_ONLINE.filter((ip) => ip !== '192.168.1.50')
const WITHOUT_PS5_PLUG = WITHOUT_PS5.filter((ip) => ip !== '192.168.1.61')

export function initialHistory(): HistoryEntry[] {
  return [
    {
      id: 'demo-scan-1',
      target: '192.168.1.0/24',
      startedAt: ago(29 * H),
      finishedAt: ago(29 * H - 42_000),
      durationMs: 42_000,
      total: 254,
      online: WITHOUT_PS5_PLUG.length + 1,
      devices: [...snapshot(WITHOUT_PS5_PLUG), ...snapshot(['192.168.1.61'])]
    },
    {
      id: 'demo-scan-2',
      target: '192.168.1.0/24',
      startedAt: ago(8 * H),
      finishedAt: ago(8 * H - 39_500),
      durationMs: 39_500,
      total: 254,
      online: WITHOUT_PS5.length + 1,
      devices: [...snapshot(WITHOUT_PS5), ...snapshot(['192.168.1.61'])]
    },
    {
      id: 'demo-scan-3',
      target: '192.168.1.0/24',
      startedAt: ago(45 * 60_000),
      finishedAt: ago(45 * 60_000 - 38_200),
      durationMs: 38_200,
      total: 254,
      online: ALL_ONLINE.length,
      devices: snapshot(ALL_ONLINE)
    }
  ]
}

// ---------------------------------------------------------------------------
// Switch topology
// ---------------------------------------------------------------------------

const SWITCH_MACS = ['192.168.1.20', '192.168.1.21', '192.168.1.30', '192.168.1.31', '192.168.1.32', '192.168.1.33', '192.168.1.40', '192.168.1.50']
  .map((ip) => DEVICES.find((d) => d.ip === ip))
  .filter((d): d is DemoDevice => Boolean(d))
  .map((d) => norm(d.mac))

function switchTable(atOffsetMs: number): Record<string, SwitchTable> {
  return {
    '192.168.1.2': {
      ip: '192.168.1.2',
      macs: SWITCH_MACS,
      at: ago(atOffsetMs),
      ok: true,
      community: 'public'
    }
  }
}

export function initialTopology(): TopologyData {
  return {
    switchTables: switchTable(26 * H),
    bindings: {
      [norm('00:11:32:9C:4B:22')]: '192.168.1.2',
      [norm('04:D4:C4:66:12:9F')]: '192.168.1.2',
      [norm('B4:B5:2F:31:77:C4')]: '192.168.1.2',
      [norm('C0:56:E3:28:61:B7')]: '192.168.1.2',
      [norm('DC:A6:32:5F:08:D3')]: '192.168.1.2',
      [norm('60:57:18:93:2C:A6')]: 'router'
    }
  }
}

export { switchTable }
