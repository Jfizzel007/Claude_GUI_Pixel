# Fähigkeiten — was die GUI heute kann

> Funktions-Inventar (für „was kann ich?" + Lückencheck beim Self-Steering). Stand 2026-06-14.

## Dashboard (Chat)
- Claude-Chat über Max-Abo (Agent-SDK), Tool-Aufrufe als grafische Blöcke, eingebettetes Terminal.
- **Regler (per Nachricht, persistiert):** Modell (Opus 4.8/Sonnet 4.6/Haiku 4.5) · Intelligenz/effort
  (Niedrig–Maximal) · Thinking an/aus · Permission-Modus · Arbeitsordner.
- **Agent im Dashboard:** im Agents-Tab eine Agent-Karte anklicken → Badge, Nachrichten laufen über
  dessen System-Prompt + Modell (bis „Normal").
- **Maskottchen (Char-1):** 49-Frame-Animation, reagiert live auf Agent-Events (idle/think/read/write/
  tool/success/failure) + Sprechblasen. Vollbild-Pixel-Hintergrund.

## Gehirn (Vault)
- Viewer (Markdown + `[[Wikilinks]]` + Live-Watcher). **Graph-Ansicht** (Knoten/Kanten, Farbe nach area,
  Insights: Hubs/Wissenslücken/kaputte Links). **In-Tab-Editieren** + **„Merk-dir"** (Lesson/Daily Note).
- Abruf-Disziplin: Skill `gehirn` (`search_brain.py`), Index→grep→lesen.

## Agents / Skills / Ordner / Werkzeuge / TODOs / Notizen / Training
- **Agents/Skills:** Katalog (Benutzer- + Projekt-Ebene). Spezialisten: `pixellab-meister`,
  `aseprite-meister`, `builder`, `reviewer`, `researcher`.
- **Ordner:** Projekte merken + als `cwd` ins Dashboard laden (→ dessen CLAUDE.md/PLAN/vault greifen).
- **Werkzeuge:** Tool-Schalter. **TODOs/Notizen:** Markdown. **Training:** XP/Eval-Läufe (Doer≠Judge).

## Design / Plattform
- 4 Themes × Dark/Light = reiner Token-Wechsel. UI-Deutsch. Eine Codebase Win/Linux (OS-Weiche nur in `platform.ts`).

## Noch offen (Gehirn-Roadmap, siehe `vault/decisions/gehirn-architektur.md`)
- **G4** (dieses): zentrales Selbst-Gehirn (`app-brain/`) — gerade im Aufbau.
- **G5 Self-Steering:** die GUI wartet/erweitert sich selbst (Finale). **G5.3 Auto-Anwenden aktiv** (Opt-in, Schutzrail E2E bestanden). Sprechblasen-Feinschliff, M7 CachyOS.
- **G5.1–G5.4 vollständig:** Stufen Ziel→Plan→Builder→Gate→Reviewer alle implementiert und E2E-getestet.
- **Mehrschritt-Loop aktiv:** Self-Steering kann Ziele in eine Schrittliste zerlegen und jeden Schritt atomar umsetzen (G5.4).
- **Autonomer Self-Steering-Loop aktiv (G5.5):** Die GUI steuert sich vollständig selbst — Ziel→Plan→Builder→Gate→Reviewer laufen ohne manuellen Eingriff durch.
Verknüpft: [[app-brain/core]] · [[app-brain/architecture]]
