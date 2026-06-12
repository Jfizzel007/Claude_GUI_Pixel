# Spec — Claude GUI Pixel

> Persönliches Claude-Code-Desktop-Cockpit im bunten Pixel-Art-Stil — **eine Codebase für
> Windows und CachyOS** — voller Funktionsumfang ohne Einschränkungen gegenüber der
> VS-Code-Extension, mit animierten Pixel-Charakteren, die live auf Agent-Events reagieren.

## Vision

Eine eigenständige Desktop-App, die Claude Code als Motor nutzt: Tippen im Terminal-/Chat-Panel,
Klicken im Interface drumherum. Alles sichtbar — Tool-Nutzung, Ordner, Permissions, Obsidian-Vault,
Agents, Skills. Obendrauf eine Pixel-Art-Stilschicht mit Charakteren, die den Agenten-Zustand
verkörpern. „Mein eigenes Interface ohne Einschränkungen, nach meinem Design."

## Für wen

Jfizzel007 persönlich (privat). GitHub-Repo privat: `https://github.com/Jfizzel007/Claude_GUI_Pixel`.
Evtl. später kostenlos öffentlich — keine Anforderung für jetzt.

## Architektur

- **Desktop-App: Electron + TypeScript — cross-platform** (Entscheidungen:
  [[vault/decisions/tech-stack-electron]] · [[vault/decisions/cross-platform-ein-codebase]]).
  Ein Tech-Stack für alles: Node-Hauptprozess trägt das Agent SDK, Renderer trägt UI + xterm.js.
  Läuft identisch auf Windows 11 und CachyOS (wie VS Code/Discord/Obsidian — auch Electron).
- **OS-Weiche an genau einer Stelle** (`platform`-Modul): Shell-Wahl (PowerShell ↔ bash),
  Pfad-Helper, OS-Eigenheiten. Nirgendwo sonst OS-Abfragen im Code.
