# Source: pi-emote — Pixel-Charakter auf Agent-Events

- **Quelle:** https://github.com/cgxeiji/pi-emote
- **Geprüft:** 2026-06-11 (Prompt-Master-Session)

## Kernpunkte
- TypeScript-Erweiterung für die „pi"-TUI: animierter Pixel-Charakter oben rechts im Terminal.
- Zustände: `hi` (Start) · `think` · `talk` (Streaming) · `read` · `write` · `tool` ·
  `success` / `failure` — je Zustand eine PNG-Frame-Sequenz.
- Rendering: Kitty-Grafikprotokoll / iTerm2 / ASCII-Fallback; konfigurierbar via JSON;
  Emote-Sets per Glob auf Modelle mappbar.

## Relevanz für uns
- **Direkte Vorlage für das Zustandsmodell** der Charaktere → übernommen und erweitert in
  [[../concepts/agent-event-mapping]].
- Wir rendern aber **nicht** ins Terminal: Desktop-App = Charakter als freies UI-Element
  (einfacher, flexibler — Sprechblasen, zwei Figuren, Positionierung auf dem Terminal-Panel).
- Asset-Format (Frame-Sequenzen pro Zustand) ist eine bewährte, simple Struktur — übernehmen.

Verknüpft: [[../index]]
