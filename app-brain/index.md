# app-brain — Zentrales Selbst-Gehirn der GUI

Wissen der App **über sich selbst** (projektunabhängig) — Fundament fürs Self-Steering (G5).
Getrennt vom Projekt-`vault/` (das ist das Gehirn des jeweils geladenen Projekts).

- [[app-brain/core]] — **Selbst-Kern** (Identität + Schichtung), wird bei jeder Dashboard-Anfrage **immer** geladen.
- [[app-brain/architecture]] — Codebase-Karte (Prozesse, IPC-Muster, Rezepte, Gate, Fallen).
- [[app-brain/capabilities]] — Funktions-Inventar (was die GUI kann) + offene Punkte.
- [[app-brain/lessons/index]] — **Globales Gehirn** (7.20): projektübergreifende Lessons, als „Index zuerst" in
  jede Dashboard-Anfrage eingespeist (egal welcher Ordner) — kompoundierendes Lernen.

**Abruf:** Kern ist immer da; Detail (architecture/capabilities) on-demand lesen — Memory-Store-Muster
(Index zuerst → gezielt). Pflege wie der Vault: großzügig schreiben, `/dream` räumt auf.
Plan & Begründung: `vault/decisions/gehirn-architektur.md`.
