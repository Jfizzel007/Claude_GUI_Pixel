import { describe, it, expect } from 'vitest'
import { detectProjectProfile, formatProfileForContext } from './project-profile'
import type { ProjectProfile } from './project-profile'

// detectProjectProfile ist rein (kein IO) → ohne Electron/FS testbar.
// Schwerpunkt: heuristische Stack-Erkennung (additiv, mehrere gleichzeitig möglich) + Dedupe.

describe('detectProjectProfile — Node.js / TypeScript + Electron', () => {
  it('package.json + tsconfig.json → TypeScript + Electron, manifest=package.json, Gate-Hints aus scripts', () => {
    const text = JSON.stringify({
      dependencies: { electron: '^31.0.0' },
      devDependencies: { typescript: '^5.0.0' },
      scripts: { verify: 'tsc && vitest run', test: 'vitest run', build: 'vite build' }
    })
    const p = detectProjectProfile({
      files: ['package.json', 'tsconfig.json', 'src'],
      manifests: { 'package.json': text }
    })
    expect(p.languages).toEqual(['TypeScript'])
    expect(p.frameworks).toEqual(['Electron'])
    expect(p.manifest).toBe('package.json')
    expect(p.gateHints).toEqual(['npm run verify', 'npm test', 'npm run build'])
  })

  it('package.json ohne tsconfig.json und ohne "typescript" → JavaScript', () => {
    const text = JSON.stringify({
      dependencies: { react: '^18.0.0' },
      scripts: { test: 'jest' }
    })
    const p = detectProjectProfile({
      files: ['package.json', 'src'],
      manifests: { 'package.json': text }
    })
    expect(p.languages).toEqual(['JavaScript'])
    expect(p.frameworks).toEqual(['React'])
    expect(p.gateHints).toEqual(['npm test'])
  })

  it('package.json mit "typescript" im Text (kein tsconfig) → TypeScript', () => {
    const text = JSON.stringify({ devDependencies: { typescript: '^5.0.0' }, scripts: {} })
    const p = detectProjectProfile({
      files: ['package.json'],
      manifests: { 'package.json': text }
    })
    expect(p.languages).toEqual(['TypeScript'])
  })

  it('package.json mit kaputtem JSON → keine script-Hints, aber Sprache erkannt', () => {
    const p = detectProjectProfile({
      files: ['package.json', 'tsconfig.json'],
      manifests: { 'package.json': '{ kaputt' }
    })
    expect(p.languages).toEqual(['TypeScript'])
    // Kein script-basierter Hint (defensiver JSON.parse schlägt fehl)
    expect(p.gateHints).toEqual([])
  })
})

describe('detectProjectProfile — Python', () => {
  it('pyproject.toml → Python, manifest=pyproject.toml, gateHints=[pytest]', () => {
    const p = detectProjectProfile({
      files: ['pyproject.toml', 'src'],
      manifests: { 'pyproject.toml': '[project]\nname = "mylib"' }
    })
    expect(p.languages).toEqual(['Python'])
    expect(p.manifest).toBe('pyproject.toml')
    expect(p.gateHints).toEqual(['pytest'])
  })

  it('setup.py als Fallback-Manifest; requirements.txt als zweiter Fallback', () => {
    const withSetup = detectProjectProfile({
      files: ['setup.py'],
      manifests: { 'setup.py': '' }
    })
    expect(withSetup.manifest).toBe('setup.py')

    const withReq = detectProjectProfile({
      files: ['requirements.txt'],
      manifests: { 'requirements.txt': 'flask\n' }
    })
    expect(withReq.manifest).toBe('requirements.txt')
  })

  it('pytest.ini in files → Python trotzdem erkannt (Spezifikation: pytest.ini triggert nicht, aber pyproject tut es)', () => {
    // pytest.ini allein triggert Python NICHT (kein Python-Manifest), aber gemeinsam mit pyproject schon
    const onlyPytest = detectProjectProfile({
      files: ['pytest.ini'],
      manifests: {}
    })
    expect(onlyPytest.languages).toEqual([])

    const withPyproject = detectProjectProfile({
      files: ['pyproject.toml', 'pytest.ini'],
      manifests: { 'pyproject.toml': '' }
    })
    expect(withPyproject.languages).toContain('Python')
    expect(withPyproject.gateHints).toContain('pytest')
  })
})

