---
area: infra
tags: [security, npm-audit, electron, vite, dependencies]
---

# Decision: npm-audit-Findings vorerst NICHT fixen (Dev-Tooling, kein Runtime-Risiko)

- **Datum:** 2026-06-13 (nach Meilenstein 1)
- **Status:** beschlossen (User), wiedervorzulegen vor public release / bei M7

## Kontext
`npm audit` meldet **7 Findings** (4 moderate, 2 high, 1 critical). `npm audit --omit=dev` →
**0 Findings**: Die ausgelieferten Runtime-Dependencies (`node-pty`, `@xterm/xterm`,
`@anthropic-ai/claude-agent-sdk`) sind **sauber**.

Aufschlüsselung der 7 (alle im Dev-/Build-Tooling):
- **Electron (4 × moderate):** App-Laufzeit, aber alle betreffen **nicht genutzte** Features —
  WebUSB (nein), `clipboard.readImage` (nein), `window.open`-Scoping (durch
  `setWindowOpenHandler → deny` abgesichert), `commandLineSwitches` (nein). → kein realer Vektor.
- **esbuild → vite → vitest/electron-vite (2 × high + 1 × critical):** reines Build-/Test-Tooling;
  das esbuild-Risiko betrifft nur den lokalen **Dev-Server** und wird **nicht ausgeliefert**.

## Entscheidung
**Nicht fixen.** Es gibt keinen nicht-breaking Fix: `npm audit fix` (ohne `--force`) ändert nichts;
`--force` würde **Electron 31→42** und **Vite 5→8** installieren (beide breaking). Das würde die
electron-vite-Kompatibilität brechen **und** den node-pty-Build (electron-rebuild gegen eine neue
Electron-ABI) neu auslösen → hohes Risiko für die gerade fertige Stufe-1-App, bei vernachlässigbarem
Sicherheitsgewinn für eine lokale Single-User-App.

## Wiedervorlage / Trigger
Electron + Vite gezielt aktualisieren (eigener Meilenstein, alle Stufe-1-Gates erneut testen):
- **vor** einer evtl. öffentlichen/kostenlosen Version (Backlog), ODER
- gebündelt mit **M7 (CachyOS)**, wenn ohnehin die Build-Umgebung neu aufgesetzt wird.

Verknüpft: [[../index]] · [[tech-stack-electron]] · [[../lessons/node-pty-electron-windows-build]]
