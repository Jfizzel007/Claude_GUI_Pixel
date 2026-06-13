import { describe, it, expect } from 'vitest'
import { parseTodos, serializeTodos } from './notes'

describe('parseTodos', () => {
  it('gibt leere Liste für leeren String zurück', () => {
    expect(parseTodos('')).toEqual([])
  })

  it('erkennt offene Einträge (- [ ])', () => {
    const md = '- [ ] Aufgabe A\n- [ ] Aufgabe B\n'
    expect(parseTodos(md)).toEqual([
      { text: 'Aufgabe A', done: false },
      { text: 'Aufgabe B', done: false }
    ])
  })

  it('erkennt erledigte Einträge (- [x])', () => {
    const md = '- [x] Fertig\n'
    expect(parseTodos(md)).toEqual([{ text: 'Fertig', done: true }])
  })

  it('erkennt großes X (- [X])', () => {
    const md = '- [X] Auch fertig\n'
    expect(parseTodos(md)).toEqual([{ text: 'Auch fertig', done: true }])
  })

  it('ignoriert Header, Leerzeilen und Freitext', () => {
    const md = '# TODOs\n\nEin freier Text\n- [ ] Nur diese Zeile\n'
    expect(parseTodos(md)).toEqual([{ text: 'Nur diese Zeile', done: false }])
  })

  it('trimmt Leerzeichen am Zeilenanfang', () => {
    const md = '  - [ ] Eingerückt\n'
    expect(parseTodos(md)).toEqual([{ text: 'Eingerückt', done: false }])
  })
})

describe('serializeTodos', () => {
  it('erzeugt Datei mit Kopfzeile und Leerzeile', () => {
    const result = serializeTodos([])
    expect(result).toBe('# TODOs\n\n')
  })

  it('schreibt offene Einträge korrekt', () => {
    const result = serializeTodos([{ text: 'Task', done: false }])
    expect(result).toBe('# TODOs\n\n- [ ] Task\n')
  })

  it('schreibt erledigte Einträge korrekt', () => {
    const result = serializeTodos([{ text: 'Task', done: true }])
    expect(result).toBe('# TODOs\n\n- [x] Task\n')
  })

  it('gemischte Items in richtiger Reihenfolge', () => {
    const items = [
      { text: 'Eins', done: false },
      { text: 'Zwei', done: true },
      { text: 'Drei', done: false }
    ]
    expect(serializeTodos(items)).toBe('# TODOs\n\n- [ ] Eins\n- [x] Zwei\n- [ ] Drei\n')
  })
})

describe('Roundtrip parseTodos(serializeTodos(x))', () => {
  it('einfache Items ohne Verlust', () => {
    const items = [
      { text: 'Normale Aufgabe', done: false },
      { text: 'Erledigte Aufgabe', done: true }
    ]
    expect(parseTodos(serializeTodos(items))).toEqual(items)
  })

  it('Items mit Sonderzeichen', () => {
    const items = [
      { text: 'Aufgabe mit & Sonderzeichen! (100%)', done: false },
      { text: 'Umlaute: äöü ÄÖÜß', done: true },
      { text: 'Emojis 🚀 und Dashes — en-dash', done: false }
    ]
    expect(parseTodos(serializeTodos(items))).toEqual(items)
  })

  it('leere Liste', () => {
    expect(parseTodos(serializeTodos([]))).toEqual([])
  })
})
