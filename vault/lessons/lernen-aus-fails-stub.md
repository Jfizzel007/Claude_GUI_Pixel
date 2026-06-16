---
area: engine
---

# Lesson: Gescheiterte Läufe müssen eine Spur hinterlassen (Fehler-Stub statt stiller Verwerfung)

**Kontext (7.22b):** Ein Self-Steering-Lauf mit `completed === 0` wurde im Loop-Finalize still verworfen —
ohne Verlauf-Eintrag, ohne Stub (das in 7.17 notierte Audit-Loch). Damit ging genau das verloren, woraus man
am meisten lernt: **warum** ein Lauf scheiterte.

## Fix
Im `fin.discard`-Zweig **beider** Loops (`selfsteerStartLoop` + `-Agentic`) ein `writeBrainStub` (7.8-Infra)
mit `buildFailNote(reason, failedStepTitles)` als `note`. Outcome `gatefail`/`discarded` (aus `selfSteer.gateOk`,
gelesen **vor** `selfSteer = null`). Genau **ein** Stub pro Lauf (im Loop-Abschluss, nicht pro Schritt → kein Spam).

## Prinzip (übertragbar)
- **Erfolg UND Misserfolg protokollieren** — ein System, das nur erfolgreiche Läufe festhält, kann aus seinen
  Fehlern nicht lernen. Das Fehlermuster (Reason + welche Schritte/warum) ist die Lerngrundlage fürs `/dream`.
- **Bestehende Infra wiederverwenden** statt Sonderweg: `writeBrainStub`/`buildWritebackStub` (7.8) trugen das
  `note`-Feld bereits → die einzige neue Logik ist der pure `buildFailNote` + zwei Aufruf-Stellen.
- **Reihenfolge/Timing:** flüchtige Zustände (`gateOk`) lesen, BEVOR sie genullt werden; best-effort schreiben
  (try/catch) → der Stub-Write darf den Lauf nie stören.
- **Kein Doppel-Stub:** bei `completed===0` geht die Phase `running → idle` (nicht `awaiting`), der Discard-IPC-
  Handler (nur aus `awaiting`) läuft also nicht → keine zwei Stubs.

Verknüpft: [[index]] · [[lessons/auto-writeback-gehirn]] (7.8-Infra) · [[lessons/audit-trail-perstep-aufklappbar]] (7.17, das Loch) ·
[[app-brain/lessons/doer-not-judge]]
