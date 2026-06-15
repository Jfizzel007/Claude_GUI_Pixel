---
area: engine
---

# Lesson: Self-Apply git-sicher machen — `main` makellos halten + echtes Rollback (revert -m 1)

**Kontext (7.16, Audit #3/#4, als riskantester Schritt markiert):** Self-Steering merged seinen eigenen
Branch nach `main` + pusht. Der alte `applyChange` hatte zwei gefährliche Lücken: (1) bei Merge-Konflikt
**kein `git merge --abort`** → `main` blieb im Konflikt-/`MERGE_HEAD`-Zustand stehen (nächster Lauf „dirty",
manuelles Aufräumen nötig); (2) **kein Rollback** nach erfolgreichem Apply — eine schlechte Selbst-Änderung
war unumkehrbar.

## „main bleibt makellos" — die harte Garantie
Reihenfolge in `applyChange` ([selfsteer.ts](../../src/main/selfsteer.ts)):
1. `preMergeSha = rev-parse HEAD` **vor jeder Mutation** lesen.
2. Branch ZUERST **im isolierten Worktree** gegen `main` aktualisieren (`git -C <wt> merge --no-edit main`).
   Konflikt taucht so im Worktree auf, **nicht** auf `main` → `merge --abort` (Worktree restauriert), return.
3. Erst dann `git -C <repo> merge --no-ff <branch>`. Jeder Fehler → **sofort `git merge --abort`** → `main`
   zurück auf `preMergeSha`.
4. `mergeSha = rev-parse HEAD` (nach Erfolg) · push · Worktree **erst nach Erfolg** entfernen (sonst Datenverlust).

**Warum Worktree-Update zuerst:** Der Main-Prozess ist single-threaded → zwischen Worktree-Update und
Repo-Merge bewegt sich `main` nicht → der Repo-Merge ist garantiert konfliktfrei. `git merge --abort` ist
auch dann harmlos (Exit 128 ignoriert), wenn gar kein Merge lief (kein `MERGE_HEAD`) — `main` ist dort ohnehin
unberührt. **Empirisch per Temp-Git verifiziert** (Test + Reviewer-Proben): nach simuliertem Konflikt ist
`HEAD == preMergeSha`, `isClean(repo)` true, Datei-Inhalt unverändert.

## Echtes Rollback ohne Force-Push
- `revertMerge(repo, mergeSha)` = `git revert -m 1 --no-edit <mergeSha>` + normaler `push`. **`-m 1`** ist
  Pflicht für einen `--no-ff`-Merge-Commit (mainline = `main`-Elternteil) → stellt genau die Apply-Änderung
  zurück, behält zwischenzeitliche `main`-Commits. Konflikt → `git revert --abort` (main unberührt).
  **Bewusst Revert (Vorwärts-Commit) statt `reset --hard` + Force-Push:** auditierbar, kein History-Rewrite
  auf dem Backup-Remote.
- Reiner Guard `canRevert(entry, repoHead)`: nur `outcome==='applied'`, `!reverted`, `mergeSha` vorhanden UND
  **`mergeSha === repoHead`** (der Merge ist die Spitze von `main` → kein Commit darüber → konfliktfrei).
  Liegen neuere Commits darüber → `stale`, abgelehnt (der konfliktträchtige Fall).
- `selfsteerUndo`-Handler läuft NUR bei `!current && steerPhase === 'idle'` + `isClean` → kollidiert nie mit
  einem laufenden/wartenden Lauf (Interaktion mit dem 7.15-Automaten). `markReverted(file, ts)` markiert den
  Eintrag (rewrite per `ts`); UI zeigt „↩ Rückgängig" nur am jüngsten rückgängig-machbaren Apply (`undoableIdx`).

## Übertragbares
- **Jede Repo-Mutation in eine Abort-Klammer fassen:** Fehlerpfad MUSS den Ausgangszustand wiederherstellen
  (`merge --abort`/`revert --abort`), sonst bleibt das geteilte `main` beschädigt.
- **SHA vor der Mutation festhalten** = Rollback-Anker + Tip-Check.
- **Git-Sicherheit gegen ECHTES git testen** (Temp-Repo, Konflikt simulieren), nicht mocken — nur so fällt
  „abort lief nicht / MERGE_HEAD blieb" auf. Muster: [[lessons/diff-ansicht-chat-edits]] (gitwork-Temp-Repo).

Verknüpft: [[index]] · [[lessons/selfsteer-zustandsautomat]] · [[decisions/self-steering-gui-endstate]] ·
[[lessons/leitplanke-als-code-nicht-prompt]]
