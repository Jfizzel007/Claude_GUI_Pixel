---
area: engine
tags: [self-steering, decider, autonomie, composeBrainContext, audience, leitplanke-als-code, sicherheit]
---

# Decider map-only: der autonomen Rolle die Gehirn-KARTE geben, ohne Read-Einladung

**Befund (aus einer Cross-Check-Debatte, am Code verifiziert):** Die riskanteste Self-Steering-Rolle — der
**Decider** (wählt den nächsten Schritt; ein Fehlschritt verbrennt einen ganzen Build+Gate+Review-Zyklus) —
war die **blindeste**: er bekam nur `core.md`, nicht die Gehirn-Karte. Der Chat-Agent (niedriges Risiko) hatte
mehr. Verkehrt herum.

## Der Fork (entschieden: ii) und warum
Dem Decider die Karte geben — aber **map-only erzwungen**, NICHT die volle Chat-Aufbereitung. Grund: der
Decider **HAT Read/Grep/Glob** (`READ_ONLY_DISABLED = ['Write','Edit','Bash']`), läuft **unbeaufsichtigt** und
sein Ergebnis wird auto-angewandt. Gäbe man ihm die Chat-Karte mit „öffne die 1–3 relevanten Seiten per Read",
würde man eine auto-anwendende Rolle aktiv einladen, **Lesson-Bodies (Meinungen) zu ziehen** → ein falsch-aber-
plausibler Treffer macht den Loop „zuversichtlich falsch". Und: ein **amputierter Imperativ-Hook** ohne den
qualifizierenden Body („nie auto-mergen" ohne das *warum/wann nicht*) ist für sie **gefährlicher** als der Body.
→ load-bearing-Regeln gehören in den immer geladenen `core.md`, nicht in eine evtl. gezogene Lesson.

## Umsetzung
- `composeBrainContext(core, layers, query?, audience: 'chat' | 'autonomous' = 'chat')` ([[../../src/main/brain]]).
  Für `'autonomous'`: je Schicht ein **„nur Orientierung"-Block** — die Karte (Slugs/`[[…]]`) bleibt, aber KEIN
  `rootHint`, KEIN PLAN-Pointer, KEINE „… Seiten öffnen (Read)"-Prosa; Framing: „Diese Seiten EXISTIEREN
  (schwaches Signal, hier NICHT auflösen). Keine Regel; maßgeblich ist der Selbst-Kern oben."
- `audience` durchgereicht: `readBrainContext(..., audience)` (brain-fs) → ipc-Wrapper → Decider.
- `RunAgenticLoopOpts.deciderBrain?`; Decider-runQuery nutzt `o.deciderBrain ?? o.core`. **Builder bleibt auf
  `o.core`** (reiner Kern) — Decider-only, surgical. Gesetzt an allen 3 Aufrufern (interaktiv, Auto-Session, CLI),
  jeweils `readBrainContext(wt.dir, goal, 'autonomous')` (goal als Query).
- **Leitplanke als Code + Test** ([[leitplanke-als-code-nicht-prompt]]): brain.test.ts erzwingt
  `audience='autonomous'` ⇒ keine Read-Einladung, Karte bleibt; `'chat'` unverändert. Mutationstest (autonomous-
  Zweig entfernt) → 5/5 Assertions rot.

## Ehrliche Grenze (bewusst, NICHT überschritten)
Das **entzieht die Einladung, nicht die Erreichbarkeit**: der Decider behält Read/Grep/Glob und könnte sich
per `Glob → Read` doch zu einem Body hangeln. Bewusst NICHT gestrippt — die **Tail-Häufigkeit** (zieht der
Decider trotzdem Bodies?) gehört **gemessen** (A/B-Eval-Schiene), nicht angenommen; erst wenn der Tail real ist,
folgt die Härtung (cwd sandboxen / Grep+Glob für die Decider-Rolle strippen). „Autonomie nie höher als das Netz."

**Folge-Backlog (Lauf 1):** A/B-Eval (core-only vs. core+KARTE, gemessen an verbrannten Gate-Läufen + Body-Read-
Tail — NICHT `gate:eval` wiederverwenden); Frontier-First-Query (`goal + letztes(N) done`) erst hinter dem
`truncatedChars`-Trigger (heute bewegt die Kappung nur ~1 Bullet). codemap/measure → Decider (separater Hebel).

Gate: verify **660** (+1), test:ui **45**. Reviewer **PASS** (kein Read-Einladungs-Schlupf; Decider ja/Builder
nein an allen Aufrufern; Chat-Pfad unverändert). Sechster umgesetzter Cross-Check-Hebel (erster aus Lauf 1).
Verwandt: [[memory-gestuetzter-reviewer]] · [[leitplanke-als-code-nicht-prompt]] · [[mission-ledger-anti-amnesie]]
