---
area: engine
tags: [gehirn, retrieval, index-first, dashboard, system-prompt, memory-store]
---

# Lesson: „Index zuerst" als Mechanismus — Projekt-Index in den Dashboard-Kontext (7.7)

- **Datum:** 2026-06-15
- **Kontext/Auslöser:** PLAN 7.7. Bisher hängte `readAppBrainCore()` nur `app-brain/core.md` an jede
  Dashboard-Anfrage — der **Projekt-Index** (`vault/index.md`) ging NIE real an den Agenten. „Index
  zuerst" (CLAUDE.md, Memory-Store-Muster) war damit Prompt-Hoffnung statt erzwungener Code
  (Kernmuster „versprochen ≠ erzwungen", Gehirn-Lücke #3).
- **Gilt für (Rolle/Bereich):** engine — Gehirn/Retrieval, alles was am System-Prompt-Append hängt.

## Lösung
- **Pure Funktion** `composeBrainContext(core, vaultIndex, vaultRoot)` ([brain.ts](src/main/brain.ts),
  5 Tests): fügt den Index als „Index zuerst"-Block an den Selbst-Kern; leere Teile sauber (kein leerer
  Block/Trenner); **Bloat-Kappung** bei `INDEX_MAX_CHARS=12000`; hängt die **Vault-Wurzel** an, damit der
  Agent eine Seite gezielt per Read öffnen kann (der Index nutzt nur `[[slug]]` ohne Pfad).
- **Dünne IO** in ipc.ts: `readVaultIndex()` (Kandidatenpfade wie core.md) + `readBrainContext()` =
  `composeBrainContext(readAppBrainCore(), …)`. Verdrahtet **chirurgisch nur an der Dashboard-Anfrage**
  (die Stelle mit `mcpServers: pixellabMcp`) — die 12 anderen `readAppBrainCore`-Aufrufe
  (Self-Steering/Training) bleiben unberührt (kein Index-Rauschen im Judge).
- **Design-Entscheidung:** angehängt wird der **eigene** Projekt-Index der GUI (`<repo>/vault/`), nicht der
  im Gehirn-Tab gewählte `currentVault` — konsistent mit `core.md` (auch immer der Selbst-Kern).

## Verifikation (Gate — live bestanden)
- `npm run verify` grün (254 Tests, +5 für brain.ts).
- **Live (Screenshot-Automation, `PrintWindow` Flag 2):** Dashboard-Frage „Welche Lessons … Tool-Gating und
  Permissions? Nenne die Slugs" → der Agent nannte **genau die vier** einschlägigen Slugs
  (`tool-events-dontask-nonblocking`, `permission-flow-canusetool`, `tool-gating-via-tools-not-canusetool`,
  `leitplanke-als-code-nicht-prompt`) mit Beschreibungen **wortgleich** zum Index — **ohne** dass der
  Gehirn-Tab geöffnet wurde. „Index zuerst" greift real.

## Künftig vermeiden / Regel
- **Bekannte Grenze:** im *paketierten* Build kann die Pfad-Findung (wie schon bei `core.md`) fehlschlagen
  → fällt graceful auf core-only zurück. Im Dev unkritisch; gleiche Limitierung wie bei core.md.
- **Nächster Schritt (optional):** `search_brain` als in-process-MCP-Tool (Pull statt Push) für große
  Vaults; und ob Self-Steering/Training den Index ebenfalls bekommen sollen — bewusst entscheiden.

Verknüpft: [[index]] · [[lessons/gui-gate-screenshot-automation-windows]] · [[lessons/leitplanke-als-code-nicht-prompt]] · [[decisions/gehirn-architektur]]
