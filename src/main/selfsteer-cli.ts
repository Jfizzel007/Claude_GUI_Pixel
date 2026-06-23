// 7.25b/2: Headless-Einstieg in den autonomen Self-Steering-Loop (G5.5) — OHNE Electron/GUI, für geplante
// (Nacht-)Läufe. Fährt DENSELBEN geprüften `runAgenticLoop` wie die GUI („eine Wahrheit"): Decider → Builder
// → Gate → Reviewer → 1× Korrektur. Voraussetzung: der Rechner ist an + das Max-Abo-Login ist vorhanden
// (das SDK denkt sonst nicht). Default ist SICHER: **kein** Auto-Merge — verifizierte Schritte bleiben auf
// einem Branch + Audit-Trail liegen, der Mensch merged morgens (`--apply` mergt nur bei echtem Gate + Review).
//
// Aufruf (nach `npm run build:cli`):
//   node out/cli/selfsteer-cli.cjs --goal "<Ziel>" [--cwd <Projektpfad>] [--max-steps N] [--apply]
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as selfsteer from './selfsteer'
import * as brainfs from './brain-fs'
import { loadAgentDefinition } from './catalog'
import { BUILDER_DISABLED, READ_ONLY_DISABLED, runAgenticLoop } from './selfsteer-agentic'
import type { SelfSteerEvent } from '../shared/agent'

interface CliArgs {
  goal: string
  cwd: string
  maxSteps: number
  minutes: number // 0 = kein Zeitlimit
  apply: boolean
  help: boolean
}

function parseArgs(argv: string[]): CliArgs {
  const a: CliArgs = { goal: '', cwd: process.cwd(), maxSteps: 8, minutes: 0, apply: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i]
    if (t === '--help' || t === '-h') a.help = true
    else if (t === '--apply') a.apply = true
    else if (t === '--goal') a.goal = argv[++i] ?? ''
    else if (t === '--cwd') a.cwd = argv[++i] ?? a.cwd
    else if (t === '--max-steps') a.maxSteps = Math.max(1, parseInt(argv[++i] ?? '8', 10) || 8)
    else if (t === '--minutes') a.minutes = Math.max(0, parseInt(argv[++i] ?? '0', 10) || 0)
  }
  return a
}

function log(msg: string): void {
  process.stdout.write(msg + '\n')
}

