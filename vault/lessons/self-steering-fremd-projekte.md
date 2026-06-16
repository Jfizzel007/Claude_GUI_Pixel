---
area: engine
---

# Lesson: Self-Steering auf Fremd-Projekte verallgemeinern — Ziel-Repo ≠ Orchestrator-Repo, Basis-Branch ≠ „main"

**Kontext (7.23, riskantester Schritt):** Self-Steering zielte fest aufs GUI-Repo (`appRepoRoot()`) und nahm
hart `main` + `npm run verify`/`build` an. Für „die GUI verbessert *jedes* Projekt" musste das auf das
**gewählte** Projekt verallgemeinert werden — ohne die Sicherheitsgarantien (Phase 3) zu verlieren.

## Zwei „Repo"-Begriffe sauber trennen
- **Ziel-Repo** (`targetRepo()` = Git-Toplevel des cwd, sonst GUI-Fallback): hier laufen Worktree, Gate, Merge,
  Rollback, Diff. Wird bei Start in `selfSteer.repo` **eingefroren** → kein Wechsel mitten im Lauf.
- **Orchestrator-Repo** (immer das GUI-Repo, `appRepoRoot()`): von hier kommen die **Agenten**
  (Builder/Reviewer/Decider/Planner via `loadAgentDefinition(home, guiRepo, …)`). Sonst gingen sie verloren,
  sobald das Ziel ein Fremd-Repo ohne `.claude/agents` ist. **Das war die subtilste Falle.**

## Basis-Branch parametrisieren (nicht „main" annehmen)
- `currentBranch(repo)` (= `rev-parse --abbrev-ref HEAD`, Fallback `main` bei detached/Fehler) bei Start
  erfassen → `selfSteer.baseBranch` → durch **alle** `getDiff` + `applyChange` + den Worktree-Update-Merge fädeln.
- `getStepDiff` (`HEAD~1..HEAD`) und `getDiffSince` (`ref..HEAD`) sind **branch-agnostisch** — brauchen nichts.
- Defaults bleiben `'main'` → der GUI-Fallback-Pfad ist verhaltensgleich (kein Regress).

## Gate aus dem Projekt ableiten
- Reine `deriveGateSteps(pkgJson)`: `verify` (falls da) → `build` (falls da). **Keins → `{ok:true, gated:false}`**
  mit klarem Hinweis (kein Crash). `runGate` liest `package.json` des Worktrees, leitet ab, spawnt nur Vorhandenes.
- **Sicherheit:** `gated:false` ⇒ **kein Auto-Apply** (nur manuell). Auto-Apply ohne automatische Verifikation
  wäre fahrlässig; manuell (Mensch entscheidet) bleibt erlaubt.

## Garantien, die unverändert greifen (per Review gegen echtes Git geprüft)
- **Fremd-`main`/Basis makellos:** `merge --abort` (Worktree-Update-Konflikt) + Repo-Merge-Abbruch + `preMergeSha`
  greifen jetzt branch-parametrisiert. Empirisch: applyChange(baseBranch=master)+revert lässt master sauber.
- **`node_modules` des Fremd-Repos unzerstörbar:** `unlinkNodeModules` trennt nur den Reparse-Point/Symlink
  (kein Follow) → ein rekursives Löschen des Worktrees kann nie das echte `node_modules` treffen.
- **Undo am richtigen Repo:** `entry.repo` im Verlauf gespeichert → `revertMerge`/`canRevert` am Ziel-Repo
  (Alt-Einträge ohne `repo` → GUI-Fallback).
- Worktree-Stubs (7.8) schreiben nur in den GUI-Vault/`userData` → das Fremd-Repo wird nicht verschmutzt.

## Live-Grenze + Backlog
Der volle In-App-Lauf (LLM-Builder + IPC, braucht Login) wurde nicht getrieben — die **Engine** ist end-to-end
gegen echtes Git/npm getestet (Temp-Repos + Sandbox `c:\tmp\selfsteer-sandbox`). Backlog: detached-HEAD-Fremd-Repo
→ unklare Fehlermeldung (Basis bleibt sauber); Ziel-Repo-eigene Agenten bevorzugen (heute immer GUI-Agenten).

Verknüpft: [[index]] · [[lessons/echtes-rollback-merge-abort-revert]] · [[lessons/selfsteer-zustandsautomat]] ·
[[lessons/pro-projekt-gehirn-cwd]] · [[decisions/phase4-cockpit-reife-universelles-gehirn]]
