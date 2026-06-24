---
area: engine
tags: [global, merke_global]
---

# Per-Pixel-Transparenz auf Windows ist renderer-/treiberabhängig

Godot-Per-Pixel-Transparenz (randloses always-on-top Fenster) rendert leere/transparente Bereiche je nach Windows-Compositing **schwarz statt durchsichtig** — stark hardware-/treiber-/renderer-abhängig. Projekt lief auf Forward+, vorgesehen ist laut CLAUDE.md `gl_compatibility`; Renderer-Wechsel ist die beste Einzel-Chance, aber Glückssache. Nach Renderer-Wechsel zwingend gegenprüfen, dass Sprites weiter rendern (alten Render-Bug nicht zurückholen). Verlässliche Alternative: deckenden Streifen mit gemaltem Rahmen bauen, der wie eine Arena aussieht statt echter Transparenz.

Verknüpft: [[index]]
