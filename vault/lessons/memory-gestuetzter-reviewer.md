---
area: engine
---

# Lesson: Den Reviewer mit dem Gehirn füttern — Diff gegen vergangene Fehler prüfen

**Kontext (7.21):** Der adversariale Self-Steering-Reviewer (Doer≠Judge, G5.2) bekam bisher nur den
Selbst-Kern (`core.md`) — NICHT die Lessons. Seine Anweisung „nutze die passenden Lessons" war damit
zahnlos (keine Karten im Kontext). 7.21 macht „nie zweimal denselben Fehler" zum **Mechanismus**: der
Reviewer erhält die Lessons-Karten und prüft den Diff dagegen.

## Umsetzung (chirurgisch)
- `readBrainContext`/`readProjectBrain` um einen **cwd-Parameter** erweitert (Default = `getCurrentCwd()`).
  Damit kann der Reviewer den Gehirn-Kontext **seines Worktrees** bekommen, nicht den Dashboard-cwd.
- Die **3** Reviewer-Aufrufe (sequentieller Loop, agentischer `runReviewer`, `selfsteerReview`-Handler)
  bekommen `appBrainCore = readBrainContext(<worktree|ss.dir>)` statt `readAppBrainCore()`/`core`.
  **Builder/Planner bleiben bewusst auf `core`** (sie sollen bauen/planen, nicht gegen Lessons prüfen).
  **Update (2026-06-23): der Decider** bekommt inzwischen Kern **+ Gehirn-KARTE** (map-only, `audience:'autonomous'`
  → keine „öffne per Read"-Einladung) — er soll *wissen, was existiert*, ohne Lesson-Bodies als Pseudo-Regeln
  aufzulösen. Die Begründung dieser Lesson bleibt gewahrt; Details: [[decider-map-only-autonomous-audience]].
- `reviewer.md`: „Gehirn-Abgleich" — die 1–3 thematisch passenden Lessons per **Read** öffnen; verletzt der
  Diff eine dokumentierte Erkenntnis → **FAIL mit Slug**; keine passende → normal weiter, **nichts erfinden**
  (kein Falsch-FAIL).

## Warum das sauber ist
- **Index-First, kein Bloat:** in den Prompt fließen nur die **Index-Karten** (global + worktree-projekt,
  gegen `INDEX_MAX_CHARS` gekappt) — die Lesson-Volltexte öffnet der Reviewer selbst per Read (READ_ONLY_DISABLED
  erlaubt Read/Glob/Grep; bypassPermissions+allowAll → auch absolute `app-brain/lessons`-Pfade außerhalb cwd lesbar).
- **Kein Regress:** der Default-Parameter macht den Dashboard-Aufruf (parameterlos) verhaltensgleich; der
  Selbst-Kern bleibt in jedem Pfad die erste Schicht. Worktree ohne Vault → Kern+Global bleiben, Reviewer läuft normal.
- **Worktree = GUI-Checkout** → sein `vault/` ist das GUI-Gehirn mit genau den Engine/UI-Lessons, gegen die ein
  GUI-Selbst-Diff zu prüfen ist.

## Live-Grenze
Das eigentliche Gate ist **verhaltensbasiert** (erkennt der LLM-Reviewer eine Verletzung und nennt den Slug?)
und nicht maschinell prüfbar — ein echter Self-Steering-Lauf (mit Login) zeigt es. Das gesamte ermöglichende
Wiring ist unit-getestet (composeBrainContext geschichtet, resolveProjectBrain) + adversarial reviewt.

Verknüpft: [[index]] · [[lessons/globales-gehirn-schichten]] (7.20) · [[lessons/pro-projekt-gehirn-cwd]] (7.19) ·
`app-brain/lessons/doer-not-judge` · [[decisions/self-steering-gui-endstate]]
