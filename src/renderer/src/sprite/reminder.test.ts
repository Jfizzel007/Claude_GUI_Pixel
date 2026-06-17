import { describe, it, expect } from 'vitest'
import { keywordsFrom, pickReminder, reminderLabel } from './reminder'
import type { BrainEntry } from '../../../shared/agent'

// 7.26b: Relevanz-Suche ist rein → ohne React/IO testbar. Schwerpunkt Gate/Probe:
// passender Fehler → relevante Erinnerung; nichts Passendes / kein Kontext → null (kein erfundener Hinweis).

const ENTRIES: BrainEntry[] = [
  { slug: 'lessons/cjs-main-esm-dep-startfehler', hook: 'node-pty Build/ESM-only SDK dynamischer import' },
  { slug: 'lessons/self-steering-fremd-projekte', hook: 'worktree repoToplevel Basis-Branch' },
  { slug: 'decisions/gehirn-architektur', hook: 'zweischichtig Retrieval Markdown' }
]

describe('keywordsFrom', () => {
  it('zieht spezifische Tokens (inkl. Bindestrich), entstoppt + dedup', () => {
    const kw = keywordsFrom('Error: node-pty build failed (node-pty) und der worktree')
    expect(kw).toContain('node-pty')
    expect(kw).toContain('worktree')
    expect(kw).not.toContain('error') // Stopword
    expect(kw).not.toContain('und') // Stopword/zu kurz
    expect(kw.filter((k) => k === 'node-pty').length).toBe(1) // dedup
  })
  it('leerer/kurzer Text → keine Stichworte', () => {
    expect(keywordsFrom('')).toEqual([])
    expect(keywordsFrom('a ab abc')).toEqual([]) // alle <4
  })
})

describe('pickReminder', () => {
  it('spezifischer Treffer (≥6 Zeichen) reicht → passende Erinnerung', () => {
    expect(pickReminder(ENTRIES, ['node-pty'])?.slug).toBe('lessons/cjs-main-esm-dep-startfehler')
    expect(pickReminder(ENTRIES, ['worktree'])?.slug).toBe('lessons/self-steering-fremd-projekte')
  })
  it('kein Kontext (keine Stichworte) → null (Probe: nichts erfinden)', () => {
    expect(pickReminder(ENTRIES, [])).toBeNull()
  })
  it('nichts Passendes → null', () => {
    expect(pickReminder(ENTRIES, ['quietscheentchen'])).toBeNull()
  })
  it('einzelnes kurzes Allerweltswort reicht NICHT (Schwelle 2)', () => {
    // 'build' kommt im ersten Hook vor, ist aber 5 Zeichen → Score 1 < 2 → null
    expect(pickReminder(ENTRIES, ['build'])).toBeNull()
  })
})

describe('reminderLabel', () => {
  it('entkebabt den Slug ohne Ordner-Präfix', () => {
    expect(reminderLabel({ slug: 'lessons/node-pty-build', hook: '' })).toBe('💡 Erinnerung: node pty build')
  })
})
