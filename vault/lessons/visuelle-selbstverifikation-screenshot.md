---
area: infra
tags: [vision, screenshot, ui-verify, self-steering, playwright]
---

# Visuelle Selbst-Verifikation — Screenshot-Primitiv (Slice 1)

**Lücke:** Der autonome Loop verifiziert **Code** (Gate: typecheck/lint/Tests) und lässt den Reviewer
den **Diff lesen** — aber er **startet die App nicht und sieht das gerenderte Ergebnis nicht**.
`scripts/ui-verify.mjs` ist *strukturiertes* Sehen (`data-verify`-Invarianten), kein **Pixel-Urteil**
(„sieht es gut aus, Layout/Transparenz getroffen"). Das widerspricht der CLAUDE.md-Regel
„UI-Schritte: App wirklich starten und ansehen".

**Slice 1 (Fundament):** `scripts/ui-shot.mjs` + `npm run shot` — startet die gebaute Electron-App
headless via Playwright (`_electron`, gleiches Muster wie ui-verify: eigener `mkdtemp`-userDataDir,
`ELECTRON_RUN_AS_NODE` fürs Kind entfernt, Navigation über `[data-verify="tab-<id>"]`) und schreibt
PNG-Screenshots der Kern-Tabs (dashboard/selfsteer/gehirn) nach `.ui-shots/` (gitignored). Optional
`--out <dir>` und `--dark` (echter `dark-toggle`). Exit 0 nur bei ≥1 PNG (kein Falsch-Grün).

**Warum das das „Sehen" schließt:** Ein Desktop-/Fenster-Screenshot zeigt das **zusammengesetzte** Bild
(genau das, was live entsteht) — und ein vision-fähiges Modell (Opus) kann das PNG **lesen**. Damit ist
die Schleife *generieren → bauen → starten → Screenshot → anschauen* geschlossen, ohne offenes Shell
(der Self-Steering-Builder bleibt bewusst shell-frei, [[builder-verifiziert-via-gate-tool-kein-shell]]).
**Live bewiesen:** `npm run shot` erzeugt die PNGs, der Orchestrator hat `selfsteer.png` gelesen und das
Sprint-D-Layout (⚙ Erweitert, Auto-Verbessern-Primärbox) visuell bestätigt.

## Slice 2+4 — On-Demand-Vorschau in der Review-Queue
Statt *im Loop* zu schießen (würde jeden autonomen Lauf verlangsamen + die Schutzpfade/Autonomie anfassen):
**on-demand**, wenn der Mensch einen Queue-Eintrag öffnet — gleiches Bild (gleicher Branch-Code), null Last
auf autonomen Läufen, kein Eingriff in den Loop. Das ist die bessere Engineering-Wahl als „in-loop".
- `ui-shot.mjs --app <dir>`: App aus beliebigem gebauten Ordner starten (= Slice 4, Worktree-fähig).
- `scripts/ui-preview.mjs --branch <b>`: Worktree **INNERHALB des Repos** (`.preview-wt/`, gitignored) →
  so findet der Build node_modules per Verzeichnis-Auflösung-nach-oben → **keine OS-Junction, keine
  process.platform-Weiche im Skript** nötig. Baut → schießt via `ui-shot --app` → JSON auf stdout → räumt
  den Worktree im finally auf. Macht KEIN merge/commit (nur add/remove) — Nutzer-Repo/main unberührt.
- IPC `selfsteerPreview` spawnt das Skript als **electron-as-node-Kind** (Build/Launch blockiert den
  Haupt-Prozess NICHT), 180s-Timeout, liest PNGs via `pngToDataUrl` → dataURLs.
- **Reviewer-Fund (FAIL→PASS):** alle Vorschauen teilen den festen `.preview-wt`-Pfad → zwei parallele
  Klicks reißen sich gegenseitig den Worktree weg. Fix **zweistufig**: Renderer-Button bei laufender
  Vorschau für ALLE Einträge sperren **+** Modul-Lock `previewRunning` im IPC-Handler (robust, UI-bypass-fest).

Gate: verify **630**, `npm run shot` → 3 PNGs (live gelesen); `ui-preview.mjs` live (Wegwerf-Branch → 3 PNGs,
Worktree sauber entfernt). Reviewer PASS (nach Serialisierungs-Fix).
**Offen — Slice 3:** Vision-Reviewer-Runde (Opus liest das PNG, advisory) — braucht Bild-Input im Agent-Layer
(`runQuery` nimmt heute nur einen String-Prompt).
Verwandt: [[agent-native-ui-verify-playwright]] · [[mission-review-queue-branch-apply]] · [[gate-blind-fuer-neue-funktion-reviewer-faengt-crash]]
