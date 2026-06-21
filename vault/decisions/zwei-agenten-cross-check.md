---
area: engine
tags: [chat, crosscheck, doer-judge, mcp, sicherheit, ui]
---
# Zwei-Agenten-Cross-Check im Chat (Stufe 1)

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

## Bewusst offen
- **Stufe 2:** die zwei Pixel-Figuren nebeneinander, die je Sprecher reagieren (Attribut liegt bereit).
- **Multi-Turn:** Cross-Check erzeugt keine fortsetzbare SDK-Session (schluckt `session`-Events) → eine normale
  Nachricht danach setzt die vorige Single-Agent-Session fort (kennt die Cross-Check-Runden nicht). Bewusst, kein Bug.
- „Letzte Antwort gegenprüfen"-Button · Mehr-Runden-Debatte · Konvergenz→Auto-Lesson (der bestehende
  „Lesson extrahieren"-Button deckt es vorerst ab) · externer VSCode-Agent als zweiter Diskutant.

*Gate: verify 560 + test:ui 30 grün; unabhängiger Reviewer VERDICT PASS (kein Chat-Regress, Kette abbruchsicher,
read-only erzwungen). Commits ddab0fa→HEAD. Verallgemeinert Doer≠Judge vom Self-Steering-Reviewer auf den Chat.*
Verknüpft: [[index]]
