// Visuelle Selbst-Verifikation (Slice 1): startet die GEBAUTE Electron-App programmgesteuert via Playwright
// (_electron — echtes Fenster/IPC) und schreibt Screenshots der Kern-Tabs als PNG. Das ist das „Sehen"-
// Primitiv: erst damit kann ein Mensch ODER ein Vision-Reviewer beurteilen, ob eine UI-Änderung WIRKLICH
// gut aussieht (das Gate prüft nur typecheck/lint/Tests, ui-verify nur Struktur via data-verify — kein Pixel).
//
// Lauf: `npm run shot` (baut + schießt). Optionale Argumente:
//   --out <dir>   Zielordner (Default: .ui-shots/ im Repo)
//   --dark        zusätzlich einen Dunkel-Modus-Schuss des Dashboards
// Voraussetzung: `npm run build` lief (out/). Exit 0 = mindestens ein PNG geschrieben, 1 = Fehler.
import { _electron as electron } from 'playwright-core'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// Args defensiv lesen (kein Framework): --out <dir> und --dark.
const argv = process.argv.slice(2)
const outArg = (() => {
  const i = argv.indexOf('--out')
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null
})()
const wantDark = argv.includes('--dark')
const isAbs = (p) => /^[A-Za-z]:[\\/]|^[\\/]/.test(p)
const outDir = outArg ? (isAbs(outArg) ? outArg : join(root, outArg)) : join(root, '.ui-shots')
// --app <dir>: die App aus diesem (gebauten) Ordner starten statt aus dem Haupt-Repo — so kann ein Lauf-
// Worktree (Self-Steering) geschossen werden, dessen `out/` bereits gebaut ist. Default = Haupt-Repo (root).
const appArg = (() => {
  const i = argv.indexOf('--app')
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null
})()
const appDir = appArg ? (isAbs(appArg) ? appArg : join(root, appArg)) : root

// Welche Tabs geschossen werden: Anzeige-Name → Navigations-Selektor + Warte-Selektor (die View selbst).
// Dashboard ist der Boot-Tab (kein Klick nötig); der Rest wird über `[data-verify="tab-<name>"]` angesteuert.
const SHOTS = [
  { name: 'dashboard', nav: null, ready: '[data-verify="chat"]' },
  { name: 'selfsteer', nav: '[data-verify="tab-selfsteer"]', ready: '[data-verify="selfsteer"]' },
  { name: 'gehirn', nav: '[data-verify="tab-gehirn"]', ready: '[data-verify="gehirn"]' }
]

// Eigener userData-Ordner → der echte App-Zustand (Sessions/Verlauf) wird nicht berührt (wie ui-verify).
const userDataDir = mkdtempSync(join(tmpdir(), 'cgp-uishot-'))

// VSCode/Electron-Terminals vererben ELECTRON_RUN_AS_NODE=1 → Electron startet als reines Node (kein Fenster);
// nur fürs Kind entfernen, damit Playwright andocken kann (gleiche Behandlung wie in ui-verify.mjs).
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

mkdirSync(outDir, { recursive: true })

let written = 0
const app = await electron.launch({ args: ['.', `--user-data-dir=${userDataDir}`], cwd: appDir, env })
try {
  const page = await app.firstWindow()
  await page.waitForSelector('[data-verify="main"]', { timeout: 30000 })

  async function shot(name) {
    const file = join(outDir, `${name}.png`)
    await page.screenshot({ path: file })
    written++
    console.log(`📸 ${name} → ${file}`)
  }

  for (const s of SHOTS) {
    if (s.nav) await page.click(s.nav)
    await page.waitForSelector(s.ready, { timeout: 10000 }).catch(() => {}) // best-effort: nie wegen einer View abbrechen
    await shot(s.name)
  }

  // Optional: Dunkel-Modus des Dashboards (beweist den Paletten-Wechsel visuell) — über den ECHTEN Toggle.
  if (wantDark) {
    await page.click('[data-verify="tab-dashboard"]').catch(() => {})
    await page.click('[data-verify="dark-toggle"]').catch(() => {})
    await page.waitForFunction(() => document.body.classList.contains('dark'), null, { timeout: 5000 }).catch(() => {})
    await shot('dashboard-dark')
    await page.click('[data-verify="dark-toggle"]').catch(() => {}) // zurück auf hell (sauberer Endzustand)
  }
} finally {
  await app.close()
  rmSync(userDataDir, { recursive: true, force: true })
}

console.log(written > 0 ? `\n✓ ${written} Screenshot(s) in ${outDir}` : '\n✖ Kein Screenshot geschrieben.')
process.exit(written > 0 ? 0 : 1)
