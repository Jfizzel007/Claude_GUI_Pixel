---
area: ui
tags: [design, themes, design-tokens, pixel-art, dark-light]
---

# Decision: Alle vier Design-Richtungen als umschaltbare Themes behalten

- **Datum:** 2026-06-13 (Schritt 2.1)
- **Status:** beschlossen (User), Umsetzung in 2.2

## Kontext
In 2.1 vier anklickbare HTML-Design-Richtungen gebaut (`design/`), auf Basis der User-
Referenzen ([[../sources/stil-referenzen]]): PixelLab-Typo (chunky, gelb/cyan/rot, dicker Outline),
Milady/RaidParty-Welt (heller & bunter), Pixel-Baum-Landschaft als Hintergrund, 2 Chibi-Charaktere,
Layout-Blaupause (Sidebar · Pixel-Szene hinter Chat · Terminal unten · 2 Figuren auf der Oberkante).

## Entscheidung
**Keine einzelne Richtung wählen — alle vier als umschaltbare Themes behalten.** Vom User per
Live-Demo (`design/alle-themes.html`) bestätigt: „Umschalten funktioniert perfekt, hell/dunkel auch;
fürs Erste so lassen."

Die vier Themes:
1. **Bunt-Chunky** — Arcade, dicke Outlines, Knallfarben (PixelLab-Banner-Nähe).
2. **Milady-Hell** — Neon Pink/Cyan auf Flieder; Dark = echte dunkle Milady-Welt.
3. **Pastell-Chibi** — cozy, Cardigan-Töne (creme/mint/rosa/hellblau), weiche Schatten.
4. **Minimal-Pixel** — clean, viel Weißraum, eine Akzentfarbe, Pixel nur als Akzent.

Jedes Theme hat eine **Dark- und Light-Variante**. **Theme-Wähler unten links** in der Sidebar
(Dropdown „🎨 Design-Thema" + Dark/Light-Button) — User-Wunsch.

## Technische Blaupause (für 2.2)
- **EIN Token-System**, Theme = CSS-Klasse am Wurzel-Element. Tokens umfassen NICHT nur Farben,
  sondern auch **Stil-Eigenschaften**: `--ow` (Outline-Stärke), `--radius`, `--shadow`/`--shadow-lg`
  (harter Pixel-Schatten vs. weicher Soft-Shadow vs. keiner), `--scenery-op` (Szene-Intensität).
  Referenz-Implementierung: `design/alle-themes.html` (8 Theme×Modus-Sets).
- **Hintergrund-Szene** je Theme eigene Baum-/Boden-Palette (Inline-SVG, `crispEdges`).
- In der React-App: Themes als Token-Presets, Wähler unten links in der echten Sidebar,
  Auswahl **persistieren** (App-State/Datei), Dark/Light pro Theme.
- **Fonts:** Mockups nutzen Google-Fonts-CDN (Press Start 2P + Pixelify Sans) → in der Electron-App
  **lokal bündeln** (offline-fähig, kein externer Request). To-do für 2.2.
- Charaktere sind in 2.1 Emoji-Platzhalter (😈/🐱) → echte Pixel-Sprites in 5.3.

## Artefakte
`design/index.html` (Galerie) · `design/richtung-1-bunt-chunky.html` … `richtung-4-minimal-pixel.html`
· `design/alle-themes.html` (Live-Switcher-Demo).

Verknüpft: [[../index]] · [[../sources/stil-referenzen]] · [[../sources/pi-emote]]