- **Motor: Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`, TypeScript) über das **Max-Abo**
  (Login-Auth, kein API-Key) — Entscheidung: [[vault/decisions/integration-max-abo]].
- **Eventstrom:** Das SDK streamt jede Aktion (Denken, Text, Tool-Aufrufe, Ergebnisse, Subagenten).
  Dieser eine Strom speist drei Verbraucher: Chat-Verlauf (grafische Tool-Blöcke), Charakter-
  Animationen, Statusanzeigen. Konzept: [[vault/concepts/agent-event-mapping]].
- **Eingebettetes Terminal:** xterm.js + node-pty als echtes Shell-Panel (zusätzlich zum
  Claude-Chat) — Shell je nach OS (PowerShell/bash), beides in der App, stören sich nicht.

## Layout (Blaupause vom User, 2026-06-11)

- **Links Sidebar:** Dashboard · Gehirn (Obsidian) · Agents · Skills · Ordner · TODOs ·
  Notizen/zukünftige Projekte · **Training**.
- **Mitte:** großflächiger Bereich, im Hintergrund dezente Pixel-Art-Szene (Baum u. a. Deko);
  Chat-/Textverlauf läuft im Vordergrund darüber nach oben durch.
- **Unten:** Terminal-/Chat-Panel mit Eingabezeile.
- **Zwei Charaktere stehen auf der Oberkante des Terminal-Panels** und animieren nach Agent-Events
  (Charakter 2 perspektivisch für Subagenten-Aktivität), mit Sprechblasen.

## Kern-Features

1. **Ordnerwahl** für den Arbeitsbereich (Projektordner bis „ganzes System" — `C:\` bzw. `/`;
   bypass-artige Modi nur mit deutlicher Warnstufe).
2. **Permission-Schalter:** Modi (default / acceptEdits / plan / bypassPermissions) sichtbar
   umschaltbar.
3. **Tool-Übersicht mit An/Aus-Schiebern** — eingebaute Tools, MCP-Server, Skills; auch
   selbstgebaute. Deaktiviert = in der Session wirklich gesperrt.
4. **Sichtbare Tool-Nutzung** im Verlauf: jeder Read/Write/Bash/Web-Aufruf als grafischer Block
   (mindestens VS-Code-Extension-Niveau).
5. **Gehirn-Tab (Obsidian):** Vault visuell auswählen, lesen, Wikilinks navigieren; Claudes
   Vault-Schreibzugriffe sichtbar.
6. **Charaktere:** Zustands-Animationen (idle/think/read/write/tool/success/failure) +
   Sprechblasen-Kommentare. Assets via Aseprite-MCP vorproduziert, teils händisch.
7. **Training-Tab mit XP-System:** Spezialisten-Agents (user-level, projektübergreifend nutzbar)
   trainieren Tool-Nutzung in Eval-Schleifen; XP = Eval-Score, Level-Up = Schwelle dauerhaft
   geknackt; „Gehirn" des Agents = wachsende Lessons-/Skill-Datei. Konzept (inkl. ehrlicher
   Grenzen + Schutz vor Selbstbewertungs-Inflation): [[vault/concepts/xp-training-loop]].

## Look & Feel

- **Bunte Pixel-Art**, chunky Pixel-Schrift (Referenz: PixelLab-Banner-Typo).
- Artstyle-Richtung wie Milady-/RaidParty-Webdesign, aber **heller und bunter**.
- Charaktere: Chibi-/Anime-Figuren als Pixel-Art (Referenzbilder beim User).
- **Dark/Light-Toggle als reiner Paletten-Wechsel** — Design-Tokens von Anfang an, Layout bleibt.
- Design-Findung über **2–4 anklickbare HTML-Design-Richtungen** (PLAN-Schritt 2.1), User wählt.
- Referenz-Notizen: [[vault/sources/stil-referenzen]], [[vault/sources/pi-emote]],
  [[vault/sources/hermes-agent]].

## Stufenplan (grob — Details in PLAN.md)

1. **Stufe 1 = Erfolgskriterium „erster Abend":** Chat + sichtbare Tool-Nutzung + Ordnerwahl +
   Permission-Schalter. **Ohne Charakter.** (Jetzt auf Windows; auf CachyOS nach dem Umzug
   erneut validiert — Meilenstein 7.)
2. Pixel-Design-System (HTML-Entwürfe → Auswahl), Sidebar-Gerüst.
3. Tool-Schieber, Agents/Skills-Ansichten, TODOs/Notizen.
4. Obsidian-„Gehirn".
5. Charaktere + Animationen + Sprechblasen.
6. Training-Tab + XP-Loop; Charakter 2 = Subagenten-Visualisierung.
7. CachyOS-Umzug & Cross-Platform-Validierung.

## Constraints

- **Entwicklung ab sofort auf Windows 11**; Zweitplattform **CachyOS** nach der Installation
  (Meilenstein 7 validiert alle Stufe-1-Gates dort erneut). **Eine Codebase, kein Fork.**
- **OS-Spezifika nur im `platform`-Modul** (Shell, Pfade via `path.join`, Laufwerke) —
  per Gate durchgesetzt (grep-Probe auf verstreute `process.platform`-Abfragen).
- Zeilenenden LF erzwungen (`.gitattributes`) — verhindert CRLF-Chaos beim Plattformwechsel.
- Max-Abo (kein API-Key-Budget); Trainingsläufe sind tokenintensiv → bewusst dosieren.
- Versionierung: regelmäßig privat zu GitHub pushen; Commit nach jedem bestandenen Gate.
- UI-Sprache: Deutsch.

## Erfolgskriterien („fertig & gut")

- Stufe 1 läuft am ersten Abend auf Windows: Frage stellen → Antwort streamt, Tool-Aufrufe als
  Blöcke sichtbar, Arbeitsordner wählbar, Permission-Modus umschaltbar — ohne Absturz.
- **Cross-platform bewiesen:** Nach dem CachyOS-Umzug bestehen alle Stufe-1-Gates auch dort
  (Meilenstein 7), ohne Code-Fork.
- Kein Funktionsverlust gegenüber VS-Code-Extension im Alltag (Diff ansehen, Tools, MCP, Skills,
  Subagenten nutzbar).
- Charaktere reagieren live und korrekt auf echte Sessions (kein Zustand „hängt").
- Dark/Light wechselt nur Farben, nie Layout.
- Trainings-Loop erzeugt messbar bessere Artefakte (Eval-Score steigt über Läufe) — nicht nur XP-Optik.
