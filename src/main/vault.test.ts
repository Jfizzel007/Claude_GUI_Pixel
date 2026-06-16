import { describe, it, expect, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  resolveVaultPath,
  parseArea,
  parseTitle,
  extractWikilinkTargets,
  buildVaultGraph,
  writeVaultFile
} from './vault'
import { buildWritebackStub, writebackStubPath } from './brain'

// resolveVaultPath tests — nur Pure-Logik, kein Dateisystem nötig.
describe('resolveVaultPath', () => {
  const root = path.join(os.tmpdir(), 'test-vault')

  it('gibt absoluten Pfad für gültige .md-Datei in der Wurzel zurück', () => {
    const result = resolveVaultPath(root, 'index.md')
    expect(result).toBe(path.join(root, 'index.md'))
  })

  it('gibt absoluten Pfad für gültige .md-Datei in einem Unterordner zurück', () => {
    const result = resolveVaultPath(root, 'lessons/foo.md')
    expect(result).toBe(path.join(root, 'lessons', 'foo.md'))
  })

  it('gibt null bei ../-Ausbruch zurück', () => {
    expect(resolveVaultPath(root, '../outside.md')).toBeNull()
  })

  it('gibt null bei tief verschachteltem ../-Ausbruch zurück', () => {
    expect(resolveVaultPath(root, 'sub/../../outside.md')).toBeNull()
  })

  it('gibt null bei absolutem Pfad zurück', () => {
    expect(resolveVaultPath(root, path.join(os.tmpdir(), 'other.md'))).toBeNull()
  })

  it('gibt null für Nicht-.md-Dateien zurück', () => {
    expect(resolveVaultPath(root, 'index.txt')).toBeNull()
    expect(resolveVaultPath(root, 'secrets.json')).toBeNull()
  })

  it('gibt null für Pfad ohne Endung zurück', () => {
    expect(resolveVaultPath(root, 'index')).toBeNull()
  })
})

// ── Graph-Helfer (G3) ────────────────────────────────────────────────────────

describe('parseArea / parseTitle / extractWikilinkTargets', () => {
  it('liest area aus Frontmatter', () => {
    expect(parseArea('---\narea: engine\ntags: [x]\n---\n# T\nBody')).toBe('engine')
  })
  it('ohne Frontmatter → area undefined', () => {
    expect(parseArea('# Titel\nBody')).toBeUndefined()
  })
  it('liest ersten H1-Titel', () => {
    expect(parseTitle('---\narea: ui\n---\n# Mein Titel\n## Sub')).toBe('Mein Titel')
  })
  it('extrahiert Wikilink-Ziele (alias/anchor abgeschnitten)', () => {
    const t = extractWikilinkTargets('siehe [[index]] und [[decisions/x|Alias]] und [[y#abschnitt]]')
    expect(t).toEqual(['index', 'decisions/x', 'y'])
  })
  it('ignoriert Wikilinks in Code (Inline-Span + Fence) — Doku-Beispiele zählen nicht', () => {
    const t = extractWikilinkTargets(
      'echter [[index]] aber nutze `[[slug]]`-Verweise.\n```\n[[beispiel/x]]\n```\nund [[real/y]]'
    )
    expect(t).toEqual(['index', 'real/y'])
  })
})

describe('buildVaultGraph (Dateisystem)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  function write(rel: string, content: string): void {
    const abs = path.join(dir, ...rel.split('/'))
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
  }

  it('baut Knoten + Wikilink-Kanten, erkennt isolierte Seiten & kaputte Links', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-graph-'))
    write('index.md', '---\narea: general\n---\n# Index\n- [[decisions/a]] · [[entities/b]]')
    write('decisions/a.md', '---\narea: engine\n---\n# Decision A\nverweist auf [[entities/b]] und [[gibt-es-nicht]]')
    write('entities/b.md', '---\narea: art\n---\n# Entity B\nkein Link')
    write('lonely.md', '# Einsam\nkeine Links hier')

    const g = buildVaultGraph(dir)

    expect(g.nodes.map((n) => n.id).sort()).toEqual([
      'decisions/a.md',
      'entities/b.md',
      'index.md',
      'lonely.md'
    ])
    // Titel + area korrekt
    const a = g.nodes.find((n) => n.id === 'decisions/a.md')!
    expect(a.name).toBe('Decision A')
    expect(a.area).toBe('engine')
    // Kanten: index→a, index→b, a→b  = 3
    expect(g.edges).toHaveLength(3)
    // entities/b ist Ziel von 2 Kanten → degree 2 (Hub)
    expect(g.nodes.find((n) => n.id === 'entities/b.md')!.degree).toBe(2)
    // lonely ist isoliert; 1 kaputter Link ([[gibt-es-nicht]])
    expect(g.insights.isolated).toContain('lonely.md')
    expect(g.insights.brokenLinks).toBe(1)
    // index, a, b haben alle degree 2 → Tie-Break alphabetisch nach id
    expect(g.insights.hubs[0].id).toBe('decisions/a.md')
    expect(g.insights.hubs[0].degree).toBe(2)
  })
})

describe('writeVaultFile (G3b)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('schreibt eine .md-Datei (legt Ordner an) und liefert den Relativpfad', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-write-'))
    const res = writeVaultFile(dir, 'lessons/neu.md', '# Neu\nInhalt')
    expect(res).toEqual({ status: 'ok', path: 'lessons/neu.md' })
    expect(fs.readFileSync(path.join(dir, 'lessons', 'neu.md'), 'utf8')).toBe('# Neu\nInhalt')
  })

  it('verweigert Path-Traversal (../) und Nicht-.md', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-write-'))
    expect(writeVaultFile(dir, '../escape.md', 'x').status).toBe('error')
    expect(writeVaultFile(dir, 'notes.txt', 'x').status).toBe('error')
  })
})

// 7.8 (Auto-Write-back) — Integration über die Pure→IO-Grenze: die ECHTEN Builder (writebackStubPath +
// buildWritebackStub) müssen mit dem ECHTEN writeVaultFile zusammenspielen. Beweist insbesondere, dass
// writebackStubPath einen für resolveVaultPath GÜLTIGEN Pfad liefert (innerhalb Wurzel, endet auf .md) —
// genau der Pfad, den der writeBrainStub-Hook in ipc.ts zur Laufzeit schreibt.
describe('Auto-Write-back: Builder + writeVaultFile zusammen (7.8 Integration)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('schreibt einen Self-Steering-Stub real nach vault/daily/ — Pfad gültig, Inhalt korrekt', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-wb-'))
    const when = '2026-06-15T14:30:00.000Z'
    const rel = writebackStubPath('selfsteer', 'Füge Größe zum Senden-Button hinzu', when, 'abc123')
    const content = buildWritebackStub({
      kind: 'selfsteer',
      title: 'Füge Größe zum Senden-Button hinzu',
      when,
      outcome: 'applied',
      verdict: 'pass'
    })

    const res = writeVaultFile(dir, rel, content)
    expect(res.status).toBe('ok') // writebackStubPath ⇒ gültiger .md-Pfad (sonst hätte resolveVaultPath abgelehnt)
    expect(res.status === 'ok' && res.path).toBe('daily/2026-06-15-selfsteer-fuege-groesse-zum-senden-button-hinzu-abc123.md')

    const onDisk = fs.readFileSync(path.join(dir, 'daily', path.basename(rel)), 'utf8')
    expect(onDisk).toContain('area: general')
    expect(onDisk).toContain('**Ausgang:** applied')
    expect(onDisk).toContain('Auto-generiert')
  })
})
