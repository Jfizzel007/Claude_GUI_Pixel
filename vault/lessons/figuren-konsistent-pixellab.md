---
type: lesson
area: art
status: bestätigt
date: 2026-06-18
---

# Neue Companion-Figur im EXAKTEN Stil bauen (PixelLab) — das funktionierende Rezept

**Ziel:** eine neue Figur, die zu den bestehenden Companions (character-1 „DevilGirl", character-2 „Catgirl")
passt — gleicher Kunststil, gleiche Proportionen, gleiche 7 Animationen, gleiche Größe. Mehrere Fehlversuche
(Nonne, text-generierte Catgirl) zeigten: **Text-Generierung von Grund auf trifft den Stil NICHT** — Eyes/
Proportionen/Shading driften. Der zuverlässige Weg:

## Goldener Weg: VARIANTE einer bestehenden Figur (Charakterkonsistenz)
1. **Branch statt Neu-Erfindung:** `mcp__pixellab__create_character_state(character_id=<bestehende Figur>, edit_description=…)`.
   Die Variante **erbt exakt**: Proportionen, Augen, Shading, Outline, Blickwinkel **und das Skelett**. So wurde
   die passende Catgirl aus „DevilGirl" abgeleitet → sofort ein stimmiges Paar. Edit darf Haar/Outfit/Ohren stark
   ändern (z. B. Teufel→Catgirl); Stil bleibt.
2. **Mehrere Seeds, dann wählen:** 5× `create_character_state` mit `seed`=1..5 → der User pickt die beste. PixelLab
   speichert sie eine Weile, also kein Konsistenzverlust beim Weiterarbeiten.
3. **7 Animationen** auf der gewählten Variante: `animate_character(mode="v3", directions=["south"], frame_count=12,
   animation_name=<state>)` für **idle · think · read · write · tool · success · failure** (Bewegungs-Prompts wie
   „raising one hand near the chin", „celebrating, both arms up, little hop", „shoulders slumping, head lowering").
   Jede v3-Anim = 13 Frames (1 ref + 12). Kosten ~2–6 Generationen/Anim je nach Größe.
4. **Assemblieren** (Python/PIL): alle Frames laden (CDN-Download braucht Header `User-Agent: Mozilla/5.0`!),
   **einheitliche Union-Crop-Box** über ALLE Frames (gleiche Ausrichtung), horizontal zu EINEM Spritesheet packen,
   JSON im **character-1-Format** (`frames[]` + `meta.frameTags` idle/think/…/failure). → `src/renderer/src/assets/<name>.png|json`.
5. **Größe angleichen** (vorsichtig): Idle-Figurhöhe der neuen Figur vs. character-1 messen, neue Figur per
   **NEAREST** um den Faktor hochskalieren (z. B. 1,24×), Frames neu packen, Füße auf gleicher Grundlinie. Bleibt
   pixelscharf (minimale Unregelmäßigkeit bei nicht-ganzzahligem Faktor — im Companion unsichtbar).
6. **Einbinden:** Auswahl in [companion.ts](src/renderer/src/sprite/companion.ts) (Umschalter-Button in der Sidebar
   neben „Design"), Asset-Map in [SpriteDebug.tsx](src/renderer/src/SpriteDebug.tsx) (scale 2). Fehlende States
   fallen via `framesForState` auf idle zurück. Gate: `npm run verify` + `npm run test:ui`.

## character-1 (DevilGirl) — das Stil-Rezept (für Neu-Erstellung, falls Server-Quelle abläuft)
`create_character`: **proportions** moderat (NICHT `chibi` = Riesenkopf; DevilGirl ist näher an `cartoon`/Standard),
**view `low top-down`** (nicht `side`!), **`basic shading` · `single color black outline` · `medium detail`**,
**size 64** (→ 92×92 Canvas). Danach Schritte 1–6.

## Server-Quellen (PixelLab, behalten solange gespeichert)
- **DevilGirl** = character-1-Basis: `4c764f60-07ff-4b42-8c1c-ac11f5990778` (group, +8 Pose-States).
- **Catgirl** (seed3) = character-2-Basis: `2549cec3-0bf5-4851-8b03-bbbdfa084498`.
- Neue Figur → am besten als `create_character_state` von einer dieser beiden ableiten.

## Fallen (live erlebt)
- **Content-Policy:** freizügige Prompts werden blockiert („Generation blocked by content policy") — Nonne scheiterte.
  Clean/cute Designs (Catgirl, Schuluniform) laufen problemlos. **Chibis animieren am saubersten.**
- **Flaches Bild ≠ animierbar:** ein img2img-Standbild (kein Skelett) animiert PixelLab **garbled**. Immer eine
  **rigged** Figur (create_character) verwenden, dann animieren.
- **Animation kann still durchfallen:** fehlt ein State in `get_character`, einfach **neu queuen**.
- **`proportions: chibi`** = extremer Riesenkopf (passt NICHT zu character-1). Lieber von der Quelle branchen.

Verknüpft: [[entities/pixellab-meister]] · [[sources/pixellab-api-reference]] · [[charakter-assets-nach-training]]
