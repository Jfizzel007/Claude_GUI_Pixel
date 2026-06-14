# Concept: Agent-Event-Mapping — ein Strom, drei Verbraucher

## Definition
Das Agent SDK streamt jede Aktion der Session als Events (Denken, Text-Chunks, Tool-Aufruf,
Tool-Ergebnis, Subagent-Start/-Ende, Erfolg/Fehler). Die App hat **einen zentralen Event-Mapper**
im Hauptprozess; alle UI-Teile abonnieren ihn — niemand parst Events selbst.

## Verbraucher
1. **Chat-Verlauf:** Text-Chunks streamen; Tool-Events werden grafische Blöcke (ein-/ausklappbar).
2. **Charaktere:** Events → Animations-Zustände (Tabelle unten).
3. **Status/Dashboard:** aktueller Ordner, Permission-Modus, laufende Tools, Token-Hinweise.

## Zustands-Tabelle Charakter 1 (Vorbild pi-emote, erweitert)
| Event | Zustand | Sprechblase (Beispiel) |
|---|---|---|
| Session-Start | `hi` | „Los geht's!" |
| Thinking | `think` | — |
| Text streamt (Claude antwortet) | `write` | — |  <!-- sie schreibt die Antwort auf den Block; `think` bleibt der reinen Denkphase -->

| Read/Glob/Grep | `read` | „Ich les mal nach…" |
| Write/Edit | `write` | — |
| Bash/sonstige Tools | `tool` | „Moment, ich werkel…" |
| Ergebnis ok / Turn fertig | `success` | „Fertig!" |
| Fehler/Abbruch | `failure` | „Ups…" |
| Idle/Warten auf User | `idle` | — |

**Charakter 2 (später):** hängt an Subagent-Events — wacht auf bei Subagent-Start, animiert
während dessen Laufzeit, schläft bei Subagent-Ende. Delegation wird dadurch sichtbar.

## Anwendung im Projekt
- **Robustheits-Regel (Gate-relevant):** Unbekannter Event-Typ → generischer Chat-Block bzw.
  Charakter-`idle`. Niemals Crash, niemals hängender Zustand (Timeout zurück zu `idle`).
- **Quellen-neutral bauen:** Mapper-Input so schneiden, dass SDK-Events ODER CLI-Stream-JSON
  (Fallback aus [[../decisions/integration-max-abo]]) eingespeist werden können.
- Sprechblasen mit Queue/Drosselung (viele Events schnell hintereinander → keine Blasen-Flut).

## Umsetzung (ab Schritt 1.1)
- Normalisierter Eventstrom + Typen: `src/shared/agent.ts` (`AgentEvent`). Reine Mapping-Funktion
  `mapSdkMessage()` in `src/main/agent.ts` (quellen-neutral, `unknown`-Eingabe, unbekannt → `[]`).
  IPC-Verteilung: `src/main/ipc.ts` (`agent:event` → Renderer). Abgebildet: `status` · `text` ·
  `tool_use` · `tool_result` · `done` · `error` · `aborted` (Stand 1.2).
- **Tool-Events (1.2):** `assistant`-Message → `tool_use` (Text NICHT erneut — der streamt schon
  über `stream_event`-Deltas, sonst Dopplung); `user`-Message → `tool_result` (Korrelation per
  `tool_use_id`); `system/permission_denied` → `tool_result`-Fehler (schließt den pending-Block,
  statt ihn hängen zu lassen). Verlaufs-Verzahnung (Text ↔ Tool-Reihenfolge, Endzustände) als reine
  Reducer in `src/renderer/src/transcript.ts`; grafischer Block: `src/renderer/src/ToolBlock.tsx`.
- **Nicht-Hängen ohne Permission-UI (bis 1.4):** nur lesende Tools + `permissionMode:'dontAsk'` —
  siehe [[../lessons/tool-events-dontask-nonblocking]].
- Siehe [[../lessons/agent-sdk-integration]] · [[../lessons/stop-abort-responsiveness]].
- **Charakter-Zustände (5.2):** reiner Reducer `reduceCharacterState(current,event)` +
  Hook `useCharacterState` (`src/renderer/src/sprite/`). Umgesetzt sind die **7** PLAN-Zustände
  (idle/think/read/write/tool/success/failure) — die Tabellen-Zustände `hi`/`talk` fließen in `think`,
  `aborted`→`idle` (User-Stop ≠ Fehler). Tool-Klassen aus `BUILTIN_TOOLS` abgeleitet. `done`/`error`
  zeigen `success`/`failure` als **Flash** (REVERT_MS≈1,4 s, dann `idle`). **Falle:** `runQuery`
  sendet im finally IMMER ein nachgelagertes `status:'idle'` — es darf den Flash NICHT killen
  (`revertTakesPriority`); sonst wären success/failure live unsichtbar → [[../lessons/reducer-rein-aber-event-sequenz-bricht]].
- **Sprechblasen + Charakter 2 (Subagenten)** noch offen (5.4 / Backlog).

Verknüpft: [[../index]] · [[../sources/pi-emote]]
