# Entscheidung: Custom-Gate für Fremd-Projekte (Verifikationslücke schließen)

- **Datum:** 2026-06-20
- **Status:** beschlossen + umgesetzt (CG.0–CG.4)
- **Area:** engine

## Kontext
Der Praxis-Test auf einem echten Godot-Spiel ([[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]])
zeigte die eine durchgehende Grenze: auf **Nicht-npm-Projekten** ist das Self-Steering-Gate wirkungslos
(`deriveGateSteps` → `[]` → `gated:false`), weil es hart `npm run verify/build` ableitet. Die GUI konnte
Änderungen machen + reviewen, aber **nicht empirisch verifizieren** — der Mensch musste `verify.ps1` selbst
ausführen.

## Entscheidung
Pro Fremd-Projekt ist ein optionaler **Gate-Befehl** konfigurierbar (z. B.
`powershell -NoProfile -ExecutionPolicy Bypass -File tools/verify.ps1`). Greift NUR als Fallback, wenn kein
npm-Gate ableitbar ist; `runGate` führt ihn am **bestehenden, kontrollierten Gate-Kanal** aus.

### Warum so (Kernentscheidungen)
1. **Gate-Kanal statt Builder-Shell.** `runGate` ist bereits der einzige Ausführungspunkt (spawnt `npm` via
   `shell:true`). Der Custom-Befehl läuft dort (cwd = isolierter Worktree) — der **Builder bleibt shell-frei**
   (`BUILDER_DISABLED`). Bewusst NICHT umgesetzt: dem Agenten beliebiges Bash geben (zu große Sicherheitsfläche,
   nicht nötig). Vgl. [[lessons/leitplanke-als-code-nicht-prompt]].
2. **Befehl ist menschlich getippt, nie vom Agenten.** Schreibseite (`gateConfigSet`/`writeGateConfig`) nur
   über IPC/UI erreichbar; kein Agent-Code-Pfad dorthin (Reviewer-belegt). Konfig in
   `userData/selfsteer-gates.json` (repoPfad→Befehl) — **nicht-invasiv** (berührt das Fremd-Projekt nicht).
3. **npm-Gate hat IMMER Vorrang** (`resolveGate`): Custom nur als Fallback → das eigene Netz der GUI kann nie
   überschrieben werden. UI blendet die Sektion fürs GUI-Eigen-Repo aus.
4. **Keine neue Merge-Gefahr.** Custom-Gate setzt nur `gated:true`. Auto-Anwenden bleibt opt-in (Default aus) +
   Reviewer-PASS-Pflicht + Schutzpfad-/Secrets-Guards; `applyChange` wird im Auto-Loop strukturell nie erreicht.
   Ein Fremd-Repo wird damit erstmals (menschlich opt-in) auto-apply-fähig — konsistent mit „Autonomie nie höher
   als das Netz", weil das Custom-Gate ein echtes Netz ist.

## Konsequenzen
- CG.0 reine Funktionen (`resolveGate`/`normalizeGateConfig`/`gateForRepo`) · CG.1 `runGate(…, customGate?)`
  führt Custom-Befehl aus · CG.2 Persistenz + IPC + Verkabelung (alle 4 Gate-Stellen, CLI unverändert) ·
  CG.3 UI-Sektion (nur Fremd-Projekt) + Eval-Invariante 24 · CG.4 Doku.
- Gate: verify grün (473), test:ui grün (24). Adversarialer Reviewer: VERDICT PASS (Sicherheits-Kernfrage,
  Vorrang, keine Merge-Gefahr, Ausführung im Worktree, defensive Persistenz — alle belegt).
- **Damit kann die GUI Fremd-Projekt-Änderungen erstmals selbst empirisch verifizieren** — die letzte große
  Grenze aus dem Godot-Praxistest ist geschlossen. Builder-Shell bleibt bewusst gesperrt (Backlog, falls je nötig).
