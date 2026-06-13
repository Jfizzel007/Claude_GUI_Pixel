# Log — Claude GUI Pixel

Chronologisches Arbeitsprotokoll. Kurze Einträge, neueste oben.

## 2026-06-13 — 0.3 erledigt: Electron-Grundgerüst läuft (Fenster offen)
- **Gate 0.3 grün (visuell bestätigt per Screenshot):** `npm run verify` (typecheck strict + lint)
  grün, `npm run build` baut main/preload/renderer, `npm start` öffnet das Fenster „Claude GUI Pixel".
- **Stack:** electron-vite 2 + Vite 5 + React 18 + TS 5.5 (strict) + ESLint 8. main/preload/renderer
  getrennt, `contextIsolation: true`, Renderer ohne Node (Preload-Bridge minimal, IPC ab M1).
  Framework-Wahl dokumentiert → [[decisions/ui-framework-react]].
- **Stolperstein gelöst (area: infra):** Start-Crash durch `ELECTRON_RUN_AS_NODE=1` aus dem
  VSCode-Terminal → Launcher `scripts/launch.mjs` bereinigt die Variable.
  Lesson: [[lessons/electron-run-as-node-vscode]].
- Follow-up: `npm audit` meldet 4 Findings (2 moderate/2 high, transitiv) — bewusst nicht blind
  `--force`-gefixt; später prüfen. ESLint 8 ist EOL (Migration auf Flat-Config 9 später möglich).
- **Nächster Schritt:** 0.4 (OS-Weiche `src/main/platform.ts`; Gate prüft per grep: kein
  `process.platform` außerhalb des Moduls).

## 2026-06-13 — 0.2 erledigt: Windows-Dev-Umgebung steht
- **Gate 0.2 grün:** in PowerShell laufen `node` v24.13.0 (aktuelle LTS-Linie), `npm` 11.11.0,
  `git` 2.50.1, `claude` 2.1.168. Max-Abo-Login aktiv (Session läuft darin). Nichts nachzuinstallieren.
- **Nächster Schritt:** 0.3 (Electron-Grundgerüst, TypeScript strict, `npm run verify` einrichten).

## 2026-06-13 — 0.1 erledigt: Scaffold auf GitHub gepusht
- **Gate 0.1 grün:** `git push -u origin main --force` → Remote `main` = `75c50f5` (alle 29
  Scaffold-Dateien liegen auf `github.com/Jfizzel007/Claude_GUI_Pixel`).
- **Stolperstein (area: infra):** Repo war *nicht* leer — GitHub hatte beim Anlegen einen
  Auto-Commit `128d68a` „Initial commit" mit 2-Zeilen-`README.md`. Unabhängige Historie (kein
  gemeinsamer Vorfahr) → normaler Push abgelehnt (non-fast-forward). Mit `--force` die wertlose
  Stub-README überschrieben (User-OK eingeholt). Für den CachyOS-Klon irrelevant (klont `75c50f5`).
- Hinweis: `git fetch`/`ls-remote` über HTTPS dauert hier ~30 s (Auth-Aushandlung) — kein Hänger.
- **Nächster Schritt:** 0.2 (Windows-Dev-Umgebung: `node`/`git`/`claude --version` prüfen).

## 2026-06-13 — Cross-platform: Windows-Entwicklung startet (Prompt Master)
- User-Wunsch: sofort auf Windows loslegen statt auf CachyOS zu warten. Entscheidung:
  **eine Codebase**, kein Fork → [[decisions/cross-platform-ein-codebase]].
- `Claude_GUI_Pixel_W` = Klon desselben Repos, **ab jetzt die aktive Arbeitskopie**;
  Remote zeigt auf `github.com/Jfizzel007/Claude_GUI_Pixel`. Alter Ordner `Claude_GUI_Pixel`
  ist nach dem ersten Push verzichtbar (CachyOS klont später von GitHub).
- PLAN umgebaut: M0 = Windows-Fundament (+ neuer Schritt 0.4 `platform.ts`-OS-Weiche),
  neuer M7 = CachyOS-Umzug & Validierung. Spec/CLAUDE.md entsprechend aktualisiert.
- **Nächster Schritt:** `/next` → PLAN-Schritt 0.1 (GitHub-Push; braucht GitHub-Login des Users).

## 2026-06-11 — Projekt aufgesetzt (Prompt Master)
- Interview + Spec bestätigt, Scaffold komplett angelegt (CLAUDE.md, spec.md, PLAN.md,
  `.claude/` mit Commands/Agents/Settings, Vault).
- Entscheidungen: [[decisions/tech-stack-electron]] · [[decisions/integration-max-abo]].
- Konzepte notiert: [[concepts/agent-event-mapping]] · [[concepts/xp-training-loop]].
- Referenzen: [[sources/pi-emote]] · [[sources/hermes-agent]] · [[sources/stil-referenzen]].
