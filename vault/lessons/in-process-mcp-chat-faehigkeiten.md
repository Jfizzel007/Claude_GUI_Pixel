---
area: engine
tags: [mcp, in-process, sdk, createSdkMcpServer, tool, pixellab, chat, attachments, zod]
---

# Lesson: Dem tool-beschränkten Chat-Agent Fähigkeiten via in-process-MCP geben

- **Datum:** 2026-06-15 · **Auslöser:** Figur im Chat „ausproduzieren" (Richtungen + Animation) —
  der Chat-Agent hat aber kein Bash/Task/externes PixelLab-MCP ([[training-backend-runner-nicht-chat-agent]]).

## Muster (zuverlässig + kontrolliert)
Statt den Chat-Agenten zu entsichern (Bash) oder ein externes http-MCP zum Laden zu zwingen: ein
**in-process-MCP** an `runQuery` hängen. SDK `@anthropic-ai/claude-agent-sdk`:
`createSdkMcpServer({ name, version, tools:[ tool(name, desc, zodRawShape, handler) ] })` → als
`mcpServers: { pixellab: server }` in die Query. **zod ist als SDK-Transitiv-Dep da** (`import { z } from 'zod'`).
- Die **Tool-Handler laufen im Main-Prozess** → externe APIs (PixelLab-REST) + der **Key bleiben im Main**,
  der Agent sieht den Key nie, braucht kein Bash.
- **Permission:** die `mcp__<server>__*`-Tools im `canUseTool` gezielt **auto-erlauben** (sonst Prompt pro
  Aufruf bei Multi-Step wie rotate×3 + animate). Über `disabledTools` bliebe es abschaltbar.
- Handler-Rückgabe = `CallToolResult` (`{ content: [{ type:'text', text }] }`) — z. B. die gespeicherten Pfade;
  der Agent liest die Ergebnis-PNGs danach per `Read`/Vision und berichtet.
- Bundle: zieht zod + MCP-Schicht in den Main-Bundle (hier ~81→201 kB) — ok.

## Chat-Bild-Anhänge (einfachster Weg)
**Pfad-Referenz statt base64 im Prompt:** `SendOptions.attachments: string[]` → `agent:send` hängt die Pfade
an den Prompt („[Angehängte Bilder … mit Read ansehen]"). Der Agent hat `Read` (Vision) → sieht das Bild und
übergibt den Pfad den Tools. UI: 📎-Button → `dialog.showOpenDialog` (Bilder) → Chips → beim Senden mitgeben.

## PixelLab-REST-Eigenheiten (live verifiziert)
- Input-Bilder als `{ type:'base64', base64:'<ROHES base64>' }` — **ohne** `data:`-Prefix (sonst HTTP 500
  „Invalid base64": Prefix vor dem Dekodieren abschneiden).
- `rotate` (`/v1/rotate`, `from_image` + `from_/to_direction`) hält die Figur konsistent (gedreht = dieselbe).
- `animate-with-text` (`/v1/animate-with-text`) → `{ images:[{type,base64}] }`, 4 Frames/Aufruf; `reference_image`
  hält Konsistenz. PNG-Maße aus dem IHDR lesen (Bytes 16–23) und Größe an die Basis koppeln.

Verwandt: [[training-backend-runner-nicht-chat-agent]] · [[pixellab-rest-szene-elemente]] · [[sources/pixellab-api-reference]].
