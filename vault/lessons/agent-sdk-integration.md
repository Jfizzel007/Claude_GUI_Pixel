---
area: engine
tags: [agent-sdk, esm, electron, ipc, max-abo, auth, streaming]
---

# Lesson: Claude Agent SDK in Electron einbinden (ESM-only, Max-Abo, Streaming)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 1.1 — erste SDK-Anbindung im Hauptprozess.
- **Gilt für (Rolle/Bereich):** engine — SDK/IPC im Electron-Hauptprozess (Windows + CachyOS).

## Problem / Ausgangslage
`@anthropic-ai/claude-agent-sdk` (v0.3.177) ist **ESM-only** (`"type": "module"`, `sdk.mjs`), unser
Electron-Hauptprozess wird aber als **CJS** gebaut. Außerdem soll ausschließlich das **Max-Abo**
genutzt werden (kein kostenpflichtiger API-Key).

## Erkenntnisse / Lösung
- **ESM aus CJS laden:** Typen via `import type {…}` (zur Laufzeit entfernt), die Funktion selbst
  via **dynamischem `await import('@anthropic-ai/claude-agent-sdk')`**. Ein statischer Import würde
  zu `require()` → `ERR_REQUIRE_ESM` (Node 20 in Electron 31). **Gegencheck:** im gebauten
  `out/main/index.js` muss `await import("…")` stehen — electron-vite/Rollup erhält dynamische
  Imports im CJS-Output (nicht zu `require` heruntergebrochen).
- **Streaming:** `query({ prompt, options: { includePartialMessages: true } })` → async generator.
  Text = `message.type==='stream_event'` → `event.type==='content_block_delta'` →
  `event.delta.type==='text_delta'` → `event.delta.text`. Turn-Ende = `type==='result'`.
- **Abbruch:** `options.abortController` + `.abort()` (NICHT `query.interrupt()` — das geht nur im
  Streaming-Input-Modus; wir senden einen String-Prompt).
- **Max-Abo:** Ohne `ANTHROPIC_API_KEY` nutzt das SDK automatisch `~/.claude/.credentials.json`.
  ⚠️ Ein gesetzter `ANTHROPIC_API_KEY` ÜBERSTEUERT das Abo (kostenpflichtig!) → Hauptprozess
  entfernt ihn beim Start: `Reflect.deleteProperty(process.env, 'ANTHROPIC_API_KEY')`.
- **Setup:** SDK gehört in `dependencies` (Runtime, nicht devDep). Peers werden mitgezogen
  (`@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`, `zod`). Pro Plattform eine Native-Binary als
  optionalDependency (Windows: `…-win32-x64`, Linux: `…-linux-x64`) → fürs Packaging (Backlog) merken.
- **Mapping testbar halten:** reine Funktion `mapSdkMessage(message: unknown): AgentEvent[]` mit
  defensivem Narrowing → ohne SDK/Netz unit-testbar; unbekannte Form → `[]` (kein Crash).

## Künftig vermeiden / Regel
- ESM-only-Dep im CJS-Main IMMER per dynamischem `import()` + `import type` einbinden und den
  Build-Output gegenchecken (`import(` statt `require(`).
- Bei „Abo statt API-Key": `ANTHROPIC_API_KEY` im App-Prozess defensiv löschen.

Verknüpft: [[index]] · [[../decisions/integration-max-abo]] · [[../concepts/agent-event-mapping]]
