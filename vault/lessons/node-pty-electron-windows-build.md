---
area: infra
tags: [node-pty, electron, electron-rebuild, node-gyp, windows, conpty, patch-package, native-module]
---

# Lesson: node-pty unter Electron 31 auf Windows zum Bauen bringen (3 Hürden)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 1.5 — eingebettetes Terminal; node-pty ist ein natives Modul und
  muss gegen die Electron-ABI gebaut werden. CLAUDE.md hatte „electron-rebuild zickt" vorhergesehen.
- **Gilt für (Rolle/Bereich):** infra — native Module/Build (Windows; relevant auch für CachyOS/M7).

## Problem / Ausgangslage
`electron-rebuild -f -w node-pty` schlug nacheinander an DREI Stellen fehl. Es gibt **keine**
prebuilt node-pty-Binary für Electron 31 (homebridge-prebuilt deckt nur ältere ABIs) → Rebuild ist Pflicht.

## Erkenntnisse / Lösung (die 3 Hürden)
1. **winpty + node-gyp 12:** `node-pty@1.1.0` (latest) baut auf Windows noch das **winpty**-Submodul;
   dessen alter gyp-Aufruf `<!(cmd /c "cd shared && GetCommitHash.bat")` ist mit dem (von
   `@electron/rebuild` gezogenen) **node-gyp 12.4.0** inkompatibel → „GetCommitHash.bat konnte nicht
   gefunden werden". **Fix:** `node-pty@1.2.0-beta.13` — entfernt winpty (ConPTY-only; auf Win11 eh
   immer ConPTY). (Beta ist hier die *bessere* Wahl, nicht nur Workaround.)
2. **Spectre-Libs:** `binding.gyp` setzt `'SpectreMitigation': 'Spectre'` → `MSB8040` („Spectre-
   gemilderte Bibliotheken fehlen"), wenn die VS-Komponente nicht installiert ist. **Fix hier:**
   Mitigation per Patch entfernt (für lokale Terminal-Lib unkritisch). Alternative: VS-Installer →
   „MSVC v143 … Spectre-mitigated libs".
3. **C++20:** Die beta nutzt `std::erase_if` (C++20), der Build kompiliert aber älter → `C2039
   "erase_if" ist kein Member von std`. **Fix:** `/std:c++20` zu `AdditionalOptions` im `binding.gyp`.

## Reproduzierbare Einrichtung (wichtig fürs Backup / CachyOS)
- `dependencies`: `node-pty@^1.2.0-beta.13`, `@xterm/xterm@^6`, `@xterm/addon-fit`.
  `devDependencies`: `@electron/rebuild`, `patch-package`.
- Die zwei `binding.gyp`-Tweaks (Spectre raus, `/std:c++20`) sind **nicht** persistent (npm install
  überschreibt node_modules) → mit **patch-package** als `patches/node-pty+1.2.0-beta.13.patch`
  eingecheckt. **Patch nur auf binding.gyp begrenzen:** `npx patch-package node-pty --include "binding\.gyp"`
  (sonst landen Build-Artefakte wie `*.node`, `*.vcxproj`, `.tlog` im Patch → 179 KB Müll statt 560 B;
  vorher `node_modules/node-pty/build` löschen).
- `package.json`: `"postinstall": "patch-package && electron-rebuild -f -w node-pty"` (Reihenfolge:
  patch VOR rebuild). Konsequenz: `npm install` braucht eine Build-Toolchain (Windows: VS Build Tools
  + Python; Linux: gcc/make) — für M7/CachyOS sicherstellen. Der Patch betrifft nur den `OS=="win"`-
  gyp-Block → auf Linux harmlos.
- electron-vite: `externalizeDepsPlugin()` reicht (node-pty bleibt `require("node-pty")`, nicht gebundelt).

## Künftig vermeiden / Regel
- **CWD-Falle (verursacht hier verschachteltes node_modules):** Ein `cd` im Bash-Tool verschiebt das
  über Tools geteilte Arbeitsverzeichnis → ein folgendes `npm install` lief in `node_modules/node-pty`.
  Bei node_modules-Operationen IMMER absolute Pfade bzw. `Set-Location <ProjektRoot>` voranstellen.
- Native-Modul-Build bei jedem `npm install` (postinstall) ist gewollt (reproduzierbar), kostet aber
  Zeit + Toolchain. Prebuilt-Quellen vorher prüfen (gab es für Electron 31 nicht).

Verknüpft: [[index]] · [[pty-lifecycle-strictmode-race]] · [[electron-run-as-node-vscode]] · [[git-commit-message-powershell]]
