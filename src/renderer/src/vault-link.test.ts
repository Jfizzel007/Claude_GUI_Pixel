import { describe, it, expect } from 'vitest'
import { splitWikilink, resolveWikilink, preprocessWikilinks } from './vault-link'
import type { VaultFile } from '../../shared/agent'

// Minimale Dateiliste für Tests.
const files: VaultFile[] = [
  { path: 'index.md', name: 'index', dir: '' },
  { path: 'lessons/foo.md', name: 'foo', dir: 'lessons' },
  { path: 'lessons/bar.md', name: 'bar', dir: 'lessons' },
  { path: 'concepts/baz.md', name: 'baz', dir: 'concepts' }
]

describe('splitWikilink', () => {
  it('gibt target und alias identisch zurück ohne Pipe', () => {
    expect(splitWikilink('index')).toEqual({ target: 'index', alias: 'index' })
  })

  it('teilt am ersten | auf', () => {
    expect(splitWikilink('ziel|alias')).toEqual({ target: 'ziel', alias: 'alias' })
  })

  it('trimmt Leerzeichen', () => {
    expect(splitWikilink(' ziel | alias text ')).toEqual({ target: 'ziel', alias: 'alias text' })
  })

  it('behält Alias leer wenn nur Pipe folgt', () => {
    const r = splitWikilink('ziel|')
    expect(r.target).toBe('ziel')
    expect(r.alias).toBe('')
  })
})

describe('resolveWikilink', () => {
  it('löst bare Dateinamen via Basename-Match auf', () => {
    expect(resolveWikilink(files, 'index.md', 'foo')).toBe('lessons/foo.md')
  })

  it('löst root-relativen Pfad auf', () => {
    expect(resolveWikilink(files, 'index.md', 'index')).toBe('index.md')
  })

  it('löst datei-relativen Pfad (lessons/foo) auf', () => {
    expect(resolveWikilink(files, 'lessons/bar.md', '../concepts/baz')).toBe('concepts/baz.md')
  })

  it('löst Pfad mit .md-Endung auf', () => {
    expect(resolveWikilink(files, 'index.md', 'lessons/foo.md')).toBe('lessons/foo.md')
  })

  it('gibt null für nicht existierende Ziele zurück', () => {
    expect(resolveWikilink(files, 'index.md', 'does-not-exist')).toBeNull()
  })

  it('löst case-insensitiv auf', () => {
    expect(resolveWikilink(files, 'index.md', 'FOO')).toBe('lessons/foo.md')
  })

  it('löst relativ zum aktuellen Ordner auf', () => {
    // Von lessons/bar.md → lessons/foo (ohne Ordner-Angabe → im gleichen Ordner suchen)
    expect(resolveWikilink(files, 'lessons/bar.md', 'foo')).toBe('lessons/foo.md')
  })
})

describe('preprocessWikilinks', () => {
  it('ersetzt einfachen Wikilink', () => {
    const result = preprocessWikilinks('[[index]]')
    expect(result).toBe('[index](wikilink:index)')
  })

  it('ersetzt Wikilink mit Alias', () => {
    const result = preprocessWikilinks('[[ziel|Anzeige]]')
    expect(result).toBe('[Anzeige](wikilink:ziel)')
  })

  it('ersetzt mehrere Wikilinks in einem Text', () => {
    const result = preprocessWikilinks('Siehe [[foo]] und [[bar|Bar]].')
    expect(result).toBe('Siehe [foo](wikilink:foo) und [Bar](wikilink:bar).')
  })

  it('encoded Sonderzeichen im Ziel', () => {
    const result = preprocessWikilinks('[[Lessons/My File]]')
    expect(result).toBe('[Lessons/My File](wikilink:Lessons%2FMy%20File)')
  })

  it('lässt Text ohne Wikilinks unverändert', () => {
    const text = 'Kein Wikilink hier.'
    expect(preprocessWikilinks(text)).toBe(text)
  })
})
