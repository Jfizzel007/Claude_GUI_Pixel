import { describe, it, expect } from 'vitest'
import { isSlashInput, parseSlashToken, slashHint } from './slash'

// Command-Sichtbarkeit (Live-Befund 2026-07-03): der Composer soll die ECHTEN Befehle des Ordners
// zeigen und Unbekanntes markieren — statt leerem „erfolgreich" nach einem bypassten Slash-Turn.

describe('parseSlashToken / isSlashInput', () => {
  it('zieht den Befehls-Token (lowercased), mit und ohne Argumente', () => {
    expect(parseSlashToken('/dream')).toBe('dream')
    expect(parseSlashToken('/Dream jetzt aufräumen')).toBe('dream')
    expect(parseSlashToken('  /gate')).toBe('gate')
    expect(parseSlashToken('/')).toBe('')
  })

  it('keine Slash-Eingabe → kein Token / false', () => {
    expect(parseSlashToken('hallo /dream')).toBe('')
    expect(isSlashInput('hallo')).toBe(false)
    expect(isSlashInput('/x')).toBe(true)
    expect(isSlashInput('  /x')).toBe(true)
  })
})

describe('slashHint', () => {
  const CMDS = ['/dream', 'gate', '/gehirn', 'lesson', 'next', 'handover']

  it('Präfix-Treffer beim Tippen („/g" → gate+gehirn), sortiert + normalisiert (führender / egal)', () => {
    const h = slashHint('/g', CMDS)
    expect(h.matches).toEqual(['gate', 'gehirn'])
    expect(h.unknown).toBe(false)
    expect(slashHint('/ge', CMDS).matches).toEqual(['gehirn'])
  })

  it('leerer Token („/") → alle (gekappt), nie unknown', () => {
    const h = slashHint('/', CMDS, 4)
    expect(h.matches.length).toBe(4)
    expect(h.unknown).toBe(false)
  })

  it('unbekannter Befehl → unknown=true (die Warnung des Live-Befunds)', () => {
    const h = slashHint('/dresm', CMDS)
    expect(h.matches).toEqual([])
    expect(h.unknown).toBe(true)
  })

  it('KEINE bekannten Befehle (vor der ersten init-Message) → nie Treffer, nie unknown (wir wissen es nicht)', () => {
    expect(slashHint('/dream', [])).toEqual({ matches: [], unknown: false })
  })

  it('Nicht-Slash-Eingabe → neutral', () => {
    expect(slashHint('normaler text', CMDS)).toEqual({ matches: [], unknown: false })
  })
})
