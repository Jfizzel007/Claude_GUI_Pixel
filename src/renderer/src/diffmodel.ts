// Sprint A — reine Diff-Logik, vom React-Rendering getrennt (unit-testbar):
//  (1) `toolInputDiff` synthetisiert aus einem Edit/Write-Tool-Aufruf einen Unified-Diff-Text,
//      damit der Tool-Block die Änderung sofort als Diff zeigt (statt rohem JSON) — am Moment des
//      Schreibens, nicht erst über das Git-Panel.
//  (2) `annotateDiff` zerlegt einen Unified-Diff in Zeilen mit Stil-Klasse + Zeilennummern
//      (aus den `@@`-Hunk-Headern) für die Gutter-Anzeige im DiffView.

/** Eine klassifizierte Diff-Zeile fürs Rendering. `oldNo`/`newNo` = '' wenn keine Nummer gilt. */
export interface DiffLine {
  cls: 'diff__file' | 'diff__hunk' | 'diff__add' | 'diff__del' | 'diff__ctx'
  oldNo: string
  newNo: string
  text: string
}

function isFileHeader(ln: string): boolean {
  return (
    ln.startsWith('diff ') ||
    ln.startsWith('index ') ||
    ln.startsWith('+++') ||
    ln.startsWith('---') ||
    ln.startsWith('new file') ||
    ln.startsWith('deleted file') ||
    ln.startsWith('rename ')
  )
}

// `@@ -alt[,n] +neu[,n] @@` — wir brauchen nur die Startzeilen (alt/neu) zum Hochzählen.
const HUNK_RE = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/

/**
 * Unified-Diff → klassifizierte Zeilen mit Zeilennummern. Nummern werden erst ab dem ersten
 * `@@`-Hunk vergeben (vorher unbekannt) — so bekommen synthetische Edit-Diffs ohne Hunk-Header
 * (siehe `toolInputDiff`) korrekt KEINE irreführenden Nummern. Rein/testbar.
 */
export function annotateDiff(diff: string): DiffLine[] {
  const out: DiffLine[] = []
  let oldLn = 0
  let newLn = 0
  let seenHunk = false
  for (const ln of diff.split('\n')) {
    const hunk = HUNK_RE.exec(ln)
    if (isFileHeader(ln)) {
      out.push({ cls: 'diff__file', oldNo: '', newNo: '', text: ln })
    } else if (hunk) {
      oldLn = Number(hunk[1])
      newLn = Number(hunk[2])
      seenHunk = true
      out.push({ cls: 'diff__hunk', oldNo: '', newNo: '', text: ln })
    } else if (ln.startsWith('\\')) {
      // git-Marker „\ No newline at end of file" — kein Datei-Inhalt: ohne Nummer und OHNE die
      // Zähler hochzuzählen (sonst verschöben sich alle folgenden Gutter-Zahlen um 1).
      out.push({ cls: 'diff__ctx', oldNo: '', newNo: '', text: ln })
    } else if (ln.startsWith('+')) {
      out.push({ cls: 'diff__add', oldNo: '', newNo: seenHunk ? String(newLn++) : '', text: ln })
    } else if (ln.startsWith('-')) {
      out.push({ cls: 'diff__del', oldNo: seenHunk ? String(oldLn++) : '', newNo: '', text: ln })
    } else {
      out.push({
        cls: 'diff__ctx',
        oldNo: seenHunk ? String(oldLn++) : '',
        newNo: seenHunk ? String(newLn++) : '',
        text: ln
      })
    }
  }
  return out
}

/**
 * Aus old_string/new_string eines Edit-Tools einen Unified-Diff bauen: gemeinsamer Anfang/Ende als
 * Kontext (` `), die abweichende Mitte als `-`(alt)/`+`(neu). Bewusst OHNE `@@`-Header — der Edit
 * kennt seine absolute Datei-Zeile nicht, also keine erfundenen Zeilennummern. Rein.
 */
function synthEditDiff(oldStr: string, newStr: string): string {
  const o = oldStr.split('\n')
  const n = newStr.split('\n')
  let p = 0
  while (p < o.length && p < n.length && o[p] === n[p]) p++
  let s = 0
  while (s < o.length - p && s < n.length - p && o[o.length - 1 - s] === n[n.length - 1 - s]) s++
  const out: string[] = []
  for (let i = 0; i < p; i++) out.push(' ' + o[i])
  for (let i = p; i < o.length - s; i++) out.push('-' + o[i])
  for (let i = p; i < n.length - s; i++) out.push('+' + n[i])
  for (let i = o.length - s; i < o.length; i++) out.push(' ' + o[i])
  return out.join('\n')
}

/** Write = neuer/überschriebener Inhalt → jede Zeile als Hinzufügung (`+`). Rein. */
function synthWriteDiff(content: string): string {
  return content
    .split('\n')
    .map((l) => '+' + l)
    .join('\n')
}

/**
 * Synthetisiert einen Unified-Diff aus der Eingabe eines datei-ändernden Tools — oder `null`,
 * wenn das Tool nichts sichtbar Änderndes ist (dann zeigt der Tool-Block die rohe JSON-Eingabe).
 * Bewusst pro Tool-Aufruf (zeigt GENAU diese Änderung) — nicht der kumulierte Datei-Stand.
 */
export function toolInputDiff(name: string, input: Record<string, unknown>): string | null {
  if (name === 'Edit') {
    const o = input.old_string
    const n = input.new_string
    if (typeof o === 'string' && typeof n === 'string') return synthEditDiff(o, n)
    return null
  }
  if (name === 'Write') {
    const c = input.content
    if (typeof c === 'string') return synthWriteDiff(c)
    return null
  }
  return null
}
