---
type: lesson
area: engine
status: bestätigt
date: 2026-06-18
---

# 7.27c/1 — Nachtläufe lesbar machen + der „unbedingte Render"-Crash

**Kontext:** Headless-Self-Steering schreibt pro Lauf eine Audit-Summary nach `.selfsteer-runs/<stamp>-<id>.json`
(7.25b). 7.27c/1 macht diese Nachtläufe im Self-Steering-Tab menschenlesbar — **deterministisch, kostenlos,
kein LLM** (die Sonnet-Erzählung ist 7.27c/2).

## Baumuster (bewährt, wiederholt)
- **Reines Shared-Modul** [[selfsteer-batch-treiber-dauertest]]-nah: `src/shared/selfsteer-runs.ts` hält den
  `RunSummary`-Typ + reine Formatter (`normalizeRunSummary`/`formatRunFacts`/`summarizeRuns`/`runOutcomeMeta`) —
  electron-frei, unit-testbar, von main UND renderer nutzbar (wie `transcript.ts` für Chat-Recaps, 7.27a).
- **Electron-freier Reader** `src/main/selfsteer-runs-fs.ts` (Muster wie `brain-fs.ts`): `readSelfsteerRuns(appRoot)`
  liest `*.json` (nicht `*.events.jsonl`), parst via `normalizeRunSummary`, sortiert neueste zuerst, best-effort.
- **IPC** `selfsteer:runs` (read-only) → Sektion „Nachtläufe" in `SelfSteerView` (Batch-Summary + per-Lauf-Fakten,
  aufklappbar perStep/diffStat, Leerzustand, nur Design-Tokens). Schema-Quelle der Wahrheit = das `summary`-Objekt
  in `selfsteer-cli.ts` — Felder/Defaults dagegen prüfen.
- **Zyklischer Typ-Import** `agent.ts ↔ selfsteer-runs.ts` ist ok, solange beide Seiten `import type` nutzen
  (wird beim Kompilieren gelöscht, kein Laufzeit-`require`; mit `build:cli` verifiziert).

## Der Bug (Reviewer-Fund, FAIL→Fix)
`normalizeRunSummary` validierte alle Top-Level-Felder streng, castete aber `perStep` **ungeprüft**
(`o.perStep as SelfSteerStepRecord[]`). Ein Nicht-Objekt-Element (z. B. `null` in einer nutzer-editierten Datei)
ließ `failedStepCount`/`formatRunFacts` mit `Cannot read properties of null` crashen.

**Warum schlimmer als gedacht:** die UI ruft `formatRunFacts(r)` für **JEDEN** Lauf **unbedingt** auf (nicht nur
im aufgeklappten Detail). → **eine einzige** kaputte Audit-Datei reißt die **ganze** Nachtläufe-Sektion in eine
Render-Exception. Genau das, was die deklarierte Funktion verhindern soll („damit kaputte Dateien den Tab nie
crashen") und was [[audit-trail-perstep-aufklappbar]] schon als „Altdaten crashfrei" festhielt.

**Lehre:** Defensive Normalisierung muss **so tief reichen, wie der Konsument liest** — Top-Level-Validierung
genügt nicht, wenn verschachtelte Arrays elementweise dereferenziert werden. Und: ein Wert, der **unbedingt pro
Element gerendert** wird, hat ein viel größeres Crash-Blast-Radius als einer hinter einem Aufklapp-Guard — solche
Pfade zuerst absichern. Fix: `o.perStep.filter((p) => p !== null && typeof p === 'object')` + Regressionstest mit
kaputtem `perStep`-Eintrag (`[null,'x',42,{…}]` → Länge 1, kein Throw).

**Gate:** verify grün (422, +21), test:ui grün (10); SelfSteerView rendert live gegen die 8 echten Audits des
heutigen Dauerlaufs. Commit `96198cb`.
