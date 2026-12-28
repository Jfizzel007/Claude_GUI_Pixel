// 7.18: Agent-native UI-Verifikation. Startet die GEBAUTE Electron-App programmgesteuert via Playwright
// (_electron — echtes window.api/IPC, kein Mock) und prüft UI-INVARIANTEN über `data-verify`-Attribute,
// statt das Fenster zu screenshotten und Pixel zu raten. Voraussetzung: `npm run build` lief (out/).
//
// Lauf: `npm run test:ui` (baut + verifiziert). Exit 0 = alle Invarianten grün, 1 = Verletzung.
import { _electron as electron } from 'playwright-core'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const checks = []
function check(name, ok) {
  checks.push({ name, ok: !!ok })
  console.log(`${ok ? '✓' : '✖'} ${name}`)
}

// Eigener userData-Ordner → der echte App-Zustand (Sessions/Verlauf) wird nicht berührt.
const userDataDir = mkdtempSync(join(tmpdir(), 'cgp-uiverify-'))

// Seed: ein Verlauf-Eintrag MIT reviewNote, damit die Reviewer-Text-Invariante (data-verify="reviewer-note")
// prüfbar ist — der Block rendert nur BEDINGT (wenn ein reviewNote existiert), eine reine Presence-Invariante
// ohne Daten würde im frischen App-Start scheitern. Datei vor dem Start in den isolierten userData-Ordner
// schreiben → window.api.selfsteer.history() liefert sie beim Mount (Muster wie Invariante 22).
const EVAL_REVIEW_NOTE = 'EVAL-REVIEWER-TEXT: FAIL — Beispiel-Begruendung fuer die UI-Invariante.'
writeFileSync(
  join(userDataDir, 'self-steer-history.json'),
  JSON.stringify([
    { task: 'EVAL Reviewer-Note', outcome: 'discarded', ts: 1767225600000, verdict: 'fail', reviewNote: EVAL_REVIEW_NOTE }
  ])
)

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

  // Invariante 6 (7.27c): die Nachtläufe-Sektion (Headless-Audits) rendert ohne Crash — auch mit echten Audits
  // im Repo (genau der Pfad, der bei einer kaputten Audit-Datei früher die ganze Sektion gerissen hätte).
  check('Self-Steering zeigt die Nachtläufe-Sektion', (await page.locator('[data-verify="selfsteer-runs"]').count()) > 0)

  // Ziel-Repo-Anzeige (für die GUI-spezifischen Checks unten).
  await page.waitForSelector('.selfsteer__target', { timeout: 10000 }).catch(() => {})
  const targetText = (await page.locator('.selfsteer__target').first().textContent().catch(() => '')) ?? ''

  // Invariante (Sprint D): Gate/Probe/Apply/Zeitplan stecken jetzt hinter „⚙ Erweitert" (progressive
  // Disclosure, standardmäßig eingeklappt). Der Schalter MUSS da sein; danach aufklappen für die Folge-Checks.
  const advToggle = page.locator('[data-verify="selfsteer-advanced"] .selfsteer__advanced-toggle').first()
  check('Self-Steering zeigt den ⚙ Erweitert-Schalter', (await advToggle.count()) > 0)
  if ((await advToggle.count()) > 0 && (await advToggle.getAttribute('aria-expanded')) !== 'true') {
    await advToggle.click() // aufklappen, damit die folgenden Sektionen im DOM sind
  }

  // Invariante (G5.3): die Zeitplan-Sektion (Scheduler) rendert (im aufgeklappten Erweitert-Bereich).
  await page.waitForSelector('[data-verify="selfsteer-schedule"]', { timeout: 10000 }).catch(() => {})
  check('Self-Steering zeigt die Zeitplan-Sektion', (await page.locator('[data-verify="selfsteer-schedule"]').count()) > 0)

  // Invariante (CG): die Custom-Gate-Sektion ist NUR für Fremd-Projekte da. Der Eval läuft auf dem GUI-
  // Eigenprojekt → auch im AUFGEKLAPPTEN Erweitert MUSS sie ausgeblendet sein (npm-Gate gilt). Bricht
  // ehrlich, falls die Fremd-only-Bedingung kaputtgeht (Sektion würde dann auch hier rendern).
  const gateCfgCount = await page.locator('[data-verify="selfsteer-gate-config"]').count()
  check('Custom-Gate-Sektion beim GUI-Eigenprojekt ausgeblendet', targetText.includes('GUI selbst') && gateCfgCount === 0)

  // Invariante (FP.7): der Apply-Modus-Schalter (Merge ↔ PR) ist im Erweitert-Bereich sichtbar.
  check('Self-Steering zeigt den Apply-Modus-Schalter (PR)', (await page.locator('[data-verify="selfsteer-apply-mode"]').count()) > 0)

  // Invariante (Builder-Exec Stufe 1): die Probe-Befehl-Sektion ist im Erweitert-Bereich sichtbar
  // (anders als die Gate-Config gilt der read-only Probe für JEDES Projekt, auch das GUI-Eigenprojekt).
  check('Self-Steering zeigt die Probe-Befehl-Sektion', (await page.locator('[data-verify="selfsteer-probe-config"]').count()) > 0)

  // „⚙ Erweitert" wieder einklappen (realer Default) — der Verlauf-Test interagiert mit dem Primär-Layout;
  // ein offener Erweitert-Block verschiebt das Layout und macht den Folge-Klick auf die Verlauf-Zeile instabil.
  if ((await advToggle.count()) > 0 && (await advToggle.getAttribute('aria-expanded')) === 'true') {
    await advToggle.click()
  }

  // Invariante (reviewNote): ein Verlauf-Eintrag mit Reviewer-Text zeigt nach dem Aufklappen den
  // ausklappbaren „Reviewer-Text"-Block (data-verify="reviewer-note") mit dem persistierten Text.
  // Die History wurde vor dem Start mit einem reviewNote-Eintrag GESEEDET (der Block rendert nur bedingt).
  await page.waitForSelector('.selfsteer__hist-row', { timeout: 10000 }).catch(() => {})
  await page.locator('.selfsteer__hist-row').first().click().catch(() => {})
  await page.waitForSelector('[data-verify="reviewer-note"]', { timeout: 10000 }).catch(() => {})
  const noteText = (await page.locator('[data-verify="reviewer-note"] pre').first().textContent().catch(() => '')) ?? ''
  check(
    'Reviewer-Text-Block rendert aus persistiertem reviewNote',
    (await page.locator('[data-verify="reviewer-note"]').count()) > 0 && noteText.includes('EVAL-REVIEWER-TEXT')
  )

  // Invariante (Quick-Win): der „Lauf kopieren"-Button erscheint im aufgeklappten Verlauf-Eintrag.
  check(
    'Kopieren-Button im Verlauf-Eintrag vorhanden',
    (await page.locator('[data-verify="selfsteer-copy-entry"]').count()) > 0
  )

  // Invarianten 7–11 (7.24-Ausbau): Navigation schaltet nicht nur das Tab-Attribut um, sondern die View RENDERT
  // ihren Kerninhalt (fängt „Tab öffnet, aber View crasht/leer" — was reine Unit-Tests prinzipiell verpassen).
  const TAB_CONTENT = [
    ['gehirn', '[data-verify="gehirn"]'],
    ['werkzeuge', '[data-verify="tools"]'],
    ['agents', '[data-verify="catalog-agents"]'],
    ['skills', '[data-verify="catalog-skills"]'],
    ['ordner', '[data-verify="ordner"]'],
    ['todos', '[data-verify="todos"]'],
    ['notizen', '[data-verify="notizen"]'],
    ['training', '[data-verify="training"]']
  ]
  for (const [tab, content] of TAB_CONTENT) {
    await page.click(`[data-verify="tab-${tab}"]`)
    await page.waitForSelector(content, { timeout: 10000 }).catch(() => {})
    const tabOk = (await page.getAttribute('[data-verify="main"]', 'data-verify-tab')) === tab
    const contentOk = (await page.locator(content).count()) > 0
    check(`Tab "${tab}" rendert Inhalt`, tabOk && contentOk)
  }

  // Invariante (Meilenstein Skills im Chat): die Werkzeuge-Ansicht rendert die Skills-Sektion
  // (opt-in-Allowlist). Werkzeuge wurde im TAB_CONTENT-Loop besucht + ist keep-alive → im DOM.
  check('Werkzeuge: Skills-Sektion (opt-in Allowlist) rendert', (await page.locator('[data-verify="tools-skills"]').count()) > 0)

  // Invariante FP.5: Onboarding-Sektion beim GUI-Eigenprojekt (vault/ vorhanden → nicht applicable) ABWESEND.
  // Das letzte Tab im Loop war "training" — Ordner-Tab gezielt öffnen.
  await page.click('[data-verify="tab-ordner"]')
  await page.waitForSelector('[data-verify="ordner"]', { timeout: 10000 }).catch(() => {})
  check('Onboarding-Sektion beim eingerichteten Projekt ausgeblendet', (await page.locator('[data-verify="onboarding"]').count()) === 0)

  // Invariante 12: zurück zum Dashboard → der Chat ist wieder sichtbar/gemountet.
  await page.click('[data-verify="tab-dashboard"]')
  await page.waitForSelector('[data-verify="chat"]', { timeout: 10000 }).catch(() => {})
  check('Chat nach Navigation vorhanden', (await page.locator('[data-verify="chat"]').count()) > 0)

  // Invariante (Keep-alive, Lauf-2-#5): ein besuchter Tab bleibt gemountet (nur `hidden`), wenn man weg-
  // navigiert. DISKRIMINIEREND: ohne Keep-alive wäre der View aus dem DOM (count 0). gehirn wurde im
  // TAB_CONTENT-Loop besucht; jetzt sind wir auf dashboard → gehirn muss weiter im DOM sein.
  check(
    'Keep-alive: besuchter Tab bleibt gemountet (gehirn im DOM auf dashboard)',
    (await page.locator('[data-verify="gehirn"]').count()) > 0
  )

  // Invariante (Tastatur-Nav): Ctrl+2 springt zum 2. Tab (gehirn), Ctrl+1 zurück zum Dashboard.
  await page.keyboard.press('Control+2')
  await page
    .waitForFunction(
      () => document.querySelector('[data-verify="main"]')?.getAttribute('data-verify-tab') === 'gehirn',
      null,
      { timeout: 5000 }
    )
    .catch(() => {})
  check('Tastatur-Nav: Ctrl+2 setzt Tab "gehirn"', (await page.getAttribute('[data-verify="main"]', 'data-verify-tab')) === 'gehirn')
  await page.keyboard.press('Control+1')
  await page
    .waitForFunction(
      () => document.querySelector('[data-verify="main"]')?.getAttribute('data-verify-tab') === 'dashboard',
      null,
      { timeout: 5000 }
    )
    .catch(() => {})
  check('Tastatur-Nav: Ctrl+1 zurück zum Dashboard', (await page.getAttribute('[data-verify="main"]', 'data-verify-tab')) === 'dashboard')

  // Invariante (Cross-Check): der Zwei-Agenten-Toggle ist im Chat-Composer vorhanden (Default aus).
  check('Chat zeigt den Cross-Check-Toggle', (await page.locator('[data-verify="chat-crosscheck-toggle"]').count()) > 0)

  // Invariante (Transducer): der „Reibung festhalten"-Knopf ist im Composer vorhanden.
  check('Chat zeigt den Reibung-festhalten-Knopf', (await page.locator('[data-verify="chat-friction-toggle"]').count()) > 0)

  // Invariante (Schrift/Größe): die Wähler stehen in der Sidebar (immer sichtbar).
  check('Sidebar zeigt den Schrift-Wähler', (await page.locator('[data-verify="font-select"]').count()) > 0)
  check('Sidebar zeigt den Größen-Wähler', (await page.locator('[data-verify="size-select"]').count()) > 0)

  // Invariante 13–14 (Daily-Driver): der Verlauf-Drawer öffnet per Toggle UND Escape schließt ihn wieder
  // (sichert die 7.31b-Escape-Logik + die Multi-Turn-/Persistenz-UI gegen stille Regressionen).
  await page.click('[data-verify="chat-sessions-toggle"]')
  await page.waitForFunction(
    () => document.querySelector('[data-verify="chat"]')?.getAttribute('data-verify-sessions') === 'true',
    null,
    { timeout: 10000 }
  ).catch(() => {})
  check('Verlauf-Drawer öffnet per Toggle', (await page.getAttribute('[data-verify="chat"]', 'data-verify-sessions')) === 'true')
  await page.keyboard.press('Escape')
  await page.waitForFunction(
    () => document.querySelector('[data-verify="chat"]')?.getAttribute('data-verify-sessions') === 'false',
    null,
    { timeout: 10000 }
  ).catch(() => {})
  check('Escape schließt den Verlauf-Drawer', (await page.getAttribute('[data-verify="chat"]', 'data-verify-sessions')) === 'false')

  // Invariante 15 (Daily-Driver): das Änderungen/Diff-Panel öffnet per Toggle (7.12).
  await page.click('[data-verify="chat-changes-toggle"]')
  await page.waitForFunction(
    () => document.querySelector('[data-verify="chat"]')?.getAttribute('data-verify-changes') === 'true',
    null,
    { timeout: 10000 }
  ).catch(() => {})
  check('Änderungen-Panel öffnet per Toggle', (await page.getAttribute('[data-verify="chat"]', 'data-verify-changes')) === 'true')

  // Invariante 16: der Hintergrund-Job-Indikator ist im Leerlauf NICHT da (rendert null ohne laufenden Job).
  check('Job-Indikator im Leerlauf abwesend', (await page.locator('.jobind').count()) === 0)

  // Invariante 17–18 (Design-Versprechen „Dark/Light = nur Paletten-Wechsel"): der Dunkel-Toggle setzt die
  // `dark`-Klasse am <body> und das Layout (main) bleibt erhalten; zurückschalten entfernt sie wieder.
  await page.click('[data-verify="dark-toggle"]')
  await page.waitForFunction(() => document.body.classList.contains('dark'), null, { timeout: 10000 }).catch(() => {})
  check(
    'Dunkel-Toggle setzt dark + Layout bleibt',
    (await page.evaluate(() => document.body.classList.contains('dark'))) && (await page.locator('[data-verify="main"]').count()) > 0
  )
  await page.click('[data-verify="dark-toggle"]')
  await page.waitForFunction(() => !document.body.classList.contains('dark'), null, { timeout: 10000 }).catch(() => {})
  check('Hell-Toggle entfernt dark wieder', !(await page.evaluate(() => document.body.classList.contains('dark'))))

  // Invariante 22 (Daily-Driver-Persistenz, 7.32c): eine gespeicherte Chat-Session überlebt einen Reload und
  // erscheint im Verlauf-Drawer (deterministisch ohne Login — Session via window.api.sessions.save injiziert,
  // dann App neu geladen → aus userData neu gelistet). Danach wieder entfernt (kein Reststand).
  const evalSid = 'eval-persist-test'
  await page.evaluate(
    (id) => window.api.sessions.save({ id, title: 'EVAL Persist Test', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', items: [] }),
    evalSid
  )
  await page.reload()
  await page.waitForSelector('[data-verify="main"]', { timeout: 30000 })
  await page.click('[data-verify="chat-sessions-toggle"]')
  await page.waitForSelector('.sessions__item', { timeout: 10000 }).catch(() => {})
  const persisted = await page.locator('.sessions__item-title', { hasText: 'EVAL Persist Test' }).count()
  check('Gespeicherte Session überlebt Reload (Persistenz)', persisted > 0)
  await page.evaluate((id) => window.api.sessions.remove(id), evalSid)

  // Invariante (Cross-Check Stufe 2): Toggle an (localStorage) → nach Reload erscheinen ZWEI Figuren-Canvas
  // in der Cross-Check-Bühne (statt der einen). Geseedet, da die Bühne nur im Cross-Check-Modus rendert.
  await page.evaluate(() => localStorage.setItem('cgp-crosscheck', '1'))
  await page.reload()
  await page.waitForSelector('[data-verify="main"]', { timeout: 30000 })
  await page.waitForSelector('[data-verify="cross-check-stage"]', { timeout: 10000 }).catch(() => {})
  const stageCanvas = await page.locator('[data-verify="cross-check-stage"] canvas').count()
  check('Cross-Check-Modus zeigt zwei Sprecher-Figuren', stageCanvas === 2)
  check('Cross-Check zeigt den Runden-Wähler', (await page.locator('[data-verify="chat-crosscheck-rounds"]').count()) > 0)
  // Diversität A≠B: je ein Modell-Wähler für Agent A und Agent B (Default beide Opus, umstellbar).
  check(
    'Cross-Check zeigt die Sprecher-Modell-Wähler (A und B)',
    (await page.locator('[data-verify="chat-crosscheck-model-a"]').count()) > 0 &&
      (await page.locator('[data-verify="chat-crosscheck-model-b"]').count()) > 0
  )
  await page.evaluate(() => localStorage.setItem('cgp-crosscheck', '0'))

  // Invarianten (Auto-Scroll-Guard, Lauf-2-#1) — drei Stufen an einer geseedeten langen Session:
  //  (a) Laden folgt ans Ende · (b) onScroll MISST Hochscrollen korrekt (data-verify-atbottom) · (c)
  //  DISKRIMINIEREND: eine eigene Absende-Aktion aus dem hochgescrollten Zustand springt zurück ans Ende
  //  (handleSend-Reset) — (c) wird ROT, wenn der Reset fehlt. (Der reine Stream-Token-„kein-Yank"-Fall ist
  //  headless nicht fahrbar — kein Login/Token-Strom; er ruht auf shouldStickToBottom-Unit + (b)+(c).)
  const longItems = Array.from({ length: 100 }, (_, i) => ({
    type: 'message',
    id: 'm' + i,
    role: i % 2 ? 'assistant' : 'user',
    text: 'Zeile ' + i + ' ' + 'wort '.repeat(20),
    state: 'done'
  }))
  await page.evaluate(
    (items) =>
      window.api.sessions.save({
        id: 'eval-scroll',
        title: 'EVAL Scroll',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        items
      }),
    longItems
  )
  await page.reload()
  await page.waitForSelector('[data-verify="main"]', { timeout: 30000 })
  await page.click('[data-verify="chat-sessions-toggle"]')
  await page.locator('.sessions__item', { hasText: 'EVAL Scroll' }).first().click().catch(() => {})
  const atBottom = () => {
    const el = document.querySelector('[data-verify="transcript"]')
    return !!el && el.scrollHeight > el.clientHeight + 50 && el.scrollHeight - el.scrollTop - el.clientHeight < 60
  }
  // (a) Laden folgt ans Ende.
  await page.waitForFunction(atBottom, null, { timeout: 10000 }).catch(() => {})
  check('Auto-Scroll: lange Session folgt ans Ende', await page.evaluate(atBottom))
  // (b) Hochscrollen + scroll-Event → der Guard muss „nicht am Boden" messen.
  await page.evaluate(() => {
    const el = document.querySelector('[data-verify="transcript"]')
    if (el) {
      el.scrollTop = 0
      el.dispatchEvent(new Event('scroll'))
    }
  })
  check(
    'Auto-Scroll: Guard misst Hochscrollen korrekt',
    (await page.evaluate(() => document.querySelector('[data-verify="transcript"]')?.dataset.verifyAtbottom)) === 'false'
  )
  // (c) DISKRIMINIEREND: aus dem hochgescrollten Zustand senden → muss ans Ende springen (handleSend-Reset).
  // Enter im Composer löst handleSend aus (hängt die User-Bubble synchron an, vor dem Agent-Aufruf).
  await page.fill('.composer__input', 'EVAL scroll test')
  await page.press('.composer__input', 'Enter')
  const jumpedBack = await page
    .waitForFunction(atBottom, null, { timeout: 5000 })
    .then(() => true)
    .catch(() => false)
  check('Auto-Scroll: eigene Nachricht springt ans Ende (handleSend-Reset)', jumpedBack)
  await page.locator('.composer__btn--stop').click().catch(() => {}) // laufenden Agent-Aufruf abbrechen
  await page.evaluate(() => window.api.sessions.remove('eval-scroll'))

  // Invariante (Fehler-Retry, Lauf-2-#6): nach einem `error`-Event erscheint die „Erneut senden"-Leiste.
  // Deterministisch ohne Login: erst senden (handleSend setzt lastPromptRef SYNCHRON), dann ein synthetisches
  // error-Event aus dem Main injizieren (Technik wie 7.26 — webContents.send('agent:event', …)).
  await page.reload()
  await page.waitForSelector('[data-verify="chat"]', { timeout: 30000 })
  check('Fehler-Retry: Leiste anfangs abwesend', (await page.locator('[data-verify="chat-retry"]').count()) === 0)
  await page.fill('.composer__input', 'EVAL retry test')
  await page.press('.composer__input', 'Enter')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('agent:event', { kind: 'error', message: 'EVAL injizierter Fehler' })
  })
  await page.waitForSelector('[data-verify="chat-retry"]', { timeout: 10000 }).catch(() => {})
  check(
    'Fehler-Retry: error-Event zeigt die „Erneut senden"-Leiste',
    (await page.locator('[data-verify="chat-retry"]').count()) > 0
  )

  // Invariante (Bash-Session-Freigabe sichtbar): kommt die Main-Push-Liste an, erscheint die „🔓 ohne
  // Nachfrage"-Leiste; leere Liste → abwesend. Deterministisch: das permission:session-allow-Event injizieren.
  check('Session-Freigabe: Leiste anfangs abwesend', (await page.locator('[data-verify="chat-session-allow"]').count()) === 0)
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('permission:session-allow', ['python'])
  })
  await page.waitForSelector('[data-verify="chat-session-allow"]', { timeout: 10000 }).catch(() => {})
  const sa = page.locator('[data-verify="chat-session-allow"]')
  check('Session-Freigabe: gepushte Liste zeigt die Leiste mit dem Programm', (await sa.count()) > 0 && (await sa.innerText()).includes('python'))

  // Invariante (Brain-Health-Sensor): die Gehirn-Gesundheit meldet die pro Anfrage injizierte Summe (>0).
  // Deterministisch via IPC (kein UI-Toggle nötig); diskriminierend: fehlte injectedChars/0 → rot.
  const bh = await page.evaluate(() => window.api.brain.health())
  check('Brain-Health: injizierte Summe gemeldet (>0)', typeof bh?.injectedChars === 'number' && bh.injectedChars > 0)

  // Invariante (Diff-Auswahl): antwortet die zuerst gewählte Datei A erst NACH der danach gewählten B, bleiben
  // Markierung und Inhalt bei B. Deterministisch über ersetzte IPC-Handler — darum bewusst am Ende.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('git:changes')
    ipcMain.handle('git:changes', () => ({
      isRepo: true,
      files: ['a.ts', 'b.ts'].map((path) => ({ path, status: 'modified' }))
    }))
    ipcMain.removeHandler('git:file-diff')
    ipcMain.handle('git:file-diff', async (_e, p) => {
      await new Promise((r) => setTimeout(r, p === 'a.ts' ? 700 : 50))
      return `@@ -1 +1 @@\n+INHALT ${p}\n`
    })
  })
  if ((await page.getAttribute('[data-verify="chat"]', 'data-verify-changes')) !== 'true') {
    await page.click('[data-verify="chat-changes-toggle"]')
  } else {
    await page.click('.diffpanel__btn[aria-label="Aktualisieren"]')
  }
  await page.locator('.diffpanel__path', { hasText: 'a.ts' }).click({ timeout: 10000 })
  await page.locator('.diffpanel__path', { hasText: 'b.ts' }).click({ timeout: 10000 })
  await page.waitForTimeout(1200) // A ist jetzt sicher (verspätet) eingetroffen
  const diffShown = await page.locator('.diffpanel__diff').innerText()
  const diffMarked = await page.locator('.diffpanel__file--active .diffpanel__path').innerText()
  check('Diff-Auswahl: verspätete Antwort überschreibt die neuere nicht', diffMarked === 'b.ts' && diffShown.includes('INHALT b.ts'))

  // Invariante (Ordnerwechsel): lädt beim Wechsel noch die Liste des ALTEN Ordners, darf deren verspätete Antwort
  // auch nicht kurz erscheinen — ein Klick auf ↩ träfe sonst die gleichnamige Datei im NEUEN Ordner. Der Observer
  // hält jedes Aufblitzen fest, statt auf den richtigen Moment zu hoffen.
  await app.evaluate(({ ipcMain }) => {
    let calls = 0
    ipcMain.removeHandler('git:changes')
    ipcMain.handle('git:changes', async () => {
      const path = ++calls === 1 ? 'alter-ordner.ts' : 'neuer-ordner.ts'
      await new Promise((r) => setTimeout(r, 600))
      return { isRepo: true, files: [{ path, status: 'modified' }] }
    })
    ipcMain.removeHandler('folder:choose')
    ipcMain.handle('folder:choose', () => ({ status: 'changed', cwd: 'EVAL-neuer-ordner' }))
  })
  await page.evaluate(() => {
    window.__altGesehen = false
    new MutationObserver(() => {
      if (document.querySelector('.diffpanel')?.textContent?.includes('alter-ordner.ts')) window.__altGesehen = true
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await page.click('.diffpanel__btn[aria-label="Aktualisieren"]') // Anfrage für den alten Ordner läuft …
  await page.click('.app__folder-btn[title="Arbeitsordner wählen"]') // … und kommt erst nach dem Wechsel an
  const neueListe = page.locator('.diffpanel__path', { hasText: 'neuer-ordner.ts' })
  await neueListe.waitFor({ timeout: 10000 }).catch(() => {})
  check(
    'Ordnerwechsel: verspätete Dateiliste des alten Ordners erscheint nicht',
    (await neueListe.count()) === 1 && !(await page.evaluate(() => window.__altGesehen))
  )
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
