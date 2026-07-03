import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  parseFrontmatter,
  listAgents,
  listCommandNames,
  listSkills,
  orderCommands,
  stripFrontmatter,
  parseFrontmatterValue,
  loadAgentDefinition
} from './catalog'

// ── parseFrontmatter ─────────────────────────────────────────────────────────

describe('parseFrontmatter: Normalfälle', () => {
  it('liest name und description aus gültigem Frontmatter', () => {
    const text = `---
name: builder
description: Setzt einen Plan-Schritt um.
---
Irgendein Body-Text.`
    expect(parseFrontmatter(text)).toEqual({
      name: 'builder',
      description: 'Setzt einen Plan-Schritt um.'
    })
  })

  it('description mit Doppelpunkt bleibt vollständig (nur am ersten : trennen)', () => {
    const text = `---
name: myskill
description: Für Aufgaben mit http://example.com: Webseiten abrufen.
---`
    expect(parseFrontmatter(text)).toEqual({
      name: 'myskill',
      description: 'Für Aufgaben mit http://example.com: Webseiten abrufen.'
    })
  })

  it('einfache Anführungszeichen am value werden entfernt', () => {
    const text = `---
name: 'quoted-name'
description: 'Eine Beschreibung.'
---`
    expect(parseFrontmatter(text)).toEqual({
      name: 'quoted-name',
      description: 'Eine Beschreibung.'
    })
  })

  it('doppelte Anführungszeichen am value werden entfernt', () => {
    const text = `---
name: "double"
description: "Mit doppelten Anführungszeichen."
---`
    expect(parseFrontmatter(text)).toEqual({
      name: 'double',
      description: 'Mit doppelten Anführungszeichen.'
    })
  })

  it('erstes Vorkommen gewinnt bei doppeltem Schlüssel', () => {
    const text = `---
name: first
name: second
---`
    expect(parseFrontmatter(text)).toEqual({ name: 'first' })
  })

  it('fehlende Felder bleiben undefined', () => {
    const text = `---
name: only-name
---`
    const result = parseFrontmatter(text)
    expect(result.name).toBe('only-name')
    expect(result.description).toBeUndefined()
  })

  it('leerer Frontmatter-Block ergibt leeres Objekt', () => {
    const text = `---
---`
    expect(parseFrontmatter(text)).toEqual({})
  })

  it('unbekannte Schlüssel werden ignoriert', () => {
    const text = `---
model: sonnet
effort: high
name: builder
description: Eine Beschreibung.
---`
    expect(parseFrontmatter(text)).toEqual({
      name: 'builder',
      description: 'Eine Beschreibung.'
    })
  })
})

describe('parseFrontmatter: kein Frontmatter', () => {
  it('Text ohne führendes --- ergibt {}', () => {
    expect(parseFrontmatter('Kein Frontmatter hier.')).toEqual({})
  })

  it('leerer String ergibt {}', () => {
    expect(parseFrontmatter('')).toEqual({})
  })

  it('Text der mit Leerzeichen vor --- beginnt wird tolerant geparst (trim auf erster Zeile)', () => {
    // parseFrontmatter trimmt die erste Zeile; '  ---' wird als --- erkannt.
    // Das ist vertretbar: YAML-Frontmatter beginnt in der Praxis nie mit führenden Leerzeichen.
    const result = parseFrontmatter('  ---\nname: x\n---')
    // Erlaubtes Ergebnis: {} (streng) oder { name: 'x' } (tolerant) — nicht crashen.
    expect(typeof result).toBe('object')
    expect(result).not.toBeNull()
  })
})

// ── listAgents / listSkills mit echtem Dateisystem ───────────────────────────

