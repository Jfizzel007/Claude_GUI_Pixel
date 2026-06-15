# Fähigkeiten — was die GUI heute kann

> Funktions-Inventar (für „was kann ich?" + Lückencheck beim Self-Steering). Stand 2026-06-15.

## Dashboard (Chat)
- Claude-Chat über Max-Abo (Agent-SDK), Tool-Aufrufe als grafische Blöcke, eingebettetes Terminal.
- **Regler (per Nachricht, persistiert):** Modell (Opus 4.8/Sonnet 4.6/Haiku 4.5) · Intelligenz/effort
  (Niedrig–Maximal) · Thinking an/aus · Permission-Modus · Arbeitsordner.
- **Agent im Dashboard:** im Agents-Tab eine Karte anklicken → Badge, Nachrichten laufen über dessen
  System-Prompt + Modell (bis „Normal").
- **Bild-Anhänge** (📎): Bilder anhängen, der Agent sieht sie per Read/Vision (Pfad-Referenz, kein base64-Blob).
- **In-process-PixelLab-Tools im Chat:** der gewählte Agent (z. B. `pixellab-meister`) kann `generate`/
  `rotate`/`animate` aufrufen (REST + Key bleiben im Main). Auto-erlaubt, ABER über die Werkzeuge-Ansicht
  echt abschaltbar. Erzeugte Sprites → `pixellab-out/run-*/`.
- **Maskottchen (Char-1):** 49-Frame-Animation, reagiert live auf Agent-Events + Sprechblasen. Pixel-Hintergrund.

## Gehirn (Vault)
- Viewer (Markdown + `[[Wikilinks]]` + Live-Watcher). **Graph-Ansicht** (Knoten/Kanten, Farbe nach area,
  Insights: Hubs/Wissenslücken/kaputte Links). **In-Tab-Editieren** + **„Merk-dir"** (Lesson/Daily Note).
- Abruf-Disziplin: Skill `gehirn` (`search_brain.py`), Index→grep→lesen.

## Self-Steering (G5.1–G5.5) — die GUI ändert ihren EIGENEN Code
- **Isoliert + mit Freigabe:** jeder Lauf in einem Git-Worktree; `main` bleibt unberührt bis Apply.
- **Drei Modi:** Einzelschritt · Mehrschritt (Planner zerlegt Ziel ≤5) · **autonom** (Decider entscheidet
  jeden Schritt, 1 Selbstkorrektur, Cap 8). Pro Schritt: Builder → Gate (verify+build) → adversarialer Reviewer.
- **Auto-Anwenden (Opt-in):** nur bei Reviewer-PASS und ohne Schutzpfade → abbrechbarer Countdown-Neustart.
- **Leitplanken erzwungen (nicht nur Prompt):** Secrets (`.env*`/`.mcp.json`) werden NIE angewandt;
  Schutzdateien (Self-Steering/Build) blocken Auto-Apply und verlangen beim manuellen Apply eine Bestätigung.
- Verlauf der Selbst-Änderungen (userData).

## Training (XP/Evals) — läuft echt aus der GUI
- **„Training starten"** im Tab → Backend-Pipeline im Main: Producer (Specialist) entwirft Spec → PixelLab-REST
  erzeugt das Sprite → **separater Judge** bewertet (Doer≠Judge). Live-Log (Producer/Judge), Score/Level
  (rollendes Fenster), Sparkline, Größe (B×H) + freie Hinweise je Auftrag.

## Agents / Skills / Ordner / Werkzeuge / TODOs / Notizen
- **Agents/Skills:** Katalog (Benutzer- + Projekt-Ebene). Spezialisten: `pixellab-meister`, `aseprite-meister`;
  Self-Steering-Rollen: `builder`, `reviewer`, `planner`, `decider`; `researcher`.
- **Ordner:** Projekte merken + als `cwd` laden. **Werkzeuge:** An/Aus-Schalter für Built-ins **und** die
  in-process-MCP-Tools (PixelLab) — deaktiviert = in jedem Rechte-Modus wirklich gesperrt. **TODOs/Notizen:** Markdown.

## Design / Plattform
- 4 Themes × Dark/Light = reiner Token-Wechsel. UI-Deutsch. Eine Codebase Win/Linux (OS-Weiche nur in `platform.ts`).

## Noch offen (Roadmap, siehe `vault/decisions/gehirn-architektur.md` + `Verbesserungen.md`)
- **Gehirn:** Index-First erzwingen, Auto-Write-back aus Self-Steering/Training, /dream als Skript, Graph-Retrieval.
- **Self-Steering robuster:** ipc.ts-Loop-Logik testen, echtes Rollback nach Apply (`merge --abort`/Pre-Merge-SHA), Audit-Trail.
- **Training:** objektive Metrik (sprite_diff) in den Score, held-out-Pool, Brain-Destillation.
- **Infra:** CI (win+ubuntu), `engines`-Pin, CSP, `:focus-visible`. **M7:** CachyOS-Validierung.
Verknüpft: [[app-brain/core]] · [[app-brain/architecture]]
