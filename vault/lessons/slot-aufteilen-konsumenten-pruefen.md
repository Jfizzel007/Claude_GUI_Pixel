---
area: engine
tags: [lesson, concurrency, refactor]
---

# Lesson: Einen geteilten Slot/Guard aufteilen → ALLE Konsumenten mit-umverdrahten

**Kontext (7.29):** Der zentrale `current: Session | null`-Singleton in [ipc.ts](../../src/main/ipc.ts) serialisierte
*alles* (Chat, Self-Steering, Training, Recap …). Für „Chat läuft parallel zu Hintergrund-Job" wurde er in
**`chatJob` + `bgJob`** aufgeteilt.

## Der Stolperstein (vom Review gefunden)
Der Stop-Knopf in `SelfSteerView` rief `window.api.agent.stop()` — das fasste vor dem Refactor `current` an und
stoppte damit auch den Self-Steering-Lauf. Nach der Aufteilung fasst `agent.stop()` nur noch **`chatJob`** an →
**Self-Steering wäre unstoppbar geworden** (stiller Regress: kompiliert, Tests grün, aber kaputt). Fix: ein
generischer `jobs.stop()` (→ `bgJob`) + SelfSteerView darauf umstellen; `trainingStop` musste zusätzlich den
Indikator-Status (`null`) pushen, sonst „läuft" stehen geblieben.

## Übertragbar
- **Beim Aufteilen einer geteilten Ressource (Slot/Lock/Guard): jeden Konsumenten einzeln auditieren** — auch die
  *indirekten* (ein Stop-Button, der den alten gemeinsamen Slot annahm). `grep` nach allen Lese-/Schreib-/Stop-Stellen
  VOR dem Refactor (hier: ~25 `current`-Stellen sauber kategorisiert: Chat→chatJob, Folder→beide, Rest→bgJob).
- **Atomarität ohne Lock in Node:** Worktree-Exklusivität blieb lückenlos, weil der 7.15-`begin`-Übergang (idle→running)
  **synchron VOR jedem `await`** steht und zwischen `if (bgJob) return` und `bgJob = session` **kein Yield-Punkt** liegt
  → single-threaded Node = atomar, kein zweiter Start rutscht durch. (Beim Refactor solche Sequenzen NICHT mit einem
  `await` durchschneiden.)
- **Parallel-Sicherheit prüfen:** ging nur, weil die Event-Kanäle schon getrennt waren (`agent:`/`selfsteer:`/`training:`),
  `runQuery` zustandslos ist und Hintergrund-Läufe `bypassPermissions` nutzen (keine Kollision auf der pendingPermissions-Map).
- **Stiller Regress-Schutz:** typecheck+Tests fangen so etwas NICHT — der separate adversariale Reviewer schon. Doer≠Judge zahlt sich aus.

Verknüpft: [[index]] · [[selfsteer-zustandsautomat]] · [[leitplanke-als-code-nicht-prompt]] · [[headless-apply-zweite-engstelle]]