describe('detectProjectProfile — Rust', () => {
  it('Cargo.toml → Rust, manifest=Cargo.toml, gateHints=[cargo test]', () => {
    const p = detectProjectProfile({
      files: ['Cargo.toml', 'src'],
      manifests: { 'Cargo.toml': '[package]\nname = "mylib"' }
    })
    expect(p.languages).toEqual(['Rust'])
    expect(p.manifest).toBe('Cargo.toml')
    expect(p.gateHints).toEqual(['cargo test'])
  })
})

describe('detectProjectProfile — Go', () => {
  it('go.mod → Go, manifest=go.mod, gateHints=[go test ./...]', () => {
    const p = detectProjectProfile({
      files: ['go.mod', 'main.go'],
      manifests: { 'go.mod': 'module github.com/me/mylib\n\ngo 1.22' }
    })
    expect(p.languages).toEqual(['Go'])
    expect(p.manifest).toBe('go.mod')
    expect(p.gateHints).toEqual(['go test ./...'])
  })
})

describe('detectProjectProfile — Godot 4', () => {
  it('project.godot ohne tools-Ordner → GDScript + Godot 4, headless-Hint', () => {
    const p = detectProjectProfile({
      files: ['project.godot', 'scenes'],
      manifests: { 'project.godot': 'config_version=5\n' }
    })
    expect(p.languages).toEqual(['GDScript'])
    expect(p.frameworks).toEqual(['Godot 4'])
    expect(p.manifest).toBe('project.godot')
    expect(p.gateHints).toEqual(['godot --headless --path . -s res://...'])
  })

  it('project.godot mit tools-Ordner → verify.ps1-Hinweis', () => {
    const p = detectProjectProfile({
      files: ['project.godot', 'tools', 'scenes'],
      manifests: { 'project.godot': '' }
    })
    expect(p.gateHints).toContain('tools/verify.ps1 (falls vorhanden)')
    expect(p.gateHints).not.toContain('godot --headless --path . -s res://...')
  })
})

describe('detectProjectProfile — Make (kombiniert)', () => {
  it('Makefile zusätzlich zu Rust → cargo test zuerst, dann make verify + make test', () => {
    const p = detectProjectProfile({
      files: ['Cargo.toml', 'Makefile', 'src'],
      manifests: { 'Cargo.toml': '' }
    })
    expect(p.languages).toContain('Rust')
    expect(p.frameworks).toContain('Make')
    // cargo test kommt vor make-Hints (stack-spezifische zuerst)
    const cargoIdx = p.gateHints.indexOf('cargo test')
    const makeVerifyIdx = p.gateHints.indexOf('make verify')
    const makeTestIdx = p.gateHints.indexOf('make test')
    expect(cargoIdx).toBeGreaterThanOrEqual(0)
    expect(makeVerifyIdx).toBeGreaterThan(cargoIdx)
    expect(makeTestIdx).toBeGreaterThan(makeVerifyIdx)
  })

  it('Makefile allein → Make-Framework + make-Hints, keine Sprache', () => {
    const p = detectProjectProfile({
      files: ['Makefile'],
      manifests: {}
    })
    expect(p.languages).toEqual([])
    expect(p.frameworks).toContain('Make')
    expect(p.gateHints).toEqual(['make verify', 'make test'])
  })
})

describe('detectProjectProfile — Java', () => {
  it('pom.xml → Java + Maven, gateHints=[mvn test]', () => {
    const p = detectProjectProfile({
      files: ['pom.xml', 'src'],
      manifests: {}
    })
    expect(p.languages).toEqual(['Java'])
    expect(p.frameworks).toContain('Maven')
    expect(p.gateHints).toContain('mvn test')
  })

  it('build.gradle → Java + Gradle, gateHints=[gradle test]', () => {
    const p = detectProjectProfile({
      files: ['build.gradle', 'src'],
      manifests: {}
    })
    expect(p.languages).toEqual(['Java'])
    expect(p.frameworks).toContain('Gradle')
    expect(p.gateHints).toContain('gradle test')
  })

  it('build.gradle.kts → Java + Gradle', () => {
    const p = detectProjectProfile({
      files: ['build.gradle.kts', 'src'],
      manifests: {}
    })
    expect(p.languages).toContain('Java')
    expect(p.frameworks).toContain('Gradle')
  })
})

describe('detectProjectProfile — C/C++ via CMake', () => {
  it('CMakeLists.txt → C/C++ + CMake', () => {
    const p = detectProjectProfile({
      files: ['CMakeLists.txt', 'main.cpp'],
      manifests: {}
    })
    expect(p.languages).toContain('C/C++')
    expect(p.frameworks).toContain('CMake')
  })
})

