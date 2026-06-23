---
area: engine
tags: [performance, main-thread, spawnsync, execfile, abortsignal, stop, supersede, jank]
---

# Runtime-Jank: Chat-Werkzeuge raus aus dem synchronen spawnSync

**Befund (aus einer Cross-Check-Debatte, am Code belegt):** `codemap.find_symbol` und das git-Änderungen-
Panel riefen **synchrones `spawnSync`** im **Electron-Main-Thread** auf ([[../../src/main/codemap-tools]],
[[../../src/main/gitwork]]). Der Main-Thread ist ein Single-Thread-Event-Loop → solange `spawnSync` blockiert,
verarbeitet er **keine IPC**: Fenster, Maskottchen, Terminal **und der STOP-Klick** frieren ein. Auf einem
kleinen Repo unsichtbar; beißt genau dann, wenn das Feature wie vorgesehen auf einem **großen** Repo läuft.

## Der Fix — drei Teile, nicht „nur async"
1. **`execFile` statt `spawnSync`** (via `promisify`) → der Main-Thread bleibt frei. **`maxBuffer` MUSS bleiben**
   (32 MB codemap / 64 MB gitwork): naives `spawn` kennt kein `maxBuffer` → würde die Kappe **still droppen**
   und auf genau dem Großrepo-Fall, der den Fix motiviert, ein OOM riskieren. `execFile` behält Kappe **und**
   Signal in einem Aufruf.
2. **Abbruch-Signal nur dort, wo es eins gibt (Asymmetrie!).** `find_symbol` läuft **in der Agent-Query** →
   `session.abort.signal` bis `createCodemapMcp({ root, signal })` durchreichen → STOP killt das git-grep-**Kind**
   (sonst tauscht man „eingefrorenes Cockpit" gegen „verwaistes git-Kind, das nach STOP weiter IO frisst").
   `gitwork` läuft auf **Panel-Refresh außerhalb jeder Query** → **kein** Signal (es gibt kein STOP zu ehren).
3. **Supersede-Guard im Renderer** ([[../../src/renderer/src/ChatView]]). Der `tool_result`-Handler feuert
   `refreshChanges` **fire-and-forget pro Mutator-Tool**. Heute serialisierte nur der `spawnSync`-Freeze diese
   Salve — ein **Nebeneffekt des Bugs**. Mit async würden aus 20 Edits 20 parallele `git status` (Stampede).
   Coalescing: höchstens **1 Refresh in Flight** + genau **1 nachgelagerter** (fängt den Endstand). Keine Timer.

## execFile-Fehlersemantik (die Falle beim Umbau)
`execFile` **wirft bei Nicht-Null-Exit** — stdout/stderr hängen dann am **Fehlerobjekt**, nicht am Rückgabewert.
Genau diese Pfade hängen daran:
- `fileDiff` untracked = `git diff --no-index /dev/null <file>` → **Exit 1 = Unterschiede gefunden**, der Diff
  steht in `err.stdout`. Wer nur den Erfolgsfall liest, zeigt neue Dateien nicht mehr.
- `isTracked` = `ls-files --error-unmatch` → Exit 1 bei untracked → `ok:false` (kein Crash).
- `find_symbol`/`git grep` → **Exit 1 = nichts gefunden (kein Fehler)**, Exit >1 = echter Fehler, AbortError
  separat. Die Unterscheidung `err.code === 1` muss VOR der generischen Fehlerbehandlung stehen.
→ Im `catch` immer `err.stdout`/`err.stderr` ins {ok,out,err}-Vertragsformat zurückführen. `/dev/null` funktioniert
auch mit git-for-Windows (verifiziert).

## Slot-Schutz beim Reordering (Reviewer-FAIL, behoben)
Um codemap das Signal zu geben, musste die Session VOR `buildChatMcp` belegt werden. Erster Versuch legte
`chatJob = session` vor ein `await buildChatMcp()`, das **außerhalb** des try/finally lag → wirft ein dyn. Import,
bleibt der Slot **dauerhaft „busy"** (kein Selbstheilen). Regel aus [[slot-aufteilen-konsumenten-pruefen]]:
**eine Slot-Sequenz nicht mit einem `await` durchschneiden, das der Aufräum-`finally` nicht abdeckt.** Fix:
`buildChatMcp` IN den try ziehen (agentSend) bzw. in ein lokales try/catch mit Slot-Freigabe (Cross-Check, weil
die `runTurn`-Closure `mcpServersOpt` aus dem äußeren Scope braucht). Atomarität gegen Doppelstart bleibt:
zwischen `if (chatJob) busy` und `chatJob = session` **kein** await.

**Scope:** `selfsteer.ts` hat sein EIGENES `git()` (Worktree-Ops, Hintergrund-Slot, nicht der Chat-Hotpath) —
**bewusst nicht** umgestellt (Surgical Changes; ~40 Aufrufer).

Gate: verify **644**, test:ui **37**. Reviewer **PASS** (fand den Slot-Leak → behoben + nachverifiziert).
Verwandt: [[stop-abort-responsiveness]] · [[slot-aufteilen-konsumenten-pruefen]] · [[cjs-main-esm-dep-startfehler]]
