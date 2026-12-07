# Changelog

All notable changes to Glassy IP Scanner.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- **Typed targets and webhook URLs survive the check**: the settings fields are checked as you type, and an address that is still being typed no longer reads as the whole IPv4 space. `192.168.1.0/` (an empty CIDR prefix) was parsed as `/0` — the UI called it "Too large (max 65,536 addresses)" and blocked the schedule, and the scanner engine would have tried to expand the entire IPv4 space. An empty prefix is now rejected as invalid in both the UI and the engine.
- **Regression tests for the form controls**: a render test locks down that every settings field wraps its own control in a single label (so typing goes to the field you click), and a parity test asserts the UI's target check agrees with the scanner for valid, invalid and oversized targets.

## [v3.0.0] - 2026-12-06

### Added

- **Background monitoring**: Settings now has an optional schedule that runs a quiet discovery scan on a fixed interval (5 minutes to once a day) against a target you choose. Scheduled scans use the same engine as manual scans, update the live UI, and are serialized so they never overlap a manual scan, pause or cancellation. The schedule is stored with the rest of the app settings and is restored from backups.
- **Desktop notifications**: opt-in system notifications for new, returning and missing devices, shown only while the window is in the background so a foreground scan does not duplicate the in-app feed. Clicking a notification brings the window forward.
- **Webhook alerts**: optional HTTP(S) endpoint that receives a JSON payload whenever a scan finds changes. Discord and Slack webhook URLs are detected and receive their native message format; a generic URL receives the full scan summary and alert array. Failures appear as warnings in the scan log instead of breaking the scan.
- **Port scans in history**: standalone TCP/UDP port scans now append a snapshot to scan history when the open-port set changes, so the History screen can compare service changes over time.
- **XML, HTML and Markdown exports**: the results table now exports all five formats. The HTML report is standalone and print-ready (dark on screen, light when printed), and the shared serializer guarantees the desktop app and browser demo emit identical files.
- **Working demo backup/restore**: the browser demo now opens a real file picker for map and full-data restores, validates the backup, applies profiles/topology/settings/ledger/history, and reports the restored counts. Map and full backups from the desktop app can be loaded in the demo.
- **Automated tests**: a Vitest suite covers canonical device identity, target expansion and the size guard, and every report format (including escaping). CI and the release workflow now run `npm test` before building.

### Fixed

- **Linux release packaging**: the release workflow failed after v3.0.0's tag because electron-builder's bundled fpm cannot build RPM packages on GitHub's Ubuntu runners, which failed the Ubuntu job and skipped its artifact upload. Linux releases now build AppImage and DEB only (as in v2.0.x), and every platform job verifies that it produced at least one installer before finishing.
- **Scan controls and live progress**: the desktop UI now switches to the running state as soon as a scan starts, so the Scanning badge, progress bar, Pause/Resume and Cancel actions are actually reachable. The engine now reports `paused` (previously it kept reporting `running`), a cancelled scan keeps a summary of the work it did instead of showing the previous scan's numbers, and cancelling no longer records history or marks devices offline.
- **Stale results**: starting a new scan clears the previous hosts, summary and progress, so results from a different target no longer linger or accumulate.
- **Device profiles everywhere**: names, notes, tags, favourites, manual device types and topology bindings now use one canonical key (uppercase separator-free MAC, else IP) in the scanner, map, overview, history and monitoring ledger. Old raw/lowercase keys are migrated on load.
- **Updater dialog**: "Later", the close button and the backdrop now dismiss the update prompt instead of leaving a modal that cannot be closed.
- **Target validation and safety**: absurd targets (> 65,536 addresses, e.g. `/1` or `/0`) are rejected before allocation instead of freezing the main process; the target regex is fully anchored (rejects `/33` and trailing junk) and now accepts the engine's short-range syntax (`192.168.1.10-40`).
- **Monitoring ledger**: first/last-seen and IP/hostname updates are persisted on every scan, not only when a new/online/offline alert happens.
- **Clear all data** now aborts an in-flight scan so it cannot repopulate the stores afterwards; the app also holds a single-instance lock, and the updater no longer registers duplicate IPC handlers when a window is recreated.
- UDP port-scan completion reports the correct open-port count; offline devices in the Overview show their real status; map export sizes are labelled as pixels rather than MB; clearing scan history asks for confirmation.

### Changed

- The README feature matrix now reflects the shipped monitoring, notification, webhook, scheduling, port-history and five-format export features; remaining gaps (IPv6, OS/service fingerprinting, email alerts, PDF, selected-device/history exports, advanced filtering, API/CLI) are still marked clearly.

## [v0.6.0] - 2026-08-14

### Added

