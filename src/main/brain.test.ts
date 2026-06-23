import { describe, it, expect } from 'vitest'
import { join } from 'path'
import {
  appendGlobalIndexLine,
  buildFailNote,
  buildGlobalLesson,
  buildLessonDoc,
  buildWritebackStub,
  capIndexToBudget,
  composeBrainContext,
  globalLessonRelPath,
  resolveNonClobberRel,
  computeBrainHealth,
  INDEX_MAX_CHARS,
  parseBrainIndexEntries,
  parseLessonCandidates,
  queryTerms,
  resolveProjectBrain,
  slugify,
  writebackStubPath
} from './brain'

// composeBrainContext ist rein (keine IO) -> ohne Electron/FS testbar.
// Schwerpunkt 7.7: der Projekt-Index landet WIRKLICH im Kontext (Mechanismus statt Hoffnung),
// plus Robustheit (leere Teile, Bloat-Kappung).

describe('composeBrainContext (7.7/7.19/7.20 Index-First, geschichtet)', () => {
  it('hängt eine Schicht als „Index zuerst"-Block an den Selbst-Kern', () => {
    const out = composeBrainContext('SELBST-KERN', [
      { title: 'Projekt-Gehirn', index: '- [[lessons/foo]] — Bar', root: 'C:/repo/vault' }
    ])
    expect(out).toContain('SELBST-KERN')
    expect(out).toContain('[[lessons/foo]]')
    expect(out).toContain('Projekt-Gehirn — Index zuerst')
    expect(out).toContain('C:/repo/vault') // Wurzel-Hinweis fürs gezielte Read
  })

  it('7.20: globale UND Projekt-Schicht erscheinen beide, in Reihenfolge', () => {
    const out = composeBrainContext('K', [
      { title: 'Globales Gehirn (projektübergreifend)', index: '- [[doer-not-judge]] — x', root: '/g' },
      { title: 'Projekt-Gehirn', index: '- [[lessons/bar]] — y', root: '/p' }
    ])
    expect(out).toContain('Globales Gehirn (projektübergreifend) — Index zuerst')
    expect(out).toContain('doer-not-judge')
    expect(out).toContain('Projekt-Gehirn — Index zuerst')
    expect(out).toContain('lessons/bar')
    expect(out.indexOf('Globales Gehirn')).toBeLessThan(out.indexOf('Projekt-Gehirn')) // Reihenfolge
  })

  it('leere Schichten werden weggelassen (kein leerer Block)', () => {
    const out = composeBrainContext('SELBST-KERN', [{ title: 'Projekt-Gehirn', index: '   ' }])
    expect(out).toBe('SELBST-KERN')
    expect(out).not.toContain('Index zuerst')
  })

  it('ohne Kern = nur die Schicht (kein loser Trenner davor)', () => {
    const out = composeBrainContext('', [{ title: 'Projekt-Gehirn', index: '- [[a]] — x', root: '/v' }])
    expect(out).toContain('[[a]]')
    expect(out.startsWith('## Projekt-Gehirn')).toBe(true)
  })

  it('keine Schichten + leerer Kern = leerer String', () => {
    expect(composeBrainContext('', [])).toBe('')
  })

  it('kappt einen wuchernden Index (Bloat-Schutz)', () => {
    const huge = '- [[x]] — ' + 'y'.repeat(INDEX_MAX_CHARS + 2000)
    const out = composeBrainContext('K', [{ title: 'Projekt-Gehirn', index: huge }])
    expect(out).toContain('gekürzt')
    expect(out.length).toBeLessThan(huge.length)
  })

  it('query wird an die Kappung durchgereicht (relevante Zeile überlebt trotz letzter Position)', () => {
    const header = '## Lessons Learned'
    // Genug Füllmaterial, um das echte INDEX_MAX_CHARS-Limit zu überschreiten (composeBrainContext kappt intern).
    const filler = Array.from(
      { length: 500 },
      (_, i) => `- [[filler-${i}]] — irrelevantes fuellmaterial nummer ${i}`
    )
    const relevant = '- [[ziel]] — gehirn relevanz ranking treffer'
    const huge = [header, ...filler, relevant].join('\n') // relevante Zeile steht GANZ HINTEN
    expect(huge.length).toBeGreaterThan(INDEX_MAX_CHARS) // sonst greift die Kappung gar nicht (auch bei 16k)
    const out = composeBrainContext('K', [{ title: 'P', index: huge }], 'gehirn relevanz ranking')
    expect(out).toContain('ziel') // Relevanz holt die letzte Zeile rein …
    expect(out).toContain('## Lessons Learned') // … Header bleibt immer erhalten
    expect(out).toContain('gekürzt')
    expect(out.length).toBeLessThan(huge.length)
  })
  it("audience='autonomous' (Decider): KEINE Read-Einladung/Wegweiser, aber die Karte bleibt", () => {
    const layer = { title: 'Projekt-Gehirn', index: '- [[ziel]] — wichtige lesson', root: '/v', planPath: '/proj/PLAN.md' }
    const auto = composeBrainContext('SELBST-KERN', [layer], 'ziel', 'autonomous')
    // Karte (Slugs) + Kern bleiben — der Decider sieht WAS existiert.
    expect(auto).toContain('[[ziel]]')
    expect(auto).toContain('SELBST-KERN')
    // … aber KEINE „öffne per Read"-Einladung, kein root-Wegweiser, kein PLAN-Read-Pointer.
    expect(auto).not.toContain('per Read öffnen')
    expect(auto).not.toContain('Seiten öffnen (Read)')
    expect(auto).not.toContain('Wurzel: `/v`')
    expect(auto).not.toContain('Projekt-PLAN:')
    expect(auto).toContain('hier NICHT auflösen')
    // Default 'chat' lädt die Einladung weiterhin (Regress-Schutz für den Chat-Pfad).
    const chat = composeBrainContext('SELBST-KERN', [layer], 'ziel')
    expect(chat).toContain('per Read öffnen')
    expect(chat).toContain('Seiten öffnen (Read)')
  })
  it('7.19: PLAN-Pointer erscheint nur, wenn planPath gesetzt ist', () => {
    const withPlan = composeBrainContext('K', [
      { title: 'Projekt-Gehirn', index: '- [[a]] — x', root: '/v', planPath: '/proj/PLAN.md' }
    ])
    expect(withPlan).toContain('Projekt-PLAN: `/proj/PLAN.md`')
    const without = composeBrainContext('K', [{ title: 'Projekt-Gehirn', index: '- [[a]] — x', root: '/v' }])
    expect(without).not.toContain('Projekt-PLAN')
  })
})

