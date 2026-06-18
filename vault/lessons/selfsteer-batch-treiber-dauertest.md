---
type: lesson
area: infra
status: bestätigt
date: 2026-06-18
---

# Backlog-Treiber + Self-Steering-Dauertest

**Kontext:** Belegen, dass die Self-Steering-Engine auch über längere Zeit zuverlässig + sicher
läuft (User-Frage: „kann ich mich darauf verlassen?"). Vehikel: ein kleiner Batch-Treiber statt
eines einzelnen Langlaufs.

## Treiber (`scripts/selfsteer-batch.mjs` + `scripts/selfsteer-goals.txt`)
- Fährt das **Headless-CLI** (`out/cli/selfsteer-cli.cjs`, `build:cli`) **nacheinander** gegen
  fokussierte Ziele (eine Zeile = ein Lauf; `#`-Kommentare/Leerzeilen übersprungen).
- Args: `--minutes` (Gesamt-Budget, default 120), `--per-goal` (≤25), `--max-steps` (12),
  `--cwd`, `--goals`. npm: `selfsteer:batch`.
- **KEIN `--apply`** → kein Auto-Merge. Jeder Erfolg = `self-steer/*`-Branch + Audit
  (`.selfsteer-runs/*.json`, gitignored). `stdio:'inherit'` zeigt den CLI-Live-Output.

## Gelernt
- **Zeitbudget = Decke, kein Ziel:** 8 Ziele × ≤25 min, aber real **~53 min** (die meisten Ziele
  früher fertig). `--minutes 120` lief NICHT 120 min durch — der Treiber loopt nicht zurück, er
  arbeitet die Liste einmal ab. Für „echte N Stunden" bräuchte es eine längere/wiederholende Liste.
- **Quota-/Fail-Schutz:** `MAX_DRY=3` ergebnislose Läufe in Folge → früher Stopp (Rate-Limit /
  nichts-zu-tun). Greift, bevor man Kontingent in Leerläufe kippt.
- **Ehrlichkeit ist die wichtigste Beobachtung:** 3/8 Ziele lieferten **„nichts verifiziert"**
  statt erfundener Diffs — u. a. Tastatur-Bedienbarkeit + `prefers-reduced-motion`, die in 7.31b
  schon erledigt waren. Die Engine produziert keinen Pfusch, nur um „etwas" zu liefern.
- **Selbstkorrektur trägt über Stunden:** mehrere Schritte brauchten Versuch 2; ein gescheiterter
  Schritt (Ziel 6/Schritt 2) wurde übersprungen, der Lauf machte weiter und lieferte trotzdem.
- **Self-Steering findet echte Latenz-Bugs:** Ziel 1 (Hex→Tokens in `VaultGraph.tsx`) deckte auf,
  dass das Graph-Canvas **immer weiß-basierte Farben** nutzte (egal Light/Dark) → jetzt
  theme-abhängige Graph-Tokens in `tokens.css`. Token-Disziplin als Audit-Hebel, nicht nur Kosmetik.
- **Merge-Disziplin:** 5 Branches überlappten in Dateien (ChatView/OrdnerView) → **sequenziell
  `--no-ff` mergen**, danach EINMAL volles Gate (`verify` + `test:ui` = 401 + 10 grün), dann
  Worktrees junction-sicher entfernen (`cmd /c rmdir node_modules` zuerst) + Branches löschen.

**Verdikt:** Endurance bestanden — 8 autonome Läufe, 0 Abstürze, kein Auto-Merge umgangen, kein
Pfusch. Ergebnis: 5 saubere Verbesserungen nach `main`.

Siehe [[lessons/headless-apply-zweite-engstelle]] (Apply-Leitplanken), [[lessons/event-injektion-visual-demo]],
[[lessons/design-tokens-theme-system]], [[decisions/self-steering-gui-endstate]].
