import { describe, it, expect } from 'vitest'
import { parseGitGrep, isDefinitionLine, buildSymbolReport, extractImportLines } from './codemap'

describe('FP.6: parseGitGrep', () => {
  it('parst file:line:content, robust gegen ":" im Inhalt', () => {
    const out = 'src/a.ts:12:const x = { url: "http://y" }\nsrc/b.ts:3:foo()'
    expect(parseGitGrep(out)).toEqual([
      { file: 'src/a.ts', line: 12, text: 'const x = { url: "http://y" }' },
      { file: 'src/b.ts', line: 3, text: 'foo()' }
    ])
  })
  it('leere Ausgabe → []', () => {
    expect(parseGitGrep('')).toEqual([])
  })
})

describe('FP.6: isDefinitionLine', () => {
  it('erkennt Definitionen (cross-language)', () => {
    expect(isDefinitionLine('export function doStuff() {', 'doStuff')).toBe(true)
    expect(isDefinitionLine('class Foo extends Bar {', 'Foo')).toBe(true)
    expect(isDefinitionLine('const helper = (a) => a', 'helper')).toBe(true)
    expect(isDefinitionLine('def compute(self):', 'compute')).toBe(true)
    expect(isDefinitionLine('func Handle(w http.ResponseWriter) {', 'Handle')).toBe(true)
    expect(isDefinitionLine('class_name Rarity', 'Rarity')).toBe(true)
  })
  it('reine Verwendung → keine Definition', () => {
    expect(isDefinitionLine('  doStuff()', 'doStuff')).toBe(false)
    expect(isDefinitionLine('return Foo.bar', 'Foo')).toBe(false)
    expect(isDefinitionLine('const y = helper(3)', 'helper')).toBe(false)
  })
})

describe('FP.6: buildSymbolReport', () => {
  it('kein Treffer → Hinweis', () => {
    expect(buildSymbolReport('Nix', [])).toContain('Kein Treffer')
  })
  it('gruppiert Definitionen vor Verwendungen', () => {
    const r = buildSymbolReport('helper', [
      { file: 'src/u.ts', line: 5, text: 'helper(1)' },
      { file: 'src/d.ts', line: 2, text: 'const helper = () => 1' }
    ])
    expect(r).toContain('Wahrscheinliche Definition(en):')
    expect(r).toContain('src/d.ts:2')
    expect(r).toContain('Verwendung(en):')
    expect(r).toContain('src/u.ts:5')
    expect(r.indexOf('Definition')).toBeLessThan(r.indexOf('Verwendung(en):'))
  })
  it('kappt Verwendungen + meldet Rest', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ file: `f${i}.ts`, line: i, text: 'helper()' }))
    const r = buildSymbolReport('helper', many, 50)
    expect(r).toContain('…(10 weitere)')
  })
})

describe('FP.6: extractImportLines', () => {
  it('erkennt Import-Zeilen cross-language, ignoriert normalen Code', () => {
    const text = [
      "import { a } from './a'",
      'from os import path',
      "const fs = require('fs')",
      '#include <stdio.h>',
      'using System.Text;',
      'const x = 1',
      'doStuff()'
    ].join('\n')
    const got = extractImportLines(text)
    expect(got).toContain("import { a } from './a'")
    expect(got).toContain('from os import path')
    expect(got).toContain("const fs = require('fs')")
    expect(got).toContain('#include <stdio.h>')
    expect(got).toContain('using System.Text;')
    expect(got).not.toContain('const x = 1')
    expect(got).not.toContain('doStuff()')
  })
})
