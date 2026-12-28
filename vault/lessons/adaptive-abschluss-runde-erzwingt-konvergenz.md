---
area: engine
tags: [crosscheck, debatte, konvergenz, doer-judge, schiedsrichter, live-bestaetigt]
---
# Adaptive Abschluss-Runde erzwingt Konvergenz statt ausgelaufener Runden (live bestätigt)

**Kontext:** Mehr-Runden-Cross-Check (A↔B-Debatte, Runden-Wähler 1–5; bis 2026-06-27 max 3) lief bei fester Rundenzahl oft in eine
**ausgelaufene Debatte**: die letzte Runde brachte noch neue, starke Befunde, die dann **unbeantwortet** als
„offene Punkte" in der Synthese landeten — die wertvollsten Einsichten blieben gerade ungelöst. Fix:
**Adaptive Abschluss-Runde** ([[decisions/zwei-agenten-cross-check]]) — ein stiller, neutraler Schiedsrichter
(`crossCheckConvergenceSystem`/`parseConvergence`) prüft nach den geplanten Runden, ob noch **ergebnis-
relevanter** Dissens offen ist; falls ja, **genau EINE** gezielte Extra-Runde nur zu diesen Punkten
(`crossCheckClosingPrompt`: „geh AUSSCHLIESSLICH auf die offenen Punkte ein, keine neuen Themen"), dann erst die
Synthese.

## Live-Beleg (2026-06-21, A/B-Vergleich, frischer Chat = kein Bias)
Dieselbe Frage (Industrie-Daten-Intake), **2 Runden** eingestellt — zweimal gefahren:
- **Ohne** Adaptive Runde (Vorlauf): endete mit **4 offenen Punkten** in der Synthese (Standing-Feed, Gate-
  Schwere, Risiko-Ranking, Golden Example) — Runden liefen aus, Befunde dangling.
- **Mit** Adaptive Runde: 2 Runden = A→B→A→B (4 Beiträge); der Schiedsrichter erkannte 2 offene Cruxes
  (Normalisierungs-Zielfunktion, Anker-Zirkularität) → **eine** Extra-Runde („Schluss-Replik A/B", Beiträge 5+6)
  → Synthese. **Ergebnis: echte Konvergenz** — beide Seiten erklären explizit „nichts Wesentliches bleibt
  offen", die „offenen Punkte" der Synthese sind nur noch *additive* Präzisierungen ohne Richtungs-Dissens.
- **Beweis, dass der Closing-Prompt griff:** die Schluss-Repliken eröffnen **kein** neues Fass (B wörtlich:
  „Ich manufakturiere keinen Rest-Dissens") und treiben nur die zwei benannten Punkte zu Ende — „keine neuen
  Themen" hielt. Nebeneffekt: der Lauf wurde dadurch auch **technisch tiefer** (vom Prozess-Level auf den
  konkreten Matching-Algorithmus), weil die Cruxes ausverhandelt statt liegengelassen wurden.

## Regel
**Bei fixer Iterationszahl ist die letzte Runde die gefährlichste** — sie produziert oft die besten, aber
unbeantworteten Befunde. Ein **adaptiver Abschluss** (Konvergenz-Check → 1 gezielte Runde nur auf die offenen,
ergebnis-relevanten Punkte → dann Zusammenfassung) verwandelt „ehrlich offen" in „aufgelöst", **ohne**
unbegrenzte Kosten. Schlüssel-Eigenschaften, die es trägt: Schiedsrichter **best-effort** (Fehler kippt die
Debatte nicht), `parseConvergence` **fail-closed** (unklar → keine Leer-Runde), **max. 1** Extra-Runde
(bounded), Closing-Prompt **eng skopiert** („nur offene Punkte, keine neuen Themen") — sonst öffnet die
Abschluss-Runde selbst wieder neue Fronten und das Problem verschiebt sich nur. Übertragbar auf jeden
fixed-round Multi-Agent-Loop (Training-Judge, Self-Steering-Decider): **Terminierung an Konvergenz koppeln,
nicht nur an einen Zähler.**

*Quelle: Adaptive Abschluss-Runde, Commit e7ec802 (verify 572/test:ui 32, Reviewer PASS); Live-A/B-Vergleich
2026-06-21. Verknüpft:* [[decisions/zwei-agenten-cross-check]] · [[lessons/sprecher-filter-braucht-getaggtes-idle]] ·
[[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]] · [[index]]
