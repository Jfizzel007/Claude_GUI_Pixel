---
area: engine
tags: [cross-check, chat, sdk-session, resume, kontext, selbst-verbesserung]
---

# Cross-Check → Einzel-Agent: sichtbarer Verlauf ≠ Modell-Gedächtnis

**Bug (vom Nutzer gefunden):** Lässt man die zwei KIs im Cross-Check eine Idee diskutieren, schaltet
dann Cross-Check **aus** und sendet als Einzel-Agent „setz das um", **kann der Einzel-Agent die Debatte
nicht lesen** — obwohl sie sichtbar im Chat steht. Das war genau der erwartete Self-Improvement-Workflow
(Debatte → Schluss → lesen → umsetzen), der so nicht funktionierte.

**Ursache — zwei getrennte Gedächtnisse:**
- **Sichtbarer Verlauf** = `items` im Renderer (was man sieht).
- **Modell-Gedächtnis** = die fortsetzbare SDK-Session (`resume`/`sdkSessionRef`), die der Einzel-Agent kennt.

Der Cross-Check läuft als **separate, frische `runQuery`-Runden** (A/B/check/synth), reicht die Debatte
nur als **Text im Prompt** durch und **schluckt die `session`-Events** ([ipc.ts](../../src/main/ipc.ts) `runTurn`).
Er persistiert also in **keine** fortsetzbare Session, und `sdkSessionRef` bleibt unberührt → der nächste
Einzel-Agent setzt die Session **vor** dem Cross-Check fort (oder startet frisch) und „sieht" die Debatte nie.

**Fix — aktive Übergabe (Text-als-Kontext, kein SDK-Umbau):** Nach einem Cross-Check wird der zuletzt
angehängte, zusammenhängende Block sprecher-getaggter Bubbles via **pure** `buildCrossCheckHandoff(items)`
([transcript.ts](../../src/renderer/src/transcript.ts)) zu einem gerahmten Kontext-Text gebaut und in
`crossCheckHandoffRef` geparkt. Der **nächste** Einzel-Agent-Aufruf stellt ihn dem Prompt **einmalig**
voran (Ref vorher geleert → keine Token-Last bei Folgenachrichten, kein Stale). `resetToNew` leert die
Ref; `openSession` rekonstruiert sie aus dem geladenen Verlauf (gilt auch nach Reload).

## Prinzipien / Fallen
- **Sichtbarer Verlauf ≠ Modell-Gedächtnis.** Was der Renderer zeigt, ist nicht automatisch im Kontext des
  nächsten Agenten. Read-only-Nebenläufe (Cross-Check) müssen ihr Ergebnis **aktiv** übergeben.
- **Pure Logik + Sequenz-Garantie:** `buildCrossCheckHandoff` ist rein/getestet (trailing-Block, Stop am
  ersten Nicht-Sprecher-Eintrag, leere Bubbles überspringen ohne Abbruch, leer→''). Das Lesen von
  `itemsRef.current` direkt nach dem `await crossCheck` hält über dieselbe Mirror-Effekt-vor-Nutzung-Reihenfolge
  wie der Speicher-Pfad ([[chat-sessions-multiturn-persistenz]]).
- **Einmalig + sichtbar getrennt:** Die User-Bubble zeigt nur den getippten Text; der lange Kontext geht nur
  an den Agenten (`handoff + prompt`), nicht in die Anzeige.

Gate: verify **633** (+3 transcript-Tests), test:ui **37**. Reviewer PASS (keine Bugs).
Verwandt: [[adaptive-abschluss-runde-erzwingt-konvergenz]] · [[diversitaet-vs-denkleistung-debatte]] · [[chat-sessions-multiturn-persistenz]]
