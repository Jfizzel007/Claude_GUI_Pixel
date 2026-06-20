---
area: engine
tags: [selfsteer, audit, reviewer, backlog, ux, persistenz]
---
# Reviewer-FAIL-Grund wird nicht persistiert (nur live im UI) — Audit-Lücke

**Kontext/Auslöser:** Datenprojekt-Test 2026-06-20. Ein Self-Steering-Lauf stoppte mit **Reviewer FAIL**. Um
„anwenden vs. fixen" zu entscheiden, brauchte der Orchestrator den **Befund** — der stand aber **nur live
im UI-Panel**. Der Mensch musste ihn von Hand kopieren; in `userData/.../` war für den Lauf **kein**
Events-/Audit-File mit der Begründung auffindbar.

## Problem
Die persistierte Audit-Zusammenfassung (`RunSummary`/`perStep`, `.selfsteer-runs/`) hält **Outcome,
`verdict: pass|fail`, `reason` (Stop-Grund), Schritte, `diffStat`, `usage`** fest — **aber nicht den
ausführlichen Reviewer-Begründungstext** (Findings + Verdict-Reasoning). Zusätzlich wird bei reinem
**`awaiting-review`/gestoppt** (noch kein apply/discard) teils gar keine Zusammenfassung geschrieben.
→ Genau die wertvollste Info (das „Warum" eines FAIL) ist nach Session-Ende **weg**.

## Ursache
Der Reviewer-Text **streamt** als Event ins UI, wird aber nicht in ein dauerhaftes Feld der
Run-Persistenz übernommen. `perStep` kennt nur `verdict`, nicht die Begründung.

## Lösung / To-do (Backlog)
- Feld an `perStep`/`RunSummary` ergänzen (z. B. `reviewNote` / `reviewFindings`) und den
  Reviewer-Begründungstext dort ablegen.
- **MIT in den Whitelist-Parser** (`normalizeRunSummary`, ggf. `parseSession`) — sonst lautlos weg bei
  Save UND Load (vgl. [[lessons/persistenz-whitelist-neues-feld]]); Round-Trip-Test Pflicht.
- Auch bei **`awaiting-review`/gestoppt** schreiben, nicht nur bei apply/discard (vgl.
  [[lessons/audit-trail-perstep-aufklappbar]], Stichwort `completed===0`).
- UI: im aufklappbaren Verlauf / in den Nachtläufen anzeigen.

## Künftig vermeiden / Regel
Das „Warum" eines Reviewer-FAIL ist die **teuerste Audit-Information** — der Reviewer fängt genau die Bugs,
die das Gate strukturell nicht sieht ([[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]]).
**Was nur live im UI steht, ist für spätere Triage/Lernen verloren → in `.selfsteer-runs/` festhalten.**

*Status: offen (Backlog, `Verbesserungen.md`). Verknüpft:*
[[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]] · [[index]]
