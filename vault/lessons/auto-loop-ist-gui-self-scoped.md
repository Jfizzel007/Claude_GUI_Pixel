---
area: engine
tags: [selfsteer, autonomie, decider, scope]
---
# Auto-Loop (G5) ist per Design GUI-self-scoped — Fremd-Projekt liefert „DONE"

**Befund (2026-06-20):** Den autonomen Auto-Loop („Auto-Verbessern") testweise auf ein
Fremd-Projekt (`Kundenverwaltungsplattform_Ticketsystem`) gerichtet → Ergebnis jedes Mal
„Kein sicheres, offenes Ziel gefunden" (DONE), obwohl der Ordner korrekt gesetzt war
(Banner: „Ziel: … (Fremd-Projekt)").

**Root-Cause:** Der Decider-Prompt in [`ipc.ts` `chooseAutoGoal`](../../src/main/ipc.ts) sucht nach
einer **fest auf diese GUI verdrahteten** Checkliste: Pfade `src/shared` / `src/renderer/src/sprite`
/ `src/renderer`, Konzepte Design-Tokens / deutsche UI-Texte / Renderer-Views, Gate
`npm run verify` + `npm run test:ui`. Ein Fremd-Repo hat diese Pfade/Konventionen/Scripts nicht →
der Decider prüft brav per Grep/Read, findet nichts davon, gibt korrekt `DONE` aus. **Kein Bug.**

**Konsequenzen / Merksätze:**
- Der **autonome** Auto-Loop ist ein **Selbst-Verbesserer genau für diese GUI** (= End-Vision
  [[self-steering-gui-endstate]]), kein generischer „verbessere irgendein Projekt"-Agent.
- Die **manuellen** Self-Steering-Modi (`startAgentic`/`startLoop`/`start`, UI „Einzelschritt"/
  „Ziel") laufen dagegen gegen den **aktiven Ordner** (`targetRepo()` = git-Toplevel des cwd) und
  funktionieren **schon heute auf jedem Fremd-Projekt** — nur die autonome Ziel-WAHL ist GUI-gebunden.
- Wenn der Self-Repo „nichts findet": meist Erfolgs-Zustand (frisch poliert), nicht Defekt — die
  Fähigkeit ist da (4h-Lauf fand+fixte autonom einen env-abhängigen Test), es fehlt nur offenes
  sicheres Backlog.
- **Nicht wiederholen:** den Auto-Loop auf ein Fremd-Repo richten und Wirkung erwarten. Für
  Fremd-Code = manueller Modus. Für generische Autonomie müsste der Decider adaptiv werden
  (package.json-Scripts/Sprache erkennen) — bewusst geparkt.
