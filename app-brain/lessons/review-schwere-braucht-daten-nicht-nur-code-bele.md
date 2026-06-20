---
area: general
tags: [global, merke_global]
---

# Review-Schwere braucht Daten, nicht nur Code-Belege

## Lesson

Bei Code-Reviews/Audits: Ein Code-Beleg (fehlende Idempotenz, kein Auto-Booking, kein Guard) belegt nur die **Möglichkeit** eines Fehlers. Die **Schwere/Dringlichkeit** (🔴 „aktiver/stiller Schaden ist eingetreten") ist eine **Daten-Aussage** — sie braucht einen Blick in die tatsächlichen Artefakte (DB/Tracker/Logs/State), nicht nur ins Skript.

**Vorfall (Datenprojekt, 2026-06-20):** Aus korrektem Code-Befund (pending-P/L wird von keinem Tool gebucht; `update_results_dual` nicht idempotent) auf „stiller Geldverlust" + Doppelbuchung geschlossen → als 🔴 eingestuft. Eine zweite KI prüfte `live_tracker_daniel.xlsx`: die Pending-Auflösungen **wurden** manuell gebucht (Kette sauber durchverkettet), Doppelbuchung **nie** eingetreten. Befund real, aber **latent** (🟡), nicht aktiv.

**Regel:**
- Code-Beleg → „kann passieren" (latentes Risiko). Daten-Beleg → „ist passiert" (eingetretener Schaden).
- Severity-Label (🔴/🟡) erst nach Daten-Check vergeben. Ohne Datenblick: „latent" schreiben, nicht „aktiv".
- „Noch nicht eingetreten" ≠ „sicher": wenn nur **manuelle Wachsamkeit** den Schaden bisher verhinderte, bleibt der Fix wertvoll — aber das ist eine Fragilitäts-, keine Schadens-Aussage. Sauber trennen.

Verwandt: [[doer-not-judge]] (wer Code liest ≠ wer Realität misst), [[index-first-retrieval]].

Verknüpft: [[index]]
