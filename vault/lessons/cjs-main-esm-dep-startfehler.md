---
area: infra
tags: [electron, esm, cjs, require, err_require_esm, chokidar, node-version, gate, smoke-test, dependency]
---

# Lesson: ESM-only npm-Paket im CJS-Hauptprozess → ERR_REQUIRE_ESM (verify/build trügen!)

- **Datum:** 2026-06-14
- **Kontext/Auslöser:** Schritt 4.2 — `npm install chokidar` zog v5 (pure ESM); App crashte beim Start
  mit „A JavaScript error occurred in the main process: ERR_REQUIRE_ESM".
- **Gilt für (Rolle/Bereich):** infra/engine — jede NEUE Dependency im Electron-Hauptprozess.

## Problem
Der Hauptprozess wird von electron-vite als **CommonJS** gebaut: `out/main/index.js` nutzt top-level
`require('paket')` (weil `externalizeDepsPlugin` Deps nicht bündelt, sondern external lässt). Ein
**pure-ESM-Paket** (`"type":"module"`, kein CJS-Entry) lässt sich unter **Electrons Node v20.18** NICHT
`require()`n → `ERR_REQUIRE_ESM` schon beim Modul-Eval von `index.js` → **Hauptprozess stirbt, kein
Fenster erscheint.** Stolperfalle: `npm install <pkg>` ohne Version zieht *latest* → oft die neue
ESM-only-Major (chokidar v5).

## Warum `verify`/`build` NICHT warnen (das Gefährliche)
- `npm run verify` (typecheck+lint+**vitest**) läuft unter **System-Node v24** — dort ist `require(ESM)`
  seit Node 22 erlaubt → **grün**.
- `npm run build` bündelt nur, **führt den Main nicht aus** → grün.
- Kein Test lädt das Main-Modul unter Electrons Node.
→ **„verify grün" ≠ „App startet".** Der Bruch ist NUR beim echten Start unter Electrons (älterem) Node
sichtbar. (Live-Beweis: `ELECTRON_RUN_AS_NODE=1 electron -e "require('chokidar')"` → `ERR_REQUIRE_ESM`.)

## Lösung / Regel
- **Bei JEDER neuen Main-Dependency die GEBAUTE App wirklich starten** (`npm start`) und auf ein Fenster
  prüfen — nicht nur `verify`/`build`. (CLAUDE.md fordert „App wirklich starten" bei UI-Schritten — bei
  Main-Deps gilt das ERST RECHT.) Genau dieser Schritt war hier zuerst übersprungen worden.
- **Ist das Paket ESM-only:** (a) eine **CJS-kompatible Version** wählen, falls vorhanden — hier
  chokidar **v3/v4** statt v5 (kleinster Eingriff, statischer Import bleibt); ODER (b) **dynamisches
  `await import('paket')`** im Main (wie beim Agent SDK, das KEINE CJS-Version hat → [[agent-sdk-integration]]);
  ODER (c) das Paket bündeln (`externalizeDepsPlugin({ exclude: ['paket'] })`).
- Version beim Installieren bewusst setzen (`npm i paket@^3`) und danach `node_modules/<pkg>/package.json`
  auf `"type":"module"` prüfen.
- **Backlog-Idee (Reviewer):** ein Smoke-Test/Gate, der den gebauten Main unter Electrons Node lädt —
  fängt diese ESM-/Native-Inkompatibilitäts-Klasse automatisch, statt sie erst beim Start zu sehen.

Verknüpft: [[index]] · [[agent-sdk-integration]] · [[node-pty-electron-windows-build]] · [[electron-run-as-node-vscode]]
