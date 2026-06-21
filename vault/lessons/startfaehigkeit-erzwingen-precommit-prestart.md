---
area: infra
tags: [git-hook, pre-commit, prestart, leitplanke-als-code, startfaehigkeit, build]
---
# Startfähigkeit erzwingen: Pre-Commit (verify+build) + prestart (build) — als Code, nicht als Lesson

**Warum:** Eine Lesson ist advisory („versprochen ≠ erzwungen", [[lessons/leitplanke-als-code-nicht-prompt]]) —
sie verhinderte den `@fontsource/inter`-Start-Crash NICHT ([[lessons/agent-import-ohne-paket-crasht-dev-start]]).
Strukturell erzwungen wird Startfähigkeit erst durch zwei Code-Leitplanken:

## Umsetzung (dependency-frei)
- **Pre-Commit-Hook** `.githooks/pre-commit` → `npm run verify && npm run build`. Scheitert er, wird der Commit
  abgebrochen → **kaputter Code landet nie im gespeicherten/gepushten Stand** (das Backup + der Wiederherstellungs-
  Anker bleiben immer startfähig; auch ein `git add -A` kann nichts Kaputtes mehr reincommitten).
- **`prestart`/`predev`** = `npm run build` → `npm start`/`npm run dev` baut zuerst; ein Resolve-/Compile-Fehler
  (genau die Font-Crash-Klasse) scheitert **im Terminal, bevor das Fenster öffnet** — klare Meldung statt
  kryptischem Vite-Overlay.
- **Aktivierung committet + cross-machine:** `package.json` `"prepare": "git config core.hooksPath .githooks || exit 0"`
  → läuft bei jedem `npm install` (auch auf dem CachyOS-Klon) und verdrahtet den Hook automatisch. Kein husky nötig.

## Wichtige Grenzen (ehrlich)
- **`verify` allein fängt die Font-Klasse NICHT** — der fehlende `*.css`-Asset-Import ist ein **Bundler-Resolve**-
  Fehler, kein TS-Fehler (wildcard `declare module '*.css'` macht tsc blind dafür). Darum MUSS `build` dabei sein.
- Der Hook schützt das **Repo** (Commit-Pfad), nicht die **laufende** Dev-Sitzung auf *uncommittetem* Code →
  dort bleibt `git stash` die Sofort-Rettung.
- Umgehbar mit `git commit --no-verify` (nur bewusst nutzen).
- Kosten: Commit ~+8 s (verify+build), Start ~+2 s (build). Bewusst akzeptiert für „immer startfähig".

*Quelle: nach dem `@fontsource/inter`-Dev-Crash, verify 606 (2026-06-21). Verknüpft:*
[[lessons/agent-import-ohne-paket-crasht-dev-start]] · [[lessons/leitplanke-als-code-nicht-prompt]] · [[lessons/cjs-main-esm-dep-startfehler]] · [[index]]
