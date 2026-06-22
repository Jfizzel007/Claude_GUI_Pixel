---
area: engine
tags: [self-steering, review-queue, apply, merge, worktree, sicherheit]
---

# Mission-Review-Queue + Branch-only-Apply (Sprint E)

**Ziel:** Verifizierte Auto-Läufe (kein Auto-Merge → Branch behalten) sichtbar + einzeln anwendbar
machen — die GUI als Ersatz für „morgens die Branches von Hand mergen".

## Anzeige
Neue IPC `selfsteerReviewQueue` = `readSelfsteerRuns().filter(outcome==='awaiting-review' && branch &&
branchExists(repo,branch))`. Die **Branch-Existenz wird im Main geprüft** (Renderer braucht kein git);
angewandte/verworfene Läufe fallen automatisch raus, weil `applyChange`/`discard` den Branch löschen.
Eigene „🔬 Review-Queue"-Sektion (über Nachtläufe) mit Ziel + Fakten + Diff.

## Anwenden — worktree-loser Branch-Merge
`applyChange` braucht einen Worktree-`dir` (Schritt: Branch ZUERST dort gegen die Basis aktualisieren,
damit Konflikte NICHT auf main landen). Behaltene Branches haben aber keinen Worktree mehr
(`keepBranchReleaseWorktree`). Lösung: **`applyBranch(repo,branch,msg,baseBranch)`** legt einen FRISCHEN
Temp-Worktree auf dem Branch an (`worktree add <dir> <branch>`, kein `-b`) und reicht ihn an `applyChange`
weiter → erbt die komplette Härtung (pre-merge-SHA, `merge --abort` bei jedem Fehler, main makellos).
Räumt den Temp-Worktree auch im Fehlerfall auf.

Leitplanken im `selfsteerApplyRun`-Handler **identisch zum manuellen Apply, im Code erzwungen**: kein
aktiver Lauf · `isClean` · `touchesSecrets`→nie · `touchesProtectedPaths && !force`→Bestätigung. **KEIN
„Alle anwenden"**, kein Auto-Pfad — rein menschlich, pro Eintrag. (Vgl. [[leitplanke-als-code-nicht-prompt]] · [[headless-apply-zweite-engstelle]].)

## Reviewer-Fund (FAIL→PASS): Worktree-Symmetrie CLI ↔ In-Process
Die Headless-CLI ließ bei `awaiting-review` den Worktree **registriert** stehen („zum Inspizieren") —
dann ist der Branch noch ausgecheckt und `applyBranch`s `worktree add <branch>` scheitert mit
„branch already used by worktree" → Queue-Apply war eine **Sackgasse** (main blieb sicher, aber nicht
anwendbar). Fix: die CLI gibt den Worktree jetzt frei (`keepBranchReleaseWorktree`, wie der In-Process-
Loop) — **derselbe End-Zustand egal welcher Treiber**. Zusätzlich `git worktree prune` in `applyBranch`
gegen verwaiste Registrierungen (Ordner weg). **Lesson: ein Apply-Pfad muss für JEDEN Erzeuger-Pfad
(GUI-Loop, CLI) denselben Branch-/Worktree-Zustand voraussetzen — sonst ist die gemeinsame Apply-Logik
für einen Treiber tot.**

Gate: verify **630** (2 applyBranch-Temp-Git-Tests), test:ui **37**. Reviewer PASS (nach Fix).
Verwandt: [[mission-ledger-anti-amnesie]] · [[echtes-rollback-merge-abort-revert]] · [[selfsteer-progressive-disclosure]]
