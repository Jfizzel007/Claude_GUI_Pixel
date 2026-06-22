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

**Nächste Slices (Backlog):** (2) Screenshot in die Self-Steering-Review-Queue mitaufnehmen → man sieht
beim Freigeben *wie* es aussieht. (3) Vision-Reviewer-Runde (Opus liest das PNG) als advisory Urteil vor
`awaiting-review`. (4) Aufnahme aus dem Worktree des Laufs (nicht nur dem Haupt-Repo).

Gate: verify **630**, `npm run shot` → 3 PNGs (live gelesen). Reviewer PASS.
Verwandt: [[agent-native-ui-verify-playwright]] · [[mission-review-queue-branch-apply]] · [[gate-blind-fuer-neue-funktion-reviewer-faengt-crash]]
