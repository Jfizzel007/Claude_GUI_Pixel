---
area: engine
---

# Lesson: Ad-hoc-Singleton-Zustand durch expliziten Zustandsautomaten ersetzen (überlappende IPC-Calls)

**Kontext (7.15, Big-Bet b, Audit #7):** Der Self-Steering-Lebenszyklus wurde implizit über zwei mutable
Module-Variablen gesteuert: `current` (globaler Busy-Slot für JEDE Query inkl. Chat/Training) und `selfSteer`
(Lauf-Daten: Worktree-Dir/Branch). „Ein Lauf existiert und wartet auf Entscheidung" = `selfSteer != null`.

## Der echte Bug, den der Automat schließt
Die Start-Handler (`selfsteerStart`/`-Loop`/`-Agentic`) prüften nur `if (current) return busy`. Wenn ein Lauf
**auf eine Entscheidung wartete** (`selfSteer != null`, aber `current == null`, weil nichts mehr läuft), ließ
ein zweiter Start den `current`-Check passieren und **überschrieb `selfSteer`** → der alte Worktree (Dir/Branch)
ging verloren = verwaister Worktree/Branch auf Platte, nie aufgeräumt. Ebenso prüfte `apply`/`discard` nur
`selfSteer`, nicht ob gerade ein Schritt lief → Apply konnte mitten in einen laufenden Loop grätschen.

## Lösung: reiner Reducer + dünner Zustandshalter
- **Rein/testbar** ([selfsteer.ts](../../src/main/selfsteer.ts)): `steerTransition(phase, event) → phase | null`.
  `null` = ungültiger Übergang im aktuellen Zustand (Aufrufer lehnt die Operation ab). Phasen
  `idle | running | awaiting | applying`; Events `begin | subBegin | settle{hasPending} | beginApply |
  finishApply{ok} | reset`.
- **Dünner Halter** ([ipc.ts](../../src/main/ipc.ts)): `let steerPhase` + `steerDispatch(ev): boolean`
  (false = ungültig). `selfSteer` bleibt als **Lauf-Daten**; `steerPhase` ist der **Lebenszyklus**.
  Invariante: `selfSteer != null ⟺ steerPhase != 'idle'`.

## Designentscheidungen
- **gated/reviewed NICHT als eigene lineare Zustände** (obwohl der PLAN sie nannte): Gate/Review sind im
  Zustand `awaiting` **frei wiederholbar** (keine erzwungene Reihenfolge gate→review→apply). Modelliert als
  Sub-Schritt `awaiting →(subBegin) running →(settle) awaiting`. Das `running` während Gate/Review sperrt
  automatisch parallelen Apply (`beginApply` nur aus awaiting) — ohne dass Gate `current` belegen muss
  (so bleibt Chat während eines Gates möglich, keine UX-Regression).
- **`begin` nur aus `idle`** → überlappender Start abgelehnt. **`beginApply` nur aus `awaiting`** → Apply
  während Lauf abgelehnt. **`reset` immer erlaubt** (Discard/Abbruch/Cleanup).

## Fallen, die geprüft werden mussten
- **Reihenfolge `current`-Check VOR `begin`:** wäre `begin` zuerst und `current` (Chat läuft) danach `busy`,
  bliebe die Phase fälschlich auf `running` hängen (Deadlock). Also erst `if (current) return busy`, dann `begin`.
- **`begin → selfSteer = {…}` muss synchron sein** (kein `await` dazwischen) — sonst Reentrancy-Lücke. Geprüft:
  `prepareWorktree`/`loadAgentDefinition`/`revParseHead` sind alle `spawnSync` → kein Yield-Punkt.
- **Review-Handler:** `current` VOR `current = session` prüfen, sonst clobbert Review eine laufende Chat-Session.
- **Apply: Leitplanken-Checks (Secrets/Schutzpfade/verdict) VOR `beginApply`** ausführen — ein `blocked`-Return
  darf die Phase nicht auf `applying` hängen lassen. Merge-Fail → `finishApply(false)` → zurück zu `awaiting`,
  `selfSteer` bleibt (wie vorher).
- **Deadlock-Audit:** zwischen `begin/subBegin/beginApply` und dem zugehörigen `settle/finishApply` darf nichts
  werfen. `runQuery` fängt intern ALLE Fehler (wirft nie, auch nicht bei Abort); die git-Wrapper geben
  `{ok,out,err}` statt zu werfen; `runGate` resolved immer. Einzige werfende Stelle `prepareWorktree` liegt vor
  dem `try` und ist mit `reset` abgesichert. → kein realer Deadlock. (Gate/Review haben zusätzlich `try/finally`
  um die Phase; Apply/Start nicht — bewusst, da throw-frei; bei künftigen werfenden Aufrufen nachrüsten.)

## Vorgehen
Reducer + Tabellen-Tests (gültig/ungültig je Event×Phase + voller Lebenszyklus-Walk) ZUERST, dann Handler
verdrahten, dann unabhängiger Reviewer mit expliziter Invarianten-/Deadlock-Checkliste. Bei Sicherheits-/
Zustandscode auf Schutzdateien (`ipc.ts`) ist der adversariale Review Pflicht.

Verknüpft: [[index]] · [[lessons/selfsteer-loop-logik-extrahiert]] · [[lessons/leitplanke-als-code-nicht-prompt]] ·
[[decisions/self-steering-gui-endstate]]
