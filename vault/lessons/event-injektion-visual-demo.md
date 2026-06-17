---
area: infra
tags: [lesson, testing, playwright, live-grenze]
---

# Lesson: Event-getriebene UI deterministisch beweisen — IPC-Events via Playwright injizieren

**Kontext:** Mehrere UI-Features reagieren erst auf **echte Agent-/Job-Events** (Companion-Stimmung 7.26,
Idle-Hinweis 7.26b, Job-Indikator 7.29b). Headless `test:ui` prüft nur `data-verify`-Invarianten; die LLM-
getriebene Optik braucht sonst Login + echte Läufe („Live-Grenze").

## Technik (löst die Live-Grenze für Vorführungen/Visual-Checks)
Wegwerf-Skript wie `scripts/ui-verify.mjs` (Playwright `_electron.launch`, **echtes** `window.api`/IPC), aber
synthetische Events aus dem **Main-Prozess** an den Renderer senden:
```js
await app.evaluate(({ BrowserWindow }, ev) => {
  BrowserWindow.getAllWindows()[0].webContents.send('agent:event', ev) // bzw. 'jobs:status'
}, eventObjekt)
```
Der Renderer reagiert wie auf echte Events (die `onEvent`/`onStatus`-Listener hängen am selben Kanal). Dann
`page.locator(...).innerText()` lesen + `screenshot()`. **Kein Login/LLM nötig, deterministisch.**

## Bewährt für
- 7.26: 2× `{kind:'error'}` → `data-mood='worried'` + Sprechblase; `{kind:'done'}` → `happy`; Idle-Hinweis nach Wartezeit.
- 7.29b: `{kind:'selfsteer', label, since: Date.now()-65000}` auf `jobs:status` → Indikator „… · 1:05 · Stop"; `null` → weg.

## Wichtig
- Skript MUSS **im Repo** liegen (`scripts/`), nicht in `c:\tmp` — sonst findet Node `playwright-core` (node_modules) nicht.
- `ELECTRON_RUN_AS_NODE` fürs Kind löschen (sonst startet Electron als reines Node, kein Fenster) — wie ui-verify.mjs.
- **Wegwerf:** nach dem Lauf wieder löschen (nicht committen). Der echte LLM-Lauf (Login) bleibt die eigentliche
  Abnahme; das hier ist der schnelle, deterministische Visual-Beweis der **Verdrahtung**.
- Element-`screenshot()` schneidet absolut positionierte Kinder (z. B. Sprechblase über dem Kopf) ab → fürs Bild ggf.
  ganzes Fenster screenshotten; den Text separat per `innerText()` verifizieren.

Verknüpft: [[index]] · [[eval-suite-als-gate-schritt]] · [[agent-native-ui-verify-playwright]]
