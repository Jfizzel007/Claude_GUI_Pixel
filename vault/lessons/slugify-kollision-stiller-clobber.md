---
area: engine
tags: [gehirn, slug, datenverlust, clobber, idempotenz, alle-schreibpfade]
---
# slugify-48-Kollision = stiller Clobber → Anti-Clobber an ALLEN Lesson-Schreibpfaden

**Befund (2026-06-21, vom Cross-Check gefunden, am Code verifiziert):** Lesson-Dateien wurden mit
`fs.writeFileSync`/`writeVaultFile` **ohne `existsSync`-Guard** geschrieben, der Dateiname kommt aus
`slugify(title)` mit **harter 48-Zeichen-Kappung** ([brain.ts] `slice(0,48)`). Zwei VERSCHIEDENE Titel mit
gleichem 48-Zeichen-Präfix → **gleicher Slug** → Body A wird still + **irreversibel** überschrieben, während
`appendGlobalIndexLine` **idempotent** den alten Hook behält → **der Index lügt über seine eigene Datei**.
Beleg auf der Platte: zwei mitten im Wort gekappte Slugs (`…parse-feh`, `…code-bele`).

## Warum es durch alle Netze rutschte
- **Gate:** der Kollisionsfall (gleicher Slug, ANDERER Titel/Body) war in keinem Test konstruiert; die IO selbst
  ungetestet. Der bestehende „idempotent"-Test prüfte nur *gleichen Titel* (gewolltes Update).
- **Reviewer:** kein Code-Diff — reine Datei-Mutation durch eingefrorene Funktionen über die Zeit.
- **Faktencheck (measure):** `file_stats`/`list_dir` bleiben nach dem Clobber alle WAHR (Datei existiert, Bullet
  steht) — die eine Achse (Hook ↔ Body-Übereinstimmung) misst er nicht. Existenz/Bytes ≠ Korrektheit.

## Fix + Regel
**`resolveNonClobberRel(baseRel, title, exists, readTitle)`** (pure, brain.ts): existiert `<slug>.md` mit einem
**anderen Titel** (H1) → weiche auf `<slug>-2.md`, `-3.md` … aus; **gleicher Titel → derselbe Pfad** (gewollte
Idempotenz/Update bleibt). Unterscheide nach **Titel, nicht Inhalt** — sonst bricht das absichtliche Update.
**Wichtigste Regel (Reviewer-FAIL→Fix):** ein geteiltes Bug-Muster an **ALLEN** Stellen schließen, die es teilen.
Der Slug-Clobber existierte in **drei** Schreibpfaden — `writeGlobalLesson` (global), `promote:apply` und
`lessonsSave` (beide Projekt-Vault). Den ersten Fund nicht für „die" Stelle halten: per grep alle Aufrufer von
`globalLessonRelPath`/`writeVaultFile` durchgehen. **Frühsymptom** (Null-LLM, aus Artefakten): erster Slug, dessen
Index-Hook ≠ H1 seiner `.md`.

*Zweite belegte Selbst-Diagnose des Cross-Checks (nach [[lessons/cross-check-fand-eigenen-moat-bug]]); Fix verify
602, Reviewer FAIL→PASS (3. Pfad nachgezogen). Verknüpft:* [[lessons/schreibende-kappung-size-neutral]] ·
[[lessons/merke-global-mcp-schreibtool]] · [[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]] · [[index]]
