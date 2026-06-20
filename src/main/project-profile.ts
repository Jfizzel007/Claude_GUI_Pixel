// Heuristisches Projekt-Profil für Fremd-Repos (FP.1-Unterstützung).
// PURE (kein FS, kein Electron, kein Import außer Typen) → ohne SDK/FS testbar;
// FS-Zugriffe (Verzeichnis-Listing, Datei-Lesen) leben im Aufrufer (ipc.ts).
// Erkennungslogik: additiv + heuristisch — mehrere Stacks können gleichzeitig zutreffen.

/** Erkanntes Profil eines Fremd-Repos. Alle Arrays dedupliziert, stabile Einfüge-Reihenfolge. */
export interface ProjectProfile {
  /** Erkannte Programmiersprachen, z. B. ['TypeScript', 'GDScript'] */
  languages: string[]
  /** Erkannte Frameworks/Engines, z. B. ['Electron', 'Godot 4'] */
  frameworks: string[]
  /** Primäre Manifest-Datei, '' wenn keine erkannt. */
  manifest: string
  /** Verify/Test-Befehls-Kandidaten (Vorschläge), z. B. ['pytest', 'cargo test'] */
  gateHints: string[]
}

// ── Hilfsfunktionen ──────────────────────────────────────────────────────────

/** Fügt einen Wert in ein Array ein — nur wenn er noch nicht enthalten ist (Dedupe, stabile Reihenfolge). */
function addUnique(arr: string[], value: string): void {
  if (!arr.includes(value)) arr.push(value)
}

/** Extrahiert npm-Script-basierte Gate-Hints aus einem package.json-Text (defensiv mit try/catch). */
function npmGateHintsFromPackageJson(text: string): string[] {
  const hints: string[] = []
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return hints
  }
  if (!parsed || typeof parsed !== 'object') return hints
  const scripts = (parsed as Record<string, unknown>).scripts
  if (!scripts || typeof scripts !== 'object') return hints
  const s = scripts as Record<string, unknown>
  // Reihenfolge: verify → test → build (Spezifikation)
  if (typeof s['verify'] === 'string') hints.push('npm run verify')
  if (typeof s['test'] === 'string') hints.push('npm test')
  if (typeof s['build'] === 'string') hints.push('npm run build')
  return hints
}

// ── Öffentliche API ──────────────────────────────────────────────────────────

/**
 * Erkennt das Projekt-Profil eines Repos heuristisch.
 *
 * @param input.files      Top-Level-Eintragsnamen des Repos (Dateien + Ordner, nur Basenamen).
 * @param input.manifests  Map bekannter Manifest-Dateiname → Textinhalt (nur vorhandene Einträge).
 * @returns                Erkanntes Profil (Arrays leer, manifest='' wenn kein Treffer).
 */