describe('capIndexToBudget (relevanz-/recency-/header-bewusste Kappung)', () => {
  const header = '## Lessons Learned'
  const filler = Array.from(
    { length: 50 },
    (_, i) => `- [[filler-${i}]] — irrelevantes fuellmaterial nummer ${i}`
  )
  const relevant = '- [[ziel]] — gehirn relevanz ranking treffer'
  const huge = [header, ...filler, relevant].join('\n')
  const budget = header.length + relevant.length + 80

  it('unter dem Limit → unverändert (kein Marker)', () => {
    expect(capIndexToBudget('- [[a]] — x', 12000)).toBe('- [[a]] — x')
    expect(capIndexToBudget('- [[a]] — x', 12000)).not.toContain('gekürzt')
  })

  it('mit Query: relevante (hier: letzte) Zeile überlebt, Header bleibt, Budget eingehalten', () => {
    const out = capIndexToBudget(huge, budget, 'gehirn relevanz ranking')
    expect(out).toContain('ziel')
    expect(out).toContain('## Lessons Learned')
    expect(out).toContain('gekürzt')
    expect(out.length).toBeLessThanOrEqual(budget)
  })

  it('ohne Query (Recency): frühere Zeile gewinnt, die letzte relevante NICHT', () => {
    const out = capIndexToBudget(huge, budget)
    expect(out).toContain('## Lessons Learned')
    expect(out).toContain('filler-0') // früheste überlebt (Projekt-Index pflegt Neues oben)
    expect(out).not.toContain('ziel') // ohne Query wird die letzte Zeile nicht bevorzugt
  })

  it('Notfall: eine einzelne Monster-Zeile > Budget fällt nicht komplett weg', () => {
    const monster = '- [[x]] — ' + 'y'.repeat(500)
    const out = capIndexToBudget(monster, 120)
    expect(out).toContain('gekürzt')
    expect(out.length).toBeLessThanOrEqual(120)
  })

  it('Budget-Garantie auch bei struktur-lastigem Index (viele Nicht-Bullet-Zeilen)', () => {
    // Reiner Prosa-/Header-Index (keine Bullets) weit über Budget — darf maxChars NICHT überschreiten.
    const prosa = Array.from({ length: 200 }, (_, i) => `## Abschnitt ${i} mit etwas Fülltext dabei`).join('\n')
    expect(prosa.length).toBeGreaterThan(2000)
    const out = capIndexToBudget(prosa, 2000)
    expect(out.length).toBeLessThanOrEqual(2000)
  })

  it('queryTerms: ≥3 Zeichen, klein, dedupe, leer bei fehlender Query', () => {
    expect(queryTerms(undefined)).toEqual([])
    expect(queryTerms('Wie verbessert sich das Gehirn?')).toContain('gehirn')
    expect(queryTerms('aa bbb bbb cccc')).not.toContain('aa') // < 3 Zeichen raus
    expect(queryTerms('aa bbb bbb cccc').filter((x) => x === 'bbb')).toHaveLength(1) // dedupe
  })
})

