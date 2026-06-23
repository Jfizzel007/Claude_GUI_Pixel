---
area: engine
tags: [self-edit, affordance, restart-vs-reload, mission-ledger, anti-vergiftung, klassifikation]
---

# Self-Edit-Affordance: „Neustart nötig" vs. „Ctrl+R reicht" am Apply-Moment

**Befund (aus der Cross-Check-Debatte priorisiert, #2 nach Auto-Friction):** Wenn die App eine ihrer
EIGENEN Selbst-Änderungen aus der Review-Queue anwendet, wusste der Mensch danach nicht, ob die Änderung
sofort greift oder erst nach App-Neustart. Bei einem Self-improving-Cockpit ist genau das der wunde Punkt:
Renderer-Änderungen wirken per HMR/Ctrl+R, Hauptprozess-/Build-Änderungen erst nach Neustart — sonst testet
man gegen den alten laufenden Prozess und hält ihn fälschlich für kaputt.

## Umsetzung (Slice, alles am Apply-Moment der Review-Queue)
- **Reiner Klassifikator** `classifyRestartImpact(diff)` in [[../../src/main/selfsteer]] → `'restart' | 'reload' | 'none'`.
  Parst dieselben `diff --git a/… b/…`-Zeilen wie `touchesProtectedPaths`, kein git-Aufruf (arbeitet auf dem
  schon vorliegenden Diff). **Härtester Treffer gewinnt sofort.**
- **`ApplyResultMsg.restart?`** (Typ `RestartImpact` in `src/shared/agent.ts`) → der Renderer zeigt im
  `queueMsg`: „⚠ Neustart nötig (Hauptprozess/Build)" bzw. „Ctrl+R reicht (nur Renderer)".
- **Telemetrie** im Mission-Ledger ([[../../src/main/mission]]): `recordRestartNeeded` (+1) bei `'restart'`.

## Die scharfen Entscheidungen
- **Untertreibung ist die schlimmere Fehlklassifikation.** Sagt der Hinweis „Ctrl+R reicht", obwohl der
  Hauptprozess betroffen ist, testet der Mensch gegen Altcode. Darum gehört in die Restart-Liste alles, was
  in den **Hauptprozess-Bundle** kompiliert: `src/main/`, `src/preload/`, **`src/shared/`** (wird in BEIDE
  Bundles gezogen → bei Zweifel restart), plus Build/Deps: `package.json`, `package-lock.json`, `.npmrc`,
  **`patches/`** (node-pty-Patch → npm install), `electron.vite.config.*`, `tsconfig*.json`, `.githooks/`.
  Übertreibung (sagt „Neustart" wo keiner nötig) ist die harmlose Richtung.
- **Config-Namen am Ende verankern** (`tsconfig[^/]*\.json$`, `electron\.vite\.config\.[cm]?[jt]s$`), sonst
  greift der Klassifikator bei harmlosen Nachbarn wie `tsconfig-notes/readme.md` (Reviewer-Befund).
- **Anti-Vergiftung (kritisch):** der Restart-Zähler ist ein EIGENES Ledger-Feld `restartNeeded`, das NIE in
  `done`/`completedAt` einfließt und für `priorDoneFor` unsichtbar ist. Sonst läse der Decider „Neustart nötig"
  als erledigten Schritt → Selbst-Verbesserungs-Loop vergiftet. `recordRestartNeeded` lässt `done`/`completedAt`
  bewusst unangetastet (anders als `recordDone`, das `completedAt` resettet) — Telemetrie ist keine neue Arbeit.
  Verwandt: [[mission-ledger-anti-amnesie]], [[auto-friction-error-only-push]] (beide: Signal füttern, ohne den
  Kurator/Decider zu vergiften).

## Bewusst NICHT (Scope)
- Nur der **Review-Queue-Apply** (`selfsteerApplyRun`) bekommt die Affordance; der aktive-Lauf-Apply
  (`selfsteerApply`) nicht (Asymmetrie bewusst — `restart?` ist optional, kein Crash). Falls später gewünscht:
  dort denselben Klassifikator + Hinweis einhängen.
- Kein Auto-Neustart, kein Auto-`npm install` — nur ein **Hinweis** an den Menschen (Mensch bleibt Judge).

Gate: verify **644** (+9), test:ui **37**. Reviewer **PASS** (einziger echter Befund — `patches/` als `none` —
direkt nachgezogen: jetzt `restart`).
Verwandt: [[mission-ledger-anti-amnesie]] · [[mission-review-queue-branch-apply]] · [[auto-friction-error-only-push]] · [[inline-diff-am-schreibmoment]]
