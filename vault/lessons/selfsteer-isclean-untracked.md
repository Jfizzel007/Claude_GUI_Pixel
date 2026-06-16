---
area: engine
---

# Lesson: Ein „sauber?"-Guard, der untracked Dateien mitzählt, lässt Self-Steering sich selbst blockieren

**Kontext (Live-Test nach 7.22c):** Test 1 (Self-Steering, Verwerfen) lief sauber — aber **Test 2 startete
nicht**: „Der Live-Ordner hat uncommittete Änderungen". Ursache: das Verwerfen hatte (7.8-Auto-Write-back)
einen Stub nach `vault/daily/` geschrieben — eine **untracked** Datei. `isClean` prüfte
`git status --porcelain` (zählt untracked als `??` mit) → Repo „dirty" → der nächste Lauf geblockt.

## Der Teufelskreis
Self-Steering **schreibt am Ende eine Spur** in dasselbe Repo, das es für den **nächsten Lauf sauber braucht**.
→ Jeder Apply/Discard blockiert den Folge-Lauf, bis man den Stub committet/stasht. Ein Guard, der mehr
verbietet als nötig, sabotiert den eigenen Workflow.

## Fix
`isClean` ignoriert untracked Dateien: `git status --porcelain --untracked-files=no`. Nur uncommittete
Änderungen an **getrackten** Dateien blockieren noch.

**Warum das sicher ist:** Der Worktree branched von `HEAD` — untracked Dateien sind nie im Branch, der
Merge/Rollback fasst sie nie an. Würde ein Apply-Merge eine untracked Datei überschreiben, scheitert `git
merge` ohnehin sicher (→ `git merge --abort`, `main` makellos, 7.16). Der Upfront-Block durch untracked war
also unnötig streng.

## Übertragbar
- **Guards minimal halten:** nur verbieten, was wirklich schaden kann. Untracked ≠ gefährlich für einen
  HEAD-basierten Worktree-Lauf.
- **Achte auf Selbst-Verschmutzung:** wenn ein Prozess in genau das Repo schreibt, dessen Sauberkeit er als
  Vorbedingung prüft, entsteht Self-Blocking. Entweder woanders hinschreiben oder den Guard entsprechend
  verengen.
- Gefunden durch **echtes Durchklicken** in der App — Unit-Tests + Code-Review hatten es nicht gezeigt
  (die Interaktion Auto-Write-back × isClean entsteht erst zur Laufzeit über zwei Läufe hinweg).

Verknüpft: [[index]] · [[lessons/auto-writeback-gehirn]] (7.8, schreibt den Stub) · [[lessons/echtes-rollback-merge-abort-revert]] (7.16) ·
[[app-brain/lessons/leitplanke-als-code]]
