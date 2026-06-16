---
area: engine
---

# Lesson: Projektübergreifendes Gehirn als zusätzliche, immer-injizierte „Index-zuerst"-Schicht

**Kontext (7.20, Phase-4-Moat):** Nach 7.19 (Projekt-Gehirn folgt dem cwd) fehlte das *kompoundierende*
Lernen: eine Erkenntnis aus Projekt A war in Projekt B unsichtbar. Lösung: eine **globale** Lessons-Schicht,
die in **jeder** Dashboard-Anfrage mitläuft — unabhängig vom gewählten Ordner.

## Drei Gehirn-Lagen im Dashboard-Kontext (Reihenfolge fix)
1. **Selbst-Kern** (`app-brain/core.md`) — Identität, immer (unverändert).
2. **Globales Gehirn** (`app-brain/lessons/index.md`) — projektübergreifende Lessons, **immer** (NEU, 7.20).
3. **Projekt-Gehirn** (`<cwd>/vault/index.md`) — projektspezifisch, cwd-abhängig (7.19).

## Schlüssel-Mechanik
- **„Immer da" = aus dem App-Repo lesen, nicht aus dem cwd.** `readGlobalBrainIndex` nutzt **dieselben
  Kandidatenpfade wie `readAppBrainCore`** (`app.getAppPath()` / `__dirname/../../` / `process.cwd()` →
  `app-brain/lessons`). Damit erbt die globale Schicht den bewährten, projektunabhängigen core.md-Mechanismus
  (G4) — sie erscheint zwangsläufig in jedem Projekt, auch Fremd-Ordnern. (Bonus: liegt im GUI-Repo → via git
  gebackupt; `asar:false` macht sie auch im Package lesbar.)
- **`composeBrainContext(core, layers: BrainLayer[])`** statt fester Parameter — N beschriftete „Index zuerst"-
  Schichten. Kappung `INDEX_MAX_CHARS` **pro Schicht** (eine kann die andere nicht verdrängen); leere Schichten
  fallen raus (kein leerer Block / loser `---`). Refactor unkritisch: `composeBrainContext` hat genau **einen**
  produktiven Aufrufer (`readBrainContext` → Chat-Send); Self-Steering/Planner/Reviewer nutzen nur `readAppBrainCore()`.

## Inhaltliche Disziplin (globale vs. projekt-Lessons)
- Global = **destillierte Prinzipien**, projekt-agnostisch formuliert; projektbezogene Zahlen nur als **Evidenz**
  markieren („empirisch in diesem Projekt: 74 vs 56"), nie als Annahme, die in Fremd-Projekten falsch wäre.
- Keine harten Pfade/Tool-Namen in den globalen Volltexten. Index-First: nur den **Index** injizieren + Wurzel-
  Pointer; Volltexte on-demand per Read.
- Seeds 7.20: `doer-not-judge`, `leitplanke-als-code`, `index-first-retrieval` (alle aus diesem Projekt bewiesen,
  aber universell).

## Offen (bewusst auf 7.22 verschoben)
Die **Schreib-Seite** „merk dir das projektübergreifend" (in-process-MCP `mcp__gehirn__merke_global`) gehört zu
den Schreib-Pfaden (7.22) — sonst wäre 7.20 zu breit geworden und hätte die sensible Kontext-Stelle mit MCP-/
Catalog-/canUseTool-Fläche vermischt. Bis dahin: globale Lessons manuell in `app-brain/lessons/` pflegen.

Verknüpft: [[index]] · [[lessons/pro-projekt-gehirn-cwd]] (7.19) · [[lessons/index-first-dashboard-kontext]] (7.7) ·
[[decisions/phase4-cockpit-reife-universelles-gehirn]] · [[decisions/gehirn-architektur]]
