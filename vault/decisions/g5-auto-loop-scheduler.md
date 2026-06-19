# Entscheidung: G5 — Autonomer Auto-Loop + Scheduler (Self-Steering-Endausbau)

- **Datum:** 2026-06-20
- **Status:** beschlossen + umgesetzt (G5.0–G5.5)
- **Area:** engine

## Kontext
Letzter Baustein der End-Vision [[self-steering-gui-endstate]]: die GUI **wählt autonom** ein sicheres
Verbesserungs-Ziel, **arbeitet es ab** (Worktree → Gate → adversarialer Reviewer) und kann das **zeit-
gesteuert** tun — der Mensch schaut live zu und bleibt einzige Merge-Instanz. Die Kernlogik existierte
schon (`runAgenticLoop`, Decider/`parseNextStep`, Audit/Recap, Guards, Eval-Gate); G5 war **Orchestrierung
+ UI-Anknüpfung**, kein Neubau.

**Leitsatz (bestätigt):** Die Autonomie-Leiter nie höher als das Netz trägt → strukturell no-merge, harte
Caps, dreifaches Ziel-Sicherheitsnetz, kleine gate-gesicherte Inkremente.

## Entscheidungen
1. **Kein Auto-Merge — strukturell, nicht per Flag.** Der Auto-Pfad (`runAutoSession` in `ipc.ts`) ruft
   `applyChange` **nie** auf. Pro Ziel nur: verifiziert → Branch BEHALTEN (`keepBranchReleaseWorktree`) +
   Audit; sonst `discard`. `main` bleibt immer unberührt. Die Autonomie kann ihre eigenen Leitplanken
   nicht autonom mergen. (Vgl. [[lessons/leitplanke-als-code-nicht-prompt]].)
2. **In-process statt Kindprozess.** Der Auto-Loop läuft als äußere Schleife in `ipc.ts` und fährt mehrfach
   `runAgenticLoop` → Events streamen **live** in den SelfSteerView. `selfsteer-cli.ts`/`selfsteer-batch.mjs`
   bleiben unangetastet als echter Headless-Nacht-Pfad (gleiche `runAgenticLoop`-Wahrheit, keine Duplikation).
3. **Dreifaches Ziel-Sicherheitsnetz.** Decider-Prompt mit Verbotsliste → reiner Nachfilter
   `isSafeAutoGoal()` → No-Merge/Apply-Guards als Letztsicherung.
4. **Scheduler ehrlich.** Renderer-Heartbeat (`setInterval` in `App.tsx`, tab-unabhängig) pingt
   `selfsteer:schedule:tick`; der Main-Handler startet nur einen **fälligen** Lauf (reuse `isScheduleDue`).
   Konfig persistent in `userData/selfsteer-schedule.json` (immer `normalizeSchedule`-geclampt). **Läuft nur
   bei offener App** — klarer UI-Hinweis + Verweis auf `npm run selfsteer:batch` für echte Nachtläufe.
   Reentrancy: `bgJob||autoSession`-Guard + `lastRun` VOR Start persistiert → kein Doppelstart.
5. **Audit pro Ziel** (`openAutoRunAudit`, electron-frei/testbar) nach `appRepoRoot()/.selfsteer-runs/` —
   analog zur CLI → Auto-/Scheduler-Läufe erscheinen in der Nachtläufe-Sektion + Recap. Strikt best-effort:
   ein Audit-Fehler darf das Lauf-Ergebnis nie verändern (insb. keinen behaltenen Branch verwerfen).

## Wichtiger Scope-Befund
Der **autonome** Auto-Loop ist per Design **GUI-self-scoped**: die Decider-Checkliste (`src/shared`/`renderer`,
Design-Tokens, Gate `npm run test:ui`) findet auf Fremd-Repos nichts → korrekt `DONE`. Für Fremd-Projekte
sind die **manuellen** Modi da (laufen gegen `targetRepo()` = jedes aktive Projekt). Siehe
[[lessons/auto-loop-ist-gui-self-scoped]]. Generischer autonomer Decider = bewusst geparkt.

## Konsequenzen
- G5.0–G5.5 abgeschlossen; verify grün (465), test:ui grün (23, inkl. Zeitplan-Invariante). Beide Inkremente
  (G5.3/G5.4) adversarial reviewt → VERDICT PASS.
- Live bestätigt: der Scheduler löste nach Ablauf des Intervalls von selbst einen Auto-Lauf aus.
- Damit ist die End-Vision-Schleife geschlossen; offene Autonomie-Erweiterungen (generischer Decider,
  echte OS-Nachtläufe) bleiben Backlog.
