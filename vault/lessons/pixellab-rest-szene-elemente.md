---
area: art
tags: [pixellab, rest, pixflux, hintergrund, scenery, assets, transparenz]
---

# Lesson: PixelLab-Hintergrundszene via REST (pixflux) aus Einzel-Elementen

- **Datum:** 2026-06-14
- **Kontext:** Hintergrundszene (Bäume/Hütte/Lagerfeuer) für den Chat-Backdrop. PixelLab-**MCP**
  war nach der Session-Fortsetzung **nicht geladen** (MCP-Server laden nur beim Claude-Code-Start) →
  stattdessen die PixelLab-**REST-API direkt** angesprochen (Key aus der gitignored `.mcp.json`).
- **Gilt für:** art/infra — alle PixelLab-Assets, wenn das MCP fehlt oder man Skript-Kontrolle braucht.

## Was funktioniert hat
- **Direkt-REST statt MCP:** `POST https://api.pixellab.ai/v1/generate-image-pixflux`
  (`Authorization: Bearer <KEY>`), Body `{description, image_size:{width,height}, no_background, view, ...}`.
  Antwort: `image.base64` als `data:image/png;base64,…` (Prefix abschneiden, dekodieren). `GET /v1/balance`
  zeigt Guthaben. Kosten ~$0,007–0,009 je Element (16–400 px/Seite, max Fläche 400×400).
- **Einzel-Elemente, dann selbst komponieren** (PIL, deterministisch mit Seed): Hütte, Feuer, 2 Bäume,
  Busch, Steine, Stumpf → transparenter Boden-Streifen 560×120 + Funken/fallende Blätter.
  Reproduzierbar abgelegt in `tools/scenery/` (`gen.py` Key aus `PIXELLAB_API_KEY`, `compose.py` rein PIL).
- **Einbindung** `App.css .scenery`: `no-repeat bottom center`, `background-size: auto 240px`
  (560×120 → 2× = 1120×240, pixelscharf); Deckkraft je Theme `--scenery-op` 0.14–0.32.
  Lesbarkeit vorab per **PIL-Proxy** (Text über Szene auf Dark-/Hell-BG bei 0.14/0.28/0.32) geprüft.

## Fallen / Regeln
- **Doku-Enums stimmen nicht 1:1:** `shading` braucht das Wort „shading"
  (`"detailed shading"`, NICHT `"detailed"`). Bei **HTTP 422** den Fehler-Body lesen — er listet die
  erlaubten Werte (`{"detail":[{"loc":["body","shading"],"msg":"… 'detailed shading' …"}]}`).
- **`no_background:true` ≠ immer transparent:** Einzel-Objekte kamen transparent (47–66 % Alpha),
  eine **dichte Vollszene** (Hütte+Feuer+Wald in einem Wurf) kam **100 % opak** zurück (volles Laubdach
  oben, kein Himmel zum Wegschneiden). Für lesbare Chat-Backdrops daher: Elemente einzeln + selbst setzen.
- **Key-Hygiene:** Key nur in der gitignored `.mcp.json`; Skripte lesen ihn aus der Env. Vor dem Commit
  `git ls-files | xargs grep <key-prefix>` = leer, `git check-ignore .mcp.json` = ignoriert.

Verknüpft: [[index]] · [[lessons/aseprite-agent-ceiling-und-methodik]] · [[lessons/mcp-server-projekt-einrichten]]
