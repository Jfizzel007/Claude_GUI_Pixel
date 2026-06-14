# Hintergrundszene (scenery.png) — PixelLab-Quelle

Die Boden-Streifen-Szene hinter dem Chat (`src/renderer/src/assets/scenery.png`) entstand aus
einzeln per **PixelLab** (REST `generate-image-pixflux`, `no_background:true`, `view:"side"`)
generierten Elementen, die `compose.py` deterministisch zu einem transparenten Streifen
(560×120) zusammensetzt.

## Dateien
- `elements/*.png` — die generierten Einzel-Elemente (transparent): Hütte, Lagerfeuer,
  zwei Herbstbäume, Busch, Steine, Stumpf.
- `scene_full.png` — Vollbild-Variante (1 Wurf, mit Himmel/opak — als Referenz, NICHT genutzt:
  zu dicht für eine lesbare Chat-Hintergrundszene).
- `compose.py` — baut `scene_strip.png` aus `elements/` (Boden, Funken, fallende Blätter).
  Reine PIL-Logik, kein Netz/Key.
- `gen.py` — Helfer zum (Neu-)Generieren von Elementen via PixelLab. **Key kommt aus
  `PIXELLAB_API_KEY`** (env) — NIE committen; liegt in der gitignored `.mcp.json`.

## Neu bauen
```
# (optional) Elemente neu generieren — Key aus Env:
PIXELLAB_API_KEY=… python tools/scenery/gen.py
# Streifen neu komponieren -> src/renderer/src/assets/scenery.png ueberschreiben:
python tools/scenery/compose.py
```

## Einbindung
`App.css` `.scenery`: `no-repeat bottom center`, `background-size: auto 240px` (560×120 → 2× = 1120×240,
pixelscharf), Deckkraft je Theme über `--scenery-op` (tokens.css, 0.14–0.32).

## Erkenntnisse (PixelLab REST)
- Enum-Werte weichen von der Doku ab: `shading` braucht das Wort „shading"
  (`"detailed shading"`, nicht `"detailed"`). Bei 422 den Fehler-Body lesen — er nennt die erlaubten Werte.
- `no_background:true` macht **Einzel-Objekte** transparent; eine **dichte Vollszene** kam trotzdem
  100 % opak zurück (kein leerer Himmel). Darum: Elemente einzeln generieren + selbst komponieren.
- `image_size`: 16–400 px je Seite, max Fläche 400×400. Kosten ~$0,007–0,009 je Element.
