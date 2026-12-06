/**
 * Canonical device identity shared by the main process and the renderer.
 *
 * Historically the scanner, map, history and monitoring used different
 * spellings of the same MAC (raw OS format / lowercase normalized), so a
 * profile saved on one screen was invisible on the others. Every store and
 * screen must use the helpers below instead of inventing a key.
 */

/** Returns the uppercase, separator-free MAC when `mac` is a valid MAC. */
export function canonicalMac(mac: string | null | undefined): string | null {
  if (!mac) return null
  const hex = mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase()
  return hex.length === 12 ? hex : null
}

/** Stable device identity: the canonical MAC when known, otherwise the IP. */
export function canonicalDeviceKey(mac: string | null | undefined, ip: string): string {
  return canonicalMac(mac) ?? ip.trim()
}

/** Canonicalizes a key that was loaded from a legacy store (raw or lowercase MAC). */
export function canonicalStoredKey(key: string | null | undefined): string {
  if (!key) return ''
  const trimmed = key.trim()
  return canonicalMac(trimmed) ?? trimmed
}
