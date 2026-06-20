import { describe, it, expect } from 'vitest'
import { buildOnboardingStatus, gitignoreCoversEnv, vaultIndexStub, planStub } from './onboarding'
import type { OnboardingInput } from './onboarding'

const base: OnboardingInput = {
  isGitRepo: true,
  isGui: false,
  hasVault: false,
  hasClaudeMd: false,
  hasClaudeDir: false,
  hasNpmGate: false,
  customGateSet: false,
  gateHints: [],
  envExists: false,
  envIgnored: false
}

describe('FP.5: buildOnboardingStatus', () => {
  it('nacktes Fremd-Git-Repo → applicable', () => {
    expect(buildOnboardingStatus(base).applicable).toBe(true)
  })

  it('respektiert vorhandenes Setup (vault ODER CLAUDE.md ODER .claude) → NICHT applicable', () => {
    expect(buildOnboardingStatus({ ...base, hasVault: true }).applicable).toBe(false)
    expect(buildOnboardingStatus({ ...base, hasClaudeMd: true }).applicable).toBe(false)
    expect(buildOnboardingStatus({ ...base, hasClaudeDir: true }).applicable).toBe(false)
  })

  it('GUI selbst oder kein Git-Repo → NICHT applicable', () => {
    expect(buildOnboardingStatus({ ...base, isGui: true }).applicable).toBe(false)
    expect(buildOnboardingStatus({ ...base, isGitRepo: false }).applicable).toBe(false)
  })

  it('gateSuggestion: nur ohne npm-Gate UND ohne Custom-Gate UND mit Profil-Hint', () => {
    expect(buildOnboardingStatus({ ...base, gateHints: ['pytest'] }).gateSuggestion).toBe('pytest')
    expect(buildOnboardingStatus({ ...base, gateHints: ['pytest'], hasNpmGate: true }).gateSuggestion).toBeNull()
    expect(buildOnboardingStatus({ ...base, gateHints: ['pytest'], customGateSet: true }).gateSuggestion).toBeNull()
    expect(buildOnboardingStatus({ ...base }).gateSuggestion).toBeNull() // keine Hints
  })

  it('envWarning: nur wenn .env existiert und NICHT ignoriert', () => {
    expect(buildOnboardingStatus({ ...base, envExists: true, envIgnored: false }).envWarning).toBe(true)
    expect(buildOnboardingStatus({ ...base, envExists: true, envIgnored: true }).envWarning).toBe(false)
    expect(buildOnboardingStatus({ ...base, envExists: false }).envWarning).toBe(false)
  })
})

describe('FP.5: gitignoreCoversEnv', () => {
  it('erkennt .env-Abdeckung, ignoriert Kommentare/Leerzeilen', () => {
    expect(gitignoreCoversEnv('node_modules\n.env\n')).toBe(true)
    expect(gitignoreCoversEnv('.env.local\n')).toBe(true) // .env-Präfix
    expect(gitignoreCoversEnv('# .env\nnode_modules\n')).toBe(false) // nur Kommentar
    expect(gitignoreCoversEnv('node_modules\ndist\n')).toBe(false)
  })
})

describe('FP.5: Stubs', () => {
  it('vaultIndexStub + planStub enthalten den Projektnamen + Marker', () => {
    expect(vaultIndexStub('MeinSpiel')).toContain('MeinSpiel')
    expect(vaultIndexStub('MeinSpiel')).toContain('Index')
    expect(planStub('MeinSpiel')).toContain('# Plan — MeinSpiel')
    expect(planStub('MeinSpiel')).toContain('[ ]')
  })
})