- **UDP scanning (Phase 4)**: a new `udp` discovery method probes well-known UDP service ports with protocol-aware payloads — DNS (53), NTP (123), NetBIOS (137), SNMP (161, using the built-in SNMP v2c encoder), SSDP/UPnP (1900) and mDNS (5353) — and a host counts as online when any of them answers. This finds devices that drop ICMP and block the probed TCP ports but still run a UDP service (routers, NAS boxes, printers, smart-home gear)
- **UDP port scan**: the standalone port scan now has a **TCP/UDP protocol toggle**. A UDP scan classifies each payload-capable port as **open** (a service replied), **filtered** (no answer — open|filtered, or a closed port on Windows, where the OS never surfaces ICMP port-unreachable to the socket) and, on Linux/macOS, **closed** (an ICMP Port Unreachable arrived). UDP results are shown in the device table as blue chips and in the detail dialog
- UDP results are included in the CSV export as `udpOpenPorts` and `udpFilteredPorts` columns
- **Clear all data and settings** (Settings → Danger zone): wipes every local store — device profiles, map connections and cached SNMP switch tables, the known-device ledger and its alerts, scan history and current scan results — and resets app settings and the theme to defaults, restoring a fresh-install state. The confirmation dialog reports exactly what was cleared
- **Interactive live demo** hosted on GitHub Pages: the real renderer UI running in any browser against an in-memory simulated network (simulated discovery scans with live progress, TCP/UDP port scans, monitoring alerts, scan-history comparison). Deployed automatically by a new Pages workflow (`pages.yml`); also runnable locally via `npm run dev:demo` / `npm run build:demo`

### Notes

- UDP port scanning is protocol-aware: only ports with a deterministic unicast answer are probed, so arbitrary UDP ranges mostly report "filtered" — the Common preset uses exactly the six probe-capable ports

## [v0.5.2] - 2026-08-14

### Fixed

- Scans could report fewer devices than expected (e.g. 57 instead of 60 on a busy /24): devices that are alive but drop ICMP and block the probed TCP ports (printers, TVs, smart-home and IoT gear) were only detected through a fresh ARP entry when their IP was not already in the pre-scan ARP snapshot. After the first scan the ARP cache stays warm, so on later scans those IPs were in the snapshot and the fresh-ARP check was skipped entirely. The check now runs for every non-responding host and verifies the neighbor entry's current state (Reachable/Delay/Probe on Windows, REACHABLE/DELAY/PROBE on Linux) instead of comparing against the snapshot, so stale leftovers of dead devices still never count as online while live ARP-responders are always found
- Linux host detection no longer treats `STALE` neighbor entries as "fresh" — only REACHABLE/DELAY/PROBE states are accepted, matching the Windows behavior

## [v0.5.1] - 2026-08-12

### Fixed

- Portable builds: "update feed not configured" on the update check — the portable updater no longer relies on the app-update.yml file that electron-builder only generates for installed targets; it resolves the latest release from the baked-in GitHub repo instead

## [v0.5.0] - 2026-08-12

### Added

- Scan-results export: the results table now has **CSV** and **JSON** export buttons that write the current results (including known-but-offline devices) to a user-chosen file, with per-device rows covering IP, status, hostname, MAC, vendor, device type, latency, discovery method, open ports and timestamps
- Wake-on-LAN: offline devices with a known MAC can be powered on from their detail dialog — a single magic packet is broadcast on the LAN, no credentials needed
- Help menu in the title bar (user guide wiki, GitHub homepage, report an issue) and an About & documentation panel on the Settings screen that open the project wiki and homepage in the default browser

## [v0.4.0] - 2026-08-12

### Added

- Full data backup & restore: the Settings screen can now write every locally stored store (app settings, device profiles, map topology, the known-device monitoring ledger and the scan history) to a single versioned JSON file and restore it later or on another machine. Restore accepts the older map-only backups too, and the updater honors a restored automatic-update preference immediately.

## [v0.3.0] - 2026-08-12

### Added

