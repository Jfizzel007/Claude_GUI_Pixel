---
area: general
tags: [produktrichtung, daily-driver, chat, sessions, roadmap, m7, phase3, phase4]
---

# Decision: Cockpit als Daily Driver — Vision + priorisierte Lücken (PLAN 7.9)

- **Datum:** 2026-06-15
- **Status:** vom User abgenickt (2026-06-15) — Prioritäten + Bash-Haltung bestätigt.
- **Gilt für:** Produktrichtung der gesamten GUI; re-priorisiert die Roadmap (Phase 3/4 in `Verbesserungen.md`).

## Nordstern
Die GUI **vollwertig täglich nutzen — so wie heute VSCode + Claude Code** (User-Aussage 2026-06-15).
Nutzung ist keine Kür: Sie ist die **Voraussetzung für den M7-Compound-Effekt** — ohne täglichen Gebrauch
kein Treibstoff für Auto-Write-back (7.8) und Training. Daher zieht „Cockpit-Reife" vor das harte
Autonomie-Fundament.

## Ist-Zustand (am Code geprüft, 2026-06-15)
**Vorhanden:** Streaming-Chat, Markdown-Rendering ([[lessons/chat-markdown-rendering]]), sichtbare
Tool-Aufrufe, Permission-Prompts, Bild-Anhänge, Modell-/Effort-/Agent-Regler, eingebettetes Terminal
(node-pty/xterm), Pixel-Szene + Charaktere, In-process-MCP fürs Chat ([[lessons/in-process-mcp-chat-faehigkeiten]]).

**Kernbefund (umkrempelnd):** Der Chat hat **kein Gedächtnis**. `handleSend` schickt nur
`input.trim()` ([ChatView.tsx](src/renderer/src/ChatView.tsx)), der Main reicht `fullPrompt = prompt`
durch ([ipc.ts](src/main/ipc.ts)), und **nirgends** wird die SDK-`session_id`/`resume` benutzt (Grep über
`src/` leer). Jede Nachricht ist ein frisches `runQuery(neueNachricht)` → Folgefragen sehen die vorherige
Antwort nicht. Heute ist es **keine Unterhaltung, sondern eine Reihe unabhängiger Prompts.**

**Schlüssel-Einsicht:** Multi-Turn **und** der User-Wunsch „alte Chats nach Neustart wieder öffnen" sind
**dieselbe** Funktion: SDK liefert beim Start eine `session_id` → beim nächsten Senden `resume: sessionId`
= Multi-Turn; diese id + Verlauf/Index auf Platte = Sessions überleben Neustart. Genau das Muster der
`~/.claude/projects/…/*.jsonl`-Sessions von Claude Code. **Einmal bauen, beides gewonnen.**

## Definition „Daily Driver" (Abnahme-Kriterien)
Ich kann einen echten Arbeitstag in der GUI verbringen statt in VSCode + Claude Code, wenn:
1. **Echte Unterhaltung** — Kontext bleibt über Turns erhalten (Multi-Turn). *(heute ❌)*
2. **Verlauf überlebt Neustart** — alte Sessions wieder öffnen/fortsetzen. *(heute ❌, expliziter Wunsch)*
3. **Der Agent arbeitet real** — Dateien **und** Befehle/Tests/git (Bash), nicht nur lesen/schreiben. *(heute ❌)*
4. **Kontrolle über Änderungen** — Diff sehen/reviewen/zurücknehmen. *(heute teils — Self-Steering-Diff ja, Chat-Edits nein)*
5. **Schnell + stabil + installiert** — kein Dev-Server-Geruckel, als App startbar. *(heute Dev-Mode)*

## Priorisierte Lücken (User-abgenickt 2026-06-15)
- **P1 — Multi-Turn + Session-Persistenz** *(eine Mechanik)*: `session_id` aus dem SDK-Init fangen →
  `resume` beim Senden; Verlauf + Session-Index auf Platte (eigenes Format oder Claude-Code-`.jsonl`-nah);
  Session-Liste/„neuer Chat"/„fortsetzen" in der UI. **Fundament — zuerst.**
- **P2 — Bash für den Chat-Agenten** *(mit Permission-Gating)*: Bash in den Katalog (`BUILTIN_TOOLS`),
  durch den bestehenden `canUseTool`-Flow + Werkzeuge-Schalter abgesichert. Volle Coding-Power wie Claude
  Code (Write/Edit existieren bereits). **User-Haltung: ja, mit Gating.** Erst nach P1 (ohne Gedächtnis zäh).
- **P3 — Diff-Ansicht für Chat-Edits**: Änderungen des Agenten sehen/reviewen/zurücknehmen (VS-Code-Niveau
  im Pixel-Stil; baut auf vorhandener Self-Steering-Diff-Logik auf).
- **P4 — Tempo, Stabilität & Packaging**: Latenz, Robustheit, `electron-builder` (portable/NSIS).
- **Backlog**: mehrere/parallele Sessions; Hintergrund-Jobs vom Chat entkoppeln (Chat-Blockade weg).

## Re-Priorisierung von Phase 3/4 (`Verbesserungen.md`)
- **Vorgezogen** (war „Phase 4 Cockpit-Reife"): P1–P3 (Sessions, Bash, Diff) — sie machen die GUI erst
  täglich nutzbar und erzeugen damit den Compound-Treibstoff.
- **Phase 3 (Autonomie-Fundament)** bleibt wichtig fürs Self-Steering (ipc-Loop → reine Funktionen + Tests,
  echtes Rollback/`merge --abort` + Pre-Merge-SHA, Audit-Trail), folgt aber **nach** P1–P3 — das harte
  Auto-Apply-Fundament lohnt erst, wenn die GUI wirklich läuft.
- **Reihenfolge gesamt:** P1 → P2 → P3 → (Phase 3 Autonomie-Härtung) → P4/Packaging.

## Konsequenzen / nächste Schritte
- PLAN bekommt konkrete, einzeln verifizierbare Schritte 7.10–7.13 (P1–P4); 7.9 ist mit dieser Decision erledigt.
- P1 ist „engine + ui": Session-Store (Main, pure + dünne IO + Test) + Session-UI (Renderer). Erst hier
  greift „Chat-Verlauf-Persistenz" aus dem 7.9-Kandidatenkatalog.

Verknüpft: [[index]] · [[lessons/chat-markdown-rendering]] · [[lessons/in-process-mcp-chat-faehigkeiten]] · [[lessons/auto-writeback-gehirn]] · [[self-steering-gui-endstate]]
