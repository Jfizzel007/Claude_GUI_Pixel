// FP.5: Onboarding-Logik für FREMD-Projekte — REIN/testbar (kein FS/Electron; FS-Sammeln lebt in ipc.ts).
// Kernregel (User-Wunsch): VORHANDENES Setup respektieren. Hat ein Ordner bereits `vault/` ODER `CLAUDE.md`
// ODER `.claude/` (z. B. via Prompt-Master eingerichtet) → NICHT `applicable` (kein Banner, nichts anbieten,
// nie überschreiben). Der Assistent meldet sich NUR bei einem „nackten" Fremd-Git-Repo und schlägt dort
// ausschließlich FEHLENDE, sichere Bausteine vor (alles opt-in im Renderer).
import type { OnboardingStatus } from '../shared/agent'

/** Eingabe für die reine Onboarding-Entscheidung (FS-Fakten werden in ipc.ts gesammelt). */
export interface OnboardingInput {
  isGitRepo: boolean
  isGui: boolean // die GUI selbst → nie Onboarding
  hasVault: boolean
  hasClaudeMd: boolean
  hasClaudeDir: boolean
  hasNpmGate: boolean // package.json hat verify/build (deriveGateSteps nicht leer)
  customGateSet: boolean // für dieses Repo ist bereits ein Custom-Gate gesetzt
  gateHints: string[] // Gate-Vorschläge aus dem Projekt-Profil (FP.1)
  envExists: boolean // eine `.env`(.*) liegt im Projekt
  envIgnored: boolean // `.env` ist in `.gitignore` abgedeckt
}

/**
 * FP.5: Entscheidet (rein), ob der Onboarding-Assistent erscheint und welche FEHLENDEN Bausteine er anbietet.
 * `applicable` ist NUR true für ein nacktes Fremd-Git-Repo (kein vault/CLAUDE.md/.claude) — vorhandenes Setup
 * wird respektiert. `gateSuggestion` nur, wenn weder npm-Gate noch Custom-Gate da ist und das Profil einen
 * Hinweis liefert. `envWarning` nur, wenn `.env` existiert, aber nicht ignoriert ist.
 */
export function buildOnboardingStatus(i: OnboardingInput): OnboardingStatus {
  const managed = i.hasVault || i.hasClaudeMd || i.hasClaudeDir
  return {
    applicable: i.isGitRepo && !i.isGui && !managed,
    hasVault: i.hasVault,
    hasClaudeMd: i.hasClaudeMd,
    hasClaudeDir: i.hasClaudeDir,
    gateSuggestion: !i.hasNpmGate && !i.customGateSet && i.gateHints.length > 0 ? i.gateHints[0] : null,
    envWarning: i.envExists && !i.envIgnored
  }
}

/** FP.5: minimaler `vault/index.md`-Stub (nur falls vault/ fehlt + vom Menschen bestätigt). */
export function vaultIndexStub(projectName: string): string {
  return (
    `# ${projectName} — Projekt-Gehirn (Index)\n\n` +
    '> Von der GUI angelegt (FP.5 Onboarding). „Index zuerst": hier je Seite ein Einzeiler + `[[Wikilink]]`.\n\n' +
    '## Lessons Learned\n\n## Entscheidungen\n'
  )
}

/** FP.5: minimaler `PLAN.md`-Stub (nur falls PLAN.md fehlt + bestätigt). */
export function planStub(projectName: string): string {
  return (
    `# Plan — ${projectName}\n\n` +
    '> Von der GUI angelegt (FP.5 Onboarding). Nächste Schritte als `[ ]` eintragen (verifizierbar, klein).\n\n' +
    '- [ ] (erster Schritt)\n'
  )
}

/** FP.5: einfache `.gitignore`-Abdeckungsprüfung für `.env` (Zeile beginnt mit `.env`, kommentarfrei). Rein. */
export function gitignoreCoversEnv(gitignoreText: string): boolean {
  return gitignoreText
    .split('\n')
    .map((l) => l.trim())
    .some((l) => l !== '' && !l.startsWith('#') && (l === '.env' || l.startsWith('.env')))
}
