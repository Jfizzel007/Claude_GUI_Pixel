---
type: lesson
area: infra
status: bestätigt
date: 2026-06-19
---

# Tests dürfen nicht von ambienten Env-Variablen abhängen (+ Self-Steering fand's autonom)

**Befund:** `src/main/training.test.ts → readPixelLabKey` las `process.env.PIXELLAB_API_KEY`. Auf einer
Maschine, wo der Key in der Umgebung gesetzt ist (hier: für den PixelLab-**MCP-Server**), schlug der Test
fehl → `npm run verify` war **rot**, obwohl der Code stimmt. Klassisches „grün auf meiner Maschine, rot
woanders". `verify` war im interaktiven Shell grün (kein Key gesetzt), aber im **Self-Steering-Worktree**
(ambiente Env mit Key) rot.

**Fix (korrekt):** den Test gegen die ambiente Env isolieren — `beforeEach` Wert **sichern + löschen**,
`afterEach` **wiederherstellen** (nicht nur löschen, sonst clobbert der Test die echte Umgebung):
```ts
let savedKey: string | undefined
beforeEach(() => { savedKey = process.env.PIXELLAB_API_KEY; delete process.env.PIXELLAB_API_KEY })
afterEach(() => { if (savedKey !== undefined) process.env.PIXELLAB_API_KEY = savedKey; else delete process.env.PIXELLAB_API_KEY })
```

**Lehre allgemein:** Unit-Tests, die `process.env`/globale Ambient-State lesen, müssen diesen im Setup
deterministisch setzen/leeren und im Teardown wiederherstellen — sonst hängt das Ergebnis von der Maschine ab.

## Self-Steering-Autonomie-Beleg (langer Lauf, 2026-06-19)
Im 11-Ziele-Batch fand der **Self-Steering-Agent diesen env-abhängigen Test in JEDEM Lauf eigenständig**
und fügte den Isolations-Fix hinzu, um sein Gate (`verify`) grün zu bekommen — also nicht „um das Ziel
herumgemogelt", sondern eine **reale Blockade korrekt behoben**. Bestes Ergebnis war die Save/Restore-
Variante (statt nur `delete`). Beim Mergen aller 6 Branches deshalb **diese eine Version** kanonisch
behalten und die übrigen `training.test.ts`-Konflikte zu ihren Gunsten aufgelöst. Ergebnis nach Merge:
verify grün (**448 Tests**), test:ui grün (21). Zeigt: das Netz (Gate) zwingt den Agenten, echte
Umgebungsprobleme zu lösen, statt sie zu überspringen.

Verknüpft: [[lessons/selfsteer-batch-treiber-dauertest]] · [[lessons/windows-ci-8punkt3-tmpdir-vs-git]] · [[lessons/eval-suite-haerten-autonomie-netz]]
