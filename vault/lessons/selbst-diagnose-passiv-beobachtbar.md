---
area: engine
tags: [gehirn, beobachtbarkeit, frühwarnung, self-steering, measure, doer-judge]
---
# Selbst-Diagnose passiv machen: Cross-Check-Befunde als read-only Dauer-Metrik

**Kontext:** Beide echten Bugs (Index-Kappung [[lessons/cross-check-fand-eigenen-moat-bug]], Clobber
[[lessons/slugify-kollision-stiller-clobber]]) fand das System nur, **weil ein Mensch einen Cross-Check
startete.** Ein selbst-verbesserndes System, dessen Selbst-Diagnose vom aktiven Nachfragen abhängt, ist blind,
solange niemand fragt — genau in den 6 Monaten, in denen die schleichende Degradation passiert.

## Regel
**Die Invarianten, die ein Cross-Check/Reviewer findet, müssen als passive, read-only Dauer-Metrik beobachtbar
werden** — sonst bleiben sie „dokumentiert, aber unbeobachtet". Umgesetzt als **Gehirn-Gesundheit** (`brain:health`
+ pure `computeBrainHealth`, dumm-by-design — kein LLM, passt zu measure/friction):
- **Trunkierungsdruck** `len − INDEX_MAX_CHARS` (> 0 = `/dream` fällig; der Anteil der Karte, der pro Anfrage
  weggeschnitten wird).
- **Lügende Verweise** `[[…slug]]` ohne `slug.md` (Karte zeigt auf nicht existente Seite).
- **Verwaiste Seiten** `slug.md` ohne Index-Eintrag (Dunkelmaterie — wird nie retrievt). `_`-Präfix-Helfer
  (Templates) ausnehmen (Signal-Rauschen).
Für Projekt-Index (`[[lessons/<slug>]]`, Prefix) UND globales Gehirn (bare slugs). Sichtbar im Gehirn-Tab (🩺).

**Prinzip (verallgemeinerbar):** Ein adversariales Werkzeug (Cross-Check, Reviewer) findet einen Fehler EINMAL;
die billige read-only Kennzahl fängt SEINE WIEDERKEHR dauerhaft — und ist das Netz, das vor mehr Autonomie kommt
(„Autonomie nie höher als das Netz", [[decisions/self-steering-gui-endstate]]). Beobachten ist billiger als
diagnostizieren; der Faktencheck/measure misst dann die *richtige* Achse, statt nur Existenz/Bytes.

*Quelle: Gehirn-Gesundheit (verify 604, Reviewer PASS, 2026-06-21). Verknüpft:*
[[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]] · [[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]] · [[index]]
