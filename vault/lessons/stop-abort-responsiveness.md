---
area: engine
tags: [abort, streaming, ux, ipc, agent-sdk]
---

# Lesson: „Stop" sofort wirken lassen (UI vom SDK-Abbruch entkoppeln)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 1.1, Stop-Probe — Abbruch wirkte erst nach mehreren Sätzen.
- **Gilt für (Rolle/Bereich):** engine/ui — alles, was einen laufenden Agent-Stream stoppt.

## Problem
`abortController.abort()` schließt den Stream, aber der SDK-Subprozess liefert noch **gepufferte
Tokens** nach. Reicht die App jedes eintreffende Event stur weiter, läuft die sichtbare Ausgabe nach
dem Klick noch sekundenlang weiter — „Stop" fühlt sich kaputt an (vom User gemeldet).

## Ursache
Die tatsächliche Abwicklung (serverseitige Generierung beenden, Subprozess-Stream leeren) ist träge.
Die UI-Reaktion hing an dieser trägen Abwicklung (und an der `invoke`-Promise, die erst am echten
Ende resolved).

## Lösung
**Wahrnehmung von der Abwicklung entkoppeln** (`src/main/ipc.ts` + `src/renderer/src/App.tsx`):
- Beim Stop ein `stopped`-Flag setzen → ab da **keine Events mehr an die UI** weiterleiten.
- Sofort EIN `aborted`-Event senden → UI friert im Klick-Moment ein, hängt „[abgebrochen]" an.
- Den Query-Slot **sofort freigeben** (`current = null`) → direktes Neu-Senden; die alte Query läuft
  stumm aus (Events verworfen, `abort()` beendet sie serverseitig).
- Im Renderer `running=false` bei JEDEM Terminal-Event (done/error/aborted), nicht erst wenn die
  `invoke`-Promise resolved → der Button springt sofort zurück auf „Senden".

## Künftig vermeiden / Regel
- Abbruch-UX nie an die echte Backend-Abwicklung koppeln: lokal sofort einfrieren + spät eintreffende
  Events verwerfen. Gilt sinngemäß auch für Tool-Läufe/Subagenten (ab 1.2).

Verknüpft: [[index]] · [[agent-sdk-integration]] · [[../concepts/agent-event-mapping]]
