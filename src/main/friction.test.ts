import { describe, it, expect } from 'vitest'
import * as fs from 'fs'
import * as path from 'path'
import { buildFrictionStub, frictionStubPath, frictionHasContent, buildAutoErrorFriction } from './friction'

describe('Transducer (friction): rohe Kandidaten, dumm by design', () => {
  it('frictionStubPath: friction/<datum>-<slug>-<stamp>.md, kein Clobber', () => {
    const p = frictionStubPath('Stop-Button hängt', '2026-06-21T10:00:00.000Z', 'abc')
    expect(p).toBe('friction/2026-06-21-stop-button-haengt-abc.md')
    // leere Aktion → Fallback-Slug
    expect(frictionStubPath('', '2026-06-21T10:00:00.000Z', 'xyz')).toBe('friction/2026-06-21-reibung-xyz.md')
  })

  it('buildFrictionStub: Frontmatter + nur gefüllte Felder', () => {
    const out = buildFrictionStub(
      { action: 'X tun', state: 'Tab Y', expected: 'A', actual: 'B', context: 'cwd=Z' },
      '2026-06-21T10:00:00.000Z'
    )
    expect(out).toContain('area: general')
    expect(out).toContain('tags: [friction, invariant-kandidat]')
    expect(out).toContain('**Aktion (was wolltest du):** X tun')
    expect(out).toContain('**Erwartet:** A')
    expect(out).toContain('*Kontext:* cwd=Z')
    // leere Felder erscheinen nicht
    const sparse = buildFrictionStub({ action: 'nur das' }, '2026-06-21T10:00:00.000Z')
    expect(sparse).toContain('**Aktion (was wolltest du):** nur das')
    expect(sparse).not.toContain('**Zustand:**')
    expect(sparse).not.toContain('*Kontext:*')
  })

  it('frictionHasContent: mindestens ein inhaltliches Feld', () => {
    expect(frictionHasContent({ action: 'x' })).toBe(true)
    expect(frictionHasContent({ actual: '  y ' })).toBe(true)
    expect(frictionHasContent({ action: '', state: '   ' })).toBe(false)
    expect(frictionHasContent({})).toBe(false)
  })

  it('buildAutoErrorFriction (error-only Push): mappt Fehler → Friction-Felder, kürzt, hat Inhalt', () => {
    const c = buildAutoErrorFriction('Mach X für mich', 'C:/proj', '401 Invalid authentication credentials')
    expect(c.action).toBe('Mach X für mich')
    expect(c.state).toBe('Chat im Ordner: C:/proj')
    expect(c.actual).toContain('401 Invalid authentication credentials')
    expect(frictionHasContent(c)).toBe(true) // landet wirklich als Kandidat
    // Fallbacks + Kürzung
    const empty = buildAutoErrorFriction('', '', '')
    expect(empty.action).toBe('Chat-Anfrage')
    expect(empty.state).toBe('Chat')
    expect(empty.actual).toContain('(ohne Meldung)')
    const long = buildAutoErrorFriction('p'.repeat(300), '', 'm'.repeat(500))
    const longAction = long.action ?? ''
    const longActual = long.actual ?? ''
    expect(longAction.length).toBeLessThanOrEqual(140)
    expect(longAction.endsWith('…')).toBe(true)
    expect(longActual.length).toBeLessThanOrEqual('Fehler: '.length + 300)
  })

  // „Erzwungen dumm" (Anti-Goodhart): der Transducer-Baustein darf KEINEN LLM-/runQuery-Pfad enthalten.
  // Wir prüfen den CODE, nicht die Prosa → Kommentare (die das Verbot beschreiben dürfen) vorher strippen.
  it('dumb-by-design: friction.ts referenziert im Code weder runQuery/query noch das Agent-SDK', () => {
    const raw = fs.readFileSync(path.join(__dirname, 'friction.ts'), 'utf8')
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(code).not.toMatch(/runQuery/)
    expect(code).not.toMatch(/@anthropic-ai\/claude-agent-sdk/)
    expect(code).not.toMatch(/createSdkMcpServer/)
    expect(code).not.toMatch(/\bquery\(/)
  })
})
