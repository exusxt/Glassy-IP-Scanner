import { describe, expect, it } from 'vitest'
import { countTargetHosts } from '../src/renderer/src/lib'
import { expandTarget } from '../src/main/scanner'

const valid = [
  '192.168.1.0/24',
  '10.0.0.5',
  '192.168.1.10-40',
  '192.168.1.10-192.168.1.60',
  ' 192.168.1.0/24 ',
  '192.168.1.0/32'
]
const invalid = ['', '192.168', '192.168.1.', '192.168.1.0/33', '192.168.1.256', 'garbage']

describe('renderer target validation mirrors the scanner', () => {
  for (const target of valid) {
    it(`counts ${JSON.stringify(target)} exactly`, () => {
      expect(countTargetHosts(target)).toBe(expandTarget(target).length)
    })
  }

  for (const target of invalid) {
    it(`rejects ${JSON.stringify(target)}`, () => {
      expect(countTargetHosts(target)).toBe(null)
      expect(expandTarget(target)).toEqual([])
    })
  }

  it('rejects an incomplete CIDR prefix instead of reading it as /0', () => {
    expect(countTargetHosts('192.168.1.0/')).toBe(null)
  })

  it('still reports oversized targets as a count so the UI can warn', () => {
    expect(countTargetHosts('10.0.0.0/8')).toBe(2 ** 24 - 2)
  })
})
