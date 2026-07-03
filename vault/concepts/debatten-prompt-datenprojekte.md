---
area: general
tags: [crosscheck, debatte, prompt-vorlage, datenprojekte, recherche, leakage]
---

# Debatten-Prompt für Datenprojekte (Vorlage, erprobt 2026-06-27 am Datenprojekt)

Wiederverwendbares Muster für tiefe Cross-Check-Recherchen (Runden 4–5) über ein **Datenprojekt**
(Feature-Tabellen, Backtests, Modelle). Kern-Erkenntnis: **nicht mit fertigen Methoden von außen anfangen**
(„baue Elo/Kelly ein") — das lenkt die Suche auf Bekanntes; stattdessen die **eigenen Daten + vorhandenen
Befunde die Richtung vorgeben lassen** und das Web nur gezielt zur Bestätigung gefundener Signale nutzen.

## Die 3 Phasen (in den Prompt schreiben)
1. **SYSTEM VERSTEHEN (Ordner, Read/Grep/Glob):** Pflichtlektüre benennen (Domänen-Doku, Feature-Builder-
   Skript, Reports MIT echten Zahlen, Roh-Daten-Header). Belegpflicht: Datei:Zeile bzw. Report-Zahl.
   Fragen: Welche Features existieren? Welche sind laut Reports stark/schwach/ungenutzt? Wo trennt das
   System Gewinner/Verlierer schlecht?
2. **IDEEN AUS DEM VORHANDENEN ABLEITEN:** Nur was in den Daten schon steckt, besser ausschöpfen —
   unter-genutzte Spalten als schärfere Filter, neue Kombinationen als TESTBARE REGEL formulieren.
   Web-Recherche NUR datengetrieben: erst Signal in den Daten sehen, dann gezielt suchen, ob die Forschung
   es stützt (Quelle + was sie empirisch zeigt).
3. **MACHBARKEIT + TEST-PLAN statt Behauptung:** je Idee — aus heutigen Spalten baubar? Wo im Code ansetzen?
   Risiko (Overfitting/Leakage/vom Markt eingepreist/schon abgedeckt)? Weil Diskutanten read-only sind:
   **fertigen Backtest-Plan liefern** (Spalte, Schwelle, Metrik, Zeitraum/Split), den ein Bash-Agent
   danach 1:1 ausführt.

## Eiserne Regeln (immer in den Prompt)
- **Leakage:** Post-Match-/Post-Ereignis-Spalten NIE direkt als Feature — nur als rollende Pre-Aggregate
  aus VERGANGENEN Zeilen (strikt mit Zeitversatz).
- **Out-of-sample:** Schwellen nur auf Trainingszeitraum suchen, final NUR auf Hold-out messen.
- **Multiple Testing:** bei vielen Spalten findet man Zufalls-„Signale" — Befund zählt nur mit n, Stabilität
  über Teilzeiträume und plausiblem Mechanismus; sonst „vermutlich Rauschen" labeln.
- **Rollen schärfen:** A priorisiert 2–3 Ideen nach Aufwand/Wirkung; B greift jede an (Stichprobe? Leakage?
  eingepreist? Kurven-Fitting?) und prüft ZUERST, ob das Problem nicht längst gelöst ist.

## Werkzeug-Kette danach
Debatte (read-only, `measure`/`run_probe` zum Messen) → **📋 Debatten-Export** sichern → Umsetzung/Messung im
**normalen Chat mit Bash** (Session-Allowlist „python immer erlauben" für Analyse-Läufe) — Skripte nur additiv
(`analyse_*`-Präfix, nie Originale überschreiben), Git als Sicherheitsnetz.

Verknüpft: [[decisions/zwei-agenten-cross-check]] · [[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]] · [[lessons/bash-session-allowlist-metazeichen]]
