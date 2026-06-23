# Fähigkeiten — was die GUI heute kann

> Funktions-Inventar (für „was kann ich?" + Lückencheck beim Self-Steering). Stand 2026-06-23.

## Dashboard (Chat)
- Claude-Chat über Max-Abo (Agent-SDK), Tool-Aufrufe als grafische Blöcke, eingebettetes Terminal (node-pty).
- **Regler (per Nachricht, persistiert):** Modell (Opus 4.8/Sonnet 4.6/Haiku 4.5) · Intelligenz/effort
  (Niedrig–Maximal) · Thinking an/aus · Permission-Modus · Arbeitsordner.
- **Agent im Dashboard:** im Agents-Tab eine Karte anklicken → Badge, Nachrichten laufen über dessen
  System-Prompt + Modell.
- **Bild-Anhänge** (📎): der Agent sieht sie per Read/Vision (Pfad-Referenz, kein base64-Blob).
- **Vier in-process-MCP-Tools im Chat** (echt über die Werkzeuge-Ansicht abschaltbar; Key/IO bleiben im Main):
  - **pixellab** (`generate`/`rotate`/`animate`) — z. B. für `pixellab-meister`; kostet Geld.
  - **codemap** (`find_symbol`/`file_imports`) — projektweites Code-Verständnis via `git grep` (async, friert
    das Cockpit nicht ein; STOP killt die Suche).
  - **measure** (`file_stats`/`list_dir`) — read-only Mess-Primitiven (v. a. Cross-Check-Faktencheck).
  - **gehirn** (`merke_global`) — schreibt eine Lesson ins globale Gehirn.
- **Cross-Check (Zwei-Agenten-Debatte):** Toggle an → A (Pragmatiker/Macher) und B (Systemdenker/Skeptiker)
  diskutieren ein Thema rundenweise, mit Faktencheck am Code und adaptiver Abschluss-Runde; danach Synthese.
  **Zwei Pixel-Figuren** zeigen die Sprecher. Das Debatten-Ergebnis wird an einen Einzel-Agenten übergeben,
  wenn man Cross-Check danach ausschaltet. Diskutanten sind read-only.
- **Änderungen-Panel:** git-Status/Diff der Chat-Edits + per-Datei-Rücknahme (async, Supersede-Guard gegen
  Refresh-Stampede). **Maskottchen (Char-1):** 49-Frame-Animation, reagiert live auf Agent-Events + Sprechblasen.

## Gehirn (Vault)
- Viewer (Markdown + `[[Wikilinks]]` + Live-Watcher). **Graph-Ansicht** (Knoten/Kanten, Farbe nach area,
  Insights: Hubs/Wissenslücken/kaputte Links). **In-Tab-Editieren** + **„Merk-dir"** (Lesson/Daily Note).
- **Lesson-Kandidaten** aus dem Chat (annehmen/editieren/verwerfen) + **Auto-Friction** (error-only): ein
  fehlgeschlagener Lauf legt automatisch einen rohen Reibungs-Kandidaten an (Mensch kuratiert).
- Abruf-Disziplin: `composeBrainContext` lädt core.md + Index (nicht den ganzen Vault). Skill `gehirn`.

## Self-Steering (G5.1–G5.5) — die GUI ändert ihren EIGENEN Code
- **Isoliert + mit Freigabe:** jeder Lauf in einem Git-Worktree; `main` bleibt unberührt bis Apply.
- **Drei Modi:** Einzelschritt · Mehrschritt (Planner ≤5) · **autonom** (Decider, 1 Selbstkorrektur, Cap 8).
  Pro Schritt: Builder → Gate (verify→build→gate:eval) → adversarialer Reviewer.
- **Mission-Ledger:** repo-skopiertes Cross-Session-Gedächtnis erledigter Schritte (gegen Amnesie); speist den
  Decider. **KEIN struktureller Auto-Merge:** Autonomie endet bei Branch-behalten/verwerfen.
- **Review-Queue:** fertige Läufe sammeln sich; Apply ist **manuell, pro Eintrag** (nie „Alle"), zeigt am
  Apply-Moment **„⚠ Neustart nötig" vs. „Ctrl+R reicht"** (Diff-Klassifikator). „Rückgängig" im Verlauf.
- **Vision:** On-Demand-Screenshot, wie die App auf einem Branch aussieht, + optionales advisory Opus-Urteil.
- **Leitplanken erzwungen:** Secrets (`.env*`/`.mcp.json`) NIE angewandt; Schutzdateien verlangen Bestätigung.

## Training (XP/Evals) — läuft echt aus der GUI
- **„Training starten"** → Producer (Specialist) entwirft Spec → PixelLab-REST erzeugt das Sprite →
  **separater Judge** bewertet (Doer≠Judge). Live-Log, Score/Level (rollendes Fenster), Sparkline, Größe + Hinweise.

## Agents / Skills / Ordner / Werkzeuge / TODOs / Notizen
- **Agents/Skills:** Katalog (Benutzer- + Projekt-Ebene). Spezialisten: `pixellab-meister`, `aseprite-meister`;
  Self-Steering-Rollen: `builder`, `reviewer`, `planner`, `decider`; `researcher`.
- **Ordner:** Projekte merken + als `cwd` laden. **Werkzeuge:** An/Aus für Built-ins **und** alle in-process-MCP
  (pixellab/codemap/measure/gehirn) — deaktiviert = in jedem Rechte-Modus gesperrt. **TODOs/Notizen:** Markdown.

## Design / Plattform
- 4 Themes × Dark/Light = reiner Token-Wechsel. UI-Deutsch. Eine Codebase Win/Linux (OS-Weiche nur in `platform.ts`).

## Noch offen (Roadmap, siehe `vault/decisions/gehirn-architektur.md` + `Verbesserungen.md`)
- **Werkzeuge:** PixelLab inpaint + Export (real nur generate/rotate/animate) · Skills im Tab schaltbar +
  Frontmatter-Fidelity (tools/effort).
- **Permissions:** merke_global + pixellab aus dem Auto-Allow hinter den Write/Edit-Prompt.
- **Gehirn:** Index-First weiter erzwingen, Auto-Write-back aus Self-Steering/Training, Graph-Retrieval.
- **Autonomie:** dem Decider wenigstens den Vault-Index geben (liest heute nur core.md über die Anfrage, nicht den Decider-Prompt).
- **Infra:** CI (win+ubuntu), `engines`-Pin. **M7:** CachyOS-Validierung.
Verknüpft: [[app-brain/core]] · [[app-brain/architecture]]
