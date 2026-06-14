---
area: art
title: Aseprite-MCP add_frame kopiert den aktiven Cel (kein Leer-Frame)
---
# add_frame kopiert den aktiven Frame-Inhalt

**Problem:** Bei 6 Icons in EINER `.aseprite`-Datei (je Icon ein Frame via `mcp__pixel__add_frame`)
schlug der Inhalt von Frame 1 (ein Herz) in ALLE Folge-Frames durch — sichtbar erst im
Spritesheet-Export: jedes Icon lag über einem Herz. `add_frame` legt **keinen leeren** Frame an,
sondern **dupliziert den aktiven Cel**.

**Folge:** Wer pro Frame ein eigenes Motiv zeichnet, malt unbemerkt auf einer Kopie des
Vorgänger-Frames → „X über Y"-Artefakte.

**Lösungen (bewährt):**
- **Ein breites Canvas, ein Frame:** alle Icons nebeneinander mit x-Versatz (z. B. 96×16 = 6×16er-Zellen).
  Danach EINE Skalierung + EIN `export_sprite`. Spart zugleich add_frame/Export pro Icon.
- Alternativ neue Frames vor dem Zeichnen leeren (`select_all` → `cut_selection` auf dem Frame).
- `apply_outline` wirkt pro Frame auf ALLES Nicht-Transparente. Bewusst „rohe" Elemente (z. B. eine
  Schlecht-Probe ohne Outline) erst **nach** dem `apply_outline` zeichnen.

**Verify-Lehre:** Der Bug war im 1:1-Canvas unsichtbar — erst skalierter Export + `Read` zeigte ihn.
Pflicht-Verify nach dem Zeichnen gilt auch (gerade) bei Multi-Frame-Layouts.

Verwandt: [[training-loop-v1-aseprite-meister]], [[gui-gate-screenshot-automation-windows]].
