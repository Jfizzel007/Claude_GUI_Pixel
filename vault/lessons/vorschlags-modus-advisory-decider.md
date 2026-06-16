---
area: engine
---

# Lesson: Autonomie als opt-in — den Decider als read-only Berater anbieten (Mensch entscheidet)

**Kontext (7.25):** Voll-autonomes Self-Steering ist mächtig, aber die Vertrauensschwelle ist hoch. Ein
**Vorschlags-Modus** senkt sie: dieselbe Decider-Intelligenz, aber **read-only** — sie *schlägt vor*, führt nichts aus.

## Umsetzung
- `selfsteerAdvise(goal)`-IPC: führt den `decider`-Agenten mit `cwd = Ziel-Repo` aus, `disabledTools =
  READ_ONLY_DISABLED` (nur Read/Glob/Grep), **kein** `mcpServers`, **kein** Worktree/Apply/Commit/Phase-Wechsel,
  `selfSteer` (Loop-Zustand) unangetastet. `appBrainCore = readBrainContext(repo)` (Projekt-Gehirn). Ergebnis via
  `parseNextStep(text)` → `{step}` oder `done`.
- UI: „💡 Vorschlag" füllt nur das Aufgabenfeld vor → der Mensch prüft/editiert und drückt selbst Start. Der
  Vorschlag wird NIE automatisch ausgeführt.

## Warum das read-only WIRKLICH read-only ist (mehrschichtig)
- `buildToolOptions` baut `tools` aus `BUILTIN_TOOLS` minus `disabledTools`. Die einzigen mutierenden Tools
  (Write/Edit/Bash) sind disabled → dem Modell wird **gar kein** schreibendes Tool angeboten. Darum ist
  `bypassPermissions`+allowAll hier harmlos (es gibt nichts Mutierendes zu erlauben).
- `runQuery` hängt MCP nur an, wenn `mcpServers` gesetzt ist — der Advise-Handler setzt es nicht → kein
  schreibender Seitenkanal (z. B. PixelLab).
- Kein `prepareWorktree`/`applyChange`/Phase → ein laufender echter Self-Steering-Lauf wird nicht gestört
  (teilt nur den `current`-Busy-Slot → sauber serialisiert).

## Prinzip
- **Autonomie-Leiter, eine Sprosse tiefer:** dieselbe Maschinerie, nur ohne Ausführung. „Mensch entscheidet"
  ist oft die richtige Default-Stufe; volle Autonomie bleibt opt-in.
- **„Nichts erfinden":** der Berater gibt `DONE` zurück, wenn nichts Sinnvolles offen ist (`parseNextStep`
  fällt bei leer/DONE sicher auf `done`) — kein erzwungener Schein-Vorschlag.

Verknüpft: [[index]] · [[lessons/selfsteer-loop-logik-extrahiert]] (parseNextStep) · [[lessons/self-steering-fremd-projekte]] (targetRepo) ·
[[decisions/self-steering-gui-endstate]]
