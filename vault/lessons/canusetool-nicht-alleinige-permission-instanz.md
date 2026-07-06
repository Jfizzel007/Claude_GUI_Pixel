---
area: engine
tags: [permissions, sicherheit, sdk, settingSources, canusetool, bash, live-befund, doer-judge]
---

# Lesson: `canUseTool` ist NICHT die alleinige Permission-Instanz — die Engine-Settings entscheiden zuerst

- **Datum:** 2026-07-07 · **Quelle:** User-Live-Test (Bash-Session-Allowlist), Diagnose-Log + 2 Reviewer-Runden
  (FAIL→Fix→PASS). Commit-Block um den settingSources-Fix.

## Der Bug (am Diagnose-Log bewiesen)
Die GUI-Session-Allowlist (`isPlainCommand`/`sessionAllowCovers`) blockte `python … && echo HACK` korrekt —
**live lief es trotzdem ohne Prompt durch**. Das Diagnose-Log (`bash:permission`) zeigte: für `python --version`
und `python … && …` gab es **KEINEN `canUseTool`-Aufruf**. Meine ganze Prüfung war für diese Befehle
wirkungslos, weil sie **gar nicht gefragt wurde**.

## Ursache (die eigentliche Lektion)
Der SDK-Chat lädt per Default (settingSources omitted) **ALLE** `.claude/settings*.json` — inkl. der über
Monate in Claude Code angesammelten `permissions.allow`-Regeln (`~/.claude/settings.json` + Ordner:
`Bash(python -c '*)`, `Bash(npm run *)`, …). **Die Engine prüft diese Regeln ZUERST**: matcht ein `allow`,
führt sie das Tool aus, **bevor `canUseTool` überhaupt gefragt wird**. `canUseTool` ist also nur die Instanz
für das, was KEINE Settings-Regel abdeckt.
→ **Merksatz:** Bei einer Embedding-App (eigene Permission-UI) ist `canUseTool` NICHT automatisch die letzte
Instanz. Die geladenen Datei-Settings sitzen davor.

## Fix (SDK-sanktioniert, im Bundle verifiziert)
1. **`settingSources: []`** an den Chat-/Cross-Check-`runQuery`s ([agent.ts](src/main/agent.ts)/[ipc.ts](src/main/ipc.ts)):
   SDK-Isolationsmodus → keine Datei-Settings → keine fremden `allow`-Regeln → `canUseTool` ist die alleinige
   Instanz für die **gated** Tools (Bash/Write/Edit). Wichtig: `options.settingSources !== undefined` (nicht
   truthy!), sonst verschluckt der Spread das leere Array.
2. **Schutz-`deny` zurückholen** über den `settings`-**Flag-Layer** (`settings: { permissions: { deny: [...] } }`,
   `ISOLATION_DENY_RULES`): `settingSources:[]` wirft auch die `deny`-Regeln weg (`.env`/secrets nie lesen,
   kein Force-Push). Der Flag-Layer ist **unabhängig** von settingSources (im `sdk.mjs` bewiesen: `flagSettings`
   wird IMMER zu den Quellen addiert) und `deny` schlägt `allow` UND `allowedTools` — blockt also auch das
   sonst auto-erlaubte **`Read`** (das nie durch canUseTool geht).
3. **CLAUDE.md kompensieren** (`readProjectClaudeMd`): settingSources:[] lädt CLAUDE.md nicht mehr → selbst
   injizieren (Gehirn + CLAUDE.md). **Skills** hängen NICHT an settingSources (eigene Option) → unberührt.
4. **Autonome Pfade unberührt:** setzen kein settingSources → laden die echten Datei-`deny` weiter; kein
   Doppel-CLAUDE.md.

## Übertragbar / Merksätze
- **„Meine Prüfung greift" ≠ „meine Prüfung wird gefragt".** Bevor man eine Permission-Logik baut, klären:
  wird der Handler überhaupt für jeden Fall AUFGERUFEN? Ein Diagnose-Log an der Entscheidungsstelle macht das
  messbar (hier: der fehlende Log-Eintrag WAR der Beweis).
- **Embedding-App + volle Kontrolle → `settingSources: []` + eigene `deny` via `settings`-Flag-Layer.** Nie
  nur settingSources:[] allein (wirft die Schutz-deny mit weg).
- **`deny` > `allow` > `allowedTools`** — deny ist die einzige harte Sperre für auto-erlaubte Lese-Tools.

## Offen (nicht blockierend)
End-to-End `.env`-Lese-Smoke-Test im echten Chat (Login nötig) als finale Bestätigung der deny-über-allowedTools-
Semantik. Design ist SDK-konform belegt (Reviewer PASS), aber live-Bestätigung steht aus.

Verknüpft: [[index]] · [[lessons/bash-session-allowlist-metazeichen]] · [[decisions/chat-skills-scoping]] · [[leitplanke-als-code-nicht-prompt]]
