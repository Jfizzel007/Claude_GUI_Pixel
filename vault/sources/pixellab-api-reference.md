---
area: art
tags: [pixellab, api, mcp, rest, referenz, gehirn]
---

# PixelLab — Komplette Referenz (Gehirn des `pixellab-meister`)

> Quelle: OpenAPI `https://api.pixellab.ai/v1/openapi.json` (geparst 2026-06-14) + MCP-Doku
> `https://api.pixellab.ai/mcp/docs`. Bei Unsicherheit live nachsehen / MCP-Tool `agent_help` fragen.
> **Dieses Dokument ist das Gehirn** — neue Erkenntnisse unten unter „Gelerntes" eintragen.

## 0. Zugang & zwei Ebenen
- **Auth:** Bearer-Key. Liegt NUR in der gitignored `.mcp.json` (Projekt-Root) bzw. env
  `PIXELLAB_API_KEY`. **Nie committen.** REST-Header: `Authorization: Bearer <KEY>`.
- **Zwei Wege, dasselbe Backend:**
  1. **MCP** (`mcp__pixellab__*`) — High-Level, **asynchron** (Job-ID → pollen), verwaltet
     Characters/Objects/Tilesets serverseitig inkl. Download-Links. Lädt **nur beim Claude-Code-Start**;
     nach Session-Fortsetzung oft weg → dann REST.
  2. **REST** (`https://api.pixellab.ai/v1/...`) — Low-Level, **synchron** (Antwort enthält direkt
     das/die Bild(er) als base64). Ideal per `Bash`+python/urllib, wenn MCP nicht geladen ist.
- **Download-Links (MCP):** UUID = Zugriffsschlüssel, **keine Auth** nötig (CDN/backblaze). Teilbar.
- **base64:** REST liefert `image.base64` als `data:image/png;base64,…` — **Prefix vor dem Komma
  abschneiden**, dann dekodieren.
- **Guthaben:** REST `GET /v1/balance` → `{"type":"usd","usd":<float>}`; MCP `get_balance`.
- **Kosten:** ~$0,006–0,009 je pixflux-Bild (Größe abhängig); Animationen/Characters mehr
  (4 Frames je Anim-Job; Character = viele Generierungen). Vor teuren MCP-Jobs `confirm_cost:true`.

## 1. REST-Endpunkte (alle 8)
Antwort immer `{usage:{type,usd,generations}, image|images|keypoints}`; Bild(er) als `Base64Image{type,base64}`.

### POST /v1/generate-image-pixflux — Text→Pixelbild
Bestes Werkzeug für **Einzel-Props/Szenen-Elemente** und schnelle Text-Generierung.
- `description*` str · `image_size*` {width,height} (16–400, max Fläche 400×400)
- `text_guidance_scale` 1–20 (def 8) · `outline` `shading` `detail` `view` `direction` (Enums, s.u., schwach lenkend)
- `isometric` bool · `no_background` bool (transparent — **nur bei Einzelobjekten zuverlässig**, s. Gelerntes)
- `init_image` Base64 · `init_image_strength` 1–999 (def 300) · `color_image` (Palette erzwingen) · `seed`
- **Response:** `image` (1 Bild).

### POST /v1/generate-image-bitforge — Text→Bild mit STYLE-Referenz
Wie pixflux, plus Stiltransfer + Inpainting + Skeleton-Guidance — das mächtigste Generierungs-Tool.
- `description*` · `image_size*` · `text_guidance_scale` 1–20 · `style_strength` 0–100 (def 0)
- `style_image` (Stil-Vorlage) · `outline/shading/detail/view/direction` · `isometric` · `oblique_projection`
- `no_background` · `coverage_percentage` · `init_image(+strength)` · `color_image`
- `inpainting_image` + `mask_image` (weiß = neu malen) · `skeleton_keypoints` (+`skeleton_guidance_scale` 0–5)
  ⚠ Skeleton nur bei 16×16/32×32/64×64 stabil · `seed`
- **Response:** `image`.

### POST /v1/animate-with-text — Animation aus Aktionsbeschreibung
- `image_size*` · `description*` (Figur) · `action*` (z. B. „walk", „swing sword")
- `reference_image*` Base64 (die zu animierende Figur) · `n_frames` (def 4; Modell erzeugt je Lauf 4)
- `start_frame_index` · `view` (side/low/high top-down) · `direction` (8 Richtungen)
- `text_guidance_scale` (8) · `image_guidance_scale` (1.4) · `init_images(+strength)` · `color_image`
- `inpainting_images[]` + `mask_images[]` (bestehende Frames als Leitplanke) · `seed`
- **Response:** `images[]` (Frames).

