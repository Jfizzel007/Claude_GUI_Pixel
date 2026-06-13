---
area: ui
tags: [react, autosave, debounce, useeffect, datenverlust, unmount, persistence, tabs]
---

# Lesson: Debounced Autosave — nur bei Nutzereingabe speichern + Flush bei Unmount

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 3.3 (NotesView) — Reviewer fand einen Major-Datenverlust.
- **Gilt für (Rolle/Bereich):** ui — jedes auto-speichernde Eingabefeld (Notizen; später Gehirn-Editor,
  Settings, Theme-Editor).

## Problem
Debounced Autosave naiv gebaut (`setTimeout(save, 500)` in einem `useEffect([text])`, Cleanup = nur
`clearTimeout`) hat ZWEI Fehler:
1. **Datenverlust bei Unmount:** Wird die Komponente vor Ablauf des Debounce unmountet, feuert der Save
   nie → die letzten <500 ms gehen verloren. **Wichtig:** Tabs hier sind **bedingt gerendert**
   (`{activeTab === 'notizen' && <NotesView/>}`) → sie un-/remounten bei JEDEM Tab-Wechsel (anders als
   `ChatView`, das via `display:none`/`hidden` dauerhaft gemountet bleibt). Der Cleanup läuft also real.
2. **Clobber / redundanter Save:** Hängt der Save am `[text]`-Effekt, löst auch das programmatische
   `setText(geladenerInhalt)` einen Save aus → schreibt den eben geladenen Inhalt zurück (+ falscher
   „Gespeichert"-Status ohne Nutzeraktion). Im Worst Case (Save-Effekt feuert mit leerem Initial-`''`
   vor dem Laden) wird die Datei mit `''` überschrieben = Totalverlust beim bloßen Öffnen.

## Lösung
- **Speichern an die Eingabe koppeln**, nicht an einen `[text]`-Effekt: der Debounce-`setTimeout` wird
  in `onChange(value)` gestartet → das Laden (`setText`) triggert NIE einen Save.
- **Flush bei Unmount:** ungespeicherte Eingabe in einem `pendingRef` halten; im Mount-`useEffect([])`-
  Cleanup `clearTimeout` + `writeNote(pendingRef.current)`, falls etwas offen ist. Nach erfolgtem
  Timer-Save `pendingRef = null`.
- **Guard:** nur flushen, wenn `pendingRef` wirklich gesetzt ist → kein Write beim bloßen Öffnen/
  Schließen ohne Bearbeitung (auch kein `''`-Clobber, falls man vor dem Laden wieder wegklickt).

## Künftig vermeiden / Regel
- Autosave-Feld = (1) Save an `onChange` hängen, nicht an einen State-Effekt; (2) IMMER Flush-on-Unmount
  via `pendingRef` + `useEffect([])`-Cleanup; (3) programmatisches Laden zählt NIE als „Änderung".
- Bei bedingt gerenderten Tabs daran denken: Cleanup läuft bei jedem Wechsel — sofort-persistierende
  Aktionen (wie TODOs: `writeTodos(next)` direkt in der Mutation) sind ohnehin robust; nur debouncte
  Felder brauchen den Flush.

Verknüpft: [[index]] · [[claude-config-katalog-lesen]]
