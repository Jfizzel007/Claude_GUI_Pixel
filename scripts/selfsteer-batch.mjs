// 7.x Backlog-Treiber (Dauer-Test): fährt das Headless-Self-Steering-CLI NACHEINANDER gegen mehrere fokussierte
// Ziele (scripts/selfsteer-goals.txt), bis das Gesamt-Zeitbudget aufgebraucht ist. KEIN Auto-Merge — jeder Lauf
// hinterlässt einen self-steer/*-Branch + Audit (.selfsteer-runs/) zum Morgen-Review. Quota-/Fail-bewusst:
// nach mehreren ergebnislosen Läufen in Folge (evtl. Max-Abo-Ratelimit / nichts mehr zu tun) wird frühzeitig
// gestoppt. Voraussetzung: `npm run build:cli` lief (out/cli/selfsteer-cli.cjs).
//
// Lauf: node scripts/selfsteer-batch.mjs --minutes 120 [--cwd <repo>] [--goals <datei>] [--per-goal 25] [--max-steps 12]
import { spawn } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const arg = (name, def) => {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def
}
const totalMin = Math.max(1, parseInt(arg('--minutes', '120'), 10) || 120)
const perGoalMin = Math.max(2, parseInt(arg('--per-goal', '25'), 10) || 25)
const maxSteps = Math.max(1, parseInt(arg('--max-steps', '12'), 10) || 12)
const cwd = arg('--cwd', root)
const goalsFile = arg('--goals', join(root, 'scripts', 'selfsteer-goals.txt'))
const MAX_DRY = 3 // ergebnislose Läufe in Folge → Stopp (evtl. Rate-Limit / nichts mehr zu tun)

const cli = join(root, 'out', 'cli', 'selfsteer-cli.cjs')
if (!existsSync(cli)) {
  console.error('CLI nicht gebaut — erst `npm run build:cli`. Erwartet:', cli)
  process.exit(2)
}
if (!existsSync(goalsFile)) {
  console.error('Goals-Datei fehlt:', goalsFile)
  process.exit(2)
}
const goals = readFileSync(goalsFile, 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter((s) => s && !s.startsWith('#'))
if (!goals.length) {
  console.error('Keine Ziele in', goalsFile)
  process.exit(2)
}

const log = (...a) => console.log('\n[batch]', ...a)
const runGoal = (goal, capMin) =>
  new Promise((resolve) => {
    const p = spawn(
      process.execPath,
      [cli, '--goal', goal, '--cwd', cwd, '--minutes', String(capMin), '--max-steps', String(maxSteps)],
      { stdio: 'inherit' }
    )
    p.on('exit', (code) => resolve(code ?? 1))
    p.on('error', () => resolve(1))
  })

const startedAt = Date.now()
const deadline = startedAt + totalMin * 60000
log(`Start: ${goals.length} Ziele · Gesamt-Budget ${totalMin} min · je Ziel ≤ ${perGoalMin} min · max ${maxSteps} Schritte · cwd=${cwd} · KEIN Auto-Merge.`)

const results = []
let dry = 0
for (let i = 0; i < goals.length; i++) {
  const remainingMs = deadline - Date.now()
  if (remainingMs < 2 * 60000) {
    log('Zeitbudget aufgebraucht — Stopp.')
    break
  }
  if (dry >= MAX_DRY) {
    log(`${MAX_DRY}× ergebnislos in Folge (evtl. Rate-Limit oder nichts mehr zu tun) — Stopp.`)
    break
  }
  const capMin = Math.max(2, Math.min(perGoalMin, Math.floor(remainingMs / 60000)))
  log(`Ziel ${i + 1}/${goals.length} (≤ ${capMin} min): ${goals[i].slice(0, 90)}…`)
  const code = await runGoal(goals[i], capMin)
  const ok = code === 0
  results.push({ goal: goals[i], ok })
  if (ok) {
    dry = 0
    log(`✓ Ziel ${i + 1}: etwas verifiziert → Branch erstellt (zum Review).`)
  } else {
    dry++
    log(`✗ Ziel ${i + 1}: nichts verifiziert (exit ${code}).`)
  }
}

const usedMin = Math.round((Date.now() - startedAt) / 60000)
const okN = results.filter((r) => r.ok).length
log(`FERTIG nach ~${usedMin} min. ${okN}/${results.length} Läufe mit Ergebnis (Branches zum Review).`)
console.log(`\nReview:  git -C "${cwd}" branch --list "self-steer/*"`)
console.log(`Audits:  ${join(root, '.selfsteer-runs')}  (je Lauf eine *.json)`)