### POST /v1/animate-with-skeleton — Animation aus Skelett-Keypoints
Präzise Posenkontrolle. `image_size*` · `reference_image*` · `skeleton_keypoints[]` (je Frame Liste von
{x,y,label,z_index}; Labels s.u.) · `guidance_scale` 1–20 (4) · `view`/`direction`/`isometric`/`oblique_projection`
· `init_images(+strength)` · `inpainting_images[]`/`mask_images[]` · `color_image` · `seed`.
**Response:** `images[]`.

### POST /v1/rotate — Figur/Objekt drehen/kippen
`image_size*` · `from_image*` Base64 · `from_view`/`to_view` (def side) · `from_direction` (south)/`to_direction` (east)
· `view_change` (Grad kippen) · `direction_change` (Grad drehen) · `image_guidance_scale` 1–20 (3)
· `isometric`/`oblique_projection` · `init_image(+strength)` · `mask_image` (braucht init!) · `color_image` · `seed`.
**Response:** `image`.

### POST /v1/inpaint — Bildregion neu malen
`description*` · `image_size*` · `inpainting_image*` (Basis) · `mask_image*` (S/W, **weiß = neu**)
· `text_guidance_scale` 1–10 (3) · `outline/shading/detail/view/direction` · `isometric`/`oblique_projection`
· `no_background` · `init_image(+strength)` · `color_image` · `seed`. **Response:** `image`.

### POST /v1/estimate-skeleton — Skelett aus Bild schätzen
`image*` Base64 → **Response:** `keypoints[]` {x,y,label,z_index}. Für anschließendes animate-with-skeleton.

### GET /v1/balance → `{type:"usd", usd}`.

## 2. Geteilte Enums & Größen
- **Outline:** `single color black outline` · `single color outline` · `selective outline` · `lineless`
- **Shading:** `flat shading` · `basic shading` · `medium shading` · `detailed shading` · `highly detailed shading`
  ⚠ **immer mit dem Wort „shading"** (Doku schreibt es falsch ohne)
- **Detail:** `low detail` · `medium detail` · `highly detailed`
- **CameraView (view):** `side` · `low top-down` · `high top-down`
- **Direction:** `north · north-east · east · south-east · south · south-west · west · north-west`
- **SkeletonLabel:** NOSE, NECK, RIGHT/LEFT SHOULDER, RIGHT/LEFT ELBOW, RIGHT/LEFT ARM,
  RIGHT/LEFT HIP, RIGHT/LEFT KNEE, RIGHT/LEFT LEG, RIGHT/LEFT EYE, RIGHT/LEFT EAR
- **image_size:** 16–400 px je Seite, **max Fläche 400×400** (=160000). Skeleton stabil nur 16/32/64².

## 3. MCP-Tool-Ebene (`mcp__pixellab__*`) — asynchron: erstellen → `get_*` pollen
**Characters** (RPG-Figuren mit Richtungen/Animationen, serverseitig verwaltet):
- `create_character` {description, name?, body_type humanoid|quadruped, template(bear/cat/dog/horse/lion für quadruped),
  n_directions 4|8 (8), size px (48), proportions?, outline/shading/detail?, text_guidance_scale (8), view (low top-down)} → **character_id**
- `create_character_state` {character_id, edit_description, use_color_palette_from_reference (false), seed?} → neue Variante,
  **erhält Identität/Proportionen** über die Rotationen (Pose/Prop/Expression ändern)
- `animate_character` {character_id, action_description?|template_animation_id?, animation_name?, directions?,
  frame_count (8), mode?, confirm_cost (false)} → Anim-Job-IDs
- `get_character` {character_id, include_preview (true)} → branched: processing(progress+ETA)/failed(error)/completed(Rotation-URLs + Download-Link + Animationen)
- `list_characters` · `delete_character {id, confirm}` · `delete_animation {character_id, animation_type, direction?, confirm}`