describe('merke_global Builder (7.22)', () => {
  it('globalLessonRelPath: Slug aus Titel, kein Pfad-Ausbruch', () => {
    expect(globalLessonRelPath('Größe & Pfade!')).toBe('groesse-pfade.md')
    expect(globalLessonRelPath('../../etc/passwd')).toBe('etc-passwd.md') // slugify entfernt . und /
  })
  it('globalLessonRelPath: reservierter Titel „index" → index-lesson (überschreibt NIE den Index)', () => {
    expect(globalLessonRelPath('index')).toBe('index-lesson.md')
    expect(globalLessonRelPath('Index')).toBe('index-lesson.md')
    expect(globalLessonRelPath('  INDEX  ')).toBe('index-lesson.md')
  })
  it('buildGlobalLesson: Frontmatter area + H1 + Body + Verknüpfung; area-Default general', () => {
    const out = buildGlobalLesson({ title: 'Cache invalidieren', body: 'Immer TTL setzen.', area: 'engine' })
    expect(out).toContain('area: engine')
    expect(out).toContain('tags: [global, merke_global]')
    expect(out).toContain('# Cache invalidieren')
    expect(out).toContain('Immer TTL setzen.')
    expect(out).toContain('Verknüpft: [[index]]')
    expect(buildGlobalLesson({ title: 'X', body: 'Y' })).toContain('area: general')
  })
  it('appendGlobalIndexLine: hängt Bullet an; idempotent (kein Doppel-Eintrag bei gleichem Slug)', () => {
    const base = '# Globales Gehirn\n\n- [[doer-not-judge]] — alt\n'
    const once = appendGlobalIndexLine(base, 'cache-ttl', 'TTL setzen')
    expect(once).toContain('- [[cache-ttl]] — TTL setzen')
    // erneut mit gleichem Slug → unverändert
    expect(appendGlobalIndexLine(once, 'cache-ttl', 'anderer Hook')).toBe(once)
  })
  it('appendGlobalIndexLine: leerer Index → nur die Bullet (kein führender Leerzeilen-Müll)', () => {
    expect(appendGlobalIndexLine('', 'a', 'h')).toBe('- [[a]] — h\n')
  })

  it('computeBrainHealth: lügende Bullets, verwaiste Lessons, Trunkierung (Projekt-Prefix lessons/)', () => {
    const index = [
      '## Lessons Learned',
      '- [[lessons/da]] — existiert',
      '- [[lessons/fehlt]] — Datei fehlt → lügt',
      '- [[decisions/x]] — andere Sektion, ignoriert'
    ].join('\n')
    const h = computeBrainHealth(index, ['da', 'verwaist'], 100000, 'lessons/')
    expect(h.referenced).toBe(2) // da + fehlt (decisions/ ignoriert)
    expect(h.lessonFiles).toBe(2) // da + verwaist
    expect(h.lyingBullets).toEqual(['fehlt']) // Verweis ohne Datei
    expect(h.orphanLessons).toEqual(['verwaist']) // Datei ohne Verweis
    expect(h.truncatedChars).toBe(0) // unter Cap
  })

  it('computeBrainHealth: globaler Index (bare slugs, Prefix \'\') + Trunkierung über Cap', () => {
    const big = '# Global\n' + Array.from({ length: 50 }, (_, i) => `- [[g${i}]] — h`).join('\n')
    const h = computeBrainHealth(big, ['g0', 'g1'], 200, '')
    expect(h.referenced).toBe(50)
    expect(h.lessonFiles).toBe(2)
    expect(h.lyingBullets.length).toBe(48) // g2..g49 ohne Datei
    expect(h.truncatedChars).toBeGreaterThan(0) // über Cap
  })

  it('resolveNonClobberRel: freier Slug / gleicher Titel = Update / fremder Titel = Suffix', () => {
    const titles: Record<string, string> = { 'x.md': 'Alpha', 'x-2.md': 'Beta' }
    const exists = (r: string): boolean => r in titles
    const readTitle = (r: string): string | undefined => titles[r]
    // frei → Basis
    expect(resolveNonClobberRel('neu.md', 'Irgendwas', exists, readTitle)).toBe('neu.md')
    // existiert mit GLEICHEM Titel → derselbe Pfad (gewollte Aktualisierung)
    expect(resolveNonClobberRel('x.md', 'Alpha', exists, readTitle)).toBe('x.md')
    // existiert mit ANDEREM Titel → ausweichen; -2 ist auch belegt (Beta) → -3
    expect(resolveNonClobberRel('x.md', 'Gamma', exists, readTitle)).toBe('x-3.md')
    // anderer Titel, aber -2 trägt genau diesen Titel → -2 (Update dort)
    expect(resolveNonClobberRel('x.md', 'Beta', exists, readTitle)).toBe('x-2.md')
  })
})

