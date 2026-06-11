# Concept: XP-Training-Loop — Agents, die „leveln"

## Definition
Spezialisten-Agents (z. B. „Aseprite-Künstler") trainieren Tool-Nutzung in **Eval-Schleifen**:

```
Lauf:  Aufgabe ausführen (Tool bauen/nutzen, z. B. Sprite nach Referenzbild)
  → Eval: Ergebnis messen (objektive Metrik + strenger Judge)
  → Analyse: „Warum ist die Referenz besser?" → Lesson ins Gehirn (md-Datei)
  → ggf. Tool-Code verbessern
  → XP-Update; Level-Up wenn Score-Schwelle dauerhaft geknackt
```

## Ehrliche Grenzen (wichtig, nicht wegmogeln)
- Das **Modell** lernt nicht — sein Gedächtnis ist nach jeder Session leer. Was levelt, sind die
  **Artefakte**: ① das Tool (Code), ② das **Gehirn** = Lessons-/Skill-Datei des Agents,
  ③ die Eval-Suite (Referenzbilder/Tests). Da der Agent jedes Mal mit besserem Gehirn startet,
  wirkt und funktioniert es wie Lernen — kumulativ über Zeit.
- Fortschritt **plateaut**: Anfangs große Sprünge, später kleine. XP-Kurve entsprechend gestalten
  (steigende Level-Schwellen), sonst frustriert das System optisch.

## Schutz vor Selbstbewertungs-Inflation (Pflicht-Design)
1. **Objektive Metriken zuerst:** Bildvergleich (z. B. pixelweise Ähnlichkeit/Strukturmaße),
   bestandene Tests, Erfolgsquote über N Läufe — nicht „Claude findet sich gut".
2. **Strenger Judge** als zweite Stimme: Bug-Hunt-Haltung, erst Befunde, dann Score; bewertet
   gegen **feste Kriterien**, nie gegen das eigene vorherige Urteil.
3. **Gehirn-Destillation:** wachsende md-Datei periodisch verdichten (wie `/dream`), sonst
   verwässert sie den Kontext und der Agent wird *schlechter* statt besser.

## Anwendung im Projekt
- **Speicherort:** trainierte Agents + Gehirne auf **User-Ebene** (`~/.claude/agents/`,
  `~/.claude/skills/`) → projektübergreifend nutzbar (Design-Agent in jedem Projekt abrufbar).
- **Training-Tab (GUI):** Agentenliste · XP-Balken · Level · Score-Verlaufskurve · Gehirn-Viewer.
  XP = Eval-Score-Fortschritt, Level-Up = Schwelle über mehrere Läufe stabil.
- **Kosten:** Trainingsläufe sind tokenintensiv (viele Durchläufe + Vision-Vergleiche) —
  bewusst dosieren, Max-Abo-Kontingent im Blick behalten.
- Umsetzung: PLAN-Meilenstein 6; Detail-Festlegung (Metriken je Tool-Typ, Schwellen) in
  Schritt 6.1 als eigene Decision.

Verknüpft: [[../index]] · [[agent-event-mapping]]
