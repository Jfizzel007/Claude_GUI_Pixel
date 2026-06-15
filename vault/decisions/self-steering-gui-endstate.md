# Entscheidung: Self-Steering-GUI als End-Vision

- **Datum:** 2026-06-15
- **Status:** beschlossen (Richtung) / in Umsetzung

## Kontext
Die End-Vision des Projekts: eine GUI, die sich **selbst verbessert** — das zentrale Selbst-Gehirn
(`app-brain/`) + das Projekt-Gehirn (`vault/`) speisen einen Self-Steering-Loop, der eigenen Code
plant, baut, prüft und (nach Freigabe) anwendet. Diese Seite hält den Zielzustand fest, auf den die
Roadmap zuläuft (verlinkt von mehreren Stellen als `[[self-steering-gui-endstate]]`).

## Zielzustand (woran „fertig" gemessen wird)
1. **Zweischichtiges Gehirn wirkt:** Selbst-Kern immer geladen (G4), Index-First erzwungen, Retrieval
   über grep+Graph, **Auto-Write-back** aus Self-Steering/Training, `/dream` pflegt den Vault.
2. **Self-Steering vertrauenswürdig:** Ziel → Plan → Builder → Gate → adversarialer Reviewer (Doer≠Judge),
   isolierter Worktree, **harte Leitplanken** (Secrets/Schutzpfade erzwungen), echtes Rollback nach Apply,
   belastbarer Audit-Trail, getestete Loop-Logik.
3. **Training macht Spezialisten messbar besser** (objektive Metrik + held-out + Brain-Destillation),
   und das Gelernte fließt ins durchsuchbare Gehirn zurück.
4. **Cockpit-Reife:** alles sichtbar/schaltbar (auch kostenpflichtige Tools), Chat nicht durch
   Hintergrund-Jobs blockiert, Cross-Platform (M7 CachyOS) per CI abgesichert.

## Begründung
Reihenfolge folgt dem Grundsatz **„die Autonomie-Leiter nicht höher bauen als das Sicherheitsnetz
trägt"**: erst Durchsetzung (Leitplanken als Code, nicht Prompt), Tests des Kerns und Rollback — dann
mehr Autonomie/Features. Das Kernmuster der Audits ist „versprochen ≠ erzwungen"; der Endzustand ist
erreicht, wenn jede Leitplanke einen Test hat, der ihre Umgehung beweist-und-scheitert.

## Konsequenzen
Self-Steering bleibt bis dahin **Opt-in mit menschlicher Freigabe**. Die priorisierte Roadmap dorthin
steht in `Verbesserungen.md` (Phasen 1–4). Status der Stufen + Belege: [[gehirn-architektur]].

Verknüpft: [[index]] · [[gehirn-architektur]] · [[app-claude-gui-pixel]]
