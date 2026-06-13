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
| Text streamt | `talk` | — |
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
  IPC-Verteilung: `src/main/ipc.ts` (`agent:event` → Renderer). Bisher abgebildet: `status` ·
  `text` · `done` · `error` · `aborted`. Tool-Events folgen in 1.2.
- Siehe [[../lessons/agent-sdk-integration]] · [[../lessons/stop-abort-responsiveness]].

Verknüpft: [[../index]] · [[../sources/pi-emote]]
