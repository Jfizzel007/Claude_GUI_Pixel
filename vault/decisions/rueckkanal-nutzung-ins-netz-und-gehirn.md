---
area: engine
tags: [feedback-loop, eval-netz, gehirn, transducer, anti-goodhart, doer-judge]
---
# Rückkanal: reale Nutzung → Sicherheitsnetz & Gehirn (mensch-kuratiert)

**Entscheidung (2026-06-21, aus fakten-geprüftem Cross-Check „größter Hebel?"):** Der größte Hebel ist nicht ein
neues Feature, sondern den **Rückkanal von realer Nutzung** in die zwei kompoundierenden Schichten zu schließen —
mit drei sauber getrennten Rollen:
- **Nutzung = Sensor** (echte Arbeit deckt echte Brüche auf; vermutete Fehler sind das falsche Ziel),
- **Mensch = Judge** (kuratiert; **exogene** Wahrheitsquelle — bricht den Goodhart-/Selbstbenotungs-Loop),
- **Netz/Gehirn = Governor/Speicher** (das Netz gated nur den letzten Autonomie-Schritt).

**Warum (der Goodhart-Kern):** Self-Steering ist der Optimierer. Würde man das Eval-Netz aus Material *gleicher
Herkunft* verbreitern, lernte Self-Steering mit der Zeit, Evals zu erfüllen, die dieselbe Hand schrieb →
schleichende [[lessons/leitplanke-als-code-nicht-prompt]]/Doer≠Judge-Verletzung (exakt das Trainings-Inflations-
Muster, 74 vs. 56). Was den Loop bricht, ist eine **exogene** Quelle: ein Mensch, der das Ding real benutzt.

**Belegte Verhaltensannahme (kein Raten):** „Wegklicken ist der Default" — [[lessons/auto-lesson-vorschlag-ui]]
(7.22c) wurde *gebaut*, weil manuelles Festhalten fürs Gehirn auf Disziplin angewiesen war und nicht trug
(„Merken soll ein Klick statt Disziplin sein"). Also braucht auch der Netz-Rückkanal einen **Knopf**, keine
Disziplin.

## Reihenfolge (final getragen)
1. **Transducer-Knopf** (Netz-Seite, umgesetzt 2026-06-21): „⚠ Reibung festhalten" im Composer → roher
   Invarianten-Kandidat nach `vault/friction/` (`friction.ts` pure Builder, IPC `friction:capture` fs-only).
   **DUMM BY DESIGN** (Anti-Goodhart): nur Serialisierung, **kein LLM/runQuery** — per Test erzwungen
   ([[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]]-Geist: Struktur statt guter Wille).
   Mensch kuratiert den Kandidaten später zu einer `ui-verify`-Invariante (Bruch-Probe → Exit 1).
2. **Nächste echte Aufgabe zwingend hier** statt VSCode+CC (Realbedarf als Sensor, keine synthetische Sitzung).
3. **Mensch gießt** die festgehaltenen Brüche **kuratiert** ins Netz (nie Self-Steering selbst).
4. **Promotions-Loop** (Gehirn-Seite, Step 2): destillierter Kandidat → Mensch-Gate → `index.md`+`lessons/` mit
   **Einfügen-und-Verdrängen** gegen eine beschränkte Karte + Abnahmetest **„promoted ⇒ retrieved"**.
   - **KERN umgesetzt (2026-06-21):** `promote.ts` (pure) — `promoteIndexLine` (Bullet oben in die Sektion,
     verdrängt die ÄLTESTEN am Sektions-Ende bis ≤ maxChars, schützt Fremd-Sektionen + den frischen Eintrag) +
     `isRetrievable` (Slug-Wikilink in der abgerufenen Karte). Test inkl. **End-to-End promote→capIndexToBudget→
     retrieved**. **Invariante:** Cap-Budget ≥ Promote-Budget (sonst kann ein Query-Schnitt den Score-0-Neuling
     verdrängen) — im Projekt beide = `INDEX_MAX_CHARS`. Reviewer PASS, verify 596.
   - **UI umgesetzt (2026-06-21):** Kandidaten-Review im Gehirn-Tab — „📥 Kandidaten"-Knopf → Panel listet
     App-Vault-Stubs (`daily/` Auto-Writeback + `friction/`; Handover-Notizen `<datum>.md` ausgefiltert) →
     editieren (Titel/Area/Body) → **Promoten** schreibt `lessons/<slug>.md` + Index-Zeile (`promoteIndexLine`) +
     löscht den Stub. IPC `promote:candidates`/`promote:apply` (pfad-validiert, Stub-Löschen `root+sep`-geprüft).
     **Reviewer-FAIL→PASS:** der echte Index ist >Cap → blindes `INDEX_MAX_CHARS` hätte beim 1. Promote ~25
     kuratierte Zeilen geköpft. Fix: **size-neutrale** Verdrängung (`promoteBudget = max(cap, len)` → nur ~1
     ältester rollt nach) + verdrängte Zeilen ins Archiv `index-evicted.md` (nie still verlieren). →
     [[lessons/schreibende-kappung-size-neutral]]. **Verwerfen** (2026-06-21): pro Kandidat ein „Verwerfen"-Knopf
     mit Inline-Bestätigung → `promote:discard` löscht den Stub pfad-sicher (geteilter `isValidCandidatePath`),
     ohne zu promoten — räumt nicht-lesson-würdige Alt-Stubs weg.
5. **Rollback-Fundament danach** — bei „strukturell kein Auto-Merge" Bequemlichkeit, kein Decken-Heber.

## Faktencheck-Korrektur (aus dem Lauf)
Agent A bezifferte das Netz „22 Invarianten / 429 Tests" — der **Faktencheck** maß: real ~33 Invarianten /
~580 Tests (Gate dieser Sitzung: test:ui 34, verify 591). Richtung unberührt, Zahlen waren stale → Beleg, dass
der eingebaute Faktencheck genau seinen Zweck erfüllt.

*Gate Transducer: verify 591 / test:ui 34, Reviewer FAIL→PASS. Verknüpft:* [[decisions/cockpit-daily-driver]] ·
[[decisions/self-steering-gui-endstate]] · [[lessons/eval-suite-haerten-autonomie-netz]] · [[index]]