export function detectProjectProfile(input: {
  files: string[]
  manifests: Record<string, string>
}): ProjectProfile {
  const { files, manifests } = input
  const fileSet = new Set(files)

  const languages: string[] = []
  const frameworks: string[] = []
  const gateHints: string[] = []
  let manifest = ''

  // ── Node.js / JavaScript / TypeScript ──────────────────────────────────────
  if (fileSet.has('package.json')) {
    if (!manifest) manifest = 'package.json'
    const text = manifests['package.json'] ?? ''
    // TypeScript wenn tsconfig.json vorhanden ODER "typescript" im Paket-Text
    if (fileSet.has('tsconfig.json') || text.includes('"typescript"')) {
      addUnique(languages, 'TypeScript')
    } else {
      addUnique(languages, 'JavaScript')
    }
    // Framework-Erkennung per Substring-Match im JSON-Text
    if (text.includes('electron')) addUnique(frameworks, 'Electron')
    if (text.includes('"react"')) addUnique(frameworks, 'React')
    if (text.includes('"next"')) addUnique(frameworks, 'Next.js')
    if (text.includes('"vue"')) addUnique(frameworks, 'Vue')
    if (text.includes('svelte')) addUnique(frameworks, 'Svelte')
    // Script-basierte Gate-Hints (defensiv)
    for (const h of npmGateHintsFromPackageJson(text)) addUnique(gateHints, h)
  }

  // ── Python ─────────────────────────────────────────────────────────────────
  const pythonManifestOrder = ['pyproject.toml', 'setup.py', 'requirements.txt']
  const foundPythonManifest = pythonManifestOrder.find((m) => fileSet.has(m))
  if (foundPythonManifest) {
    addUnique(languages, 'Python')
    if (!manifest) manifest = foundPythonManifest
    addUnique(gateHints, 'pytest')
  }

  // ── Rust ───────────────────────────────────────────────────────────────────
  if (fileSet.has('Cargo.toml')) {
    addUnique(languages, 'Rust')
    if (!manifest) manifest = 'Cargo.toml'
    addUnique(gateHints, 'cargo test')
  }

  // ── Go ─────────────────────────────────────────────────────────────────────
  if (fileSet.has('go.mod')) {
    addUnique(languages, 'Go')
    if (!manifest) manifest = 'go.mod'
    addUnique(gateHints, 'go test ./...')
  }

  // ── Godot 4 ────────────────────────────────────────────────────────────────
  if (fileSet.has('project.godot')) {
    addUnique(languages, 'GDScript')
    addUnique(frameworks, 'Godot 4')
    if (!manifest) manifest = 'project.godot'
    // Top-Level enthält tools-Ordner → plattformspezifischer Hinweis
    if (fileSet.has('tools')) {
      addUnique(gateHints, 'tools/verify.ps1 (falls vorhanden)')
    } else {
      addUnique(gateHints, 'godot --headless --path . -s res://...')
    }
  }

  // ── C/C++ via CMake ────────────────────────────────────────────────────────
  if (fileSet.has('CMakeLists.txt')) {
    addUnique(languages, 'C/C++')
    addUnique(frameworks, 'CMake')
  }

  // ── Java: Maven ────────────────────────────────────────────────────────────
  if (fileSet.has('pom.xml')) {
    addUnique(languages, 'Java')
    addUnique(frameworks, 'Maven')
    addUnique(gateHints, 'mvn test')
  }

  // ── Java: Gradle ───────────────────────────────────────────────────────────
  if (fileSet.has('build.gradle') || fileSet.has('build.gradle.kts')) {
    addUnique(languages, 'Java')
    addUnique(frameworks, 'Gradle')
    addUnique(gateHints, 'gradle test')
  }

  // ── Make ───────────────────────────────────────────────────────────────────
  // Makefile erkennt einen weiteren Framework-Eintrag und hängt Make-Hints IMMER an
  // (nach stack-spezifischen, Reihenfolge laut Spec: stack-spezifische zuerst, dann Make).
  if (fileSet.has('Makefile')) {
    addUnique(frameworks, 'Make')
    addUnique(gateHints, 'make verify')
    addUnique(gateHints, 'make test')
  }

  return { languages, frameworks, manifest, gateHints }
}

/**
 * Kurzer Markdown-Block für den Gehirn-Kontext.
 * Gibt '' zurück, wenn das Profil leer ist (keine Sprache erkannt).
 * Felder werden weggelassen, wenn sie leer sind.
 */
export function formatProfileForContext(p: ProjectProfile): string {
  if (p.languages.length === 0) return ''

  const lines: string[] = ['## Projekt-Profil (heuristisch erkannt)']
  lines.push(`- Sprache(n): ${p.languages.join(', ')}`)
  if (p.frameworks.length > 0) lines.push(`- Framework(s): ${p.frameworks.join(', ')}`)
  if (p.manifest) lines.push(`- Manifest: ${p.manifest}`)
  if (p.gateHints.length > 0) lines.push(`- Gate-Vorschlag: ${p.gateHints.join(', ')}`)

  return lines.join('\n')
}
