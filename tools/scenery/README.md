# Hintergrundszene (scenery.png) — PixelLab-Quelle

## AKTIV: Vollbild-Szene (`fullscreen.png` → `scenery.png`)
Der aktuelle Hintergrund ist eine **bildschirmfüllende** Dämmerungs-Wald-Szene (opak, 400×250),
per **PixelLab REST `generate-image-pixflux`** in einem Wurf erzeugt (vom `pixellab-meister`-Agenten):
`shading:"detailed shading"`, `detail:"highly detailed"`, `outline:"selective outline"`, `view:"side"`,
`no_background:false`, `text_guidance_scale:9`. Zwei Seeds generiert, pro Drittel Kontrast (numpy)
gemessen, die für Text ruhigere Variante gewählt → `fullscreen.png` (= `fullscreen_v2.png`;
Alternative `fullscreen_v1.png` symmetrischer/wärmer). Auf exakt 400×250 normalisiert (sonst CSS-`cover`-Rand).
**Einbindung** `App.css .scenery`: `no-repeat center center` + `background-size: cover` (füllt die `.stage`),
Deckkraft je Theme `--scenery-op` (tokens.css). Lesbarkeit per PIL-Proxy (Text oben/Mitte/unten, Dark+Hell) geprüft.
Aktiv setzen: `cp tools/scenery/fullscreen.png src/renderer/src/assets/scenery.png` (oder `fullscreen_v1.png`).

## ALT/Alternative: transparenter Boden-Streifen (`compose.py`)
Frühere Variante: einzeln per PixelLab (`no_background:true`, `view:"side"`) generierte Elemente,
die `compose.py` deterministisch zu einem **transparenten Streifen** (560×120) zusammensetzt.
⚠ `compose.py` ÜBERSCHREIBT `scenery.png` mit dem Streifen — nur ausführen, wenn du zurück zur
Streifen-Variante willst (dann CSS wieder auf `no-repeat bottom center` / `background-size: auto 240px`).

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