function printUsage(): void {
  log('Headless Self-Steering (G5.5) — autonomer Selbst-Verbesserungs-Lauf ohne GUI.')
  log('')
  log('  node out/cli/selfsteer-cli.cjs --goal "<Ziel>" [Optionen]')
  log('')
  log('  --goal "<text>"   Pflicht: das Ziel des Laufs (was verbessert werden soll).')
  log('  --cwd <pfad>      Ziel-Projekt (Default: aktuelles Verzeichnis). Dessen Git-Repo wird umgebaut.')
  log('  --max-steps N     max. autonome Schritte (Default 8).')
  log('  --minutes N       weiches Zeitlimit: nach N Minuten zwischen zwei Schritten sauber stoppen (0 = kein Limit).')
  log('  --apply           verifizierte Schritte nach dem Lauf mergen (nur bei echtem Gate + Review≠FAIL).')
  log('                    OHNE --apply (Default): Branch + Audit bleiben liegen, Mensch merged manuell.')
  log('  -h, --help        diese Hilfe.')
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printUsage()
    process.exit(0)
  }
  if (!args.goal.trim()) {
    log('FEHLER: --goal fehlt.\n')
    printUsage()
    process.exit(2)
  }

  const home = os.homedir()
  // GUI-Repo (hält app-brain/ + .claude/agents/): aus dem Ort des CLI-Bundles bzw. dem cwd ableiten.
  const appRoot = brainfs.appRepoRoot([path.join(__dirname, '..', '..'), process.cwd()])
  if (!appRoot) {
    log('FEHLER: GUI-Repo (mit package.json + .git) nicht gefunden — vom Projektordner aus starten.')
    process.exit(1)
  }
  // Ziel-Repo = Git-Repo des gewählten Ordners; sonst das GUI-Repo selbst (Selbst-Steering).
  const targetCwd = path.resolve(args.cwd)
  const repo = selfsteer.repoToplevel(targetCwd) ?? appRoot
  if (!selfsteer.isClean(repo)) {
    log(`FEHLER: Ziel-Repo hat uncommittete Änderungen — erst committen/stashen:\n  ${repo}`)
    process.exit(1)
  }
  const baseBranch = selfsteer.currentBranch(repo)

  // Audit-Trail (gitignored: .selfsteer-runs/) — Events-JSONL + Abschluss-Summary.
  const id = Date.now().toString(36).slice(-6)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const auditDir = path.join(appRoot, '.selfsteer-runs')
  fs.mkdirSync(auditDir, { recursive: true })
  const eventsPath = path.join(auditDir, `${stamp}-${id}.events.jsonl`)
  const summaryPath = path.join(auditDir, `${stamp}-${id}.json`)
  const eventsFd = fs.openSync(eventsPath, 'a')

  const deadline = args.minutes > 0 ? Date.now() + args.minutes * 60_000 : undefined

  log('▶ Headless Self-Steering')
  log(`  Ziel:   ${args.goal}`)
  log(`  Repo:   ${repo}  (Basis: ${baseBranch}, max ${args.maxSteps} Schritte${deadline ? `, ≤ ${args.minutes} min` : ''})`)
  log(`  Apply:  ${args.apply ? 'JA — mergt bei Erfolg' : 'nein — Branch bleibt zum Review (sicher)'}`)
  log(`  Audit:  ${auditDir}`)

  let wt: selfsteer.Worktree
  try {
    wt = selfsteer.prepareWorktree(repo, args.goal, id)
  } catch (e) {
    fs.closeSync(eventsFd)
    log('FEHLER prepareWorktree: ' + (e instanceof Error ? e.message : String(e)))
    process.exit(1)
  }

  const session = { abort: new AbortController(), stopped: false }
  const builder = loadAgentDefinition(home, appRoot, 'builder')
  const reviewer = loadAgentDefinition(home, appRoot, 'reviewer')
  const decider = loadAgentDefinition(home, appRoot, 'decider')

  const onEvent = (e: SelfSteerEvent): void => {
    try {
      fs.writeSync(eventsFd, JSON.stringify(e) + '\n')
    } catch {
      // Audit-Schreibfehler darf den Lauf nicht stören.
    }
    if (e.kind === 'step') {
      const at = e.attempt ? ` (Versuch ${e.attempt})` : ''
      const v = e.verdict ? ` — ${e.verdict.toUpperCase()}` : ''
      log(`  [Schritt ${e.index}] ${e.phase}${at}${v}: ${e.title}`)
    } else if (e.kind === 'phase') {
      log(`  » ${e.phase}`)
    }
  }

  // Ctrl-C / SIGTERM → sauberer Abbruch (der Loop räumt auf den letzten verifizierten Stand zurück).
  const stop = (): void => {
    session.stopped = true
    session.abort.abort()
    log('\n⏹ Abbruch angefordert …')
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)

  let outcome
  try {
    outcome = await runAgenticLoop({
      repo,
      worktreeDir: wt.dir,
      branch: wt.branch,
      baseBranch,
      goal: args.goal,
      core: brainfs.readAppBrainCore([appRoot]), // Builder
      reviewerBrain: brainfs.readBrainContext(wt.dir, home, [appRoot]), // 7.21 Lessons-Karten
      // Decider: Kern + Gehirn-KARTE (map-only, audience='autonomous' → keine „öffne per Read"-Einladung).
      deciderBrain: brainfs.readBrainContext(wt.dir, home, [appRoot], args.goal, 'autonomous'),
      builder,
      reviewer,
      decider,
      builderDisabled: BUILDER_DISABLED,
      readOnlyDisabled: READ_ONLY_DISABLED,
      session,
      onEvent,
      maxSteps: args.maxSteps,
      deadline
    })
  } finally {
    session.abort.abort()
    fs.closeSync(eventsFd)
  }

  selfsteer.resetHard(wt.dir, outcome.lastGoodRef) // Branch = nur verifizierte Schritte
  const fin = selfsteer.finalizeLoop({
    completed: outcome.completed,
    stoppedAt: outcome.stoppedAt,
    reason: outcome.reason,
    emptyReason: 'Kein Schritt verifiziert.'
  })

  const diff = !fin.discard ? selfsteer.getDiff(repo, wt.branch, baseBranch) : ''
  let applied = false
  let applyErr = ''
  let applyBlocked = ''

  if (fin.discard) {
    log(`\n✗ Nichts verifiziert (${outcome.reason ?? 'kein Schritt'}). Worktree + Branch werden verworfen.`)
    selfsteer.discard(repo, wt.dir, wt.branch)
  } else if (args.apply) {
    // Headless-Apply ist UNBEAUFSICHTIGT → exakt so streng wie der GUI-AUTO-Apply: die Leitplanken werden
    // im Code erzwungen (nicht nur im Prompt), und es gibt KEIN „force" wie beim manuellen GUI-Apply
    // (nachts bestätigt niemand bewusst). Secrets nie · echtes Gate Pflicht (7.23) · Reviewer strikt PASS ·
    // keine Schutzpfade (die Autonomie darf ihre eigenen Leitplanken/Build nicht autonom mergen).
    if (selfsteer.touchesSecrets(diff)) applyBlocked = 'Diff berührt Secrets (.env*/.mcp.json) — niemals anwendbar.'
    else if (!outcome.gated) applyBlocked = 'kein echtes Gate gelaufen (kein verify/build im Ziel-Projekt).'
    else if (outcome.verdict !== 'pass') applyBlocked = `Reviewer nicht PASS (${(outcome.verdict ?? 'unknown').toUpperCase()}).`
    else if (selfsteer.touchesProtectedPaths(diff))
      applyBlocked = 'Diff berührt Schutzpfade (Self-Steering/Build) — headless nicht auto-mergebar.'

    if (applyBlocked) {
      log(`\n⚠ --apply blockiert: ${applyBlocked}\n  Branch ${wt.branch} bleibt zum manuellen Review.`)
    } else {
      const r = selfsteer.applyChange(repo, wt.branch, wt.dir, `self-steer (headless): ${args.goal}`, baseBranch)
      applied = r.merged
      applyErr = r.err
      if (applied) {
        log(`\n✔ ${outcome.completed} Schritt(e) nach ${baseBranch} gemergt${r.pushed ? ' + gepusht' : ` (Push fehlgeschlagen: ${r.err})`}.`)
      } else {
        log(`\n✗ Apply fehlgeschlagen (${baseBranch} unberührt): ${r.err}`)
        log(`  Branch ${wt.branch} bleibt zum manuellen Review.`)
      }
    }
  } else {
    // Branch BEHALTEN, aber den Worktree FREIGEBEN (wie der In-Process-Auto-Loop). Sonst bleibt der Branch
    // ausgecheckt und die GUI-Review-Queue kann ihn nicht anwenden (`applyBranch` → `git worktree add`
    // scheitert mit „branch already used by worktree"). Der Branch bleibt voll inspizier-/mergebar.
    selfsteer.keepBranchReleaseWorktree(repo, wt.dir)
    log(`\n✔ ${outcome.completed} Schritt(e) verifiziert auf Branch ${wt.branch} (kein Auto-Merge).`)
    log(`  Review:   git -C "${repo}" diff ${baseBranch}..${wt.branch}`)
    log(`  Anwenden: GUI-Review-Queue „✓ Anwenden"  oder  git -C "${repo}" merge ${wt.branch}`)
  }

  const summary = {
    when: new Date().toISOString(),
    goal: args.goal,
    repo,
    baseBranch,
    branch: fin.discard ? null : wt.branch,
    outcome: applied ? 'applied' : fin.discard ? (outcome.gateOk === false ? 'gatefail' : 'discarded') : 'awaiting-review',
    completed: outcome.completed,
    stoppedAt: outcome.stoppedAt ?? null,
    reason: outcome.reason ?? null,
    verdict: outcome.verdict ?? null,
    gated: outcome.gated ?? null,
    applied,
    applyErr: applyErr || null,
    applyBlocked: applyBlocked || null,
    perStep: outcome.perStep,
    eventsFile: path.basename(eventsPath),
    diffStat: diff.slice(0, 20000),
    reviewNote: outcome.reviewNote ?? null
  }
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2))
  log(`\n📋 Audit-Summary: ${summaryPath}`)

  // Exit-Code: 0 = etwas verifiziert (Review/Apply), 1 = nichts verifiziert (für Scheduler erkennbar).
  process.exit(fin.discard ? 1 : 0)
}

main().catch((e) => {
  process.stderr.write('FATAL: ' + (e instanceof Error ? (e.stack ?? e.message) : String(e)) + '\n')
  process.exit(1)
})
