---
area: training
tags: [training, xp, level, eval, judge, gehirn, anti-inflation, milestone-6]
---

# Decision: Trainings-/XP-Konzept (Metriken, Level, Gehirn, Inflations-Schutz)

- **Datum:** 2026-06-14
- **Status:** beschlossen (User: „ehrliches Modell, Level kann sinken"). Festlegung für M6 (6.2/6.3).
- Baut auf [[../concepts/xp-training-loop]] auf und macht es konkret.

## Kontext
Spezialisten-Agents (erstes Ziel: ein **Aseprite-Künstler** für Charakter 1, siehe
[[charakter-assets-nach-training]]) sollen Tool-Nutzung in Eval-Schleifen „trainieren". 6.1 zieht die
konkreten Regeln fest, 6.2 baut den Training-Tab, 6.3 den Loop v1.

## Ehrliche Grenze (nicht wegmogeln)
Das **Modell lernt nicht** (Kontext ist nach jeder Session leer). Was „levelt", sind **Artefakte**:
① das **Gehirn** des Spezialisten (destillierte Heuristiken/Lessons, md), ② sein Tool/Skill,
③ die Eval-Suite (Aufgaben + Referenzen/Rubrik). Da der Agent jeden Lauf mit besserem Gehirn startet,
wirkt es kumulativ wie Lernen. = **Kontext-/Prompt-Engineering mit Messschleife, KEIN Fine-Tuning.**
Fortschritt plateaut (anfangs große Sprünge) → Level-Schwellen steigen.

## Entscheidung

### Speicherort (projektübergreifend, User-Ebene)
- Spezialist: `~/.claude/agents/<name>.md` (gleiches Frontmatter-Format wie Projekt-Agents, 3.2).
- Gehirn + Stats: `~/.claude/training/<name>/` mit `brain.md` (destillierte Heuristiken, die der
  Agent VOR jedem Lauf liest) und `stats.json` (Level, Score-Verlauf, Lauf-Protokoll). Der
  Training-Tab (6.2) liest von dort; der Gehirn-Viewer zeigt `brain.md`.

### Score je Lauf (0–100) = objektiv + Judge
- **Objektive Metrik (~60 %, wo verfügbar):** je Domäne automatisch gemessen, nicht LLM-geraten.
  - Aseprite/Art: `sprite_diff` Match-% gegen Referenz (Rebuild-Aufgaben). Freie Kreation ohne
    Referenz → Rubrik-only (siehe Judge).
  - Code/Builder: Anteil bestandener Tests + Lint-clean (0/1) + Typecheck (0/1).
  - Research: Anteil belegter Aussagen / Checklisten-Abdeckung.
- **Strenger Judge (~40 %, immer):** **separater** adversarialer Agent (Doer ≠ Judge), bewertet
  gegen eine **feste Rubrik** (domänenspezifische Kriterien), Bug-Hunt-Haltung, erst Befunde dann
  Score — nie gegen sein eigenes Vorurteil. Ohne objektive Metrik = Judge-only mit detaillierter
  Mehr-Kriterien-Rubrik (Mittel), um Subjektivität zu dämpfen.

### Level-Modell (ehrlich, rollendes Fenster — vom User gewählt)
- Score je Lauf ∈ [0,100]. **Level = höchste Schwelle, die der Schnitt der letzten 5 Läufe hält:**
  **L1 ≥ 40 · L2 ≥ 55 · L3 ≥ 68 · L4 ≥ 80 · L5 (Meister) ≥ 90** (steigend wegen Plateau).
- Erst ab 5 Läufen gibt es ein Level. **Sinkt die Leistung, sinkt das Level** (kein monotones XP).
- **XP-Balken (GUI):** Fortschritt im aktuellen Band Richtung nächster Schwelle (= rollender Schnitt),
  nicht ein nur-aufwärts-Zähler.

### Schutz vor Selbstbewertungs-Inflation (Pflicht-Design)
1. **Doer ≠ Judge** (getrennte Rollen).
2. **Objektive Signale zuerst**, wo es sie gibt (Pixel-Diff, Tests) — maschinell, nicht Selbsturteil.
3. **Variierende / held-out Aufgaben** aus einem Aufgabenpool → testet Generalisierung, kein
   Auswendiglernen der einen Trainingsaufgabe.
4. **Rollendes Fenster → Level kann sinken;** ein absichtlich schlechter Lauf senkt den Schnitt
   (Gate-Probe 6.3: schlechtes Ergebnis → Score sinkt, kein Level-Up).
5. **Auditierbar:** jeder Lauf protokolliert `{Aufgabe, Artefakt-Pfad, objektive Metrik,
   Judge-Befunde, End-Score}` in `stats.json` → menschlich prüfbar, nicht nur eine Zahl.
6. **Gehirn-Destillation** (periodisch, wie `/dream`): `brain.md` knapp halten/verdichten — eine
   wuchernde Datei verschlechtert den Agent (Kontext-Verwässerung) statt ihn zu verbessern. Cap +
   Destillationslauf.

### Kosten
Trainingsläufe sind tokenintensiv (mehrere Durchläufe + Vision-Vergleiche) → **manuell ausgelöst**,
bewusst dosiert, Max-Abo-Kontingent im Blick (keine Auto-Endlosschleife).

## Umsetzung / Wiedervorlage
- **6.2:** Training-Tab — Spezialisten-Liste, XP-Balken + Level (rollendes Fenster), Score-Verlaufskurve,
  Gehirn-Viewer (`brain.md`). Mock-Daten-Gate; Probe: Agent ohne Historie → Level 0, kein NaN.
- **6.3:** Loop v1 am Beispiel Aseprite — Lauf → Eval (objektiv + Judge) → Lesson ins Gehirn →
  Score/Level-Update; Probe: absichtlich schlechtes Ergebnis → Score sinkt, kein Level-Up.
- Danach: den trainierten Aseprite-Spezialisten für die echte Charakter-1-Figur nutzen
  ([[charakter-assets-nach-training]]).

Verknüpft: [[../index]] · [[../concepts/xp-training-loop]] · [[charakter-assets-nach-training]] · [[../concepts/agent-event-mapping]]
