---
area: art
title: Aseprite-Agent — referenz-getriebene Methodik, Profi-Techniken & der ehrliche Agent-Ceiling
---
# Aseprite-Agent: Methodik, Tools & Ceiling (Char-1-Saga, 2026-06-14)

Langer, ehrlicher Lernlauf: einen `aseprite-meister`-Spezialisten so weit zu treiben, dass er ein
Anime-Chibi-Referenzbild als sauberes 96×96-Sprite reproduziert. Ergebnis: **System-Erfolg, Artefakt am Ceiling.**

## Methodik, die WIRKLICH funktioniert (Recherche + 10 Trainingsläufe bestätigt)
- **Ganzes Sprite als EIN Skript** (PIL/numpy → `import_image`, oder native `run_lua_script`), NIE
  Klick-für-Klick-Draw-Calls. Belegt: Freihand „aus dem Kopf" = real ~15/100; Skript-Redraw = ~68.
- **Referenz-Tracing statt Freihand:** Referenz → `downsample_image` auf Zielgröße (= korrekte
  Proportionen + Farbe) → darauf aufbauen. Freihand driftet immer (Proportionen/Farbe).
- **Profi vs. „gesäubertes Downsample":** Cluster-Shading (keine Lone-Pixel), **selektive gefärbte
  Outline (sel-out)**, **Hue-Shift** (Schatten kühler/gesättigter, Licht wärmer), bewusste Exaggeration.
  **Manuelles Anti-Aliasing an Kurven bleibt Handarbeit** — kein Tool macht es gut.
- **Farbtreue zuerst prüfen:** die Referenz war mauve/rosé getönt — monatelang orange-braun gemalt =
  schlicht untreu. Palette AUS der (korrekt entstichten) Referenz nehmen.

## Selbstgebaute Tools des Agenten (in `~/.claude/skills/aseprite-meister/scripts/`)
`posterize_clean.py` (snap+despeckle, `--keep-largest`) · `shade_ramp.py` (hue-shift-Volumen-Rampen) ·
`silhouette_clean.py` (frei schwebende Krümel weg) · `sel_out.py` (gefärbte Outline). Plus der
**diivi-MCP-Server** mit `run_lua_script` (volle Aseprite-API in 1 Call → garantierte Symmetrie per
Mirror-Funktion) + Animations-/QA-Tools (`tween_*`/`onion`/`compare_frames`/`get_color_stats`).

## ⚠️ Der ehrliche Ceiling (die wichtigste Lehre)
Char-1 plateaute **~56–69 (streng, Anker-geeicht)** über **FÜNF** grundverschiedene Ansätze
(PIL-Redraw · sel_out · diivi-Lua · Hybrid-Downsample · Clean-Pass). Jede Runde tauscht einen
Fortschritt gegen ein neues Problem (Volumen↔Sauberkeit↔Treue). Im Side-by-Side war am Ende sogar der
**rohe Downsample konkurrenzfähig** mit dem besten verarbeiteten Output. → Das ist der **echte Ceiling
des Agenten** für ein komplexes Anime-Gesicht @96px. Der Agent wird messbar **klüger** (Farbe,
Proportionen, Symmetrie, eigene Tools, Selbstkorrektur), aber Fein-Pixel-Craft auf Profi-Niveau ist die
Grenze. **Für echtes Profi-Niveau: purpose-built Tool (PixelLab, Referenz→Sprite) oder menschliche Hand** —
nicht „Agent malt Pixel von Hand".

## ⚠️ Doer ≠ Judge ist KEIN Ritual — Selbst-Bewertung lügt
Belegt: der Doer bewertete sein eigenes Werk mit **74**, der unabhängige Anker-Judge mit **56**. IMMER
einen unabhängigen, gegen Profi-Referenzbilder geeichten Judge nehmen; der Selbsteinschätzung NIE trauen.
Der Judge braucht **Anker-Beispiele** („so sieht 90+ aus") + eine harte Skala, sonst inflationiert auch er
(früher: 56 reale Qualität als „63" gewertet).

## Verfahrens-Lehren
- „verify grün ≠ sieht gut aus" — Pixel-Art IMMER skaliert ansehen + Side-by-Side gegen Referenz UND Anker.
- Aseprite-Bugs: `add_frame` kopiert den aktiven Cel; `draw_pixels` schlägt nach `flatten` still fehl
  (→ `draw_rectangle` 1×1). Objektiver Orphan-Check (0 gleichfarbige 8-Nachbarn) nach dem Round-Trip.

Verwandt: [[training-loop-v1-aseprite-meister]] · [[aseprite-add-frame-kopiert-cel]] · [[mcp-server-projekt-einrichten]] · [[gui-gate-screenshot-automation-windows]] · [[../decisions/training-xp-konzept]]
