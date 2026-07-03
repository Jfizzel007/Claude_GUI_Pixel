---
area: engine
tags: [skills, slash-commands, chat, permissions, sicherheit, daily-driver, meilenstein]
---

# Decision: Skills im Dashboard-Chat — Scoping (Meilenstein „vollwertige Claude-Code-Oberfläche")

- **Datum:** 2026-06-27 · **Status:** umgesetzt (Commit `37e79e4`), Live-Gate (echter Skill-Aufruf mit Login) offen.
- **Kontext:** `Verbesserungen.md` → Meilenstein-Backlog (2026-06-24). Der Chat ignorierte Skills/„/dream",
  weil (a) das restriktive `tools:`-Array das `Skill`-Tool ausschloss und (b) keine `skills`-Allowlist gesetzt war.

## Entscheidung (Security-Scoping)
1. **`settingSources` bleibt UNGESETZT** = SDK-Default („alle Quellen", wie CLI). Das war schon immer so —
   CLAUDE.md/Settings luden bereits. KEINE Änderung an diesem Verhalten in diesem Schritt (Regressionsschutz).
2. **Skills opt-in, kuratiert, in-memory:** `enabledSkills` (ipc.ts) startet LEER — wie der Bash-Seed.
   Werkzeuge-Ansicht listet entdeckte Skills (`~/.claude/skills` + `<cwd>/.claude/skills`, dedupe) als
   `kind:'skill'` mit id-Namensraum `skill:<name>`; `setEnabled` validiert gegen real existierende Skills.
   Bewusst **kein `skills:'all'`** — kein offenes Tor; pro Skill ein menschlicher Klick.
3. **`Skill`-Tool prompt-frei, Aktionen bleiben gated:** Skills nicht-leer → `Skill` in `tools`+`allowedTools`
   ([agent.ts](src/main/agent.ts) `buildToolOptions`). Der Skill-Aufruf lädt nur Instruktionen; alles, was der
   Skill dann TUT (Write/Edit/Bash/gehirn/pixellab), läuft unverändert durch `canUseTool`/Permission-Modus →
   „Mensch=Judge" hält (z. B. /dream-artige Memory-Writes prompten im default-Modus).
4. **Inline-Shell-Härtung best-effort:** `managedSettings: { disableSkillShellExecution: true }` nur wenn
   Skills aktiv. Ehrlich: managedSettings ist restrictive-only-gefiltert — wird der Schlüssel gedroppt, bleibt
   die Opt-in-Allowlist die primäre Leitplanke (Mensch schaltet nur vertraute Skills frei).
5. **Leer = byte-gleich zu vorher:** ohne freigeschaltete Skills ist der Options-Satz identisch (per Test
   fixiert) — Skills sind dann strukturell unbenutzbar, nicht nur versteckt.

## Gate
verify grün (671, +3 `buildToolOptions`-Skills-Tests) · test:ui **47/47** an der echten App (neue Invariante:
Skills-Sektion rendert) · **adversarialer Reviewer (Doer≠Judge) über den 4-Commit-Block: VERDICT PASS** —
alle Sicherheits-Kernfragen am Code belegt (SHELL_META-Vollständigkeit per 23 eigener Bypass-Proben,
Key-Extraktion, kein Cross-Check-/bypass-Leck, run_probe closure-fixiert, Skills-Regression byte-gleich,
setEnabled dicht, Export O(1)). 2 niedrige Befunde umgesetzt/entschieden: **N1** settle fail-closed
formuliert (unbekannte Decision-Werte → deny) · **N2** run_probe läuft auto-allow im LIVE-Repo — bewusst
hingenommen (Befehl 100 % menschlich fixiert, abschaltbar, unkonfiguriert = No-Op; Werkzeuge-Beschreibung
warnt jetzt explizit „läuft ohne Nachfrage — nur lesende Befehle eintragen").

## Offen
- **Live-Gate:** Skill freischalten (z. B. `gehirn`) → Chat-Auftrag, der ihn zieht → Skill-Tool-Block sichtbar +
  Aktionen prompten. Braucht Login/echte Session → User.
- Getippte `/command`-Expansion (`.claude/commands/`) ist ein CLI-Mechanismus, KEIN Teil der `skills`-Option —
  live prüfen; ggf. Folge-Schritt (`supportedCommands()`-Anzeige im Composer).
