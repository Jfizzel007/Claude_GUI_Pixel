---
area: engine
---

# Lesson: Projekt-Gehirn dem Arbeitsordner (cwd) folgen lassen — ohne den Selbst-Kern zu verlieren

**Kontext (7.19, Phase-4-Fundament):** Bis 7.7 injizierte der Dashboard-Kontext IMMER das **GUI-eigene**
`vault/index.md` (über `app.getAppPath()`-Kandidaten) — egal welcher Ordner gewählt war. Für den „Daily Driver
über *alle* Projekte" muss der Projekt-Index aber dem **gewählten Ordner** folgen. (Die CLAUDE.md des cwd lädt
das SDK schon automatisch — `settingSources`-Default; PLAN.md/vault des Fremd-Projekts NICHT.)

## Zwei getrennte Gehirne — unterschiedliches Verhalten
- **Selbst-Kern** (`app-brain/core.md`, `readAppBrainCore`) = was die App IST/kann → **immer** injiziert,
  unabhängig vom Ordner. Darf NIE verloren gehen (G4-Identitätskern). Unverändert.
- **Projekt-Gehirn** (`vault/index.md` + `PLAN.md`) = projekt-spezifisch → folgt dem cwd.

## Entscheidungslogik (rein + testbar): `resolveProjectBrain(cwd, home, exists)`
1. `<cwd>/vault/index.md` vorhanden → dessen Vault (+ `<cwd>/PLAN.md` als Pointer, falls da).
2. sonst `cwd === home` (= **kein Ordner gewählt**, Default-Start) → GUI-eigenes Gehirn als Heimatbasis.
3. sonst (gewählter **Fremd-Ordner OHNE Vault**) → keiner (nur Selbst-Kern + CLAUDE.md via SDK).

Der Knackpunkt war Fall 3 vs. 2: Ein *aktiv gewählter* Fremd-Ordner ohne Vault darf NICHT das GUI-Gehirn
bekommen (sonst Projekt-A-Lessons in Projekt B) — nur der unausgewählte Default (cwd===home) fällt auf die
Heimatbasis zurück. `home` = `app.getPath('home')`, identisch zum `currentCwd`-Initialwert → Default matcht.

## Muster, das sich bewährt hat
- **Entscheidung rein, IO dünn:** `resolveProjectBrain` bekommt `exists(absPath)→bool` injiziert → kein FS/
  Electron in `brain.ts`, alle 3 Zweige unit-testbar (Set aus „vorhandenen" Pfaden, `path.join` in Test UND
  Code → cross-platform). Die IO `readProjectBrain` (ipc.ts) wickelt nur `accessSync`/`readFileSync` + Fallback.
- **TOCTOU sauber:** nach `accessSync` das `readFileSync` in eigenem try/catch → verschwindet die Datei
  dazwischen, fällt es geordnet auf Fallback/„kein Index" durch (kein Crash).
- **Index-First gewahrt:** Es wird nur der **Index** eingespeist (gekappt via `INDEX_MAX_CHARS`) + ein
  **Pointer** auf PLAN.md — NICHT der PLAN-Inhalt. `composeBrainContext`-Erweiterung (`planPath`) ist
  rückwärtskompatibel (Default '' → bestehende Tests unverändert).
- **Chirurgisch:** `readBrainContext` hat genau einen Aufrufer (Chat-Send). Self-Steering/Training/Judge nutzen
  weiter `readAppBrainCore()` direkt → vom Umbau unberührt.

## Live verifiziert (2026-06-16)
Fremd-Projekt `Datenprojekt` gewählt → der Agent las **dessen** `vault/lessons` (outcomes/factors/ranks)
und fasste sie zusammen, nicht die GUI-Lessons. **Gelernt:** der cwd zeigte auf den `\vault`-Unterordner →
die Auto-Injektion (`<cwd>/vault/index.md`) greift dann NICHT (sucht `…\vault\vault\index.md`); der Agent fand
die Lessons stattdessen per Tool-Exploration des cwd. Für den vollen Effekt (Index als vorgeladene Karte +
PLAN-Pointer, ohne Explorations-Umweg) den **Projekt-Wurzel-Ordner** wählen, der `vault/` *enthält*. Beide Wege
liefern das Wissen; die Wurzel ist der schnellere. (Mögliche Folge-Idee: cwd, das direkt auf einen `vault/`- oder
Wissensordner zeigt, als Spezialfall erkennen — Backlog.)

Verknüpft: [[index]] · [[lessons/index-first-dashboard-kontext]] (7.7, der Vorläufer) ·
[[decisions/phase4-cockpit-reife-universelles-gehirn]] · [[decisions/gehirn-architektur]]
