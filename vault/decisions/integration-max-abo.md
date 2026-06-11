# Entscheidung: Claude-Integration über Max-Abo-Login (kein API-Key)

- **Datum:** 2026-06-11
- **Status:** beschlossen (praktische Verifikation = Gate von PLAN-Schritt 1.1)

## Kontext
User hat ein Claude-**Max-Abo** mit hohem Kontingent und nutzt Claude Code heute via Login
(Terminal + VS Code). Die App soll dieselbe Abrechnung nutzen — kein separates API-Key-Budget.

## Optionen
1. **Agent SDK (`@anthropic-ai/claude-agent-sdk`) mit bestehendem CLI-Login** — volle
   programmatische Kontrolle (Sessions, Permissions, MCP, Subagenten, Event-Stream).
2. **CLI-Wrapper:** `claude -p --output-format stream-json --input-format stream-json` als
   Kindprozess — garantiert Abo-Auth (ist die normale CLI), gleiches Eventformat, etwas weniger
   feine API.

## Entscheidung
**Option 1 (Agent SDK) zuerst**; Option 2 als dokumentierter **Fallback**, falls SDK-Auth über
das Abo auf Linux hakt. Beide liefern denselben Event-Strom → der Event-Mapper
([[concepts/agent-event-mapping]]) wird so gebaut, dass die Quelle austauschbar ist.

## Begründung
SDK ist der offizielle, vollste Weg. Der Fallback kostet wenig Vorab-Aufwand, wenn die
Event-Verarbeitung quellenneutral geschnitten ist — klassisches Risiko-Hedging ohne Mehrbau.

## Konsequenzen
- PLAN-Schritt 1.1 verifiziert den Auth-Weg praktisch (Gate). Ergebnis hier nachtragen!
- Voraussetzung auf CachyOS: Claude Code CLI installiert + eingeloggt (PLAN-Schritt 0.2).

Verknüpft: [[index]] · [[tech-stack-electron]]
