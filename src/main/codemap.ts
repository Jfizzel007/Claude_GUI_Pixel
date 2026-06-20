// FP.6: Leichtes, DETERMINISTISCHES Codebase-Verständnis (kein Embedding-RAG, Simplicity First).
// PURE Parsing/Klassifikation/Formatierung — kein FS/Electron/git (die IO via `git grep`/fs lebt in
// codemap-tools.ts). Zweck: dem Agenten auf GROSSEN Repos „wo ist X definiert/benutzt?" + eine Import-
// Skizze einer Datei in EINEM strukturierten Aufruf geben (statt vieler grep/read-Runden, die den Kontext
// vollmüllen). Heuristisch (Definitionen sind „wahrscheinlich", nicht garantiert) — bewusst einfach gehalten.

/** Ein `git grep -n`-Treffer: Datei, Zeilennummer, Zeileninhalt. */
export interface GrepHit {
  file: string
  line: number
  text: string
}

/** Parst `git grep -n`-Ausgabe („file:line:content"). Robust gegen ':' im Inhalt (greedy ab dem 2. ':'). */
export function parseGitGrep(out: string): GrepHit[] {
  const hits: GrepHit[] = []
  for (const raw of out.split('\n')) {
    if (raw === '') continue
    const m = raw.match(/^(.*?):(\d+):(.*)$/)
    if (m) hits.push({ file: m[1], line: Number(m[2]), text: m[3] })
  }
  return hits
}

/**
 * Heuristik: definiert diese Zeile das Symbol `name`? (cross-language: JS/TS, Python, Go, Rust, C#, Java,
 * C/C++, GDScript). Bewusst eher großzügig — der Report trennt nur „wahrscheinliche Definition" von
 * „Verwendung". `name` wird regex-escaped (defensiv; der Aufrufer validiert zusätzlich auf [A-Za-z_]\w*).
 */
export function isDefinitionLine(text: string, name: string): boolean {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const patterns = [
    `\\b(function|class|interface|type|enum|struct|trait|fn|def|func)\\s+${n}\\b`, // Schlüsselwort + Name
    `\\b(const|let|var|val)\\s+${n}\\b`, // Variablen-/Konstanten-Deklaration
    `\\b(public|private|protected|static|async)\\s+${n}\\s*\\(`, // Modifier + Methode(
    `\\b${n}\\s*[:=]\\s*(function|\\()`, // name = function… / name: ( … (Arrow/Assignment)
    `^\\s*${n}\\s*\\([^)]*\\)\\s*(:[^{=]*)?(\\{|=>)`, // name(...) {  /  name(...): Typ {  /  name(...) =>  (echte Signatur, NICHT ein Aufruf)
    `\\bclass_name\\s+${n}\\b` // GDScript
  ]
  return patterns.some((p) => new RegExp(p).test(text))
}

/**
 * Baut den Symbol-Report: zuerst wahrscheinliche Definition(en), dann Verwendungen — je gekappt. Leer →
 * klarer „kein Treffer"-Hinweis. Datei:Zeile + getrimmter Ausschnitt; lange Zeilen gekürzt.
 */
export function buildSymbolReport(name: string, hits: GrepHit[], cap = 50): string {
  if (hits.length === 0) {
    return `Kein Treffer für „${name}" (git grep, respektiert .gitignore — node_modules/build/etc. sind ausgeschlossen).`
  }
  const defs = hits.filter((h) => isDefinitionLine(h.text, name))
  const uses = hits.filter((h) => !isDefinitionLine(h.text, name))
  const fmt = (h: GrepHit): string => `  ${h.file}:${h.line}  ${h.text.trim().slice(0, 160)}`
  const parts: string[] = [
    `Symbol „${name}": ${hits.length} Treffer — ${defs.length} wahrscheinliche Definition(en), ${uses.length} Verwendung(en).`
  ]
  if (defs.length > 0) {
    const shown = defs.slice(0, cap)
    parts.push(
      '\nWahrscheinliche Definition(en):\n' +
        shown.map(fmt).join('\n') +
        (defs.length > cap ? `\n  …(${defs.length - cap} weitere)` : '')
    )
  }
  if (uses.length > 0) {
    const shown = uses.slice(0, cap)
    parts.push(
      '\nVerwendung(en):\n' +
        shown.map(fmt).join('\n') +
        (uses.length > cap ? `\n  …(${uses.length - cap} weitere)` : '')
    )
  }
  return parts.join('\n')
}

/**
 * Extrahiert Import-/Abhängigkeits-Zeilen aus einem Datei-Inhalt (cross-language Heuristik: import/from…import/
 * require/#include/using/use). Getrimmt, gekappt — eine schnelle „wovon hängt diese Datei ab?"-Skizze.
 */
export function extractImportLines(fileText: string, cap = 100): string[] {
  const re =
    /^(import\b|from\s+\S+\s+import\b|export\s+.*\bfrom\b|const\s+.*=\s*require\s*\(|.*=\s*require\s*\(|require\s*\(|#include\b|using\s+\S|use\s+\S)/
  return fileText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && re.test(l))
    .slice(0, cap)
}
