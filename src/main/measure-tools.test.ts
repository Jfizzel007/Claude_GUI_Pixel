import { describe, it, expect } from 'vitest'
import { resolveWithinRoot, formatFileStats, formatDirListing } from './measure-tools'
import * as path from 'path'

describe('measure-tools: Pfad-Sicherheit + reine Reports', () => {
  const root = path.resolve('/projekt/wurzel')

  it('resolveWithinRoot: innerhalb erlaubt, Traversal abgelehnt', () => {
    expect(resolveWithinRoot(root, 'vault/index.md')).toBe(path.resolve(root, 'vault/index.md'))
    expect(resolveWithinRoot(root, '.')).toBe(root) // Wurzel selbst ok
    expect(resolveWithinRoot(root, '../../etc/passwd')).toBeNull()
    expect(resolveWithinRoot(root, '../wurzel-boese/x')).toBeNull() // Präfix-Trick (kein sep) abgelehnt
  })

  it('formatFileStats: existiert / existiert nicht', () => {
    expect(formatFileStats('vault/index.md', { exists: true, bytes: 30535, chars: 30000, lines: 124 })).toContain(
      '30535 Bytes'
    )
    expect(formatFileStats('vault/index.md', { exists: true, bytes: 1, chars: 1, lines: 1 })).toContain('Zeilen')
    expect(formatFileStats('fehlt.md', { exists: false, bytes: 0, chars: 0, lines: 0 })).toContain('existiert NICHT')
  })

  it('formatDirListing: leer / gefüllt / gekappt', () => {
    expect(formatDirListing('vault/daily', [])).toContain('0 Einträge')
    const five = ['a.md', 'b.md', 'c.md', 'd.md', 'e.md']
    expect(formatDirListing('vault/daily', five)).toContain('5 Einträge')
    const many = Array.from({ length: 60 }, (_, i) => `f${i}.md`)
    const out = formatDirListing('vault/daily', many, 50)
    expect(out).toContain('60 Einträge')
    expect(out).toContain('+10 weitere')
  })
})
