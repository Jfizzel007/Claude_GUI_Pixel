// Promotions-Loop (Gehirn-Seite, Step 2) — STRUKTURELLER KERN. Der Cross-Check-Befund war: Promotion darf nicht
// nur ANHÄNGEN (sonst wächst die Karte über INDEX_MAX_CHARS und das Promotete fällt beim Schnitt zuerst raus —
// „promoted ⇏ retrieved"). Heilung: Promotion = EINFÜGEN-UND-VERDRÄNGEN gegen eine BESCHRÄNKTE Karte, plus ein
// Abnahmetest „promoted ⇒ retrieved". Pure Funktionen (kein FS) → testbar; die IO/UI lebt im Aufrufer.
//
// Konvention: neue Bullets kommen OBEN in ihre Sektion (passt zu capIndexToBudget: ohne Query überleben frühere
// Zeilen). Verdrängt wird am Sektions-ENDE (das Älteste) — so überlebt das frisch Promotete garantiert.

export interface PromoteResult {
  index: string // der neue Index-Text (≤ maxChars, falls möglich)
  evicted: string[] // verdrängte (älteste) Bullets dieser Sektion — der Aufrufer kann sie archivieren/anzeigen
}

const isBullet = (l: string): boolean => /^\s*-\s/.test(l)

/**
 * Fügt `bullet` oben in die Sektion `sectionHeader` ein und verdrängt bei Budget-Überlauf die ÄLTESTEN Bullets
 * derselben Sektion (vom Ende), bis der ganze Index ≤ `maxChars` ist. So bleibt die Karte beschränkt UND das
 * frisch Promotete überlebt den späteren Schnitt. Fehlt die Sektion, wird der Bullet ans Ende gehängt (kein evict).
 */
export function promoteIndexLine(
  index: string,
  sectionHeader: string,
  bullet: string,
  maxChars: number
): PromoteResult {
  const line = bullet.trim()
  const lines = index.split('\n')
  const headerIdx = lines.findIndex((l) => l.trim() === sectionHeader.trim())
  if (headerIdx === -1) {
    const appended = index.replace(/\s*$/, '') + `\n${line}\n`
    return { index: appended, evicted: [] }
  }
  // Einfügeposition: direkt nach dem Header, aber hinter einer ggf. folgenden Kommentarzeile (<!-- … -->).
  let insertAt = headerIdx + 1
  if (insertAt < lines.length && lines[insertAt].trim().startsWith('<!--')) insertAt++
  lines.splice(insertAt, 0, line)

  // Grenzen der Sektion (bis zur nächsten ##-Überschrift) — nur HIER wird verdrängt.
  let sectionEnd = lines.length
  for (let i = insertAt + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) {
      sectionEnd = i
      break
    }
  }
  const evicted: string[] = []
  const len = (arr: string[]): number => arr.join('\n').length
  // Vom Sektions-ENDE her die ältesten Bullets entfernen, bis der Index passt (den frisch eingefügten nie).
  while (len(lines) > maxChars) {
    let removed = false
    for (let i = sectionEnd - 1; i > insertAt; i--) {
      if (isBullet(lines[i])) {
        evicted.push(lines[i].trim())
        lines.splice(i, 1)
        sectionEnd--
        removed = true
        break
      }
    }
    if (!removed) break // keine verdrängbaren Bullets mehr → so klein wie möglich
  }
  return { index: lines.join('\n'), evicted }
}

/**
 * Budget für eine **size-neutrale** Promotion: nie unter den IST-Stand köpfen. Liegt der Index schon ÜBER dem
 * Cap (Normalzustand, bis `/dream` aufräumt), verdrängt eine Promotion damit nur ihren EIGENEN Überlauf (≈1
 * ältester Bullet) statt den ganzen Alt-Bestand auf das Cap zu schneiden (Datenverlust). Liegt der Index unter
 * dem Cap, greift das Cap normal. → `promoteIndexLine(index, …, promoteBudget(index.length, INDEX_MAX_CHARS))`.
 */
export function promoteBudget(currentLength: number, cap: number): number {
  return Math.max(cap, currentLength)
}

/**
 * Gültiger Kandidaten-Pfad: NUR `daily/<name>.md` oder `friction/<name>.md` (kein `/`/`\\` im Namen → kein
 * Traversal/Unterordner). Single Source für Promote UND Verwerfen → kein versehentliches Löschen beliebiger Dateien.
 */
export function isValidCandidatePath(p: string): boolean {
  return /^(daily|friction)\/[^/\\]+\.md$/.test(p)
}

/**
 * Abnahmetest „promoted ⇒ retrieved": Erscheint der Slug in der TATSÄCHLICH abgerufenen Karte? `capped` = Ausgabe
 * von capIndexToBudget (das, was das Modell sieht). Prüft den Wikilink `[[…slug…]]` (robust gegen Pfad-Präfixe).
 *
 * INVARIANTE (für den Aufrufer/die UI verbindlich): Die Garantie hält nur, wenn der spätere
 * `capIndexToBudget`-Schnitt mit DEMSELBEN (oder größeren) `maxChars` läuft wie das `promoteIndexLine` hier.
 * Bei KLEINEREM Cap-Budget UND aktiver Query kann der frisch promotete (relevanz-Score 0) Eintrag doch von
 * höher gescorten Bullets verdrängt werden. Im Projekt nutzen beide Schichten `INDEX_MAX_CHARS` → Bedingung erfüllt.
 */
export function isRetrievable(capped: string, slug: string): boolean {
  const s = slug.trim()
  if (!s) return false
  return new RegExp(`\\[\\[[^\\]]*${escapeRegex(s)}[^\\]]*\\]\\]`).test(capped)
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Zieht aus einem Kandidaten-Stub (daily/friction) einen Vorschlag für Titel + Body fürs Promotions-Formular:
 * Frontmatter wird entfernt, die erste `# `-Überschrift wird Titel (sonst der Dateiname), der Rest ist Body.
 * Pure → testbar. Der Mensch editiert das Ergebnis vor dem Promoten (Judge-Rolle).
 */
export function parseCandidate(content: string, fileName: string): { title: string; body: string } {
  const noFm = content.replace(/^---\n[\s\S]*?\n---\n?/, '')
  const heading = noFm.match(/^#\s+(.+)$/m)
  const title = (heading ? heading[1] : fileName.replace(/\.md$/, '')).trim()
  const body = noFm.replace(/^#\s+.+$/m, '').trim()
  return { title, body }
}
