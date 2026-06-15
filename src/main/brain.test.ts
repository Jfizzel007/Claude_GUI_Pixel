import { describe, it, expect } from 'vitest'
import { composeBrainContext, INDEX_MAX_CHARS } from './brain'

// composeBrainContext ist rein (keine IO) -> ohne Electron/FS testbar.
// Schwerpunkt 7.7: der Projekt-Index landet WIRKLICH im Kontext (Mechanismus statt Hoffnung),
// plus Robustheit (leere Teile, Bloat-Kappung).

describe('composeBrainContext (7.7 Index-First)', () => {
  it('hängt den Projekt-Index als „Index zuerst"-Block an den Selbst-Kern', () => {
    const out = composeBrainContext('SELBST-KERN', '- [[lessons/foo]] — Bar', 'C:/repo/vault')
    expect(out).toContain('SELBST-KERN')
    expect(out).toContain('[[lessons/foo]]')
    expect(out).toContain('Index zuerst')
    expect(out).toContain('C:/repo/vault') // Wurzel-Hinweis fürs gezielte Read
  })

  it('ohne Index = nur der Kern (kein leerer Index-Block)', () => {
    const out = composeBrainContext('SELBST-KERN', '   ')
    expect(out).toBe('SELBST-KERN')
    expect(out).not.toContain('Index zuerst')
  })

  it('ohne Kern = nur der Index (kein loser Trenner davor)', () => {
    const out = composeBrainContext('', '- [[a]] — x', '/v')
    expect(out).toContain('[[a]]')
    expect(out.startsWith('## Projekt-Gehirn')).toBe(true)
  })

  it('beide leer = leerer String', () => {
    expect(composeBrainContext('', '')).toBe('')
  })

  it('kappt einen wuchernden Index (Bloat-Schutz)', () => {
    const huge = '- [[x]] — ' + 'y'.repeat(INDEX_MAX_CHARS + 2000)
    const out = composeBrainContext('K', huge)
    expect(out).toContain('gekürzt')
    expect(out.length).toBeLessThan(huge.length)
  })
})