describe('detectProjectProfile — leeres/unbekanntes Repo', () => {
  it('keine bekannten Dateien → alles leer, manifest leer', () => {
    const p = detectProjectProfile({
      files: ['README.md', 'LICENSE', 'docs'],
      manifests: {}
    })
    expect(p.languages).toEqual([])
    expect(p.frameworks).toEqual([])
    expect(p.manifest).toBe('')
    expect(p.gateHints).toEqual([])
  })

  it('leeres files-Array → leeres Profil', () => {
    const p = detectProjectProfile({ files: [], manifests: {} })
    expect(p.languages).toEqual([])
    expect(p.manifest).toBe('')
  })
})

describe('detectProjectProfile — Dedupe', () => {
  it('build.gradle + build.gradle.kts → Java nur einmal in languages, Gradle nur einmal in frameworks', () => {
    const p = detectProjectProfile({
      files: ['build.gradle', 'build.gradle.kts'],
      manifests: {}
    })
    expect(p.languages.filter((l) => l === 'Java').length).toBe(1)
    expect(p.frameworks.filter((f) => f === 'Gradle').length).toBe(1)
  })

  it('pom.xml + build.gradle → Java einmal, Maven + Gradle beide vorhanden', () => {
    const p = detectProjectProfile({
      files: ['pom.xml', 'build.gradle'],
      manifests: {}
    })
    expect(p.languages.filter((l) => l === 'Java').length).toBe(1)
    expect(p.frameworks).toContain('Maven')
    expect(p.frameworks).toContain('Gradle')
  })
})

// ── formatProfileForContext ──────────────────────────────────────────────────

describe('formatProfileForContext', () => {
  it('leeres Profil (keine Sprache) → leerer String', () => {
    const empty: ProjectProfile = { languages: [], frameworks: [], manifest: '', gateHints: [] }
    expect(formatProfileForContext(empty)).toBe('')
  })

  it('vollständiges Profil → enthält alle erwarteten Zeilen', () => {
    const p: ProjectProfile = {
      languages: ['TypeScript'],
      frameworks: ['Electron'],
      manifest: 'package.json',
      gateHints: ['npm run verify']
    }
    const out = formatProfileForContext(p)
    expect(out).toContain('## Projekt-Profil (heuristisch erkannt)')
    expect(out).toContain('- Sprache(n): TypeScript')
    expect(out).toContain('- Framework(s): Electron')
    expect(out).toContain('- Manifest: package.json')
    expect(out).toContain('- Gate-Vorschlag: npm run verify')
  })

  it('leere Felder werden weggelassen (kein leerer frameworks/manifest/gateHints-Eintrag)', () => {
    const p: ProjectProfile = {
      languages: ['Python'],
      frameworks: [],
      manifest: '',
      gateHints: []
    }
    const out = formatProfileForContext(p)
    expect(out).toContain('- Sprache(n): Python')
    expect(out).not.toContain('Framework(s):')
    expect(out).not.toContain('Manifest:')
    expect(out).not.toContain('Gate-Vorschlag:')
  })

  it('mehrere Gate-Hints → Komma-separiert in einer Zeile', () => {
    const p: ProjectProfile = {
      languages: ['Rust'],
      frameworks: ['Make'],
      manifest: 'Cargo.toml',
      gateHints: ['cargo test', 'make verify', 'make test']
    }
    const out = formatProfileForContext(p)
    expect(out).toContain('- Gate-Vorschlag: cargo test, make verify, make test')
  })

  it('mehrere Sprachen → Komma-separiert', () => {
    const p: ProjectProfile = {
      languages: ['TypeScript', 'GDScript'],
      frameworks: ['Electron', 'Godot 4'],
      manifest: 'package.json',
      gateHints: []
    }
    const out = formatProfileForContext(p)
    expect(out).toContain('TypeScript, GDScript')
    expect(out).not.toContain('Gate-Vorschlag:')
  })

  it('kein abschließender Trenner (kein trailing --- oder Leerzeile)', () => {
    const p: ProjectProfile = {
      languages: ['Go'],
      frameworks: [],
      manifest: 'go.mod',
      gateHints: ['go test ./...']
    }
    const out = formatProfileForContext(p)
    // Kein Trenner am Ende
    expect(out.endsWith('---')).toBe(false)
    // Ist genau EIN Block (keine leere Zeile zwischen Zeilen)
    expect(out.split('\n').filter((l) => l.startsWith('##')).length).toBe(1)
  })
})
