---
area: infra
tags: [dev-server, vite, fontsource, agent-aenderung, start-crash, zoom]
---
# Agent-Import ohne installiertes Paket = Dev-Start-Crash (jedes Mal)

**Vorfall (2026-06-21):** Eine Schrift-Änderung (Agent) fügte `import '@fontsource/inter/400.css'` in `main.tsx`
ein, **ohne** `@fontsource/inter` zu installieren. Folge: Vite kann den Import nicht auflösen → rotes Overlay
„Failed to resolve import" bei **jedem** GUI-Start, App unbenutzbar. Die Änderung lag uncommittet im Working
Tree (`M main.tsx`, `M App.tsx`, neu `prefs.ts`) — half-fertig: zusätzlich kein Picker (`setFontSet`/`setSize`
nie aufgerufen = latenter Lint-Fehler).

## Warum kein Netz griff
- `npm run verify`/`build` HÄTTE es gefangen (Resolve-Fehler) — aber im **Dev** (`npm start`) läuft kein verify;
  der Fehler erscheint erst zur Laufzeit als Overlay. Vgl. [[lessons/cjs-main-esm-dep-startfehler]] („build grün
  trügt; App wirklich starten").
- Reviewer/Faktencheck liefen nicht (war eine direkte Agenten-Änderung ohne Gate-Durchlauf).

## Regeln
1. **Jeder neue `import` eines npm-Pakets braucht `npm install` + einen Start-Smoke-Test** — besonders bei
   Agenten-/Chat-Änderungen, die Dependencies hinzufügen. Fix-Optionen: Paket installieren **oder** Import entfernen.
2. **Half-fertige UI-Features**: ungenutzte State-Setter (`setX`) sind ein Signal „Picker fehlt" — fertig
   verdrahten (Auswahl-UI), sonst wirkt das Feature nicht und Lint bricht beim nächsten verify.
3. **CSS `zoom` für UI-Größe** (hier `prefs.ts applySize`): skaliert Text+Container sauber (gut für xterm), ABER
   synthetische Klick-Koordinaten (Playwright `elementFromPoint`) laufen bei `zoom≠1` gegen `getBoundingClientRect`
   auseinander → **`ui-verify` NIE bei zoom≠1 klicken lassen**. Echte Maus-Klicks im modernen Chromium (Electron 31)
   funktionieren i. d. R.; falls Controls bei „Groß/XL" doch verschoben treffen → auf `transform: scale()` oder
   rem-/`font-size`-Skalierung wechseln.

*Quelle: Schrift/Größen-Feature fertiggebaut + `@fontsource/inter` installiert, verify 606 / test:ui 36,
Reviewer PASS (2026-06-21). Verknüpft:* [[lessons/cjs-main-esm-dep-startfehler]] · [[lessons/design-tokens-theme-system]] · [[index]]
