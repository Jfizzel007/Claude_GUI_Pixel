---
area: engine
tags: [agent-sdk, permissions, dontAsk, tools, tool-events, non-blocking, ipc]
---

# Lesson: Tools aktivieren OHNE Permission-UI, ohne dass das SDK hängt (`dontAsk`)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 1.2 — Tool-Events sollen als Blöcke erscheinen, also müssen Tools
  wirklich laufen. Der umschaltbare Permission-Schalter kommt aber erst Schritt 1.4.
- **Gilt für (Rolle/Bereich):** engine — SDK/Permissions im Hauptprozess (Windows + CachyOS).

## Problem / Ausgangslage
In 1.1 waren Tools bewusst aus (`tools: []`), damit nichts auf eine Permission-Antwort wartet, die
ohne UI niemand geben kann. Ab 1.2 müssen Tools laufen — aber ein **hängender** Tool-Aufruf (Block
zeigt ewig „läuft…") verletzt die Robustheitsregel aus [[../concepts/agent-event-mapping]]
(„niemals hängender Zustand").

## Erkenntnisse / Lösung
- **`canUseTool`-Callback vermieden:** Wäre der „richtige" SDK-Weg für Hosts, greift aber in Teilen
  nur im **Streaming-Input-Modus** (AsyncIterable-Prompt). Wir senden einen **String-Prompt** →
  Risiko, dass der Callback nicht zuverlässig zieht. Nicht darauf gebaut.
- **Stattdessen rein deklarativ + strukturell nicht-hängend** (`src/main/agent.ts`, `runQuery`):
  - `tools` = `allowedTools` = NUR lesende Tools: `['Read','Glob','Grep','WebFetch','WebSearch']`.
    Jedes **sichtbare** Tool ist damit zugleich **vorab genehmigt** → läuft ohne Prompt.
  - `permissionMode: 'dontAsk'` (SDK-Doku: *„Don't prompt for permissions, deny if not
    pre-approved."*) → falls je etwas NICHT vorab genehmigt ist, wird es **sofort verweigert** statt
    gefragt. Damit kann strukturell **keine** Tool-Anfrage auf eine (nicht existierende) UI-Antwort warten.
  - Modus-Liste verifiziert in `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`:
    `PermissionMode = 'default' | 'acceptEdits' | 'bypassPermissions' | 'plan' | 'dontAsk' | 'auto'`.
- **Verweigertes Tool sauber schließen:** SDK sendet `type:'system'`, `subtype:'permission_denied'`
  (Felder `tool_use_id`, `message`). Im Mapper auf ein `tool_result`-**Fehler**-Event abbilden →
  der pending-Block geht in den Fehlerzustand, statt hängen zu bleiben.
- **Text-Dopplung vermeiden:** Text streamt über `stream_event`→`content_block_delta`→`text_delta`.
  Die VOLLSTÄNDIGE `assistant`-Message darum NUR auf `tool_use` mappen, ihre Text-Blöcke ignorieren —
  sonst erscheint der Antworttext doppelt.
- **Lesebereich:** `cwd` (aktuell Home) begrenzt, was `Read` ohne `additionalDirectories` sieht;
  Dateien unterhalb `C:\Users\<name>\` sind erreichbar. Ordnerwahl/`cwd`-Setzen ist Schritt 1.3.

## Künftig vermeiden / Regel
- „Tools ohne Permission-UI" = `tools` ⊆ `allowedTools` (nur unkritische) **+** `permissionMode:
  'dontAsk'`. NIE `default`/`ask` ohne UI (hängt), NIE `bypassPermissions` als Faulheits-Workaround.
- Jeden Tool-Block muss ein **terminales** Event schließen: `tool_result`, `permission_denied`, oder
  spätestens `finalize` bei `done`/`error`/`aborted` (siehe [[stop-abort-responsiveness]]).
- Den umschaltbaren Schalter (default/acceptEdits/plan/bypass + Warnung) erst in 1.4 bauen — diese
  feste read-only-Liste dann ersetzen.

Verknüpft: [[index]] · [[agent-sdk-integration]] · [[stop-abort-responsiveness]] · [[../concepts/agent-event-mapping]]
