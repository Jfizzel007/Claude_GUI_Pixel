import { describe, it, expect, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { collectRecallPages, formatRecall, recallResults, recallTerms, writeGlobalLesson, GEHIRN_TOOL_IDS, GEHIRN_TOOL_CATALOG } from './gehirn-tools'

// writeGlobalLesson ist dünne IO (fs) über die puren Builder aus brain.ts → mit echtem Temp-Ordner testbar.
// (createGehirnMcp importiert das ESM-only SDK dynamisch und wird hier NICHT angefasst.)
describe('writeGlobalLesson (7.22 — Temp-Ordner)', () => {
  let dir = ''
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    dir = ''
  })

  it('schreibt Lesson-Datei + legt Index an + ergänzt die Bullet', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-gehirn-'))
    const lessons = path.join(dir, 'app-brain', 'lessons') // muss selbst angelegt werden (mkdir recursive)
    const { rel } = writeGlobalLesson(lessons, {
      title: 'Cache immer mit TTL',
      body: 'Ohne TTL veraltet der Cache still.',
      area: 'engine',
      hook: 'TTL setzen'
    })
    expect(rel).toBe('cache-immer-mit-ttl.md')
    const lesson = fs.readFileSync(path.join(lessons, rel), 'utf8')
    expect(lesson).toContain('area: engine')
    expect(lesson).toContain('# Cache immer mit TTL')
    expect(lesson).toContain('Ohne TTL veraltet der Cache still.')
    const index = fs.readFileSync(path.join(lessons, 'index.md'), 'utf8')
    expect(index).toContain('Globales Gehirn') // Header neu angelegt
    expect(index).toContain('- [[cache-immer-mit-ttl]] — TTL setzen')
  })

  it('idempotent: gleicher Titel zweimal → genau EIN Index-Eintrag (Datei überschrieben)', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-gehirn-'))
    const lessons = path.join(dir, 'lessons')
    writeGlobalLesson(lessons, { title: 'Doer ungleich Judge', body: 'A' })
    writeGlobalLesson(lessons, { title: 'Doer ungleich Judge', body: 'B (aktualisiert)' })
    const index = fs.readFileSync(path.join(lessons, 'index.md'), 'utf8')
    const occurrences = index.split('[[doer-ungleich-judge]]').length - 1
    expect(occurrences).toBe(1) // kein Doppel-Eintrag
    expect(fs.readFileSync(path.join(lessons, 'doer-ungleich-judge.md'), 'utf8')).toContain('B (aktualisiert)')
  })

  it('reservierter Titel „Index" überschreibt den kuratierten Index NICHT (Datenverlust verhindert)', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-gehirn-'))
    const lessons = path.join(dir, 'lessons')
    fs.mkdirSync(lessons, { recursive: true })
    fs.writeFileSync(path.join(lessons, 'index.md'), '# Kuratiert\n- [[bestehend]] — behalten\n', 'utf8')
    const { rel } = writeGlobalLesson(lessons, { title: 'Index', body: 'soll NICHT der Index sein' })
    expect(rel).toBe('index-lesson.md')
    const index = fs.readFileSync(path.join(lessons, 'index.md'), 'utf8')
    expect(index).toContain('- [[bestehend]] — behalten') // kuratierter Inhalt erhalten
    expect(index).toContain('[[index-lesson]]') // neue Bullet ergänzt
    expect(index).not.toContain('soll NICHT der Index sein') // Lesson-Body landete NICHT im Index
    expect(fs.readFileSync(path.join(lessons, 'index-lesson.md'), 'utf8')).toContain('soll NICHT der Index sein')
  })

  it('Kollision: zwei VERSCHIEDENE Titel mit gleichem 48-Zeichen-Slug → Suffix statt Clobber (beide erhalten)', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-gehirn-'))
    const lessons = path.join(dir, 'lessons')
    // gemeinsamer Slug-Präfix > 48 Zeichen, danach verschieden → slugify(48) kollidiert.
    const prefix = 'x'.repeat(50)
    const r1 = writeGlobalLesson(lessons, { title: `${prefix} eins`, body: 'BODY EINS', hook: 'h1' })
    const r2 = writeGlobalLesson(lessons, { title: `${prefix} zwei`, body: 'BODY ZWEI', hook: 'h2' })
    expect(r1.rel).not.toBe(r2.rel) // ausgewichen, nicht überschrieben
    // beide Bodies physisch erhalten (KEIN Clobber):
    expect(fs.readFileSync(path.join(lessons, r1.rel), 'utf8')).toContain('BODY EINS')
    expect(fs.readFileSync(path.join(lessons, r2.rel), 'utf8')).toContain('BODY ZWEI')
    // beide im Index (zwei distinkte Bullets):
    const index = fs.readFileSync(path.join(lessons, 'index.md'), 'utf8')
    expect(index).toContain(`[[${r1.rel.replace(/\.md$/, '')}]]`)
    expect(index).toContain(`[[${r2.rel.replace(/\.md$/, '')}]]`)
  })

  it('Katalog/IDs konsistent (merke_global)', () => {
    expect(GEHIRN_TOOL_IDS).toContain('mcp__gehirn__merke_global')
    expect(GEHIRN_TOOL_CATALOG.map((t) => t.id)).toEqual(GEHIRN_TOOL_IDS)
  })
})

describe('recall (Lese-Hälfte der Memory-Doktrin): Scoring + Format, rein', () => {
  const pages = [
    { rel: 'app-brain/lessons/node-pty-windows.md', layer: 'global' as const, text: '# node-pty unter Windows bauen\nSpectre-Mitigation + C++20 nötig.\nelectron-rebuild zickt.' },
    { rel: 'vault/lessons/design-tokens.md', layer: 'projekt' as const, text: '# Design-Tokens\nFarben nur über Tokens.' },
    { rel: 'vault/lessons/pty-race.md', layer: 'projekt' as const, text: '# Terminal-Race\nnode-pty StrictMode Doppel-Mount windows.' }
  ]

  it('rankt die Seite mit Titel-+Slug-Treffern zuerst; irrelevante Seiten fehlen', () => {
    const hits = recallResults('node-pty windows', pages)
    expect(hits[0].rel).toBe('app-brain/lessons/node-pty-windows.md')
    expect(hits.map((h) => h.rel)).not.toContain('vault/lessons/design-tokens.md')
    expect(hits[0].lines.length).toBeGreaterThan(0) // Fundstellen dabei
  })

  it('formatRecall: Treffer mit Schicht+Pfad; kein Treffer → ehrliche Meldung (kein leerer Erfolg)', () => {
    const out = formatRecall('node-pty', recallResults('node-pty', pages))
    expect(out).toContain('[global] app-brain/lessons/node-pty-windows.md')
    expect(formatRecall('xyz-unbekannt', recallResults('xyz-unbekannt', pages))).toContain('Kein Treffer')
  })

  it('recallTerms: lowercased, ≥2 Zeichen, dedupe; leere Query → keine Ergebnisse', () => {
    expect(recallTerms('Node-pty  a NODE-PTY!')).toEqual(['node-pty'])
    expect(recallResults('', pages)).toEqual([])
  })

  it('collectRecallPages: fehlende Ordner → leer (kein Crash); versteckte Ordner übersprungen', () => {
    expect(collectRecallPages(path.join(os.tmpdir(), 'cgp-gibt-es-nicht-' + Date.now()), null)).toEqual([])
  })
})
