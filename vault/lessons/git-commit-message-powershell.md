---
area: infra
tags: [git, powershell, windows, commit, workflow]
---

# Lesson: Git-Commit-Messages in PowerShell — `-m` mit Sonderzeichen scheitert, `-F` nutzen

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Commit 0.3 — `git commit -m @'…'@` schlug fehl.
- **Gilt für (Rolle/Bereich):** infra — jeder Commit auf Windows/PowerShell mit mehrzeiliger Message oder Anführungszeichen.

## Problem
`git commit -m @'…mehrzeilig mit "Anführungszeichen"…'@` (PowerShell-Here-String) brach ab mit
`error: pathspec 'GUI' did not match any file(s)`. Die Message wurde an Leerzeichen/Quotes zerlegt,
einzelne Wörter landeten als Pathspecs. Der Commit kam nicht zustande (Dateien blieben gestaged).

## Ursache
PowerShell 5.1 übergibt Argumente mit eingebetteten doppelten Anführungszeichen fehlerhaft an native
`.exe` (kein sauberes Escaping). Der Here-String ist zwar literal, aber beim Aufruf von `git.exe`
zerfällt das Argument an den `"`-Zeichen.

## Lösung
Commit-Message in eine UTF-8-Datei schreiben (Write-Tool) und `git commit -F <datei>` verwenden —
umgeht das Argument-Quoting komplett. Bonus: Umlaute und „typografische Quotes" kommen sauber durch.
Danach die Temp-Datei aufräumen.

## Künftig vermeiden / Regel
- **Mehrzeilige oder Sonderzeichen-Commit-Messages auf Windows immer per `git commit -F <datei>`**
  (nicht `-m` mit Here-String). Triviale Einzeiler ohne `"` sind mit `-m "…"` ok.
- Plattform-spezifisch: auf CachyOS (bash) ist `-m` mit Heredoc unproblematisch.

Verknüpft: [[index]]
