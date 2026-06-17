---
area: engine
tags: [lesson, persistence, testing]
---

# Lesson: Neues persistiertes Feld? Den Whitelist-Parser MIT anpassen — und einen Round-Trip-Test schreiben

**Kontext (7.30a):** Der Chat-Token-/Kosten-Verbrauch (`ChatSession.usage`) wurde im Renderer gesetzt und an
`sessions.save` geschickt — kam nach Reload aber **immer als 0** zurück.

## Ursache (vom adversarialen Reviewer gefunden, VERDICT FAIL)
`parseSession` (sessions.ts) baut die Session **defensiv per Feld-Whitelist** (`id`, `title`, `items`,
`sdkSessionId`, `cwd`, …). Ein neu hinzugefügtes Feld (`usage`) war NICHT in der Whitelist → wurde **bei BEIDEN
Pfaden** weggeworfen: beim Speichern (`saveSession` ruft `parseSession` vor dem `JSON.stringify`) UND beim Laden.
Der Renderer schickte das Feld korrekt — es verschwand im Parser. typecheck + die bestehenden Tests waren grün
(kein Test prüfte den Round-Trip des neuen Feldes).

## Fix
`usage` in `parseSession` defensiv durchreichen (Objekt-Check, je Feld `Number.isFinite`→0) + ein **echter
Save→Load-Round-Trip-Test** auf Temp-Dir, der das Feld zurückerwartet.

## Übertragbar (die Regel)
- **Whitelist-Parser sind ein Single-Choke-Point: ein neues persistiertes Feld MUSS dort ergänzt werden**, sonst
  geht es lautlos verloren. Bei jeder Erweiterung eines `ChatSession`/Config/Stub-Typs prüfen: kommt das Feld durch
  `parseSession`/`parseX`?
- **Round-Trip-Test ist Pflicht, nicht Kür:** ein Test, der nur die reine Erzeuger-Funktion prüft (hier: `mapSdkMessage`/
  `addUsage`), fängt den Persistenz-Verlust NICHT. Erst `save → load → Feld identisch?` deckt die ganze Kette ab.
- Muster generell: **„versprochen ≠ erzwungen"** — der Reviewer (Doer≠Judge) fand es, weil er die *Probe*
  („speichern→öffnen→noch da?") gegen den echten Code lief, nicht gegen die Absicht. (2× diese Session:
  auch der schwache Pfad-Guard in 7.30c kam so ans Licht.)

Verknüpft: [[index]] · [[slot-aufteilen-konsumenten-pruefen]] · [[leitplanke-als-code-nicht-prompt]] · [[vault-viewer-electron-sicherheit]]
