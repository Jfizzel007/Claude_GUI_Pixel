# Claude GUI Pixel

**Eine Desktop-App, mit der ich KI-Agenten an Code arbeiten lasse und ihre Änderungen prüfe, bevor ich sie übernehme.**

Ich wollte bei einer längeren Aufgabe auf einen Blick sehen, woran der Agent arbeitet, welche Dateien er geändert hat und ob der Code die Prüfungen besteht. Deshalb habe ich Chat, Terminal, Git-Vergleich und Freigaben in einer Electron-App zusammengebracht. Eine animierte Pixelfigur zeigt mir an, ob der Agent gerade liest, schreibt, ein Werkzeug aufruft oder auf ein Problem gestoßen ist.

[Builds für Windows und Ubuntu](https://github.com/Jfizzel007/Claude_GUI_Pixel/actions) · [Ablauf im Quellcode](src/main/selfsteer-agentic.ts) · [Tests für Git und Freigaben](src/main/selfsteer.test.ts)

![Dashboard mit Chat, Arbeitsordner, Rechten und zwei Agenten im Cross-Check](docs/screenshot-dashboard.png)

![Änderungsansicht mit geänderten Dateien und Git-Diff eines Demo-Projekts](docs/screenshot-aenderungen.png)

## So prüfe ich eine Änderung

Im Modus **Self-Steering** arbeitet der Agent in einer separaten Arbeitskopie des Git-Projekts. So kann ich während des Laufs im ursprünglichen Projekt weiterarbeiten.

1. **Planen.** Ein Agent liest den Projektkontext und legt den nächsten Arbeitsschritt fest.
2. **Umsetzen.** Ein zweiter Agent ändert die Dateien auf einem eigenen Branch im Git-Worktree.
3. **Prüfen.** Die App führt die für das Projekt festgelegten Prüfungen aus. Ein separater Agent bewertet anschließend die Änderungen im Diff.
4. **Entscheiden.** Ich sehe das Ergebnis und entscheide, ob ich die Änderung übernehme oder verwerfe. Standardmäßig gebe ich jeden Merge selbst frei. Für Einzelläufe gibt es einen Schalter, der eine Änderung automatisch übernimmt, wenn die Prüfungen bestanden sind und der Review-Agent zustimmt. Geschützte Dateien wie `package.json` oder die Ablaufsteuerung selbst sind davon ausgenommen.

Ein wichtiger Testfall ist für mich ein Konflikt mit einer zwischenzeitlichen Änderung im Hauptbranch. Dafür erzeugt die Testsuite ein temporäres Git-Repository mit eigener Arbeitskopie und prüft, ob der ursprüngliche Stand bei einem Konflikt erhalten bleibt.

## Was die App im Alltag leistet

- **Chat und Terminal.** Ich kann eine Sitzung wieder öffnen, Werkzeugaufrufe verfolgen und parallel im integrierten Terminal arbeiten.
- **Werkzeugfreigaben.** Für Planung, Umsetzung und Review sind unterschiedliche Werkzeuge vorgesehen. Eigene Werkzeuge binde ich über das Model Context Protocol (MCP) an.
- **Projektwissen.** Ich halte Entscheidungen und Erfahrungen in Markdown fest. Bei großen Verzeichnissen bevorzugt die App Einträge, die zur aktuellen Anfrage passen.
- **Projektwechsel.** Die App erkennt unter anderem TypeScript-, Python- und Godot-Projekte anhand ihrer Dateien und schlägt passende Prüfbefehle vor.

## Einstieg in den Code

| Frage | Dateien |
|---|---|
| Wie gelangen Agentenereignisse in die Oberfläche? | [SDK-Anbindung](src/main/agent.ts) und [Chatansicht](src/renderer/src/ChatView.tsx) |
| Wie kommunizieren React und Electron? | [Gemeinsame Typen](src/shared/agent.ts) und [Preload-Brücke](src/preload/index.ts) |
| Wie greifen Planung, Ausführung und Review ineinander? | [Ablauf](src/main/selfsteer-agentic.ts) und [Zustandsübergänge und Git-Operationen](src/main/selfsteer.ts) |
| Wie wird das Projektwissen ausgewählt? | [Kontextauswahl](src/main/brain.ts) und [Tests](src/main/brain.test.ts) |
| Wie teste ich die Oberfläche? | [Playwright-Prüfungen](scripts/ui-verify.mjs) und [Screenshot-Skript](scripts/ui-shot.mjs) |

## Lokal ausprobieren

Das Projekt ist für meinen eigenen Einsatz unter Windows 11 entwickelt. Die Oberfläche nutzt React und TypeScript, der Electron-Hauptprozess das Claude Agent SDK. Für eine lokale Installation werden Git, Node.js und npm benötigt. Die im Projekt verwendete Node-Version steht in [`.nvmrc`](.nvmrc). Für den Agentenbetrieb nutze ich eine bestehende Claude-Anmeldung.

Die Installation richtet die Git-Hooks dieses Projekts ein und baut das native Terminalmodul für Electron. Für erste Versuche mit Agenten empfehle ich eine separate Kopie eines Testprojekts.

```sh
npm ci
npm run verify
npm start
```

| Befehl | Was er ausführt |
|---|---|
| `npm run verify` | TypeScript-Prüfung, ESLint und Vitest |
| `npm run build` | Build von Hauptprozess, Preload und Oberfläche |
| `npm run test:ui` | Separater Test der gebauten Electron-App mit Playwright |
| `npm run shot` | Screenshots der App im lokalen Ordner `.ui-shots/` |

## Projektstand

Das Projekt ist eine persönliche Entwicklungsumgebung für einen einzelnen Nutzer. Die [GitHub-Actions-Konfiguration](.github/workflows/ci.yml) prüft den Code und baut die App unter Windows und Ubuntu. Die grafische Oberfläche unter Linux habe ich noch nicht im laufenden Betrieb validiert. Ein Git-Worktree trennt Änderungen am Code. Welche Befehle und Werkzeuge ein Agent ausführen darf, prüfe ich gesondert.
