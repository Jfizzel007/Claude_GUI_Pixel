---
name: training
description: Führt einen gespeicherten Trainings-Auftrag für einen Specialist aus ("starte Training", "weiter", "trainiere <name>", "/train"). Liest request.json, lässt den Specialist ein Asset zur Referenz produzieren, bewertet streng (Doer≠Judge, feste Rubrik + objektive Metrik), schreibt Score/Lesson/Progress nach ~/.claude/training/<name>/. Macht den GUI-Trainings-Tab live.
---

# Trainings-Loop ausführen (Specialist „leveln")

Löst aus, wenn der User **„starte Training"**, **„weiter"**, **„trainiere <name>"** oder **`/train`** sagt
(der Trainings-Tab der GUI speichert vorher einen Auftrag und sagt genau das). Konzept:
[[vault/decisions/training-xp-konzept]] · v1-Beleg: [[vault/lessons/training-loop-v1-aseprite-meister]].

## Eiserne Regeln (sonst ist das Training wertlos)
1. **Doer ≠ Judge.** Wer das Asset baut, bewertet es NIE selbst. Produzent = Specialist-Subagent,
   Bewerter = SEPARATER Judge-Subagent. Selbst-Lob inflationiert (live belegt: Doer-Selbstjudge 74 vs
   unabhängig 56).
2. **Objektive Metrik zuerst**, wo es sie gibt (Pixel-Diff %, bestandene Tests) — maschinell, nicht geraten.
3. **Erst Befunde, dann Score** (autoregressiv). Feste Rubrik, Bug-Hunt-Haltung.
4. **Ehrlich:** Level kann **sinken** (rollendes 5er-Fenster). Eine schlechte Probe drückt den Schnitt —
   das ist gewollt, nicht wegmogeln. Jeder Lauf ist in `stats.json` auditierbar.
5. **Kosten:** token- + (bei PixelLab) guthaben-intensiv → nur die im Auftrag genannte Anzahl Läufe, keine Endlosschleife.

## Speicherorte (`~/.claude/training/<name>/`)
- `request.json` — der Auftrag `{reference, runs, judge, inspiration[], requestedAtMs, status}` (status `queued`→`done`).
- `stats.json` — `{domain, runs:[{task, score, ts, note}]}`. Scores für die App = `runs.map(r=>r.score)`. Fehlt → neu anlegen.
- `brain.md` — Gehirn des Specialists (liest er VOR jedem Lauf). Lessons unten unter „Gelerntes" eintragen, **knapp halten**.
- `progress.json` — Live-Status für den GUI-Watcher: `{running, current, total, label, startedAtMs, avgRunMs}`.
- `runs/` — die produzierten Artefakte (`run-<ts>.png`), damit Läufe auditierbar bleiben.

## Ablauf
1. **Auftrag finden.** Scanne `~/.claude/training/*/request.json` nach `status:"queued"` (oder dem genannten
   `<name>`). Mehrere offen → den jüngsten (`requestedAtMs`) nehmen bzw. den genannten. Keiner offen →
   dem User sagen „kein offener Trainings-Auftrag" und stoppen. Lies `reference`, `runs`, `judge`, `inspiration`.
2. **Kontext laden.** Lies `brain.md` (Heuristiken) + vorhandene `stats.json` (bisherige Läufe, `domain`).
   Schau dir **Referenz + Inspirations-Bilder mit Vision an** (Read auf die Pfade) — du musst das Ziel kennen.
3. **Progress starten:** schreibe `progress.json` `{running:true, current:0, total:<runs>, label:"<name>: Lauf 1/<runs>", startedAtMs:<jetzt ms>, avgRunMs:0}`. (Der Trainings-Tab zeigt das sofort, chokidar-Watcher.)
4. **Pro Lauf** (1..runs):
   a. **Produzieren (Specialist-Subagent).** Starte den Specialist-Agent gleichen Namens (`pixellab-meister`/
      `aseprite-meister`/…) mit: Referenzpfad, Inspiration, `brain.md`-Heuristiken anwenden, **EIN** Asset
      bauen, das der Referenz möglichst nahekommt, Ergebnis nach `runs/run-<ts>.png` speichern + selbst per
      Vision grob prüfen. (PixelLab: REST-Fallback, Key in `.mcp.json`, wenn MCP nicht geladen.)
   b. **Bewerten (SEPARATER Judge-Subagent).** Gib dem Judge **nur** Referenz + produziertes Asset (nicht den
      Produzenten-Kontext). Rubrik (je 0–100): **Erkennbarkeit · Silhouette/Proportionen · Palette/Farbtreue ·
      Schattierung/Volumen · Sauberkeit (keine Streupixel/Orphans)**. Judge-Modus aus `request.judge`:
      `streng-anker` = Referenztreue stark gewichten. **Objektiv zuerst:** wo möglich Pixel-Diff vs. auf
      Asset-Größe herunterskalierte Referenz (~60 %), Rubrik-Schnitt (~40 %); ohne objektive Metrik Rubrik-only.
      Judge gibt **erst Befunde, dann `SCORE: <0-100>`**.
   c. **Protokollieren.** Hänge an `stats.json.runs` an: `{task, score, ts:<ISO>, note:"<Judge-Kurzbefund>"}`
      (stats.json neu mit `{domain:"<Domäne>", runs:[]}` falls fehlt).
   d. **Destillieren.** Trage **eine** knappe Heuristik (was nächstes Mal besser) in `brain.md` „Gelerntes" ein.
      Brain wuchern lassen = Kontext-Verwässerung → kurz halten (bei Bedarf verdichten, wie `/dream`).
   e. **Progress:** `current:<i>`, `avgRunMs` aktualisieren.
5. **Abschluss.** `progress.json` `{running:false, …}`; `request.json` `status:"done"`. 
6. **Bericht.** Pro Lauf Score + Kurzbefund; **neues Level** (rollendes 5er-Fenster, Schwellen
   **L1≥40 · L2≥55 · L3≥68 · L4≥80 · L5≥90**, <5 Läufe → Level 0); Artefakt-Pfade. Ehrlich, wenn ein Lauf schwach war.

## Probe (Anti-Inflation)
Ist ein Ergebnis sichtbar schlecht, **muss** der Score niedrig sein (nicht schönreden). Ein bewusst schwacher
Lauf MUSS den rollenden Schnitt senken können — sonst ist die Rubrik kaputt.
