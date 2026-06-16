// 7.18: Agent-native UI-Verifikation. Startet die GEBAUTE Electron-App programmgesteuert via Playwright
// (_electron — echtes window.api/IPC, kein Mock) und prüft UI-INVARIANTEN über `data-verify`-Attribute,
// statt das Fenster zu screenshotten und Pixel zu raten. Voraussetzung: `npm run build` lief (out/).
//
// Lauf: `npm run test:ui` (baut + verifiziert). Exit 0 = alle Invarianten grün, 1 = Verletzung.
import { _electron as electron } from 'playwright-core'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const checks = []
function check(name, ok) {
  checks.push({ name, ok: !!ok })
  console.log(`${ok ? '✓' : '✖'} ${name}`)
}

// Eigener userData-Ordner → der echte App-Zustand (Sessions/Verlauf) wird nicht berührt.
const userDataDir = mkdtempSync(join(tmpdir(), 'cgp-uiverify-'))

// VSCode/Electron-Terminals vererben ELECTRON_RUN_AS_NODE=1 → Electron startet als reines Node
// (electron.app undefined, kein Fenster) und Playwright kann nicht andocken. Nur fürs Kind entfernen.
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({ args: ['.', `--user-data-dir=${userDataDir}`], cwd: root, env })
try {
  const page = await app.firstWindow()
  await page.waitForSelector('[data-verify="main"]', { timeout: 30000 })

  // Invariante 1: Boot landet auf dem Dashboard-Tab.
  check('bootet auf Tab "dashboard"', (await page.getAttribute('[data-verify="main"]', 'data-verify-tab')) === 'dashboard')

  // Invariante 2: Der Chat ist beim Start NICHT im Streaming-Zustand.
  check(
    'Chat startet nicht im Streaming-Zustand',
    (await page.getAttribute('[data-verify="chat"]', 'data-verify-streaming')) === 'false'
  )

  // Invariante 3: Navigation zu Self-Steering wechselt den Tab …
  await page.click('[data-verify="tab-selfsteer"]')
  await page.waitForSelector('[data-verify="selfsteer"]', { timeout: 10000 })
  check('Klick auf Self-Steering setzt Tab "selfsteer"', (await page.getAttribute('[data-verify="main"]', 'data-verify-tab')) === 'selfsteer')

  // Invariante 4: … und der Self-Steering-Zustandsautomat (7.15) startet in Phase "idle".
  check(
    'Self-Steering startet in Phase "idle"',
    (await page.getAttribute('[data-verify="selfsteer"]', 'data-verify-phase')) === 'idle'
  )

  // Invariante 5 (7.23): Self-Steering zeigt eine Ziel-Repo-Anzeige (Projekt vs. GUI).
  check('Self-Steering zeigt das Ziel-Repo', (await page.locator('.selfsteer__target').count()) > 0)

  // Invariante 6 (7.24): die Shell-Navigation funktioniert für jeden Haupt-Tab (kein Crash, Tab schaltet um).
  for (const tab of ['gehirn', 'werkzeuge', 'todos', 'dashboard']) {
    await page.click(`[data-verify="tab-${tab}"]`)
    await page.waitForFunction(
      (t) => document.querySelector('[data-verify="main"]')?.getAttribute('data-verify-tab') === t,
      tab,
      { timeout: 10000 }
    ).catch(() => {})
    check(`Navigation zu Tab "${tab}"`, (await page.getAttribute('[data-verify="main"]', 'data-verify-tab')) === tab)
  }

  // Invariante 7: der Chat (Dashboard) ist nach der Navigation wieder sichtbar/gemountet.
  check('Chat nach Navigation vorhanden', (await page.locator('[data-verify="chat"]').count()) > 0)
} finally {
  await app.close()
  try {
    rmSync(userDataDir, { recursive: true, force: true })
  } catch {
    // Temp-Rest unkritisch.
  }
}

const failed = checks.filter((c) => !c.ok)
if (failed.length > 0) {
  console.error(`\n✖ ${failed.length}/${checks.length} UI-Invariante(n) verletzt.`)
  process.exit(1)
}
console.log(`\n✓ Alle ${checks.length} UI-Invarianten grün (headless, via data-verify).`)
