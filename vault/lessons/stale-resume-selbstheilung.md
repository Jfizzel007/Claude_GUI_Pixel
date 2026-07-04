---
area: engine
tags: [chat, sessions, resume, slash-commands, self-healing, live-befund, friction-promoted]
---

# Lesson: Verwaiste resume-id vergiftet die Session — heilen statt erroren (Live-Befund)

- **Datum:** 2026-07-04 · **Quelle:** Auto-Friction-Kandidat vom User-Live-Test (getipptes `/dream`),
  Fix-Commit `b8c2b09` (+ Nachtrag `92bd8a3`). Der Rückkanal hat funktioniert: error-only-Push → Promotions-Kandidat → dieser Fix.

## Was passierte (am echten Session-Store verifiziert)
Getipptes `/dream` bei cwd=Home: der Befehl existiert dort nicht → die CLI **bypasst** den Turn als
„lokalen Slash-Befehl" (kein Modell-Loop, kein Inhalt) → GUI meldet „fertig" (wirkt wie Erfolg). Der leere
Turn liefert aber eine `session_id`, zu der die CLI **nie eine Konversation persistiert**
(`~/.claude/projects/…` — Datei existiert nicht). Die GUI speichert sie als `resume` → **jede**
Folgenachricht scheitert hart: „No conversation found with session ID …". Die Session ist dauerhaft kaputt.

## Regel
1. **Resume-Fehler sind heilbar, nicht fatal:** `shouldRetryFresh({resumed, sawContent, message})`
   ([agent.ts](src/main/agent.ts), rein+getestet) — kam der Fehler (a) bei gesetztem resume, (b) BEVOR
   Inhalt floss, (c) mit dem „No conversation found"-Muster → Fehler schlucken (keine Friction, warn-Log)
   und **genau einmal** frisch ohne resume senden. Das neue `session`-Event überschreibt die kaputte id.
   Kein Retry-Loop (`allowStaleRetry` einmalig), Fehler mitten im Turn bleiben echte Fehler.
2. **Leerer Turn ≠ Erfolg:** „GUI sagt erfolgreich" hieß nur „Turn beendet". Gegenmittel ist Sichtbarkeit:
   `slash_commands` aus der SDK-init-Message → `commands`-Event → Composer zeigt beim Tippen von „/" die
   ECHTEN Befehle des Ordners und warnt bei unbekannten (`slashHint`, rein+getestet). Vor der ersten
   init-Message nie „unbekannt" behaupten (wir wissen es nicht).
3. **Commands ≠ Skills:** `.claude/commands/` (getippte Slash-Befehle, ordnergebunden) sind von der
   Skills-Allowlist ([[decisions/chat-skills-scoping]]) NICHT verwaltet — zwei Mechanismen, zwei UIs.

## Übertragbar
Wenn ein gespeicherter Zustands-Verweis (resume-id, Pfad, Handle) ins Leere zeigt, ist die robuste
Daily-Driver-Antwort **verwerfen + frisch versuchen + neu speichern** — nicht dem User zweimal denselben
roten Fehler zeigen. [[lessons/chat-sessions-multiturn-persistenz]] · [[lessons/auto-friction-error-only-push]]

## Nachtrag (2026-07-04, Commit `92bd8a3`): eigene Befehle überleben die Kappung
Folgebefund beim Live-Test: tippt man „/d", zeigt der Composer nur die ersten `cap`=8 Treffer — und
`/dream` (ein PROJEKT-Befehl) fiel raus, weil Built-ins die Liste füllten. Fix:
- `orderCommands(fromInit, custom)` ([catalog.ts](src/main/catalog.ts) ~190) stellt die eigenen
  `.claude/commands/`-Namen (`custom`) **voran** (`[...customNorm, ...rest]`, beide alphabetisch); verdrahtet
  in `ipc.ts:273` (`slash_commands` der init-Message durch `orderCommands` mit den Ordner-Befehlen).
- `slashHint(cap=8)` ([slash.ts](src/renderer/src/slash.ts)) zeigt **„+N weitere"** (`extra`) statt still
  abzuschneiden — nie den letzten Treffer heimlich schlucken.

**Übertragbar:** Kappt man eine dem Nutzer gezeigte Liste, müssen SEINE eigenen Einträge den Schnitt
überleben — voranstellen + Rest als „+N" sichtbar machen. Reimt sich auf die relevanz-bewusste
Index-Kappung `capIndexToBudget` („nicht blind das Letzte") → [[lessons/index-first-dashboard-kontext]].
