---
area: engine
tags: [training, runQuery, tools, bash, subagenten, pixellab, backend-pipeline, doer-judge, ipc]
---

# Lesson: Schwere Orchestrierung gehört in den Main-Prozess, nicht in den GUI-Chat-Agenten

- **Datum:** 2026-06-15 · **Auslöser:** „starte Training" im Dashboard fand den Auftrag, befolgte den
  `training`-Skill, **stoppte dann aber ehrlich** — der eingebaute Agent konnte den Loop nicht ausführen.

## Ursache (wichtig zu wissen)
**Jeder `runQuery`-Agent** (Dashboard-Chat UND die self-steer-Builder/Reviewer) bekommt nur
`BUILTIN_TOOLS` (Read/Write/Edit/WebSearch) + die in `.mcp.json` konfigurierten MCP-Server (hier: aseprite) —
**bewusst KEIN Bash, KEIN Task/Subagenten, KEIN PixelLab-MCP** (`agent.ts:buildToolOptions`/`ALL_TOOLS`;
Kommentar „Bash bewusst NICHT — User-Entscheid"). Darum kann der Chat-Agent NICHT:
- PixelLab-REST fahren (braucht Bash), und
- **Doer≠Judge** umsetzen (braucht zwei getrennte Subagenten — kein Task-Tool).
Der Agent hat **korrekt gestoppt statt zu faken** (self-produzieren+self-benoten = wertlos, Inflation).

## Fix / Muster (wiederverwendbar)
Heavy, mehr-Agenten-/Netz-Orchestrierung als **Backend-Pipeline im Main-Prozess** bauen — wie Self-Steering:
- **Doer≠Judge ohne Task-Tool:** der Main-Loop ruft **zwei getrennte `runQuery`** nacheinander (Producer,
  dann Judge). Jede Query = frischer Agent → strukturell getrennte Rollen.
- **Externe APIs (PixelLab) im Main, nicht im Agenten:** der Agent liefert nur eine **Spec** (Vision via Read),
  der **Main-Prozess** macht den Netz-Call (`src/main/pixellab.ts`, Node `https`, Key aus `.mcp.json`
  `mcpServers.pixellab.headers.Authorization` bzw. `PIXELLAB_API_KEY`). So bleibt der Chat-Agent
  tool-beschränkt (kein Bash), der Call liegt in kontrolliertem Code. Key **nie** loggen.
- **Live:** `progress.json` (chokidar-Watcher) + eigener Event-Kanal (`training:event`) streamt Producer/Judge.
- IPC `training:start`/`stop` (`ipc.ts`), Button im Trainings-Tab — nicht über den Chat.

## Merksatz
Der GUI-Chat-Agent ist absichtlich entschärft. Alles, was **Bash, mehrere Subagenten oder externe APIs**
braucht (Training, Self-Steering), wird **im Main-Prozess** orchestriert (`runQuery` × N + Node-Code),
nicht dem Chat-Agenten aufgebürdet. Skills (`training/SKILL.md`) bleiben gültig für den **Orchestrator-Pfad**
(Claude Code mit vollen Tools), sind aber kein Ersatz für die Backend-Pipeline.
Verwandt: [[selfsteer-restart-dev-weisser-screen]] · [[training-loop-v1-aseprite-meister]] ·
[[tool-gating-via-tools-not-canusetool]] · [[decisions/training-xp-konzept]].
