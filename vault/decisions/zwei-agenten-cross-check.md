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

## Bewusst offen
- **Multi-Turn:** Cross-Check erzeugt keine fortsetzbare SDK-Session (schluckt `session`-Events) → eine normale
  Nachricht danach setzt die vorige Single-Agent-Session fort (kennt die Cross-Check-Runden nicht). Bewusst, kein Bug.
- „Letzte Antwort gegenprüfen"-Button · Mehr-Runden-Debatte · Konvergenz→Auto-Lesson (der bestehende
  „Lesson extrahieren"-Button deckt es vorerst ab) · externer VSCode-Agent als zweiter Diskutant.

*Gate: Stufe 1 verify 560/test:ui 30 (Reviewer PASS) · Stufe 2 verify 563/test:ui 31 (Reviewer FAIL→behoben).
Commits ddab0fa→404fbb6. Verallgemeinert Doer≠Judge vom Self-Steering-Reviewer auf den Chat.*
Verknüpft: [[index]]
