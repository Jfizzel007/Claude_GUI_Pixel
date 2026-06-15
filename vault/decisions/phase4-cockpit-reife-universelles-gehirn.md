---
area: general
---

# Decision: Phase 4 — Cockpit-Reife & universelles Gehirn (Produktrichtung)

**Datum:** 2026-06-16 · **Status:** abgenickt (User) · **Detail/Schritte:** `PLAN.md` → „Phase 4" (7.19–7.31).

## Entscheidung
Nach dem Autonomie-Fundament (Phase 3, 7.14–7.18) wird die GUI von einem *für sich selbst* sicher
selbst-umbaubaren Cockpit zu einem **universellen Werkzeug**: es versteht **jedes** Projekt, auf das man es
richtet, verbessert es sicher und wird dabei **dauerhaft klüger**.

## Begründung — der Moat gegenüber generischen Agent-Desktops (Hermes/OpenClaw …)
Die sind **Agent-Runner**. Unsere drei Dinge, die die nicht haben — und an denen Phase 4 gezielt zieht:
1. **Kompoundierendes Gedächtnis** — Wissen wächst projektübergreifend, statt Wegwerf-Kontext.
2. **Sicherer Selbstumbau** — Worktree/Gate/Reviewer/Rollback/Audit (Phase 3) jetzt auf *jedes* Projekt.
3. **Affektive Pixel-Identität** — ein Charakter mit Gedächtnis/Stimmung; unkopierbar ohne unseren Stil.

## Struktur (4 Blöcke, Reihenfolge bewusst: erst Gehirn universell, dann Selbstumbau darauf, dann Charakter + Politur)
- **A — Universelles Gehirn:** 7.19 Pro-Projekt-Gehirn beim Ordnerwechsel laden (Fundament; heute lädt nur die
  CLAUDE.md des cwd automatisch via SDK-Default, NICHT `PLAN.md`/`vault/` des Fremd-Projekts) · 7.20
  projektübergreifende Lessons-Schicht · 7.21 Memory-gestützter Reviewer · 7.22 Auto-Lesson + Lernen aus Fails.
- **B — Universeller Selbstumbau:** 7.23 Self-Steering auf Fremd-Projekte · 7.24 Eval-Suite (Selbstschutz) ·
  7.25 Vorschlags-Modus (advisory) + geplante Läufe.
- **C — Charakter als Intelligenz:** 7.26 Companion mit Gedächtnis/Stimmung · 7.27 Session-Recap + Subagenten-Crew.
- **D — Daily-Driver-Politur** (aus `Verbesserungen.md` + 7.12-Folge): 7.28 cwd per Pfad + Projekt-Switcher ·
  7.29 Chat von Hintergrund-Jobs entkoppeln · 7.30 Kosten/Token + PixelLab-Reife · 7.31 Logging + UI-Politur.

## Empfohlene Kern-Kette (macht es einzigartig)
**7.19 → 7.20 → 7.23 → 7.24/7.21.** Ergebnis: *„Ein Cockpit, das jedes deiner Projekte versteht, sicher
verbessert und dabei dauerhaft klüger wird — mit einer Figur, die sich erinnert."*

## Geprüfter Stand (Ausgangslage, am Code verifiziert 2026-06-16)
- Immer geladen (egal welcher Ordner): `app-brain/core.md` + GUI-eigene `vault/index.md` ([brain.ts](../../src/main/brain.ts),
  an der Dashboard-Stelle [ipc.ts](../../src/main/ipc.ts)). Das injizierte „Projekt-Gehirn" ist IMMER das der GUI.
- Vom gewählten Ordner automatisch aktiv (SDK, weil `cwd` gesetzt + kein `settingSources`): dessen `CLAUDE.md`
  + `.claude/` (Agents/Skills/Commands/Settings). NICHT automatisch: `PLAN.md` + Obsidian-`vault/` des Ordners.
  → genau die Lücke, die 7.19/7.20 schließen.

Verknüpft: [[index]] · [[decisions/cockpit-daily-driver]] · [[decisions/self-steering-gui-endstate]] ·
[[decisions/gehirn-architektur]]
