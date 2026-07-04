---
area: ui
tags: [react, useeffect, requestanimationframe, stale-closure, animation, deps, sprite, canvas]
---

# Lesson: rAF-/Interval-Loop in React liest props/state → Stale-Closure

- **Datum:** 2026-06-14
- **Kontext/Auslöser:** Schritt 5.1 (SpritePlayer) — die Animation schaltete die Zustände nicht um.
- **Gilt für (Rolle/Bereich):** ui — jeder `requestAnimationFrame`-/`setInterval`-Loop in einem
  `useEffect`, der props/state liest (5.2 Event-Animationen, Sprechblasen, jede Live-Animation).

## Problem
Der rAF-Loop wurde in `useEffect(setupLoop, [data, scale])` aufgesetzt und las im Loop die Prop
`state`. Da `state` NICHT in den Deps stand, lief der beim Mount erzeugte Loop dauerhaft mit dem
**ersten** `state`-Wert weiter (Closure-Bindung). Ein State-Wechsel der Eltern → die Komponente
re-rendert, aber der Effekt läuft NICHT neu → der langlebige Loop sieht weiter den alten Wert → die
Animation friert im Anfangszustand ein. (Verbreiteter Irrtum: „rAF sieht doch den letzten Wert" —
**nein**, die Closure bindet den Wert vom Effekt-Lauf, nicht vom letzten Render.)

## Warum verify/Tests das nicht fangen
rAF + Canvas sind I/O. Die reine Logik (`frame-select.ts`) war unit-getestet + grün, aber die
Komponenten-Verdrahtung („liest der Loop den AKTUELLEN state?") ist kein Unit-Test. → per Code-Read +
echtem Klick-Test gefunden. **„verify grün" ≠ „Animation schaltet um".** (Gleiche Klasse wie der
chokidar-Start-Fail: grünes verify, kaputtes Laufzeitverhalten — siehe [[cjs-main-esm-dep-startfehler]].)

## Lösung
Den im Loop gelesenen reaktiven Wert in die Effect-Deps aufnehmen: `useEffect(setupLoop,
[data, scale, state])` → der Loop wird bei State-Wechsel neu aufgesetzt (frische Closure), das Cleanup
`cancelAnimationFrame` cancelt den alten Loop (kein Doppel-Loop, auch unter StrictMode, da React
Cleanup + Re-Setup synchron im selben Commit ausführt). Animation von vorne via
`startRef.current = performance.now()` im selben Effekt.
- Alternative, wenn Neu-Aufsetzen zu teuer wäre: den Wert über ein **`ref`** (in jedem Render
  aktualisiert) im Loop lesen, Loop einmalig.

## Künftig vermeiden / Regel
- Jeder rAF/Interval-Loop in `useEffect`: ENTWEDER alle gelesenen reaktiven Werte in die Deps, ODER
  per Ref lesen. Niemals einen reaktiven Wert nur aus der Closure eines langlebigen Loops lesen.
- Cleanup ist Pflicht (`cancelAnimationFrame`/`clearInterval`) — sonst Leak/Doppel-Loop.
- UI mit rAF/Canvas IMMER real anklicken/ansehen, nicht nur `verify` vertrauen.

## Nachtrag (2026-07-04, Reviewer-Blocker am rAF-Auto-Scroll): auch das HANDLE-Ref zurücksetzen
Zweite Instanz derselben Fehlerklasse: ein Guard `if (ref.current !== 0) return` + Unmount-Cleanup, das
`cancelAnimationFrame(ref.current)` ruft, aber das **Ref nicht auf 0 zurücksetzt**. StrictMode-Doppel-Mount
(setup→cleanup→setup): Frame gecancelt, Ref klemmt auf der toten id → der Guard blockiert **für immer** jedes
neue Frame (Auto-Scroll im Dev tot; Prod ok, weil StrictMode dort No-Op — DOPPELT maskiert, da test:ui gegen
den Prod-Build läuft). Regel geschärft: **Cleanup = cancel + Ref-Reset (`ref.current = 0`), immer beides**;
Guard-Zustand muss den Doppel-Mount überleben. Empirisch je mit Simulator belegt (kaputt: 0 Writes → Fix: n/n).

Verknüpft: [[index]] · [[pty-lifecycle-strictmode-race]] · [[debounced-autosave-flush-unmount]] · [[cjs-main-esm-dep-startfehler]]