describe('buildLessonDoc (7.22c)', () => {
  it('Frontmatter area + tags + H1 + Body + Verknüpfung; tags-Default lesson', () => {
    const out = buildLessonDoc({ title: 'X', body: 'Y', area: 'ui', tags: ['auto-lesson'] })
    expect(out).toContain('area: ui')
    expect(out).toContain('tags: [auto-lesson]')
    expect(out).toContain('# X')
    expect(out).toContain('Y')
    expect(buildLessonDoc({ title: 'X', body: 'Y' })).toContain('tags: [lesson]')
  })
  it('buildGlobalLesson bleibt unverändert (tags global, merke_global) — kein 7.22-Regress', () => {
    expect(buildGlobalLesson({ title: 'X', body: 'Y' })).toContain('tags: [global, merke_global]')
  })
})

describe('parseLessonCandidates (7.22c)', () => {
  it('sauberes JSON-Array → Kandidaten (area/scope-Default)', () => {
    const out = parseLessonCandidates('[{"title":"A","body":"B","area":"engine","scope":"global"},{"title":"C","body":"D"}]')
    expect(out).toEqual([
      { title: 'A', body: 'B', area: 'engine', scope: 'global' },
      { title: 'C', body: 'D', area: 'general', scope: 'project' }
    ])
  })
  it('in Prosa/Code-Fence eingebettet → trotzdem geparst', () => {
    const out = parseLessonCandidates('Hier:\n```json\n[{"title":"A","body":"B"}]\n```\nfertig.')
    expect(out).toEqual([{ title: 'A', body: 'B', area: 'general', scope: 'project' }])
  })
  it('leeres Array / kaputtes JSON / keine Klammern → []', () => {
    expect(parseLessonCandidates('[]')).toEqual([])
    expect(parseLessonCandidates('[{kaputt')).toEqual([])
    expect(parseLessonCandidates('nichts hier')).toEqual([])
  })
  it('Einträge ohne title/body werden verworfen; kappt auf max=2', () => {
    const out = parseLessonCandidates(
      '[{"title":"A","body":"B"},{"title":"","body":"x"},{"title":"C","body":"D"},{"title":"E","body":"F"}]'
    )
    expect(out.map((c) => c.title)).toEqual(['A', 'C'])
  })
})

