---
area: engine
tags: [gehirn, promote, datenverlust, bounded-map, reviewer, doer-judge]
---
# Schreibende Kappung muss size-neutral sein (rollendes Fenster) — nicht aufs Cap köpfen

**Befund (2026-06-21, Promotions-Loop UI):** Der Promote-Handler kappte den Index beim Schreiben mit
`promoteIndexLine(idx, …, INDEX_MAX_CHARS)`. Der **echte** App-Vault-`index.md` ist aber **chronisch über dem
Cap** (15.573 > 12.000, „/dream hinkt hinterher" — [[lessons/cross-check-fand-eigenen-moat-bug]]). Folge: die
**erste** Promotion hätte den ganzen Index aufs Cap geschnitten → **~25 kuratierte Karten-Zeilen permanent weg**
(nur gezählt, nicht archiviert). Der Reviewer fing es (FAIL).

## Die Unterscheidung, die ich übersah
- **Lesen/Retrieval** (`capIndexToBudget`) darf hart aufs Cap kappen — es schneidet eine **nicht-destruktive
  Prompt-Kopie**. Verlust = nur in diesem einen Kontext.
- **Schreiben/Promotion** (`promoteIndexLine` → `writeVaultFile`) **löscht permanent auf Platte**. Hier ist
  „kappe auf Cap" eine **Klippe**: ein über-voller Index wird beim ersten Schreibzugriff geköpft.

## Regel
**Eine schreibende Operation darf nur ihren EIGENEN Überlauf verdrängen, nicht fremden Alt-Bestand.**
`promoteBudget(len, cap) = max(cap, len)` → ein Promote ist **size-neutral**: liegt der Index über dem Cap,
rollt nur ~1 ältester Eintrag nach (rollendes Fenster), statt bis aufs Cap zu schneiden. Das Cap greift erst,
wenn der Index wieder darunter liegt. Aufräumen auf das Cap ist **`/dream`s Job**, nicht der eines einzelnen
Schreibzugriffs. Zusätzlich: **verdrängte Einträge nie still verlieren** → archivieren
(`index-evicted.md`, kein Promote-Kandidat) — die Lesson-Seiten bleiben ohnehin, nur die Karten-Zeile wandert.
Prinzip [[lessons/vault-doku-nicht-niedrigrisiko-automerge]]: Vault = kompoundierendes Gedächtnis, Datenverlust
vermeiden. **Falle, die der Test verschleierte:** mit frisch konstruiertem (kleinem) Index getestet → der reale
„schon über Budget"-Vorzustand fiel durch; Regressions-Test braucht den echten Vorzustand.

*Quelle: Promotions-Loop UI, Reviewer FAIL→PASS, verify 599 (2026-06-21). Verknüpft:*
[[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]] · [[lessons/cross-check-fand-eigenen-moat-bug]] · [[index]]
