---
area: engine
tags: [gehirn, selbst-diagnose, kontext-budget, sensor, brain-health, cross-check]
---

# Brain-Health: die pro Anfrage injizierte Summe messen (Sensor, kein Cap)

**Befund (aus einer Cross-Check-Debatte, am Code belegt):** Die Selbst-Diagnose `computeBrainHealth` maß
`truncatedChars` nur **PRO Index** — nie die **Summe** des pro Anfrage injizierten Gehirn-Kontexts (Kern +
ALLE gekappten Schichten). Genau diese Summe geht ins Kontextfenster und **wächst, wenn das Gedächtnis
erfolgreich kompoundiert** — und „volle Kontextfenster verschlechtern die Qualität" (CLAUDE.md). Die eine
Invariante im Moat, die bei Erfolg degradiert und bisher ungemessen war. (Real bereits aktiv: `vault/index.md`
= 18.455 Z. > `INDEX_MAX_CHARS` 16.000 → die Projekt-Karte wird jeden Turn live gekappt.)

## Fix (rein additiv)
- `BrainHealthReport.injectedChars` ([[../../src/shared/agent]]) = `composeBrainContext(readAppBrainCore(), layers).length`
  (global + projekt-Index, dieselben Dateien/Reihenfolge wie `readBrainContext` real injiziert). Im brainHealth-
  Handler berechnet.
- Anzeige im Gehirn-Tab: „Injiziert pro Anfrage: X Z. (≈ Y Tokens)" + soft Hinweis bei >24000.
- **Sensor, kein Cap:** ändert NICHTS am real Injizierten (die `composeBrainContext`-Aufrufe in Chat/Reviewer/
  Decider sind unangetastet). Passiv, read-only, LLM-frei — genau das Muster aus [[selbst-diagnose-passiv-beobachtbar]].
- Ehrliche Annäherung: cwd-Profil + query-basierte Kappung fehlen (Sensor nutzt recency-Kappung, misst die
  dominante cwd-unabhängige Summe). Beide Kappungen zielen auf dasselbe `INDEX_MAX_CHARS`-Budget.

## Warum NUR das (der Rest der Debatte = Prämisse-Checks)
Der Lauf war meta-lehrreich: **~95 % aller Vorschläge waren schon gebaut** — der eigentliche Wert lag im
Prämisse-Check, nicht im Bauen:
- **„PixelLab-Key im Backup" → falsch:** `.mcp.json` ist gitignored → kein Leak. Vor dem „key→env-Fix" das
  `.gitignore` prüfen (der vorschlagende Agent hatte es nicht). **Lehre: Security-Prämissen am `.gitignore`/
  `git ls-files` verifizieren, nicht annehmen.**
- **codemap für den Reviewer → nur Ergonomik:** der Reviewer behält `Grep` (`READ_ONLY_DISABLED=['Write','Edit',
  'Bash']`); find_symbol = `git grep` = echte Teilmenge von ripgrep. Kein Ehrlichkeits-Hebel.
- **Qualitäts-Verfall des Gehirns (selbstbewusst-falsche Lesson, vom Menschen still korrigiert) → bewusst NICHT
  bauen:** error-only-Friction ist dafür blind (eine plausibel-falsche Antwort wirft keinen Fehler), aber jeder
  Auto-Trigger (fs-Watcher read∩edit) flutet den Kurations-Kanal mit Falsch-Positiven (Agent-Eigenschreibungen
  laufen durch dieselbe `writeVaultFile`-Engstelle, nicht unterscheidbar) → verrauschter Proxy schlimmer als
  ehrliches „use-only, Mensch=Judge". Diese Klasse ist heute nicht billig+sauber einfangbar → nicht installieren.

**Body-Link-Integrität (Seiten-Bodies)** bleibt offen: `resolveWikilink` ist Renderer-seitig, Brain-Health läuft
Main-seitig → bräuchte eigenen FS-Walk + Resolver (größer als die Debatte annahm).

Gate: verify **660** (+1), test:ui **46** (+1). Reviewer **PASS** (rein additiv, diskriminierender Sensor-Test).
Verwandt: [[selbst-diagnose-passiv-beobachtbar]] · [[index-first-retrieval]] · [[decider-map-only-autonomous-audience]]