describe('buildFailNote (7.22b — Fehler-Stub-Notiz)', () => {
  it('Reason + gescheiterte Schritte zusammenführen', () => {
    expect(buildFailNote('Schritt 2: Gate rot.', ['Tu A', 'Tu B'])).toBe(
      'Schritt 2: Gate rot. — Gescheiterte Schritte: Tu A; Tu B'
    )
  })
  it('nur Reason (keine Schritt-Liste)', () => {
    expect(buildFailNote('Abgebrochen.', [])).toBe('Abgebrochen.')
  })
  it('nichts → Fallback', () => {
    expect(buildFailNote(undefined, [])).toBe('Kein Schritt verifiziert.')
    expect(buildFailNote('   ', [])).toBe('Kein Schritt verifiziert.')
  })
})

describe('resolveProjectBrain (7.19 — cwd-eigenes Gehirn zuerst)', () => {
  const home = join('C:', 'Users', 'me')
  const proj = join('D:', 'code', 'projektX')

  it('cwd mit vault/index.md + PLAN.md → dessen Vault + PLAN-Pointer, kein Fallback', () => {
    const present = new Set([join(proj, 'vault', 'index.md'), join(proj, 'PLAN.md')])
    const r = resolveProjectBrain(proj, home, (p) => present.has(p))
    expect(r).toEqual({ vaultDir: join(proj, 'vault'), planPath: join(proj, 'PLAN.md'), useGuiFallback: false })
  })

  it('cwd mit Vault aber ohne PLAN.md → Vault, planPath leer', () => {
    const present = new Set([join(proj, 'vault', 'index.md')])
    const r = resolveProjectBrain(proj, home, (p) => present.has(p))
    expect(r).toEqual({ vaultDir: join(proj, 'vault'), planPath: '', useGuiFallback: false })
  })

  it('kein Ordner gewählt (cwd === home), kein Vault → GUI-Heimat-Fallback', () => {
    const r = resolveProjectBrain(home, home, () => false)
    expect(r).toEqual({ vaultDir: '', planPath: '', useGuiFallback: true })
  })

  it('gewählter Fremd-Ordner OHNE Vault → kein Projekt-Index (Probe: nur Selbst-Kern)', () => {
    const r = resolveProjectBrain(proj, home, () => false)
    expect(r).toEqual({ vaultDir: '', planPath: '', useGuiFallback: false })
  })
})