**Objects** (Props mit transparentem BG; `get_object` kennt auch „review"-Status mit Kandidaten-Frames):
- `create_map_object` {description, width?, height?, view (high top-down), outline/shading/detail?, background_image?, inpainting?} (~15–30 s, auto-Löschung nach 8 h)
- `create_1_direction_object` {description, size?, view (top-down), style_images[], item_descriptions?} (~30–90 s)
- `create_8_direction_object` {description, size?, view (low top-down), reference_image_base64?, style_image_base64?} (~2–4 min)
- `animate_object` {object_id, mode (v3), animation_description?, directions?, frame_count?, replace_existing(false), confirm_cost(false), custom_start_frame_base64?, end_frame_base64?}
- `create_object_state {object_id, edit_description, seed?}` · `get_object {object_id, include_preview}` · `list_objects`
- `select_object_frames {object_id, indices[], common_tag?}` (review→completed) · `dismiss_review {object_id}` · `delete_object {id, confirm}`

**Tilesets:**
- `create_topdown_tileset` (Wang/Corner-Autotiling) {lower_description, upper_description, transition_size 0/0.25/0.5, transition_description?, tile_size (16²), view high|low top-down, outline/shading/detail?, *_base_tile_id? zum Verketten, …} → 16 Tiles · `get/list/delete_topdown_tileset`
- `create_sidescroller_tileset` (Plattformer, transparent) {lower_description (Material), transition_description (Deko oben), transition_size 0–0.5, tile_size, base_tile_id? für Konsistenz, …} → 16 Tiles · `get/list/delete_sidescroller_tileset`
- `create_isometric_tile` {description, size (32), tile_shape thin|thick|block, outline lineless|single color, shading/detail?} (~10–20 s) · `get/list/delete_isometric_tile`

**Sonstige:** `get_balance` · `chat_send_message/chat_list_conversations/chat_get_messages` (PixelLab Game-Building-Agent, blockt bis 10 min) ·
`sandbox_*` (isolierte Node/TS/git-Umgebungen) · `agent_help {question}` (Wissensbasis fragen!) · `agent_feedback`.

**Async-Muster:** create_* → Job-ID; mit `get_*` pollen bis `completed`. Dauer: Character 2–5 min,
Object 30–90 s, Isometric 10–20 s. Bei `review`-Status: gute Frames `select_object_frames`, Rest `dismiss_review`.

## 4. Rezepte (Werkzeug nach Aufgabe wählen)
- **Schnelles Einzel-Prop / Szenen-Element / kein Konto-Objekt nötig** → REST `pixflux` (`no_background:true`, `view:"side"`).
- **Stil einer Vorlage übernehmen** → REST `bitforge` mit `style_image` + `style_strength`.
- **Spielfigur mit Richtungen** → MCP `create_character` → `get_character` pollen → ggf. `create_character_state` (Posen/Props) → `animate_character`.
- **Bestehende Figur animieren (ohne Konto)** → REST `animate-with-text` (reference_image + action) oder pose-genau `animate-with-skeleton` (+ vorher `estimate-skeleton`).
- **Drehung/andere Ansicht** → REST `rotate` (from_image, from_/to_direction|view).
- **Region ändern (z. B. Fenster austauschen)** → REST `inpaint` (mask: weiß = neu).
- **Boden/Plattform-Kacheln** → MCP `create_sidescroller_tileset`; **Top-Down-Karten** → `create_topdown_tileset`; **iso** → `create_isometric_tile`.
- **Ganze Szene als Hintergrund** → Elemente EINZELN (transparent) generieren + selbst komponieren (PIL), NICHT als eine dichte Vollszene (s. Gelerntes). Beispiel-Pipeline: `tools/scenery/` im Repo.

## 5. Verifikation (Pflicht)
Generiertes Bild **immer mit Vision ansehen** (`Read` auf das PNG, ggf. 2–4× hochskaliert auf Schachbrett
für Transparenz). Bei Animationen die Frames als Streifen ansehen (Bewegung prüfen, nicht nur Frame 0).
Treue/Transparenz messen (numpy Alpha-Anteil). Erst dann abliefern.

## 6. Gelerntes (live verifiziert — wächst weiter)
- **Enum-Falle:** `shading` braucht das Wort „shading" (`"detailed shading"`). Bei **HTTP 422** den
  Fehler-Body lesen — er listet die erlaubten Werte.
- **`no_background:true`:** macht **Einzel-Objekte** transparent (47–66 % Alpha), eine **dichte Vollszene**
  kam 100 % opak zurück (volles Laubdach statt Himmel). → Szenen aus Einzelteilen komponieren.
- **MCP lädt nur beim Start:** nach `--continue`/Kompaktierung sind `mcp__pixellab__*` oft weg → REST nutzen
  (Key aus `.mcp.json`/env). Für MCP zurück: Claude Code neu starten.
- **base64-Prefix** `data:image/png;base64,` abschneiden.
- **Character-Animation 404** „rotation image not found for direction": die (Re-)Pose/Variante war beim
  `animate_*`-Aufruf noch nicht fertig → erst `get_*` bis completed pollen, dann animieren.
- **pixflux rundet die Größe leicht** (z. B. 400×250 angefragt → 400×248 geliefert). Vor dem Speichern
  auf das Zielmaß normalisieren (1-px-Streifen oben in Himmel-, unten in Bodenfarbe), sonst beim
  CSS-`cover` ein dünner Rand. Mehrere Seeds generieren + pro Drittel Kontrast (numpy std) messen →
  die für Text ruhigste Variante wählen (oberes/mittleres Drittel niedrige std).

Verknüpft: [[index]] · [[lessons/pixellab-rest-szene-elemente]] · [[lessons/aseprite-agent-ceiling-und-methodik]]
