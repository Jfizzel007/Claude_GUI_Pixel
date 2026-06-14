---
area: infra
title: Lokalen MCP-Server projekt-scoped einrichten (Beispiel diivi/aseprite-mcp)
---
# MCP-Server lokal + projekt-scoped einrichten

So wurde der **diivi/aseprite-mcp** (Python, `run_lua_script` + Animations-/QA-Tools) hier eingebunden:

1. **Prereqs prüfen:** `python`, `git`, `uv` vorhanden? Aseprite-Binary finden — stand in der bestehenden
   pixel-mcp-Config: `~/.config/pixel-mcp/config.json` → `aseprite_path` = `C:\aseprite\build\bin\aseprite.exe`.
2. **Klonen + installieren:** `git clone … ; cd repo ; uv sync` (uv holt bei Bedarf die nötige Python-Version, hier 3.13).
3. **Verifizieren VOR dem Reload:** Import-Smoke-Test (`uv run -m <pkg> python -c "import …"`) **und** ein echter
   MCP-Handshake (initialize + tools/list per stdin-Pipe) → Server muss seine Tool-Liste liefern.
4. **Projekt-scoped registrieren:** `.mcp.json` im Projektordner (NICHT die riesige globale `~/.claude.json` anfassen):
   ```json
   { "mcpServers": { "aseprite": { "type":"stdio", "command":"<voller uv.exe-Pfad>",
     "args":["--directory","<repo>","run","-m","aseprite_mcp"], "env":{"ASEPRITE_PATH":"<aseprite.exe>"} } } }
   ```
   `.mcp.json` in **`.gitignore`** (maschinen-spezifische Pfade + evtl. Tokens; Cross-Platform-Repo!).
5. **Reload:** Claude Code **neu starten** → neue MCP-Server laden NUR beim Start; Projekt-Server muss beim
   Start **bestätigt** werden. Danach sind die `mcp__<name>__*`-Tools da (für Subagenten via ToolSearch).

## Stolpersteine
- **Vollen `uv.exe`-Pfad** in `command` nehmen (MS-Store-Python: langer Pfad) — „uv" allein findet Claude Code evtl. nicht.
- **Auto-Mode-Gate bei Credentials:** Das Eintragen eines **Tokens** (z. B. PixelLab Bearer) in `.mcp.json` wird
  vom Auto-Mode blockiert („Self-Modification") — das ist korrekt. → User muss es ausdrücklich freigeben oder selbst eintragen.
- Tools eines NEU eingetragenen Servers sind in der **laufenden** Session noch nicht da — erst nach Reload.

Verwandt: [[aseprite-agent-ceiling-und-methodik]] · [[claude-config-katalog-lesen]]
