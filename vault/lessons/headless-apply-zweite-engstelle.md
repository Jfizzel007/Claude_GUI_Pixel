---
area: engine
tags: [lesson, security, self-steering]
---

# Lesson: Jeder NEUE Apply-Eingang muss dieselben Leitplanken im Code erzwingen

**Kontext (7.25b/2):** Beim Headless-CLI ([selfsteer-cli.ts](../../src/main/selfsteer-cli.ts)) wurde ein
**zweiter** Apply-Pfad (`--apply`) gebaut, der den autonomen Lauf nach `main` mergt — parallel zum bestehenden
GUI-Apply ([ipc.ts](../../src/main/ipc.ts) `selfsteerApply`). Der erste Wurf rief `applyChange` **ohne** die im
GUI erzwungenen Leitplanken auf und nutzte `verdict !== 'fail'` statt strikt `=== 'pass'`.

## Der Fehler (vom adversarialen Reviewer gefunden, VERDICT FAIL)
Ein unbeaufsichtigter Nachtlauf hätte über `--apply`:
- **Schutzpfade** (`ipc.ts`, `selfsteer.ts`, `package.json`, …) auto-mergen können → die Autonomie ändert ihre
  **eigenen Leitplanken** (genau das Anti-Muster aus [[leitplanke-als-code-nicht-prompt]]).
- bei **Reviewer = `unknown`** (Stream-Abbruch / fehlende `VERDICT:`-Zeile) trotzdem gemergt — „nicht FAIL" ≠ „PASS".
- (Secrets waren faktisch durch `.gitignore` geschützt, aber die Code-Leitplanke fehlte trotzdem.)

## Fix
Headless-`--apply` = **unbeaufsichtigt** → so streng wie der GUI-**AUTO**-Apply (nicht der manuelle, der `force` kennt):
vier Guards **im Code** vor `applyChange`, Reihenfolge wie `ipc.ts`: `touchesSecrets` (nie) · `!gated` (echtes Gate
Pflicht, 7.23) · `verdict !== 'pass'` (strikt) · `touchesProtectedPaths`. **Kein** `--force` im CLI. Zusätzlich
`PROTECTED_PATHS` um die neuen Engine-Dateien erweitert (`selfsteer-agentic.ts`, `selfsteer-cli.ts`, `brain-fs.ts`).

## Übertragbar (die eigentliche Lehre)
- **Leitplanken gehören an die EINE echte Engstelle (`applyChange`/die mutierende Operation), nicht in den Aufrufer.**
  Solange sie im Aufrufer (GUI-Handler) leben, vergisst sie jeder NEUE Aufrufer (CLI, Scheduler, künftige Loops).
  Kandidat fürs nächste `/dream`: die Guards in `applyChange` selbst ziehen (mit `auto`-Flag) statt sie zu duplizieren.
- **Neue Eingänge zu einer sicherheitskritischen Operation immer gegen den bestehenden Pfad diffen** — „macht es
  dasselbe?" reicht nicht, es muss **dieselben Verbote** haben. Adversarialer Reviewer (Doer≠Judge) fand es; der Autor
  (ich) hatte es übersehen → Beleg, dass der separate Review vor jedem Commit kein Ritual, sondern Schutz ist.
- **Autonomie nie höher als das Sicherheitsnetz** ([[self-steering-gui-endstate]]): je weniger Mensch im Loop
  (headless > manuell), desto strenger die erzwungenen Leitplanken.

Verknüpft: [[index]] · [[leitplanke-als-code-nicht-prompt]] · [[self-steering-fremd-projekte]]