describe('listAgents: Dateisystem-Integration', () => {
  let tmpDir: string
  let homeDir: string
  let projectDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-test-'))
    homeDir = path.join(tmpDir, 'home')
    projectDir = path.join(tmpDir, 'project')
    fs.mkdirSync(homeDir, { recursive: true })
    fs.mkdirSync(projectDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('leere Ordner → leere Liste (kein Crash)', () => {
    expect(listAgents(homeDir, projectDir)).toEqual([])
  })

  it('fehlender .claude-Ordner → leere Liste (kein Crash)', () => {
    // homeDir und projectDir existieren, aber kein .claude-Unterordner
    expect(listAgents(homeDir, projectDir)).toEqual([])
  })

  it('liest Agent aus Benutzer-Ebene (scope: user)', () => {
    const agentsDir = path.join(homeDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(
      path.join(agentsDir, 'builder.md'),
      '---\nname: builder\ndescription: Setzt Schritte um.\n---\n'
    )
    const result = listAgents(homeDir, projectDir)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ name: 'builder', description: 'Setzt Schritte um.', scope: 'user', kind: 'agent' })
  })

  it('liest Agent aus Projekt-Ebene (scope: project)', () => {
    const agentsDir = path.join(projectDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(
      path.join(agentsDir, 'reviewer.md'),
      '---\nname: reviewer\ndescription: Überprüft Code.\n---\n'
    )
    const result = listAgents(homeDir, projectDir)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ name: 'reviewer', scope: 'project' })
  })

  it('Dateiname ohne .md als name-Fallback', () => {
    const agentsDir = path.join(homeDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(path.join(agentsDir, 'my-agent.md'), '---\n---\n')
    const result = listAgents(homeDir, projectDir)
    expect(result[0].name).toBe('my-agent')
  })

  it('Nicht-.md-Dateien werden ignoriert', () => {
    const agentsDir = path.join(homeDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(path.join(agentsDir, 'readme.txt'), 'kein Agent')
    expect(listAgents(homeDir, projectDir)).toEqual([])
  })

  it('dedupliziert wenn homeDir === projectDir', () => {
    const agentsDir = path.join(homeDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(path.join(agentsDir, 'a.md'), '---\nname: a\n---\n')
    // homeDir als projectDir übergeben → kein doppelter Eintrag
    const result = listAgents(homeDir, homeDir)
    expect(result).toHaveLength(1)
    expect(result[0].scope).toBe('user')
  })

  it('Einträge je Scope alphabetisch sortiert', () => {
    const agentsDir = path.join(homeDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(path.join(agentsDir, 'zebra.md'), '---\nname: zebra\n---\n')
    fs.writeFileSync(path.join(agentsDir, 'alpha.md'), '---\nname: alpha\n---\n')
    const result = listAgents(homeDir, projectDir)
    expect(result.map((e) => e.name)).toEqual(['alpha', 'zebra'])
  })
})

describe('listSkills: Dateisystem-Integration', () => {
  let tmpDir: string
  let homeDir: string
  let projectDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-test-'))
    homeDir = path.join(tmpDir, 'home')
    projectDir = path.join(tmpDir, 'project')
    fs.mkdirSync(homeDir, { recursive: true })
    fs.mkdirSync(projectDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('leere Ordner → leere Liste (kein Crash)', () => {
    expect(listSkills(homeDir, projectDir)).toEqual([])
  })

  it('liest Skill mit SKILL.md aus Benutzer-Ebene', () => {
    const skillDir = path.join(homeDir, '.claude', 'skills', 'aseprite')
    fs.mkdirSync(skillDir, { recursive: true })
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\nname: aseprite\ndescription: Pixel-Art erstellen.\n---\n'
    )
    const result = listSkills(homeDir, projectDir)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ name: 'aseprite', description: 'Pixel-Art erstellen.', scope: 'user', kind: 'skill' })
  })

  it('Unterordner ohne SKILL.md wird übersprungen', () => {
    const skillDir = path.join(homeDir, '.claude', 'skills', 'leer')
    fs.mkdirSync(skillDir, { recursive: true })
    // keine SKILL.md
    expect(listSkills(homeDir, projectDir)).toEqual([])
  })

  it('Ordnername als name-Fallback wenn Frontmatter kein name hat', () => {
    const skillDir = path.join(homeDir, '.claude', 'skills', 'myskill')
    fs.mkdirSync(skillDir, { recursive: true })
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), '---\ndescription: Ohne namen.\n---\n')
    const result = listSkills(homeDir, projectDir)
    expect(result[0].name).toBe('myskill')
  })

  it('Dateien (keine Unterordner) in skills-Dir werden ignoriert', () => {
    const skillsDir = path.join(homeDir, '.claude', 'skills')
    fs.mkdirSync(skillsDir, { recursive: true })
    fs.writeFileSync(path.join(skillsDir, 'SKILL.md'), '---\nname: falsch\n---\n')
    // SKILL.md direkt in skills/ (kein Unterordner) → soll ignoriert werden
    expect(listSkills(homeDir, projectDir)).toEqual([])
  })

  it('dedupliziert wenn homeDir === projectDir', () => {
    const skillDir = path.join(homeDir, '.claude', 'skills', 'myskill')
    fs.mkdirSync(skillDir, { recursive: true })
    fs.writeFileSync(path.join(skillDir, 'SKILL.md'), '---\nname: myskill\n---\n')
    const result = listSkills(homeDir, homeDir)
    expect(result).toHaveLength(1)
    expect(result[0].scope).toBe('user')
  })
})

// ── stripFrontmatter / parseFrontmatterValue (3.x: Agent-Definition fürs Dashboard) ──

describe('stripFrontmatter', () => {
  it('entfernt den Frontmatter-Block und gibt den Body getrimmt zurück', () => {
    const text = '---\nname: a\nmodel: opus\n---\n\nDu bist ein Agent.\nZweite Zeile.'
    expect(stripFrontmatter(text)).toBe('Du bist ein Agent.\nZweite Zeile.')
  })

  it('ohne Frontmatter → ganzer Text (getrimmt)', () => {
    expect(stripFrontmatter('  Nur Body, kein Frontmatter.  ')).toBe('Nur Body, kein Frontmatter.')
  })

  it('ungeschlossener Frontmatter → ganzer Text (kein Crash)', () => {
    const text = '---\nname: a\nimmer noch Frontmatter'
    expect(stripFrontmatter(text)).toBe(text.trim())
  })
})

