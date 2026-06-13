---
area: art
tags: [charakter, aseprite, training, sprite, milestone-5, milestone-6, deferral]
---

# Decision: Charakter-1-Assets (5.3) + Sprechblasen (5.4) nach M6 mit trainiertem Aseprite-Agent

- **Datum:** 2026-06-14 (während Meilenstein 5)
- **Status:** beschlossen (User), Wiedervorlage nach M6 (Training)

## Kontext
5.3 = den echten Chibi-Charakter (braunhaarige Teufel-Variante, 7 Zustände, ≥2 Frames, loopt) via
Aseprite-MCP bauen. Ein erster freier Orchestrator-Versuch (Opus + Aseprite-MCP, 32×48, mit Outline)
ergab eine **erkennbare, aber nicht überzeugende** Platzhalter-Figur — pixelgenaues Charakter-Design
von Hand im Orchestrator-Loop ist langsam und konvergiert bei dieser Qualität schlecht.

## Entscheidung
- Die grobe Figur **als Platzhalter drinlassen** (`src/renderer/src/assets/character-1.png` + `.json`,
  nur `idle`; in `SpriteDebug` eingebunden). Player + Event-Mapping aus **5.1/5.2 sind fertig** und
  zeigen sie live.
- **5.3 (echte Figur + 7 Animationen) und 5.4 (Sprechblasen) zurückstellen** (`[»]` im PLAN) —
  **nicht** als „fertig" abhaken.
- **Wiedervorlage nach M6:** In **6.3** wird ohnehin ein Trainings-Loop am **Beispiel Aseprite**
  gebaut ([[../concepts/xp-training-loop]]). Damit einen **Aseprite-Spezialisten** trainieren, der
  deutlich bessere Figuren erzeugt → Platzhalter ersetzen, Animationen + Sprechblasen nachholen.

## Begründung
- Bessere Qualität durch einen fokussiert trainierten Spezialisten statt mühsames Hand-Pixeln jetzt.
- Kein verlorener Aufwand: Das **Format steht** (Aseprite-Spritesheet-JSM: `frames[]` + `meta.frameTags[]`),
  der Player konsumiert es bereits → die finale Figur „droppt ein".
- Verzahnt zwei Meilensteine sinnvoll (M6 liefert das Werkzeug für die M5-Wiedervorlage).

## Wiedervorlage / Trigger
Nach Abschluss von 6.3 (Aseprite-Trainings-Loop): Charakter 1 neu erstellen → `character-1.png/.json`
ersetzen, 5.3-Animationen + 5.4-Sprechblasen abschließen (Backlog-Eintrag im PLAN).

Verknüpft: [[../index]] · [[../concepts/xp-training-loop]] · [[../concepts/agent-event-mapping]]
