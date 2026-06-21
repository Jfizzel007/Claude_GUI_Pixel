---
area: ui
tags: [design-tokens, css, gate-grenze, reviewer, grep]
---
# CSS-Token: die DEFINITION in tokens.css prüfen, nicht „kommt irgendwo vor"

**Befund (2026-06-21, Transducer-Knopf):** Ich stylte `.composer__friction-btn { color: var(--c-orange) }` und
„bestätigte" das Token per `grep -- '--c-[a-z]+'` über die CSS — das matchte aber **Verwendungen** (inkl. meiner
eigenen neuen Zeile + einer Fallback-Kette), **nicht Definitionen**. `--c-orange` ist in `tokens.css` gar nicht
definiert → `var(--c-orange)` ohne Fallback fällt auf die geerbte Farbe zurück, der Knopf wird nie gelb. Der
Reviewer fing es (FAIL), Fix: `var(--c-yellow)` (real in allen Themes).

## Zwei Lehren
1. **Token-Existenz an der QUELLE prüfen:** `grep -E -- '--c-orange\s*:' src/renderer/src/tokens.css` (Doppelpunkt =
   Definition), nicht `grep '--c-orange'` (matcht Verwendungen). Vorhandene Tokens: `--c-yellow/-cyan/-red/-pink/
   -green` (+ Graustufen/Geometrie). **`--c-orange` existiert NICHT** (auch in `Verbesserungen.md` notiert).
2. **`verify` und `test:ui` fangen undefinierte CSS-Tokens NICHT** — kein Stylelint, und die Eval prüft nur
   `data-verify`-Struktur, nicht berechnete Farben. Diese Klasse Fehler erwischt nur der **Reviewer** (oder ein
   visueller Check). „Gate grün" ≠ „Tokens korrekt". Verschärft [[lessons/design-tokens-theme-system]]: das
   „nur Design-Tokens"-Versprechen ist nur so gut wie die Prüfung der Token-Existenz.

*Quelle: Transducer-Knopf, Reviewer-FAIL→Fix (2026-06-21). Verknüpft:* [[lessons/design-tokens-theme-system]] ·
[[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]] · [[index]]
