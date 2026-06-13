---
area: infra
tags: [electron, electron-vite, vscode, windows, start, cross-platform]
---

# Lesson: electron-vite-App crasht beim Start (ELECTRON_RUN_AS_NODE aus VSCode-Terminal)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Gate 0.3 — `npm start` crashte sofort beim Electron-Start.
- **Gilt für (Rolle/Bereich):** infra/engine — alle, die die App aus einem VSCode-/Electron-Terminal starten (Windows UND Linux).

## Problem
`npm start` (= `electron-vite dev`) baute main/preload/renderer sauber, gab „start electron app…"
aus und crashte dann:
`TypeError: Cannot read properties of undefined (reading 'whenReady')` in `out/main/index.js`
(`electron.app` ist undefined). Das gebaute File war korrekt (`const electron = require('electron')`).

## Ursache
Die Umgebung hatte `ELECTRON_RUN_AS_NODE=1` gesetzt. Diese Variable wird vom **VSCode-Extension-Host
(selbst Electron)** an integrierte Terminals vererbt. Das von electron-vite gespawnte Electron erbt
sie und startet im **reinen Node-Modus** → `require('electron')` liefert nur den
**Binary-Pfad-String** statt der API → `electron.app` ist undefined → Crash. Kein Bug im Scaffold,
sondern ein Umgebungs-Artefakt.

## Lösung
Launcher `scripts/launch.mjs`, der `ELECTRON_RUN_AS_NODE` **nur für den Kindprozess** entfernt
(`delete env.ELECTRON_RUN_AS_NODE`, dann `electron-vite dev|preview` spawnen). `package.json`
`dev`/`start`/`preview` laufen über diesen Wrapper → der Start „just works" in jedem Terminal.
Bewusst ohne `process.platform` (Gate 0.4): `shell:true` + Kommando-String (`mode` ∈ dev|preview,
kein User-Input) löst die Binary cross-platform auf und vermeidet zugleich die DEP0190-Warnung.

## Künftig vermeiden / Regel
- Electron-Apps, die aus VSCode-Terminals gestartet werden, **immer** über einen Launcher starten,
  der `ELECTRON_RUN_AS_NODE` bereinigt — sonst Phantom-Crash mit irreführender Stelle im App-Code.
- Schneller Check bei „electron.app/whenReady is undefined": `echo $env:ELECTRON_RUN_AS_NODE` (PS)
  bzw. `echo $ELECTRON_RUN_AS_NODE` (bash). Steht da `1`, ist es genau das.
- Gilt auf CachyOS genauso (Linux-VSCode setzt die Variable ebenfalls) → der Wrapper deckt das
  Stufe-1-Gate für Meilenstein 7.2 mit ab.

Verknüpft: [[index]]
