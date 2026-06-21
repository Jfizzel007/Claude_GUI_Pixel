import { describe, expect, it } from 'vitest'
import { annotateDiff, toolInputDiff } from './diffmodel'

describe('toolInputDiff', () => {
  it('Edit: gemeinsamer Rahmen als Kontext, Mitte als -/+', () => {
    const d = toolInputDiff('Edit', {
      file_path: '/x.ts',
      old_string: 'a\nbob\nc',
      new_string: 'a\nbib\nc'
    })
    expect(d).toBe(' a\n-bob\n+bib\n c')
  })

  it('Edit: reine Hinzufügung mitten im Block (gleicher Anfang/Ende)', () => {
    const d = toolInputDiff('Edit', { old_string: 'x\ny', new_string: 'x\nNEU\ny' })
    expect(d).toBe(' x\n+NEU\n y')
  })

  it('Write: jede Zeile ist eine Hinzufügung', () => {
    expect(toolInputDiff('Write', { content: 'foo\nbar' })).toBe('+foo\n+bar')
  })

  it('Edit ohne old/new_string → null (Fallback auf rohe Eingabe)', () => {
    expect(toolInputDiff('Edit', { file_path: '/x.ts' })).toBeNull()
  })

  it('Nicht-änderndes Tool → null', () => {
    expect(toolInputDiff('Read', { file_path: '/x.ts' })).toBeNull()
    expect(toolInputDiff('Bash', { command: 'ls' })).toBeNull()
  })
})

describe('annotateDiff', () => {
  it('vergibt Zeilennummern ab dem @@-Hunk (alt links, neu rechts)', () => {
    const diff = ['@@ -10,3 +10,3 @@', ' ctx', '-weg', '+neu', ' ende'].join('\n')
    const rows = annotateDiff(diff)
    expect(rows.map((r) => [r.cls, r.oldNo, r.newNo])).toEqual([
      ['diff__hunk', '', ''],
      ['diff__ctx', '10', '10'],
      ['diff__del', '11', ''],
      ['diff__add', '', '11'],
      ['diff__ctx', '12', '12']
    ])
  })

  it('ohne Hunk-Header (synthetischer Edit-Diff) → keine Zeilennummern, aber korrekte Klassen', () => {
    const rows = annotateDiff(' a\n-bob\n+bib\n c')
    expect(rows.map((r) => [r.cls, r.oldNo, r.newNo])).toEqual([
      ['diff__ctx', '', ''],
      ['diff__del', '', ''],
      ['diff__add', '', ''],
      ['diff__ctx', '', '']
    ])
  })

  it('„\\ No newline at end of file"-Marker zählt nicht mit (kein Nummern-Versatz danach)', () => {
    const diff = ['@@ -1,2 +1,2 @@', '-alt', '\\ No newline at end of file', '+neu', ' rest'].join('\n')
    const rows = annotateDiff(diff)
    expect(rows.map((r) => [r.cls, r.oldNo, r.newNo])).toEqual([
      ['diff__hunk', '', ''],
      ['diff__del', '1', ''],
      ['diff__ctx', '', ''], // Marker: keine Nummer, kein Hochzählen
      ['diff__add', '', '1'], // +neu bleibt bei neu=1 (nicht auf 2 verschoben)
      ['diff__ctx', '2', '2']
    ])
  })

  it('Datei-Header bekommen die file-Klasse und keine Nummer', () => {
    const rows = annotateDiff('diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n+z')
    expect(rows[0].cls).toBe('diff__file')
    expect(rows[1].cls).toBe('diff__file')
    expect(rows[2].cls).toBe('diff__file')
    expect(rows[3].cls).toBe('diff__hunk')
    expect(rows[4]).toMatchObject({ cls: 'diff__add', newNo: '1' })
  })
})
