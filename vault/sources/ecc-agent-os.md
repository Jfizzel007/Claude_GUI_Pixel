---
area: engine
tags: [quelle, ecc, gehirn, schichtung, continuous-learning]
---

# Source: ECC (affaan-m) — Agent-OS / geschichtetes Wissen

- **URL:** https://github.com/affaan-m/ECC (Doku de-DE: `docs/de-DE/README.md`)
- **Was:** Harness-natives „Operator-System" für agentische Arbeit (Claude Code/Cursor/Codex …):
  Skills + Rules + Instincts + Memory + Hooks als integrierte Schichten.

## Kernideen (für [[decisions/gehirn-architektur]])
- **Geschichtetes Wissen nach Abruf-Frequenz:** **Rules** (immer erzwungen) / **Instincts** (häufige
  Muster, **confidence-scored**) / **Skills** (kuratierte Workflows) / **Agents** (enge Scopes).
- **Continuous Learning v2:** Muster extrahieren (`/learn-eval`) → clustern (`/evolve`) → promoten
  (Projekt→global). Instincts = YAML-Markdown mit `confidence`/`source`/`tags`.
- **Persistenz:** SQLite-State-Store + Hooks `memory-persistence/` (SessionStart/End laden/speichern
  ~8000 Zeichen Kontext; `ECC_SESSION_START_MAX_CHARS`).
- **Kontext-Disziplin:** **strategische Kompaktierung** an Task-Grenzen (nicht reaktiv bei 95%);
  **iteratives Retrieval** (breit→eng) gegen Subagent-Bloat; sonnet für ~80%, <10 MCPs, `/clear`.
- **CLAUDE.md = projekt-skopiertes Langzeitgedächtnis**, beim SessionStart injiziert.

## Übertrag aufs Projekt
Bestätigt unsere Schichtung (immer-geladener Kern + geholter Rest) + den Self-Improve-Motor
(Lessons mit `area:`/Konfidenz, `/dream` als evolve/promote-Pendant). Daily-Note-Persistenz via `/handover`.
Verknüpft: [[index]] · [[decisions/gehirn-architektur]] · [[concepts/xp-training-loop]]