- Device monitoring: a persistent known-device ledger (`known.json`) now tracks every device the scanner has ever seen, with first/last-seen times and the last known online state
- New-device detection: the first time a device appears it raises a "new device" alert, flagged in the dashboard's recently-discovered list and activity feed
- Online/offline alerts: after each scan the ledger is reconciled against the results — devices that disappeared from the scanned range raise "offline" alerts, devices that returned raise "online" alerts; devices outside the scanned range are never flagged offline
- Offline persistence: previously-detected devices that are unreachable on a later scan stay visible (marked offline) in the results table and on the network map, using their saved metadata (hostname, MAC, vendor, type) instead of vanishing; the scan summary still counts only truly online devices
- Scan history: every completed scan is persisted to `history.json` (summary + device snapshot, capped at 50 entries) and listed on the new **Scan History** screen
- Scan comparison: pick any two history entries and see exactly which devices were added, removed or changed (IP, hostname, device type, open ports)
- Network map: a new **Network Map** screen renders an interactive SVG topology with the gateway/router at the center, per-device-type colors, zoom, pan and a detail panel on selection; ring radii and canvas size adapt to the number of devices so labels never overlap, and offline devices render dimmed with a dashed outline
- Map settings backup/restore: device profiles and the cached topology (bindings + SNMP switch tables) can be exported to a versioned JSON file and re-imported later
- Dashboard upgrade: the Overview now shows known-device and new-device stat cards, a live new/online/offline activity feed, a device-category breakdown and "new" markers on recently discovered hosts

### Fixed

- False "online" results from stale ARP entries: the pre-scan ARP snapshot is now enrichment only and never treated as a liveness signal; a device counts as online only via ICMP/TCP or a fresh post-probe ARP entry for an IP that was not in the snapshot

## [v0.2.2] - 2026-08-11

### Fixed

- Device type detection no longer labels every device on a Fritz!Box (and similar) network as "router": reverse-DNS returns FQDNs like `PS5-2681A0.fritz.box`, and the router rule matched the `fritz` in the domain suffix. Classification now uses only the first hostname label, so `PS5-…` → console, `exus-nas-…` → NAS, `iPhone` → phone, `DESKTOP-…` → computer, `lwip0`/Tuya → smart device, and only the actual gateway (plus dedicated networking brands) → router
- Windows VMs with Hyper-V virtual NICs (OUI vendor "Microsoft") are no longer shown as consoles: plain "Microsoft" is classified as server, while Xbox consoles are still caught by their hostname ("XBOX", "XboxOne")
- Added hostname rules for common homelab names: `adguard`, `3cx`/`pbx`, `hv-…` and `wks` now classify as server/computer; HONOR/Huawei phones are recognized

## [v0.2.1] - 2026-08-11

### Fixed

- Device type detection misclassified many devices as routers: the OUI vendor rules matched multi-category brands (ASUSTek, TP-Link, Huawei, ZTE) that also make laptops, phones and smart plugs — about 2,200 of the 2,780 router-matching OUI prefixes were false positives. The router bucket is now restricted to dedicated networking vendors, and those brands fall back to their real device type via hostname (e.g. "RT-AC86U" → router, "SM-G991B" → phone, "TP-LINK_Smart Plug" → smart device)
- PlayStation consoles are now detected: Sony OUIs in the database are mostly plain "Sony" or "Sony Computer Entertainment" (PlayStation 3/4 era), which the old `sony interactive` rule missed. The console rule now covers all Sony variants and bare "switch" hostnames (Nintendo Switch); Xbox and Steam Deck are covered too
- "netgear-switch"/"unifi-switch" hostnames are classified as network switches instead of routers: the switch rule now runs before the router rule, which also contains the "netgear" brand
- Google Nest Mini/Audio/Hub now show as speakers, Amazon Fire tablets (bare "fire" hostname) as tablets, Samsung TVs/LG TVs via their hostname, and Samsung tablets via the SM-T/SM-X model prefixes

## [v0.2.0] - 2026-08-11

### Added

- Device type classification: every host is labelled (Router, Printer, NAS, Camera, TV, Speaker, Phone, Tablet, Laptop, Computer, Console, Raspberry Pi, Server, Smart device…) from hostname patterns, vendor fingerprints and the default-gateway heuristic, shown with an icon in the results table and overview
- Built-in TCP port scanner: scan the online devices for open ports with Common / Web / File sharing / Gaming presets or a custom port range, with live progress and per-port service names
- Device profiles: click any row to open a detail dialog where you can give a device a custom name, notes, tags and mark it as a favorite. Profiles persist per MAC across scans (stored in `devices.json` in the user data directory)
- Search & filtering: free-text search across IP, hostname, vendor, MAC, custom name and tags, plus status, device-type and favorites-only filters
- Service identification: well-known TCP ports are labelled with their service (SSH, HTTP, SMB…) in the results and device detail

### Fixed

- The app version shown in the title bar no longer falls back to Electron's version (e.g. "43.3.0") when the built main bundle is launched directly: the package version is now baked into the bundle at build time, so the correct version is always reported

## [v0.1.12] - 2026-08-11

### Fixed

- MAC vendor lookup finally works again in the released installers: the bundled OUI data is parsed line by line, and on Windows build hosts the data file is checked out with CRLF line endings, so every line ended in a stray `\r` that the parser's regex rejected. Almost no vendor was displayed even though the database was shipped intact. The parser now splits on LF and CRLF alike, and `.gitattributes` pins the data file to LF so Windows and CI checkouts stay consistent

