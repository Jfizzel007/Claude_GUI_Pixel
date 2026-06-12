# Log — Claude GUI Pixel

Chronologisches Arbeitsprotokoll. Kurze Einträge, neueste oben.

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
