---
area: infra
---

# Lesson: Agent-native UI-Verifikation — `data-verify` + Playwright `_electron` statt Screenshot-Scraping

**Kontext (7.18, Audit 4.2 ⭐, letzter Phase-3-Schritt):** Alle UI-Gates der Phase 3 hingen an
**Screenshot-Automation** (PowerShell/Win32 das Electron-Fenster fotografieren + SendKeys). Das war fragil
(Multimonitor/Fokus), las keinen echten Zustand (Pixel raten) und scheiterte teils ganz (7.12 cwd, 7.16
Undo-Button „nicht live geklickt"). Ziel: maschinenlesbarer UI-Zustand + headless prüfbar.

## Zwei Bausteine
1. **`data-verify`-Attribute** an den Schlüssel-Komponenten machen den Zustand DOM-lesbar — die bleibende
   agent-native Instrumentierung (werkzeug-unabhängig):
   - `App.tsx` `<main data-verify="main" data-verify-tab={activeTab}>` — aktiver Tab.
   - `ChatView` Root `data-verify="chat" -streaming={running} -sessions={showSessions} -changes={showDiff}`.
   - `SelfSteerView` Root `data-verify="selfsteer" data-verify-phase={phase}` (= der 7.15-Zustandsautomat).
   - `Sidebar` Buttons `data-verify={`tab-${id}`}` → stabile Klick-Selektoren (statt Emoji/Text).
   - React rendert Booleans auf `data-*` als `"true"`/`"false"` (Strings) → Vergleich `=== 'false'`.
2. **`scripts/ui-verify.mjs`** — startet die **ECHTE gebaute App** via Playwright `_electron.launch({args:['.']})`
   (lädt `package.json`-`main` = `out/main/index.js` → echtes `window.api`/IPC, **kein Mock**), liest
   `data-verify` headless, prüft Invarianten. Kein Login/Git nötig für Tab-/Phasen-Invarianten.

## Wichtige Fallen
- **`ELECTRON_RUN_AS_NODE`** (vom VSCode-Terminal vererbt) zwingt Electron in den Node-Modus → `_electron.launch`
  scheitert mit „Process failed to launch!". Fix: `const env={...process.env}; delete env.ELECTRON_RUN_AS_NODE;`
  und `launch({env})` — nur fürs Kind (gleiches Muster wie `scripts/launch.mjs`). [[lessons/electron-run-as-node-vscode]]
- **`playwright-core` statt `playwright`** als devDep → KEIN Chromium-Download; `_electron` nutzt die
  projekteigene Electron-Binary.
- **userData isolieren:** `--user-data-dir=<temp>` als Launch-Arg (der Main ruft nur `getPath('userData')`,
  setzt ihn nie um → der Flag greift) → echte Sessions/Verlauf/TODOs unberührt; `mkdtemp` + `rmSync` im `finally`.
- **Ehrlichkeit (kein Falsch-Grün):** Top-Level-`await` in `try/finally`; ein vertippter Selektor / fehlendes
  Attribut → `waitForSelector`/`getAttribute` wirft bzw. liefert `null` → `finally` schließt die App → Prozess
  endet mit Exit 1. Verletzte Invariante → `check(false)` → `process.exit(1)`. KEIN Check vergleicht gegen
  `null` (sonst `null===null`-Falle). Empirisch vom Reviewer bestätigt.
- **Pipeline-Trennung:** `test:ui` (= `build` + Skript) bewusst NICHT in `npm run verify`/CI einhängen —
  es braucht ein Display (Electron-Fenster). `verify` bleibt schnell + CI-tauglich. `.mjs` wird von eslint
  (`--ext`-Liste ohne `.mjs`) nicht erfasst — konsistent mit dem bestehenden `launch.mjs`.

## Wert
Ersetzt fragiles Screenshot-Raten durch deterministische, headless lesbare Zustandsprüfung — und ist die
Voraussetzung dafür, dass Self-Steering später seine EIGENE UI verifizieren kann (nicht nur Code-Gates),
Richtung G5-Endziel. Schließt Phase 3 (Autonomie-Fundament) ab.

Verknüpft: [[index]] · [[lessons/gui-gate-screenshot-automation-windows]] (das abgelöste Verfahren) ·
[[lessons/selfsteer-zustandsautomat]] · [[decisions/self-steering-gui-endstate]]