## [v0.1.11] - 2026-08-11

### Fixed

- MAC vendor lookup no longer shows "Locally administered"/"Multicast" for real devices: prefixes in the OUI database that legitimately have the multicast/local bit set (e.g. QEMU's 52:54:00, Digital Equipment's AA:00:00, PearPC's DE:AD:CA) are matched again, and the classification is only applied when no database entry exists

### Added

- Windows arm64 support: the NSIS installer is now combined (x64 + arm64 in one setup, so installed auto-updates keep working) and the portable build is split into separate x64 and arm64 executables instead of one double-sized combined file

### Changed

- Portable self-update downloads the arch-specific portable exe (…-x64.exe / …-arm64.exe) instead of an un-suffixed name

### Fixed

- Portable update downloads no longer fail with HTTP 404: the artifact name was built from the release tag (with the "v" prefix), but electron-builder names the portable exe after the plain version — the URL is now constructed with the version only

## [v0.1.9] - 2026-08-11

### Added

- Reverse-DNS lookups now also query the default gateway (the router), which holds the PTR records for every DHCP client on home/office LANs. Many more hostnames are resolved — on a typical fritz.box network nearly every device shows its DNS name (e.g. "exus-nas.fritz.box") instead of being listed by MAC/vendor only

### Fixed

- Reverse-DNS no longer silently fails when the system DNS points at a loopback filter such as AdGuard/pi-hole on 127.0.0.1, which answers NXDOMAIN for local PTR queries

## [v0.1.8] - 2026-08-11

### Fixed

- Update check now works again: it reads the latest release tag from the GitHub Atom feed instead of following the /releases/latest redirect, which Electron's net.fetch cannot resolve (the response URL was always empty, so the app incorrectly reported "up to date")
- The updater picks the highest version in the feed, so an out-of-order publish can never offer a downgrade

## [v0.1.7] - 2026-08-11

### Fixed

- Hostname resolution no longer shows placeholder mDNS names ("none", "none-3", "localhost") that Amazon/Fire TV and other devices advertise when their hostname was never set — those rows show the vendor name again instead
- NetBIOS names now take priority over mDNS on Windows, so a device like the NAS shows its clean NetBIOS name (e.g. "EXUS-NAS") instead of the mDNS variant (e.g. "exus-nas-3")

## [v0.1.6] - 2026-08-11

### Fixed

- Portable self-update now works exactly like the SC64 SD Card Builder: the update check goes through the github.com web redirect (no GitHub API rate limit), the new exe downloads to the temp folder, and it is swapped over the running exe by a hidden helper — no console window flashes and the app's own folder no longer needs to be writable while running
- Portable update install no longer deletes the old exe first; it moves the new build in place with a retry loop, then relaunches

## [v0.1.5] - 2026-08-10

### Added

- mDNS reverse (PTR) lookup for hostnames on Windows/macOS — names now appear for devices that never answer NetBIOS or classic reverse DNS (NAS, smart-home, Apple and similar gear)
- The scanner now shows the local machine's own MAC address
- Fresh ARP lookup per host, so MACs appear for devices that only enter the ARP cache during the scan

## [v0.1.4] - 2026-08-10

### Fixed

- Portable build now fully supports in-app updates: it downloads the matching portable exe from the latest GitHub release and swaps it in on restart, instead of downloading and running the NSIS installer

## [v0.1.3] - 2026-08-10

### Fixed

- Windows taskbar/window icon now renders fully instead of showing a black area (multi-size ICO, explicit window icon and AppUserModelId)

## [v0.1.2] - 2026-08-10

### Added

- Built-in updater backed by GitHub Releases — checks on launch and lets you download, install later, or skip each version
- Settings screen with an automatic-updates toggle and a manual "Check for updates" button

### Infra

- Release notes are now sourced from this changelog instead of auto-generated summaries

## [v0.1.1] - 2026-08-10

### Improved

- MAC vendor lookup now matches IEEE MA-L/MA-M/MA-S prefixes (6/7/9 hex digits) and classifies broadcast, multicast and locally administered addresses

### Added

- 7 more gallery backgrounds (9 total) for the random glass theme picker

## [v0.1.0] - 2026-08-10

### Added

- Initial release: network scanner with ICMP, TCP and ARP discovery, ARP-table and interface detection
- Offline MAC vendor database (~39k IEEE prefixes) bundled with the app — no network needed
- Glassmorphic themes with random gallery backgrounds
- Cross-platform installers built and published from CI on every version tag
