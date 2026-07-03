---
area: engine
tags: [chat, crosscheck, doer-judge, mcp, sicherheit, ui]
---
# Zwei-Agenten-Cross-Check im Chat

**Entscheidung (2026-06-21):** Ein opt-in Chat-Modus „🤝 Cross-Check" fährt drei sequentielle, **read-only**
`runQuery`-Runden — **Agent A** (Vorschlag) → **Agent B** (adversariale Gegenprüfung) → **Synthese** — im
EINEN `chatJob`-Slot, gestreamt als farbcodierte Sprecher-Bubbles. Bringt **Doer≠Judge in den Chat**: ein
unabhängiger Gegen-Check fängt Fehler, die ein Agent allein übersieht (genau das Datenprojekt-Muster, wo die zweite
KI die Über-Schwere korrigierte — [[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]]).

## Architektur (warum so)
- **Spiegelt `agentSend`:** neuer Handler `agent:cross-check`; die geteilte Chat-Logik (MCP-Bau +
  Permission-Flow) in `buildChatMcp()` + `makeChatCanUseTool(session)` faktorisiert → beide Handler nutzen sie
  (DRY). Refaktorierung **byte-genau verhaltensgleich** (Reviewer-bestätigt → kein Chat-Regress).
- **Sequenziell, nicht parallel:** A→B→Synthese laufen nacheinander (kein Parallel-Streaming) → die „eine offene
  Bubble"-Mechanik reicht; `appendText` schließt beim **Sprecher-Wechsel** die vorige Bubble (kein Ineinanderlaufen).
- **Eine durchgehende Kette:** pro Runde werden `done`/`aborted`/`session` geschluckt → genau **ein** finales
  `done`. Ein Runden-Fehler bricht die Kette ab (kein Folge-Lauf, kein doppeltes done).
- **`speaker`-Attribut** (`'a'|'b'|'synth'`, optional an `AgentEvent` + `MessageItem`): Single-Agent-Chat
  unberührt (undefined). **Stufe 2** (zwei Pixel-Figuren) nutzt dasselbe Attribut.

## Sicherheit
Diskutanten laufen mit `READ_ONLY_DISABLED` (kein Write/Edit/Bash — als Code erzwungen, nicht nur Prompt) →
sie analysieren, ändern nie Code. Opt-in (Default aus), ~3 LLM-Calls/Lauf. Abbruchsicher (Stop zwischen Runden).

## Stufe 2 — zwei Pixel-Figuren (umgesetzt 2026-06-21)
Im Cross-Check-Modus zeigt der Chat statt der einen Figur **zwei** (`CrossCheckStage`): Figur 1 (Teufel/
character-1) = Agent A, Figur 2 (Catgirl/character-2) = Agent B. **Reines Frontend** — `useCharacterState(speaker?)`
+ `useMood(speaker?)` filtern Events per `matchesSpeaker` (ohne Filter = Single-Figur unverändert); jede Figur
reagiert nur auf ihren Sprecher. Idle pro Runde kommt **gratis** über das getaggte `status:'idle'` aus
`runQuery` (Chat ignoriert `status`, Figuren nutzen es). Mode-Tausch `{crossCheck ? <CrossCheckStage/> : <SpriteDebug/>}`.
**Reviewer fand + behoben (FAIL→PASS):** Stop **mitten** in einer Runde ließ die aktive Figur hängen — das
ungetaggte `aborted` erreicht gefilterte Figuren nicht. Fix: beim Stop im Cross-Check-`finally` ein **getaggtes**
`status:'idle'` für A+B senden → [[lessons/sprecher-filter-braucht-getaggtes-idle]].

## Mehr-Runden-Debatte (umgesetzt 2026-06-21)
Aus dem einmaligen A→B→Synthese wurde eine **echte Debatte**: N Runden je A→B (Runden-Wähler **1–5** im Chat,
Default 2; Maximum 3→5 angehoben 2026-06-27 für tiefe Recherche-Läufe, Commit `87b4249`), danach die Synthese.
Jede Runde bekommt die **komplette bisherige Diskussion** als Kontext
(`crossCheckTurnPrompt(topic, transcript)` + `crossCheckTranscriptLine`), sodass A auf B's Kritik antwortet und
B auf A's Antwort reagiert. System-Prompts debatten-tauglich (Folge-Runden gehen auf die Gegenseite ein);
Labels „Agent A"/„Agent B". `clampRounds` (1–5) im Renderer **und** Main (Defense-in-Depth). Figuren wechseln
automatisch pro Runde (Sprecher-Filter), Bubbles trennen pro Sprecher-Wechsel. Reviewer VERDICT PASS (Abbruch
bei Stop/Fehler korrekt, Read-only erzwungen, kein Single-Chat-Regress).

