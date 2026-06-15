---
area: infra
tags: [packaging, electron-builder, asar, node-pty, claude-cli, sdk, windows, gate, m7]
---

# Lesson: Packaging mit electron-builder (7.13 / P4)

- **Datum:** 2026-06-15
- **Kontext/Auslöser:** PLAN 7.13 — die GUI als installierbare/portable Windows-App. Gate: gepackte App
  startet + Kern-Flows laufen.
- **Gilt für (Rolle/Bereich):** infra — Build/Packaging.

## Setup
- `electron-builder` als devDep + `electron-builder.yml` (bewusst minimal: keine `files`-Override → Defaults
  bündeln `out/` + **Produktions-**node_modules + `package.json` + `app-brain/` + `vault/`, devDeps fallen raus).
- Skripte: `dist` (= `electron-vite build && electron-builder` → portable + NSIS), `dist:dir`
  (`electron-builder --dir` → entpackte App **ohne** Installer; schneller, weniger Downloads — ideal fürs
  Start-/Flow-Gate).
- Windows-Targets: `portable` + `nsis` (oneClick:false, Pfad wählbar). Output → `dist/` (gitignored).
- electron-builder **rebuildet node-pty** automatisch für die Ziel-Electron (31.7.7) — kein manueller Schritt.

## ⭐ Der entscheidende Fix: `asar: false`
**Symptom:** gepackte App startet, UI rendert, aber Chat-Fehler: „Claude Code native binary at
…\resources\app.asar\…\claude-agent-sdk-win32-x64\claude.exe **exists but failed to launch**".
**Ursache:** Das Agent-SDK **bündelt seine eigene `claude.exe`** (Plattform-Paket `…-win32-x64`) und
**SPAWNT** sie. Aus einem **asar-Archiv lässt sich keine Binary ausführen** — das SDK prüft `existsSync`
(asar-Virtual-FS sagt „da") und spawnt dann den asar-Pfad → scheitert. Der Electron-Redirect
asar→asar.unpacked greift beim **Spawn** (anders als bei `require`) nicht zuverlässig; reines `asarUnpack`
reicht hier nicht, weil das SDK den `app.asar`-Pfad berechnet.
**Fix:** **`asar: false`** in electron-builder.yml → die ganze App liegt entpackt auf Platte, alle
`__dirname`-/Binary-Pfade sind echt → `claude.exe` UND `node-pty` starten zuverlässig. Für eine persönliche
App die robuste Wahl (Robustheit > asar-Eleganz). electron-builder warnt „asar disabled — strongly not
recommended" — hier bewusst akzeptiert.
**Bonus:** das gebündelte `claude.exe` macht die App **unabhängig von einer global installierten CLI** —
nur der Max-Abo-Login (in `~/.claude`) muss auf dem Rechner existieren.

## Gate (live, Screenshot-Automation)
- `dist:dir` → `dist/win-unpacked/Claude GUI Pixel.exe` startet, volle UI (inkl. 7.10–7.12 Sessions/Bash/Diff),
  **Chat-Flow live OK** („Hallo! Die Zahl ist 99.") → gebündeltes SDK + claude.exe + Login funktionieren im Package.
- `dist` → **portable + NSIS** (~125 MB) erzeugt; nsis/7zip/winCodeSign werden beim ersten Build von GitHub
  geladen (Netz war erreichbar). `npm run verify` grün (277).

## Gotchas (gepackte exe testen)
- **`ELECTRON_RUN_AS_NODE` entfernen** vor dem Start (VSCode-Terminal vererbt es → sonst Node-Modus, kein
  Fenster). Dev nutzt dafür `scripts/launch.mjs`; die exe direkt: `Remove-Item Env:ELECTRON_RUN_AS_NODE` vor `Start-Process`.
- **Prozessname** ist jetzt `Claude GUI Pixel`, nicht `electron` → Fenster-Finder anpassen (s. `$env:TEMP\cgp-gui.ps1`).
- Vor jedem Build die laufende App/Dev-Instanz **killen** (Datei-Locks auf `out/`/`dist/win-unpacked`).

## Offen / Backlog
- App-**Icon** (Pixel-`.ico`, 256px multi-res) — derzeit Default-Electron-Icon (Build-Warnung).
- Öffentliche Distribution: braucht trotzdem Max-Abo-Login-State auf dem Zielrechner (Backlog „öffentliche Version").

Verknüpft: [[index]] · [[decisions/cockpit-daily-driver]] · [[decisions/tech-stack-electron]] · [[lessons/electron-run-as-node-vscode]]
