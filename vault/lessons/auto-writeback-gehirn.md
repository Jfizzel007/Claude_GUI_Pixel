---
area: engine
tags: [self-steering, training, vault, write-back, compound-effekt, pure-io, gate]
---

# Lesson: Auto-Write-back ins Gehirn (7.8) — Läufe hinterlassen kuratierbare Spuren

- **Datum:** 2026-06-15
- **Kontext/Auslöser:** PLAN M7.8. Befund aus dem Audit: `selfsteer.ts` schrieb **0×** ins Gehirn,
  `training.ts` nur in sein **Silo** (`brain.md` via `appendBrain`). Der versprochene Compound-Effekt
  („die App lernt aus ihren eigenen Läufen") war damit **nicht realisiert** — klassisches
  „versprochen ≠ erzwungen". Lernen ging nach jedem Lauf verloren.
- **Gilt für (Rolle/Bereich):** engine — Self-Steering- + Trainings-Schleifen, Vault-Schreibpfad.

## Lösung (Muster wie 7.7: pure Builder + dünne IO + Test)
- **Pure** in [src/main/brain.ts](src/main/brain.ts): `buildWritebackStub({kind,title,when,outcome,verdict,score,note,area})`
  → Markdown-Stub mit `area:`-Frontmatter, **Auto-generiert-Hinweis** („Stub, nicht kuratiert — vom `/dream`
  einordnen"), leere Felder werden weggelassen. Dazu `writebackStubPath()` (→ `daily/<YYYY-MM-DD>-<kind>-<slug>-<stamp>.md`)
  und `slugify()` (Umlaute übersetzt, Junk → `-`, Fallback „eintrag", auf 48 Zeichen gekappt).
- **Dünne IO** in [src/main/ipc.ts](src/main/ipc.ts): `appVaultRoot()` (findet `<repo>/vault` über dieselben
  Kandidatenpfade wie `readVaultIndex`, aber **unabhängig von index.md** — wir wollen auch schreiben können)
  + `writeBrainStub()` (best-effort, **komplett in try/catch**, `void`; ruft das pfadsichere `writeVaultFile`).
- **Ziel = eigener App-Vault** (`<repo>/vault/`, wie `core.md`/Index in 7.7) — **nicht** der vom Nutzer gewählte
  `currentVault`. Erscheint live im Gehirn-Tab, wenn der App-Vault offen ist (Normalfall).
- **3 Hooks:** Self-Steering **applied** (nach `appendHistory`, vor `selfSteer=null`) · Self-Steering
  **discard/gatefail** (analog) · Training **ein Stub pro Batch** am Lauf-Ende (`completed>0`, `lastScore`/
  `lastFinding` aus der Schleife gehoben) — **nicht pro Einzel-Lauf**, sonst flutet `daily/` und der Vault
  ist nicht mehr kuratierbar (Lauf-Details bleiben in `progress.json`/`brain.md`).

## Gate / Entscheidungen (wichtig für künftige engine-Schritte)
- `npm run verify` grün (**260**): 5 Builder-Unit-Tests ([brain.test.ts](src/main/brain.test.ts)) + **1
  Integrationstest** ([vault.test.ts](src/main/vault.test.ts)), der die **echten** Builder mit dem **echten**
  `writeVaultFile` über die Pure→IO-Grenze führt → beweist, dass `writebackStubPath` einen für
  `resolveVaultPath` **gültigen** `.md`-Pfad liefert und der Stub korrekt auf Platte landet.
- **Live-Gate bestanden** (Screenshot-Automation, 2026-06-15): App mit neuem Code neu gestartet →
  Self-Steering-**Einzelschritt** mit Probe-Aufgabe → Builder legte Datei an + committete (Worktree),
  Gate grün, Reviewer PASS → **Verwerfen** geklickt → der `selfsteerDiscard`-Hook schrieb
  `daily/2026-06-15-selfsteer-…-<stamp>.md` mit **Ausgang: discarded** + **Reviewer: pass**; die Datei
  erschien **live im Gehirn-Tab** (Datei-Baum auto-refresht + gerendert) **ohne Reload**. main blieb
  unberührt (kein Leak), Worktree+Branch wurden vom Discard sauber entfernt; der Probe-Stub danach gelöscht.
  Bewusst **Discard statt Apply** (kein Repo-Eingriff, keine Credits) — der Training-Hook ist gleichartig.
- **Proportionalität:** Die dünne Electron-IO (`appVaultRoot`/`writeBrainStub`) folgt demselben
  **thin-IO-Muster** wie `readVaultIndex`/`readBrainContext`/`appRepoRoot`; das Tab-Refresh auf neue
  `vault/*.md` ist bestehende Watcher-Logik (4.2/G3) — deshalb genügte ein einziger Live-Pfad als Beleg.
- **⚠️ electron-vite Dev hat den Main-Prozess nach der `ipc.ts`-Änderung NICHT hot-rebuilt** (`out/`-Bundle
  blieb auf dem alten Stand; laufender Prozess von vor dem Edit). → Engine-Änderungen werden in der laufenden
  Instanz erst nach **App-Neustart** aktiv (Renderer-`Ctrl+R` genügt hier **nicht** — das ist Main-Code).
  Vgl. den umgekehrten Fall bei UI in [[lessons/chat-markdown-rendering]].

## Robustheit (adversarial geprüft)
- Fehlender/leerer Vault → `appVaultRoot()` gibt `''`, Früh-`return`; zusätzlich alles in try/catch → **kein
  Crash, nur Skip**. Stört Apply/Discard/Training-Ergebnis nie (Aufruf vor `return`, Rückgabe `void`).
- Clobber praktisch ausgeschlossen: datums-+`Date.now()`-base36-Stempel; je Session genau ein apply *oder*
  discard, Training ein Stub/Batch.

Verknüpft: [[index]] · [[lessons/index-first-dashboard-kontext]] · [[lessons/leitplanke-als-code-nicht-prompt]] · [[decisions/gehirn-architektur]]
