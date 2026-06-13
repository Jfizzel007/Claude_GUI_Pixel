---
area: ui
tags: [design-tokens, themes, dark-light, css-variables, color-mix, fontsource, xterm]
---

# Lesson: Theme-System über CSS-Tokens (4 Themes × Dark/Light)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 2.2 — die 4 Design-Richtungen aus 2.1 als umschaltbare Themes in der
  React-App. Decision: [[../decisions/design-richtung-vier-themes]].
- **Gilt für (Rolle/Bereich):** ui — Theming/CSS-Fundament (Basis für alle weiteren UI-Schritte).

## Erkenntnisse / Lösung
- **Theme = Klasse am `<body>`** (`theme-chunky` … `theme-minimal`), Dunkelmodus = zusätzliche Klasse
  `dark`. Gesetzt per `useEffect` aus React-State (`document.body.className = \`theme-${t}${dark?' dark':''}\``),
  persistiert in `localStorage`. Tokens in `src/renderer/src/tokens.css`, in `main.tsx` importiert.
- **Layout-Gate „Dark/Light ändert nur Farben":** Die `.theme-*.dark`-Blöcke überschreiben
  AUSSCHLIESSLICH **Farb**-Tokens. Die **Geometrie-Tokens** `--ow` (Outline-Stärke), `--radius`,
  `--shadow`, `--shadow-lg`, `--scenery-op` werden nur im Light-Block des Themes gesetzt und vom
  Dark-Modus geerbt → Dark/Light kann das Layout nicht verschieben. (Theme-Wechsel darf Geometrie
  ändern — das ist gewollt.)
- **Semantische Status-Tokens getrennt von Marken-Akzenten:** `--st-run/--st-ok/--st-err`
  (pending/done/error, gelb/grün/rot) leben in `:root` (light) + `.dark` (aufgehellt) — themenüber-
  greifend erkennbar. NICHT die `--c-*`-Marken-Akzente dafür nehmen: die variieren pro Theme
  (minimal: `--c-yellow` = Violett!), Status muss aber konsistent bleiben.
- **`color-mix()` für abgeleitete Töne:** Banner-Hintergründe via
  `color-mix(in srgb, var(--st-run) 20%, var(--panel))` statt eigener Tokens pro Theme — spart
  Token-Flut. In Electron 31 (Chromium 126) unterstützt (seit Chromium 111).
- **Fonts lokal via `@fontsource`** (`@fontsource/press-start-2p`, `@fontsource/pixelify-sans/{400,700}.css`)
  statt Google-CDN → offline-fähig (wichtig für Electron); Vite bündelt die woff2 ins Renderer-Asset.

## Künftig / offene Punkte (Backlog, vom Review notiert)
- **xterm-Theme an Tokens koppeln:** xterm rendert in ein Canvas mit eigener Palette — CSS-Variablen
  greifen dort NICHT. Aktuell folgt nur der Terminal-**Rahmen** dem Theme, das Innere bleibt dunkel
  (`--term-text` daher noch ungenutzt). Folgeschritt: `getComputedStyle` lesen → `term.options.theme`
  setzen, bei Theme-Wechsel aktualisieren.
- **Kontrast-Feinschliff:** `#fff` auf den im Dark-Modus aufgehellten Status-Buttons (kurzer Text) und
  `--muted` auf `--panel2` in pastell/minimal-light sind grenzwertig — bei Bedarf nachziehen.
- **Theme-Wähler** sitzt provisorisch im Header → wandert in **2.3** in die Sidebar unten links.

Verknüpft: [[index]] · [[../decisions/design-richtung-vier-themes]] · [[../sources/stil-referenzen]]
