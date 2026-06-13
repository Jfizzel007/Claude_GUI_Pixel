---
area: engine
tags: [node-pty, terminal, ipc, react, strictmode, lifecycle, electron, xterm]
---

# Lesson: Terminal-Eingabe tot durch StrictMode-Doppel-Mount + IPC-Kanal-Race

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Schritt 1.5 — Terminal zeigte den PowerShell-Prompt, aber **Tippen wirkte
  nicht** (vom User gemeldet, GUI-Test). Der adversariale Review hatte den Pfad als „theoretisch"
  markiert — er trat real auf.
- **Gilt für (Rolle/Bereich):** engine — pty/IPC-Lifecycle, allgemein nicht-idempotente Ressourcen
  in React-Effekten unter Electron.

## Problem / Symptom
Prompt sichtbar (pty läuft), aber keine Eingabe. **Ursache:** React **StrictMode** (`main.tsx`)
mountet den Terminal-`useEffect` im Dev doppelt: `setup#1 → cleanup#1 → setup#2`. Dadurch werden in
schneller Folge abgesetzt: `start#1` (invoke), `kill#1` (send), `start#2` (invoke). `start` lief über
`ipcRenderer.invoke`, `kill` über `ipcRenderer.send` — **zwei verschiedene IPC-Kanäle ohne
kanalübergreifende Ordnungsgarantie**. Wenn `start#2` den `kill#1` überholt:
`spawn A → (start#2:) kill A + spawn B → (kill#1:) kill B → term=null`. Ergebnis: sichtbarer Prompt
(von A vor dem kill), aber das pty ist tot → `term?.write(input)` läuft auf `null` ins Leere.

## Lösung
- **`kill` von `send` auf `invoke` (handle) umstellen** → `start` UND `kill` liegen auf DEMSELBEN
  IPC-Kanal und werden garantiert in **Absendereihenfolge (FIFO)** verarbeitet. Damit endet die
  Doppel-Mount-Sequenz deterministisch mit dem zuletzt gestarteten, lebenden pty.
- **onData/onExit härten:** Listener captured die lokale pty-Instanz `proc`; nur senden/nullen, wenn
  `term === proc`. Verhindert, dass ein bereits ersetztes pty Nachzügler-Daten ins neue Terminal
  schreibt oder `term` fälschlich nullt.
- **`term.focus()`** nach dem Start → Tastatur-Fokus sofort aufs Terminal.
- Cleanup-Reihenfolge (war schon korrekt): IPC-Listener entfernen → `kill()` → `term.dispose()`.

## Künftig vermeiden / Regel
- **Zusammengehörige Lifecycle-Befehle über denselben IPC-Kanal** schicken (alles `invoke` ODER alles
  `send`), wenn ihre Reihenfolge zählt — `invoke` und `send` sind NICHT gegeneinander geordnet.
- Nicht-idempotente externe Ressourcen (pty, Sockets) in React-Effekten müssen den **StrictMode-
  Doppel-Mount** überstehen (Dev mountet setup→cleanup→setup). Entweder FIFO-sicher machen (wie hier)
  oder die Instanz-Identität prüfen (`current === mine`). StrictMode NICHT blind entfernen — es deckt
  genau solche Bugs auf.
- „Theoretische" Review-Befunde zu Races im Zweifel ERNST nehmen und absichern, nicht abtun.

Verknüpft: [[index]] · [[node-pty-electron-windows-build]] · [[stop-abort-responsiveness]] · [[../concepts/agent-event-mapping]]
