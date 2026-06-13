---
area: engine
tags: [agent-sdk, tools, permissions, canUseTool, allowedTools, gating, acceptEdits, bypass]
---

# Lesson: Tools WIRKLICH sperren — über die `tools`-Allowlist, nicht `canUseTool`

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 3.1 — Werkzeuge-Schalter; ein deaktiviertes Tool muss „in der Session
  wirklich gesperrt" sein (Gate, sicherheitsrelevant).
- **Gilt für (Rolle/Bereich):** engine — SDK/Permissions im Hauptprozess.

## Problem
Ein deaktiviertes Tool soll in JEDEM Permission-Modus gesperrt sein. Naheliegend (und optisch schön,
roter Block) wäre, es im `canUseTool`-Callback zu verweigern. Das ist aber **unzuverlässig**.

## Ursache / Erkenntnis
`canUseTool` wird nur im `default`-Modus verlässlich für nicht-vorab-erlaubte Tools aufgerufen. In
`acceptEdits` (Write/Edit werden auto-akzeptiert) und `bypassPermissions`
(`allowDangerouslySkipPermissions: true`) überspringt das SDK die Permission-Prüfung — `canUseTool`
feuert dort gar nicht. Eine Sperre nur dort wäre also in **2 von 4 Modi wirkungslos**.
- **Beleg (sdk.d.ts):** `tools` = „base set of available built-in tools", `[]` = alle aus;
  `allowedTools` ist NUR Auto-Approve — wörtlich: *„To restrict which tools are available, use the
  `tools` option instead"*. `bypassPermissions` überspringt die Prüfung, stellt aber **kein** aus
  `tools` entferntes Tool wieder her.

## Lösung
Deaktivierte Tools in `buildToolOptions(mode, disabled)` aus `tools` **und** `allowedTools` filtern
(Invariante `allowedTools ⊆ tools` bleibt konsistent). Das SDK präsentiert sie dem Modell gar nicht
→ modus-unabhängig gesperrt. State im Main (`disabledTools`-Set), **synchroner Snapshot pro
`runQuery`** (`[...disabledTools]` vor dem ersten `await` → single-threaded, kein Race; laufende Query
nutzt alten Stand, nächste den neuen). IPC-Set-Handler validiert gegen den zentralen Katalog
(`BUILTIN_TOOLS`) → kein Einschleusen beliebiger IDs aus dem Renderer.
- **Live in acceptEdits bewiesen:** Read/Glob/Grep aus → Claude konnte weder Verzeichnis auflisten
  noch Datei lesen und sagte das explizit. Genau der Modus, in dem `canUseTool` versagt hätte.

## Beobachtung (kein Bug, wichtig)
Das Modell beschreibt seine Tools im Antworttext manchmal **ungenau** (nannte „Aseprite-Tools", die die
App dem Agenten gar nicht einbindet). Die EFFEKTIVE Fähigkeit = was in `tools` steht — verlass dich auf
die Allowlist, nie auf die Selbstauskunft des Modells.

## Künftig vermeiden / Regel
- **Tool-Verfügbarkeit hart steuern = `tools`-Allowlist.** `canUseTool`/`allowedTools` sind für
  „fragen vs. auto-erlauben", NICHT für „verfügbar vs. gesperrt".
- Neue schaltbare Tools nur über den zentralen Katalog (`BUILTIN_TOOLS` in `shared/agent.ts`) — eine
  Quelle der Wahrheit für UI (Werkzeuge-Tab) und Enforcement (`agent.ts`).
- MCP/Skills bekommen ihre eigenen Sperren erst, wenn sie tatsächlich in die Session eingebunden sind —
  keine wirkungslosen Schein-Schalter bauen.

Verknüpft: [[index]] · [[permission-flow-canusetool]] · [[tool-events-dontask-nonblocking]] · [[agent-sdk-integration]]