## Adaptive Abschluss-Runde (umgesetzt 2026-06-21)
Nach den geplanten Runden prüft ein **stiller, neutraler Schiedsrichter** (zusätzlicher read-only
`runQuery` via neuem `runSilentTurn`), ob noch **ergebnis-relevanter** Dissens offen ist
(`crossCheckConvergenceSystem` + `crossCheckConvergencePrompt` verlangen ein maschinenlesbares Verdikt
„VERDIKT: KONVERGIERT|OFFEN" in der ersten Zeile; `parseConvergence` liest es). Bei OFFEN **mit** konkreten
Punkten fährt der Handler **GENAU EINE** gezielte Extra-Runde A→B nur zu diesen Punkten
(`crossCheckClosingPrompt`: „geh AUSSCHLIESSLICH auf die offenen Punkte ein, keine neuen Themen"), DANN
erst die Synthese. Motivation: die Debatte zur Daten-Intake-Frage (2026-06-21) endete mit **vier offenen
Punkten**, weil die Runden ausliefen — die Adaptive Runde schließt genau diese Enden.

**Robustheit (warum so):** `runSilentTurn` schluckt ALLES außer `text` (kein Chat-Bubble, keine
Figur-Animation) — **außer `usage`**, das ungetaggt durchgereicht wird, damit der Schiedsrichter im
Verbrauchs-Badge ehrlich zählt (Figuren filtern nach `speaker`, ignorieren usage). Schiedsrichter ist
**best-effort**: ein Fehler setzt **kein** `errored` und reicht **kein** Error-Event weiter → liefert `''`
→ `parseConvergence` = converged → direkt zur Synthese (eine Meta-Prüfung darf die Debatte nie kippen).
`parseConvergence` ist **fail-closed**: leer/whitespace/kein Verdikt/„OFFEN ohne Punkte"/beide Wörter in
einer Zeile → converged (lieber KEINE Extra-Runde als eine ins Leere laufende) — kein Pfad startet eine
Runde mit leeren `openPoints`. Extra-Runde ist hart auf **max. 1** begrenzt (kein Loop, kein Re-Check) →
bounded Kosten. Schiedsrichter + Abschluss-Runde laufen mit `READ_ONLY_DISABLED` + `canUseTool`. Reviewer
VERDICT PASS (Stop/Fehler in still+Abschluss korrekt, Transcript-Reihenfolge B-sieht-A-frisch, keine
Regression). Rein Backend — kein neuer UI-Knopf (läuft automatisch nach den gewählten Runden).

## Diversität A≠B (umgesetzt 2026-06-21)
Gegen den **geteilten blinden Fleck** (A und B vorher gleiches Modell + nur „konstruktiv vs. adversarial"):
zwei Hebel.
1. **Komplementäre Personas** in `crossCheckSystem`: **A = Pragmatiker/Macher** (Lösung, Machbarkeit, Wirkung,
   Einfachheit), **B = Systemdenker/Skeptiker** (Risiko, Langzeit, Grenzfälle, Zweitrundeneffekte, systemische
   Folgen). Keywords `konstruktiv`/`adversarial`/`read-only` bewusst erhalten (Tests); Linsen sauber getrennt
   (A trägt nicht B's Persona, getestet).
2. **Modell pro Sprecher** (`SendOptions.modelA`/`modelB` → `modelFor(speaker)` im Handler): A→modelA, B→modelB,
   **synth + Konvergenz-Schiedsrichter immer neutral auf `modelDefault`**. Fallback-Kette modelA/B → `model` →
   undefined (SDK-Default), `pickModel` typ-/leerstring-/injection-sicher. UI: zwei `<select>` (nur wenn
   Cross-Check an), persistiert (`cgp-crosscheck-model-a/-b`), Sprecher-Farben (cyan/rot).

**Default-Entscheidung (bewusst): beide Opus.** Begründung — Zielkonflikt *Unabhängigkeit vs. Denkleistung*:
zwei verschiedene Modelle haben unkorreliertere blinde Flecken, aber das schwächere wird zum **Flaschenhals**
(fängt subtile Fehler des stärkeren nicht, lässt sich leichter „überreden"). „Zwei starke Modelle mit
verschiedenen Linsen" schlägt in der Praxis „stark + schwach" → **Persona-Diversität trägt den Großteil der
Blindflecken-Reduktion, ohne einen Kritiker zu schwächen**. Modell-Mix (z. B. A=Opus/B=Sonnet) bleibt **per UI
testbar** (empirisch gegenprüfen statt festlegen). → [[lessons/diversitaet-vs-denkleistung-debatte]]. Reviewer
VERDICT PASS (Routing in allen 4 Phasen korrekt, Fallback injection-sicher, Sicherheit unverändert).

## Verifikations-Schiedsrichter / Faktencheck (umgesetzt 2026-06-21)
Live zeigte sich: die Diskutanten (shell-frei, `READ_ONLY_DISABLED`) prüfen sich nur per **Argument**, nicht
per **Messung** → empirische Behauptungen rutschten durch (`daily/`-Zahl, Index-Größe). Fix in zwei Teilen:
1. **`measure`-MCP** (`measure-tools.ts`, read-only): `file_stats` (Bytes/Zeichen/Zeilen) + `list_dir` (count),
   path-traversal-sicher (`resolveWithinRoot`), Wurzel = aktives Projekt; in `buildChatMcp` verdrahtet +
   `canUseTool` auto-allow + Werkzeuge-Katalog **und** Schalter-Whitelist (`toolsSetEnabled`).
   **Seit 2026-06-27 zusätzlich `run_probe`** (Commit `7f73089`): führt den vom MENSCHEN im Self-Steering-Tab
   gesetzten read-only Analyse-Befehl im Live-Repo aus (Closure-fixiert, keine Modell-Argumente, läuft ohne
   Nachfrage) — Debatten über Datenprojekte können echt messen statt schätzen.
2. **Faktencheck-Turn** (neuer Sprecher `check`, Label „Faktencheck"): `runTurn('check', …)` **vor der Synthese**
   (nach der adaptiven Runde), misst die 3–5 tragenden Behauptungen am echten Code/FS (`crossCheckFactCheck*`),
   `record('check', …)` → Synthese rechnet mit den Korrekturen. Neutral auf `modelDefault`; sichtbare Bubble
   (Token `--c-green`); Figuren ignorieren `check` (nur a/b). Stop/Fehler brechen sauber ab (Guards + finally).
Reviewer FAIL (measure fehlte in der Schalter-Whitelist → Toggle funktionslos) → Fix → PASS.
→ [[lessons/faktencheck-schiedsrichter-misst-statt-argumentiert]].

## Bewusst offen
- **Multi-Turn:** Cross-Check erzeugt keine fortsetzbare SDK-Session (schluckt `session`-Events) → eine normale
  Nachricht danach setzt die vorige Single-Agent-Session fort (kennt die Cross-Check-Runden nicht). Bewusst, kein Bug.
- „Letzte Antwort gegenprüfen"-Button · Konvergenz→Auto-Lesson (der bestehende „Lesson extrahieren"-Button
  deckt es vorerst ab) · externer VSCode-Agent als zweiter Diskutant.

*Gate: Stufe 1 verify 560/test:ui 30 (Reviewer PASS) · Stufe 2 verify 563/test:ui 31 (Reviewer FAIL→behoben) ·
Mehr-Runden-Debatte verify 564/test:ui 32 (Reviewer PASS) · Adaptive Abschluss-Runde verify 572/test:ui 32
(Reviewer PASS) · Diversität A≠B verify 573/test:ui 33 (Reviewer PASS) · Verifikations-Schiedsrichter/
Faktencheck + measure-Tool verify 587/test:ui 33 (Reviewer FAIL→PASS). Commits ddab0fa→c397fde.
Verallgemeinert Doer≠Judge vom Self-Steering-Reviewer auf den Chat.*
Verknüpft: [[index]]
