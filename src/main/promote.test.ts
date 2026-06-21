import { describe, it, expect } from 'vitest'
import { promoteIndexLine, isRetrievable, parseCandidate, promoteBudget, isValidCandidatePath } from './promote'
import { capIndexToBudget } from './brain'

describe('Promotions-Loop Kern: Einfügen-und-Verdrängen + promoted⇒retrieved', () => {
  const header = '## Lessons Learned'
  const mkIndex = (n: number): string =>
    [header, '<!-- kommentar -->', ...Array.from({ length: n }, (_, i) => `- [[lessons/alt-${i}]] — älterer Eintrag ${i}`)].join(
      '\n'
    )

  it('fügt den neuen Bullet OBEN in die Sektion ein (nach Header + Kommentar)', () => {
    const out = promoteIndexLine(mkIndex(3), header, '- [[lessons/neu]] — frisch', 100000)
    const lines = out.index.split('\n')
    expect(lines[0]).toBe(header)
    expect(lines[1]).toContain('<!--')
    expect(lines[2]).toBe('- [[lessons/neu]] — frisch') // direkt nach dem Kommentar
    expect(out.evicted).toEqual([]) // genug Budget → nichts verdrängt
  })

  it('verdrängt die ÄLTESTEN (Sektions-Ende) bei Budget-Überlauf, neuer Bullet bleibt', () => {
    const big = mkIndex(50) // weit über Budget
    const out = promoteIndexLine(big, header, '- [[lessons/neu]] — frisch', 600)
    expect(out.index.length).toBeLessThanOrEqual(600)
    expect(out.index).toContain('[[lessons/neu]]') // frisch promoteter überlebt
    expect(out.evicted.length).toBeGreaterThan(0)
    // verdrängt wurde vom Ende (die höchsten alt-Indizes), nicht der frische
    expect(out.evicted.join('\n')).toContain('alt-49')
    expect(out.evicted.join('\n')).not.toContain('lessons/neu')
  })

  it('promoteBudget: nie unter den IST-Stand (size-neutral bei über-Budget-Index)', () => {
    expect(promoteBudget(30, 50)).toBe(50) // unter Cap → Cap greift
    expect(promoteBudget(15573, 12000)).toBe(15573) // über Cap → IST-Stand, kein Köpfen aufs Cap
  })

  it('size-neutral: über-Budget-Index → Promotion verdrängt nur ~die eigene Zeile, NICHT bis zum Cap', () => {
    const over = mkIndex(60) // weit über dem (kleinen) Cap
    const cap = 800
    expect(over.length).toBeGreaterThan(cap)
    const massEvict = promoteIndexLine(over, header, '- [[lessons/neu]] — frisch', cap).evicted.length
    const sizeNeutral = promoteIndexLine(over, header, '- [[lessons/neu]] — frisch', promoteBudget(over.length, cap))
      .evicted.length
    expect(massEvict).toBeGreaterThan(20) // mit blindem Cap: Massen-Verdrängung (der alte Bug)
    expect(sizeNeutral).toBeLessThanOrEqual(2) // size-neutral: nur ~die neue Zeile rollt nach
  })

  it('fehlende Sektion → ans Ende anhängen, kein evict', () => {
    const out = promoteIndexLine('# Index\n\n## Andere\n- [[x]] — y', '## Lessons Learned', '- [[neu]] — z', 100000)
    expect(out.index).toContain('- [[neu]] — z')
    expect(out.evicted).toEqual([])
  })

  it('isRetrievable: erkennt den Slug im Wikilink (auch mit Pfad-Präfix), sonst false', () => {
    expect(isRetrievable('- [[lessons/neu]] — frisch', 'neu')).toBe(true)
    expect(isRetrievable('- [[lessons/neu]] — frisch', 'lessons/neu')).toBe(true)
    expect(isRetrievable('nichts hier', 'neu')).toBe(false)
    expect(isRetrievable('- [[lessons/neu]] — x', '')).toBe(false)
  })

  it('isValidCandidatePath: nur daily/|friction/ *.md, kein Traversal/Unterordner', () => {
    expect(isValidCandidatePath('daily/2026-06-21-x.md')).toBe(true)
    expect(isValidCandidatePath('friction/2026-06-21-y.md')).toBe(true)
    expect(isValidCandidatePath('lessons/z.md')).toBe(false) // andere Sektion
    expect(isValidCandidatePath('daily/../index.md')).toBe(false) // Traversal (enthält /)
    expect(isValidCandidatePath('daily\\x.md')).toBe(false) // Backslash
    expect(isValidCandidatePath('daily/sub/x.md')).toBe(false) // Unterordner
    expect(isValidCandidatePath('daily/x.txt')).toBe(false) // kein .md
    expect(isValidCandidatePath('index.md')).toBe(false) // Wurzel
  })

  it('parseCandidate: Titel aus erster Überschrift, Body ohne Frontmatter+Überschrift; Fallback Dateiname', () => {
    const stub = '---\narea: general\ntags: [friction]\n---\n\n# Stop-Button hängt\n\n**Aktion:** X\n**Passiert:** Y'
    const p = parseCandidate(stub, '2026-06-21-stop-abc.md')
    expect(p.title).toBe('Stop-Button hängt')
    expect(p.body).toContain('**Aktion:** X')
    expect(p.body).not.toContain('# Stop-Button hängt')
    expect(p.body).not.toContain('area: general') // Frontmatter raus
    // ohne Überschrift → Dateiname (ohne .md) als Titel
    expect(parseCandidate('nur text', 'mein-kandidat.md').title).toBe('mein-kandidat')
  })

  it('END-TO-END „promoted ⇒ retrieved": nach Promotion überlebt der Slug die echte Kappung', () => {
    const big = mkIndex(60) // Index weit über INDEX_MAX_CHARS-artigem Budget
    const budget = 800
    const promoted = promoteIndexLine(big, header, '- [[lessons/ziel]] — der entscheidende neue Eintrag', budget)
    // capIndexToBudget ist der echte Retrieval-Schnitt (ohne Query = Positions-/Header-bewusst)
    const capped = capIndexToBudget(promoted.index, budget)
    expect(isRetrievable(capped, 'ziel')).toBe(true) // die Garantie: promoted ⇒ retrieved
  })
})
