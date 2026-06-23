---
area: engine
tags: [friction, rückkanal, transducer, push-statt-pull, error-only]
---

# Auto-Friction: error-only Push (der leere Kanal-Fix)

**Befund (aus einer Cross-Check-Debatte, am Code belegt):** Der Friction-/Reibungs-Kanal
(`vault/friction/`) war **nie befüllt** — der Ordner wurde nie angelegt. Ursache: Capture war
ein **manueller Pull** (4-Feld-Formular hinter „⚠ Reibung"). Im Moment der Frustration hält niemand
an und tippt vier Felder → das klassische Instrumentierungs-Loch. „Eine Woche nutzen" hätte dieselbe
leere Mappe produziert, weil der Mechanismus selbst Reibung ist.

**Fix — Push statt Pull, aber eng:** Bei einem fehlgeschlagenen Lauf schreibt das System automatisch
einen rohen Kandidaten (`buildAutoErrorFriction` in [[../../src/main/friction]], `captureErrorFriction`
in ipc.ts), eingehängt in den Chat-Send- UND Cross-Check-Error-Pfad.

## Die scharfen Designentscheidungen (alle aus der Debatte)
- **NUR `error` — nicht Deny/Abort/Restart.** Ein Deny ist das Gating, das *funktioniert* (korrektes
  Verhalten als Defekt zu loggen wäre falsch); Restart ist im Dev der Normalfall (+ war ein schon
  gefixter Bug). Diese als Friction zu pushen würde den **Kurator-Kanal vergiften** (der Mensch wird
  zum Müllsortierer). Präzedenz für error→Stub mit Null-False-Positives: [[lernen-aus-fails-stub]].
- **Dumm by design (kein LLM)** — reine String-Zuordnung des schon vorliegenden Kontexts
  (prompt/cwd/error). Anti-Goodhart: der Optimierer schreibt nicht seine eigenen Prüfungen.
  Erzwungen durch den dumb-guard-Test in `friction.test.ts`.
- **Best-effort + Anti-Spam:** komplett try/catch (ein Schreibfehler darf den Fehlerpfad nie brechen);
  identische Meldung < 60 s wird nicht doppelt festgehalten (der Auth-401-Retry-Storm war der Anlass).
- **Mensch bleibt Judge:** der Stub ist ein roher Kandidat im Gehirn-Tab; der Mensch kuratiert ihn zu
  einer echten Eval-Invariante. Push füllt nur den Kanal — die Kuration bleibt exogen
  ([[decisions/rueckkanal-nutzung-ins-netz-und-gehirn]]).

**Prinzip:** Ein Signal-Kanal, der manuelles Festhalten verlangt, bleibt leer. Push aus einem
**präzisen, false-positive-armen** Ereignis (error) schlägt eine Woche manuelles Sammeln — und ist
besser als ein verrauschter Push (Deny/Restart), der den Kurator begräbt. Erst den Kanal füllen,
dann aus Daten priorisieren — nicht aus einem 8-Tage-alten Backlog raten.

Gate: verify **635** (+1), test:ui **37**. Reviewer PASS.
Verwandt: [[lernen-aus-fails-stub]] · [[auto-lesson-vorschlag-ui]] · [[crosscheck-praemisse-zuerst-falsifizieren]] · [[selbst-diagnose-passiv-beobachtbar]]