// 7.8 (Auto-Write-back): pure Builder — Self-Steering-/Trainings-Läufe hinterlassen einen
// kuratierbaren Stub. Schwerpunkt: korrekte Fakten, leere Felder weglassen, robuster Slug/Pfad.
describe('buildWritebackStub / slugify / writebackStubPath (7.8 Auto-Write-back)', () => {
  it('Self-Steering-Stub: Frontmatter, Auto-Hinweis, Ausgang + Reviewer, Datum (kein Score)', () => {
    const out = buildWritebackStub({
      kind: 'selfsteer',
      title: 'Füge Tooltip zum Senden-Button hinzu',
      when: '2026-06-15T14:30:00.000Z',
      outcome: 'applied',
      verdict: 'pass'
    })
    expect(out).toContain('area: general')
    expect(out).toContain('tags: [auto-writeback, selfsteer]')
    expect(out).toContain('Auto-generiert')
    expect(out).toContain('Self-Steering-Lauf: Füge Tooltip zum Senden-Button hinzu')
    expect(out).toContain('**Ausgang:** applied')
    expect(out).toContain('**Reviewer:** pass')
    expect(out).toContain('**Datum:** 2026-06-15')
    expect(out).not.toContain('**Score:**')
  })

  it('Training-Stub: area=training, Score + Befund', () => {
    const out = buildWritebackStub({
      kind: 'training',
      title: 'aseprite-meister (Pixel-Art / PixelLab)',
      when: '2026-06-15T00:00:00.000Z',
      score: 82,
      note: 'Silhouette gut, Palette leicht daneben'
    })
    expect(out).toContain('area: training')
    expect(out).toContain('Trainings-Lauf: aseprite-meister')
    expect(out).toContain('**Score:** 82')
    expect(out).toContain('**Befund:** Silhouette gut, Palette leicht daneben')
    expect(out).not.toContain('**Ausgang:**')
  })

  it('lässt leere Felder weg (kein Reviewer/Befund ohne Wert)', () => {
    const out = buildWritebackStub({
      kind: 'selfsteer',
      title: 'X',
      when: '2026-06-15',
      outcome: 'discarded'
    })
    expect(out).toContain('**Ausgang:** discarded')
    expect(out).not.toContain('**Reviewer:**')
    expect(out).not.toContain('**Befund:**')
  })

  it('slugify übersetzt Umlaute, säubert Junk, hat Fallback + Längenkappung', () => {
    expect(slugify('Füge Größe hinzu!')).toBe('fuege-groesse-hinzu')
    expect(slugify('   ***   ')).toBe('eintrag')
    expect(slugify('a'.repeat(80)).length).toBeLessThanOrEqual(48)
  })

  it('writebackStubPath: daily/<datum>-<kind>-<slug>-<stamp>.md', () => {
    expect(writebackStubPath('training', 'Mein Lauf', '2026-06-15T10:00:00Z', 'abc123')).toBe(
      'daily/2026-06-15-training-mein-lauf-abc123.md'
    )
  })
})

describe('parseBrainIndexEntries (7.26b)', () => {
  it('liest slug + hook aus `- [[slug]] — hook`', () => {
    const md = [
      '# Index',
      '- [[lessons/node-pty-build]] — area: infra · node-pty-Build gebissen',
      '- [[decisions/gehirn-architektur]] — zweischichtig',
      'Prosa ohne Link wird ignoriert.'
    ].join('\n')
    const out = parseBrainIndexEntries(md)
    expect(out).toEqual([
      { slug: 'lessons/node-pty-build', hook: 'area: infra · node-pty-Build gebissen' },
      { slug: 'decisions/gehirn-architektur', hook: 'zweischichtig' }
    ])
  })
  it('Zeile ohne Hook → leerer hook; `*`-Aufzählung auch erkannt', () => {
    expect(parseBrainIndexEntries('* [[sources/llm-wiki]]')).toEqual([{ slug: 'sources/llm-wiki', hook: '' }])
  })
  it('dedupliziert Slugs (erster gewinnt)', () => {
    const md = '- [[a]] — eins\n- [[a]] — zwei'
    expect(parseBrainIndexEntries(md)).toEqual([{ slug: 'a', hook: 'eins' }])
  })
  it('leerer/linkfreier Text → []', () => {
    expect(parseBrainIndexEntries('')).toEqual([])
    expect(parseBrainIndexEntries('nur prosa\n## überschrift')).toEqual([])
  })
})
