---
area: training
title: Trainings-Loop v1 — aseprite-meister (Doer≠Judge, Live-Leveln, ehrlicher Sink)
---
# Trainings-Loop v1: aseprite-meister

Erste echte Umsetzung des XP-Konzepts ([[../decisions/training-xp-konzept]]) am Beispiel Pixel-Art.

**Speicherorte (das „Gedächtnis" des Agenten) — User-Ebene, nicht im Repo:**
- `~/.claude/agents/aseprite-meister.md` — Agent-Definition (liest vor jeder Aufgabe sein Gehirn).
- `~/.claude/training/aseprite-meister/brain.md` — **Gehirn**: Methode + gelernte Heuristiken (wächst).
- `~/.claude/training/aseprite-meister/stats.json` — `{domain, runs:[{task,score,ts,note}]}`;
  scores für die App = `runs.map(r => r.score)`.
- `~/.claude/skills/aseprite-meister/` — Platz für selbstgebaute Tools/Skripte (noch leer).

**Loop pro Lauf:** Sprite via Aseprite-MCP zeichnen → **strenger Judge-Subagent** bewertet
(Doer≠Judge!, feste 5-Kriterien-Rubrik à 0–100: Erkennbarkeit/Silhouette/Palette/Schattierung/Sauberkeit)
→ Score + Befunde → Heuristik ins `brain.md` → Lauf in `stats.json`. Level = `computeLevel`
(rollendes 5er-Fenster, Schwellen [40,55,68,80,90], <5 Läufe → Level 0).

**Belegt (6 Läufe, echte Judge-Scores):** Herz 81 · Edelstein 73 · Münze 87 · Pilz 61 · Schlüssel 39
· „Stern"-**Probe** 15. Nach 5 Läufen Ø 68.2 → **Level 3**; die schlechte Probe zog das Fenster auf
Ø 55.0 → **Level 2**. Der Training-Tab las die Daten **live** (chokidar-Watcher auf `~/.claude/training`)
und sank sichtbar **L3 → L2** ohne Neuladen → das Ehrlichkeits-Versprechen (Score/Level kann sinken)
ist real und sichtbar.

**Ehrlich eingeordnet:** v1 sind **unabhängige Aufgaben** in EINER Batch-Eval, **kein** erfundener
Lernverlauf — die Reihenfolge ist Erstell-Reihenfolge (darum die schwankende Kurve, kein monotoner
Anstieg). Echtes Round-über-Runde-Besserwerden entsteht erst, wenn künftige Läufe die
`brain.md`-Heuristiken anwenden. Anti-Inflation: Doer≠Judge, feste Rubrik, Level kann sinken,
auditierbares `stats.json`.

**Architektur-Notiz:** `src/main/training.ts` ist electron-frei (`parseStats` wirft nie,
`listTrainingSpecialists` ist pro Unterordner crash-resistent) → testbar (8 Tests). Reviewer-Fix:
`selectedIndex` beim Live-Reload clampen (Liste kann schrumpfen).

**Nächster Hebel (Backlog):** mehr Läufe + periodische Gehirn-Destillation; dann den Spezialisten
Charakter 1 neu zeichnen lassen ([[../decisions/charakter-assets-nach-training]], 5.3/5.4 nachholen).

Verwandt: [[aseprite-add-frame-kopiert-cel]], [[gui-gate-screenshot-automation-windows]] (Live-Beleg),
[[reducer-rein-aber-event-sequenz-bricht]] (Live-Sequenz statt nur Unit-Test).