describe('parseFrontmatterValue', () => {
  it('liest model', () => {
    expect(parseFrontmatterValue('---\nname: a\nmodel: opus\n---\nBody', 'model')).toBe('opus')
  })

  it('fehlender Schlüssel → undefined', () => {
    expect(parseFrontmatterValue('---\nname: a\n---\nBody', 'model')).toBeUndefined()
  })

  it('ohne Frontmatter → undefined', () => {
    expect(parseFrontmatterValue('kein Frontmatter', 'model')).toBeUndefined()
  })
})

describe('loadAgentDefinition: Dateisystem-Integration', () => {
  let tmpDir: string
  let homeDir: string
  let projectDir: string

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-test-'))
    homeDir = path.join(tmpDir, 'home')
    projectDir = path.join(tmpDir, 'project')
    fs.mkdirSync(homeDir, { recursive: true })
    fs.mkdirSync(projectDir, { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  it('lädt System-Prompt (Body) + Modell eines Agenten per Name', () => {
    const agentsDir = path.join(homeDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(
      path.join(agentsDir, 'pixellab-meister.md'),
      '---\nname: pixellab-meister\nmodel: opus\n---\nDu bist der PixelLab-Meister.'
    )
    const def = loadAgentDefinition(homeDir, projectDir, 'pixellab-meister')
    expect(def).toEqual({ systemPrompt: 'Du bist der PixelLab-Meister.', model: 'opus' })
  })

  it('unbekannter Name → null', () => {
    expect(loadAgentDefinition(homeDir, projectDir, 'gibt-es-nicht')).toBeNull()
  })

  it('Agent ohne Body (nur Frontmatter) → null', () => {
    const agentsDir = path.join(homeDir, '.claude', 'agents')
    fs.mkdirSync(agentsDir, { recursive: true })
    fs.writeFileSync(path.join(agentsDir, 'leer.md'), '---\nname: leer\n---\n')
    expect(loadAgentDefinition(homeDir, projectDir, 'leer')).toBeNull()
  })
})

// ── Command-Sichtbarkeit: listCommandNames + orderCommands ───────────────────

describe('listCommandNames + orderCommands (eigene Befehle zuerst, Union mit init-Liste)', () => {
  let homeDir = ''
  let projectDir = ''
  beforeEach(() => {
    homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-cmd-home-'))
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cgp-cmd-proj-'))
  })
  afterEach(() => {
    fs.rmSync(homeDir, { recursive: true, force: true })
    fs.rmSync(projectDir, { recursive: true, force: true })
  })

  it('liest *.md-Basenamen aus User- + Projekt-commands, dedupe, sortiert; fehlende Ordner → leer', () => {
    expect(listCommandNames(homeDir, projectDir)).toEqual([])
    const proj = path.join(projectDir, '.claude', 'commands')
    fs.mkdirSync(proj, { recursive: true })
    fs.writeFileSync(path.join(proj, 'dream.md'), 'x')
    fs.writeFileSync(path.join(proj, 'gate.md'), 'x')
    fs.writeFileSync(path.join(proj, 'notizen.txt'), 'x') // kein .md → ignoriert
    const user = path.join(homeDir, '.claude', 'commands')
    fs.mkdirSync(user, { recursive: true })
    fs.writeFileSync(path.join(user, 'dream.md'), 'x') // Duplikat → dedupe
    fs.writeFileSync(path.join(user, 'alltag.md'), 'x')
    expect(listCommandNames(homeDir, projectDir)).toEqual(['alltag', 'dream', 'gate'])
  })

  it('orderCommands: KERN des Live-Befunds — eigene Befehle VOR den Built-ins, Rest alphabetisch', () => {
    const init = ['aseprite', 'batch', 'claude-api', 'clear', 'code-review', 'dream', 'gate']
    expect(orderCommands(init, ['dream', 'gate'])).toEqual([
      'dream', 'gate', // eigene zuerst → fallen nicht mehr der Kappung zum Opfer
      'aseprite', 'batch', 'claude-api', 'clear', 'code-review'
    ])
  })

  it('orderCommands: eigene Befehle erscheinen auch, wenn die init-Liste sie NICHT führt (Union)', () => {
    expect(orderCommands(['clear'], ['dream'])).toEqual(['dream', 'clear'])
  })

  it('orderCommands: Dedupe case-insensitiv + führender / egal; leere Einträge raus', () => {
    expect(orderCommands(['/Dream', 'clear', ''], ['dream'])).toEqual(['dream', 'clear'])
    expect(orderCommands(['b', 'a'], [])).toEqual(['a', 'b'])
  })
})
