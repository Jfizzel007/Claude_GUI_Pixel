---
area: engine
tags: [bash, permissions, sicherheit, allowlist, daily-driver, shell, metazeichen]
---

# Lesson: Session-Allowlist nur für „einfache" Befehle — Metazeichen-Union als Leitplanke

- **Datum:** 2026-06-27 · **Kontext:** Daily-Driver-Reibung aus echter Nutzung (Datenprojekt-Analyse: viele
  gleichartige `python analyse_*.py`-Freigaben). Commit `5f816d0`.

## Kern
„**<exe> immer erlauben**" darf NICHT heißen „alles, was mit `python` beginnt" — sonst rutscht
`python x.py && del *` durch. Die Auto-Erlaubnis gilt nur, wenn BEIDES hält:
1. **Erster Token** (auch gequotete Pfade) ∈ Allowlist (case-insensitiv) — `bashSessionKey`.
2. **Einfacher Befehl:** KEINES der Metazeichen `; & | < > ` $ ( ) \r \n` — `isPlainCommand`.
   Bewusst die **Union aus bash UND PowerShell** (man weiß nicht sicher, über welche Shell das
   SDK-Bash-Tool auf Windows läuft): `$( )` (bash-Subshell), `$env:` (PS), `(Get-X)` (PS-Subexpression
   evaluiert mitten im Argument!), Backtick, Umleitungen, Zeilenumbrüche.
   **Over-blocking ist hier richtig herum:** zu strenge Regel ⇒ es kommt nur wieder der Prompt (Ergonomie-
   Verlust), zu lasche Regel ⇒ Sicherheitsloch. Im Zweifel blocken.

## Umsetzung
- Pure + getestet in [tool-permission.ts](src/main/tool-permission.ts) (`bashSessionKey`/`isPlainCommand`/
  `sessionAllowCovers`, 10 Bypass-Proben im Test); Speicher `sessionBashAllow` in ipc.ts — **in-memory,
  bis App-Neustart** (bewusst nicht persistiert: Freigabe ≈ Sitzungsvertrauen).
- UI: dritte Prompt-Option nur wenn `sessionKey` ableitbar; Tooltip sagt ehrlich, dass verkettete
  Befehle weiter fragen. `allowSession` auf Nicht-Bash wirkt wie einmaliges `allow` (kein Merken).
- Greift nur im Chat-Prompt-Pfad (`makeChatCanUseTool`); Cross-Check bleibt Bash-frei (READ_ONLY_DISABLED),
  acceptEdits/bypass umgehen `canUseTool` ohnehin (dort existiert kein Prompt, den man abkürzen müsste).

## Übertragbar
Jede „merk dir diese Freigabe"-Ergonomie braucht eine **strukturelle Eingrenzung des Gemerkten**
(hier: erster Token + Einfachheits-Prädikat), nie ein reines Präfix-/Namens-Match. [[lessons/leitplanke-als-code-nicht-prompt]]
