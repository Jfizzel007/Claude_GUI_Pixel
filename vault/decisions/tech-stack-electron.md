# Entscheidung: Tech-Stack — Electron + TypeScript + Agent SDK

- **Datum:** 2026-06-11
- **Status:** beschlossen

## Kontext
Eigenständige Desktop-App mit eingebettetem Terminal, Claude Code als Motor, Pixel-Art-UI.
Muss auf CachyOS (Linux) laufen; Scaffold/Planung auf Windows. User-Entscheidung im Interview:
Desktop-App statt Terminal-nativ (pi-emote-Stil).

## Optionen
1. **Electron + TypeScript** — ein Stack für alles: Hauptprozess = Node → trägt
   `@anthropic-ai/claude-agent-sdk` und node-pty direkt; Renderer = UI + xterm.js.
   Nachteil: höherer RAM-Verbrauch (~150–300 MB Grundlast).
2. **Tauri (Rust) + Node-Sidecar** — deutlich leichter, aber zweiter Tech-Stack (Rust) plus
   Sidecar-Prozess fürs SDK → mehr Komplexität, langsamere Iteration.
3. **Terminal-nativ (Kitty-Grafikprotokoll)** — vom User verworfen: GUI-Elemente (Schieber,
   Obsidian-Panel, Ordner-Dialoge) dort stark eingeschränkt.

## Entscheidung
**Electron + TypeScript**, Build-Setup mit electron-vite (o. ä.), xterm.js + node-pty für das
eingebettete Terminal.

## Begründung
Simplicity First: Das Agent SDK ist TypeScript/Node — in Electron lebt es ohne Brücke im
Hauptprozess. Eine Sprache, ein Paketmanager, schnellste Iteration. Cross-platform (Windows-Test
möglich, Linux-Ziel). RAM ist für eine Einzelnutzer-Dev-Maschine zweitrangig.

## Konsequenzen
- Sicherheits-Konvention Pflicht: `contextIsolation: true`, Renderer ohne Node, IPC über Preload.
- **Wechselkriterium zu Tauri** (bewusst dokumentiert): Wenn die App im Alltag spürbar träge ist
  oder >1 GB RAM zieht und Optimierung nicht reicht → Tauri-Migration erwägen (UI-Code in Web-Tech
  bleibt wiederverwendbar).

Verknüpft: [[index]] · [[integration-max-abo]]
