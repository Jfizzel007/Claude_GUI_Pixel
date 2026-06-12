# Entscheidung: Eine Codebase für Windows + CachyOS (kein OS-Fork)

- **Datum:** 2026-06-13
- **Status:** beschlossen

## Kontext
Ursprungsplan: Entwicklung erst nach der CachyOS-Installation. Neuer Wunsch des Users: sofort auf
Windows starten (eigener Ordner `Claude_GUI_Pixel_W`). Frage: getrennte Windows-Version oder eine
gemeinsame Codebase?

## Optionen
1. **Eine Codebase, cross-platform** — `Claude_GUI_Pixel_W` ist ein Klon desselben Git-Repos;
   OS-Unterschiede leben in einem einzigen `platform`-Modul.
2. **Getrennter Windows-Fork** — eigenes Scaffold/Repo; jedes Feature und jeder Fix doppelt,
   Vault-Wissen zersplittert.

## Entscheidung
**Option 1.** Windows ist ab sofort die aktive Entwicklungsplattform; CachyOS wird nach der
Installation per Meilenstein 7 (PLAN) vollständig validiert.

## Begründung
Electron/Node/Agent-SDK sind cross-platform — Beweis aus der Praxis: VS Code, Discord, Obsidian
(alles Electron, ein Code, beide OS identisch). Reale Unterschiede sind klein und kapselbar:
Shell (PowerShell↔bash), node-pty-Build (ConPTY/electron-rebuild), Pfade (`path.join`),
Setup (winget↔pacman), Packaging-Targets. User-Anforderung war ausdrücklich „gleicher Stil,
gleiche Features" — genau das garantiert nur eine gemeinsame Codebase.

## Konsequenzen
- **`Claude_GUI_Pixel_W` ist die aktive Arbeitskopie** (Windows). Der ältere Ordner
  `Claude_GUI_Pixel` ist redundant — nach dem ersten GitHub-Push kann er gelöscht werden;
  CachyOS klont später direkt von GitHub.
- Neuer PLAN-Schritt 0.4: `platform.ts` als einzige OS-Weiche (Gate: grep-Probe).
- Neuer PLAN-Meilenstein 7: CachyOS-Umzug + erneutes Durchlaufen aller Stufe-1-Gates.
- `.gitattributes` erzwingt LF — kein CRLF-Drift zwischen den Plattformen.

Verknüpft: [[index]] · [[tech-stack-electron]] · [[integration-max-abo]]
