---
area: ui
---

# Lesson: Lesson-Vorschläge aus dem Chat — LLM-Extraktion robust parsen, per Klick ins richtige Gehirn

**Kontext (7.22c):** „Merken" soll ein Klick statt Disziplin sein. Ein Button im Chat extrahiert per LLM die
wenigen wiederverwendbaren Erkenntnisse aus dem Verlauf → editierbare Kandidaten → übernehmen ins Projekt-
oder globale Gehirn. Schließt Block A (Universelles Gehirn) ab.

## Bausteine
- **Verlauf → Text:** pure `transcriptToText(items)` (renderer) — Nachrichten als „User:/Claude:", Tools
  kompakt, leere raus. Testbar.
- **Extraktion:** IPC `lessonsSuggest(transcript)` → `runQuery` (READ_ONLY, busy-gated über den `current`-Slot
  wie alle LLM-Handler) mit striktem Prompt „NUR ein JSON-Array {title,body,area,scope} oder `[]`".
- **Robustes Parsen:** pure `parseLessonCandidates(text)` — zieht `[ … ]` aus evtl. Prosa/Code-Fence
  (`indexOf('[')`/`lastIndexOf(']')`), `JSON.parse` im try/catch (→ `[]` statt Crash, auch bei `]` in Prosa),
  validiert jedes Item (title+body Pflicht, area/scope-Default), kappt auf 2. **LLM-Output IMMER tolerant parsen.**
- **Speichern:** IPC `lessonsSave(candidate)` — `scope:'global'` → `writeGlobalLesson` (7.22, app-brain/lessons);
  `scope:'project'` → `writeVaultFile(cwd/vault, 'lessons/'+globalLessonRelPath(title), buildLessonDoc(...))`.
- **DRY:** `buildGlobalLesson` ruft jetzt `buildLessonDoc({...,tags:['global','merke_global']})` — beim Refactor
  die Ausgabe **byte-identisch** halten (bestehende Tests + `merke_global` dürfen nicht brechen).

## Sicherheits-/Korrektheits-Punkte
- **Pfad-Sicherheit doppelt:** Dateiname über `globalLessonRelPath` (slugify → kein `/`,`\`,`..`; reservierter
  `index`→`index-lesson`) UND beim Projekt-Scope zusätzlich `writeVaultFile`/`resolveVaultPath` (Wurzel-
  Containment + `.md`). Reserved-Name-Schutz gilt in beiden Scopes.
- **Nach `await` per Referenz aus Listen entfernen, nicht per Index** — der Index kann sich während des
  await verschoben haben (User verwirft parallel eine andere Karte) → sonst trifft `filter((_,j)=>j!==i)` die
  falsche Karte. `prev.filter(x => x !== c)` ist robust.
- **Probe „triviale Session":** Button-getriggert (nichts aufgedrängt) + Extraktor gibt `[]` + Min-Längen-Guard
  (`transcript < 40` → []) → keine erfundenen Kandidaten.

## Live-Grenze
Die Extraktions-Qualität (liefert der LLM gute Kandidaten?) ist verhaltensbasiert und im echten Chat (Login)
zu prüfen; Parsing/Schreiben/Wiring sind voll unit-getestet + adversarial reviewt.

Verknüpft: [[index]] · [[lessons/merke-global-mcp-schreibtool]] (7.22 Schreib-Seite) · [[lessons/globales-gehirn-schichten]] (7.20) ·
[[app-brain/lessons/index-first-retrieval]]
