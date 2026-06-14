---
area: art
tags: [agent, pixellab, pixel-art, entity]
---

# Entity: pixellab-meister (Agent)

**Was:** Spezial-Subagent NUR für **PixelLab** — kennt jede Funktion (MCP `mcp__pixellab__*` + REST
`api.pixellab.ai/v1`): Characters, States, Animationen, Rotation, Inpaint, Tilesets, Objects. Modell
`opus`, effort `high`. Nutzt **REST als Fallback**, wenn das MCP nicht geladen ist.

**Rolle:** PixelLab-Spezialist; löste die Pixel-Art-Qualität (Char-1 + Vollbild-Hintergrund).

## Wo
- Definition: `.claude/agents/pixellab-meister.md` (Repo, gesichert) **und** `~/.claude/agents/`
  (global, damit die App ihn unter „Benutzer-Ebene" zeigt).
- Gehirn: [[sources/pixellab-api-reference]] (Repo) bzw. `~/.claude/training/pixellab-meister/brain.md`.

## Erkenntnis
`shading` braucht das Wort „shading"; `no_background` macht nur Einzel-Objekte transparent; MCP lädt
nur beim Claude-Code-Start. Details: [[lessons/pixellab-rest-szene-elemente]].

Verknüpft: [[index]] · [[entities/app-claude-gui-pixel]] · [[sources/pixellab-api-reference]]
