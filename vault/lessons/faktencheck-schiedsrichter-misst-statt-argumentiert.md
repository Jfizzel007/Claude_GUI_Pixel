---
area: engine
tags: [crosscheck, faktencheck, verifikation, mcp, read-only, debatte]
---
# Debatten-Agenten prüfen sich per Argument, nicht per Messung → Faktencheck mit read-only Mess-Tool

**Befund (2026-06-21):** Beim Cross-Check zur „größter-Hebel"-Frage lagen die Diskutanten bei **empirischen**
Behauptungen teils daneben (`daily/` „leer" — war 22 Dateien; „~60 % über Limit" unquantifiziert), obwohl der
*Mechanismus* korrekt am Code gelesen war. Ursache (am Code verifiziert): Die Diskutanten sind **shell-frei**
(`READ_ONLY_DISABLED` = Write/Edit/Bash) → sie können nicht `wc`/`ls`/`grep -c`, also nicht **quantifizieren**
und ein verdächtiges Tool-Ergebnis nicht **gegenchecken**; und sie prüfen sich gegenseitig nur per **Argument**
(jeder Agent hat seinen eigenen, isolierten Tool-Lauf — B's falsches Glob sieht A nie). Erst die manuelle
Orchestrator-Gegenprüfung (Bash `wc -m`/`ls`) machte den Befund hart → [[lessons/cross-check-fand-eigenen-moat-bug]].

## Regel
**In einer Debatten-/Multi-Agenten-Schleife reicht Argument nicht — gib ihr Messung.** Zwei Bausteine, beide
read-only (Sicherheitsmodell „Agenten ändern nie etwas" bleibt):
1. **Read-only Mess-Tool** (`measure`-MCP: `file_stats`=Bytes/Zeichen/Zeilen, `list_dir`=count; seit
   2026-06-27 auch `run_probe` = der vom Menschen gesetzte Analyse-Befehl des Projekts, Closure-fixiert) —
   eng gefasst, path-traversal-sicher, Wurzel per Closure fixiert. Genau die Philosophie aus FP.3/`run_probe`:
   *„enger als Bash, nicht weiter"* — quantifizieren ohne Shell.
2. **Verifikations-Schiedsrichter** (Sprecher `check`): ein Turn **vor der Synthese**, der die 3–5 tragenden
   nachprüfbaren Behauptungen am echten Code/FS **misst** (HÄLT/FALSCH + Beleg) statt zu argumentieren; die
   Korrektur landet im Transkript → die Synthese rechnet mit ihr. Sichtbar als „Faktencheck"-Bubble (Figuren
   ignorieren den Sprecher, nur a/b). Neutral auf `modelDefault`.

**Kernsatz:** *Ein Schiedsrichter, der nicht messen darf, ist nur ein weiterer Argumentierer.* Erst Mess-Tool
**plus** Schiedsrichter trägt — generalisiert die manuelle Orchestrator-Gegenprüfung **in die Schleife**
(dasselbe Prinzip wie die Adaptive Abschluss-Runde: Struktur einbauen statt auf den Menschen hoffen).
Falle vermieden: neues in-process-MCP **überall** verdrahten — Katalog **und** Schalter-Whitelist
(`toolsSetEnabled`), sonst ist der Toggle UI-Optik ohne Wirkung (Reviewer-FAIL→Fix).

*Quelle: Verifikations-Schiedsrichter + `measure`-Tool, verify 587/test:ui 33, Reviewer FAIL→PASS (2026-06-21).
Verknüpft:* [[decisions/zwei-agenten-cross-check]] · [[lessons/cross-check-fand-eigenen-moat-bug]] ·
[[lessons/builder-verifiziert-via-gate-tool-kein-shell]] · [[lessons/leitplanke-als-code-nicht-prompt]] · [[index]]
