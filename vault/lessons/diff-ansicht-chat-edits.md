---
area: engine
tags: [diff, git, chat, source-control, daily-driver, ui, gate, live-test]
---

# Lesson: Diff-Ansicht für Chat-Edits (7.12 / P3)

- **Datum:** 2026-06-15
- **Kontext/Auslöser:** PLAN 7.12 (Decision [[decisions/cockpit-daily-driver]]). Der Chat-Agent editiert
  Dateien direkt im Arbeitsordner (`currentCwd`) — bisher ohne Möglichkeit, die Änderungen zu sehen oder
  zurückzunehmen. Ziel: eine Source-Control-Ansicht wie in VSCode, auf den Chat-Arbeitsordner.
- **Gilt für (Rolle/Bereich):** engine + ui — git-Working-Tree-Review im Chat.

## Umsetzung
- **`src/main/gitwork.ts`** — working-tree-fokussiert (bewusst NICHT der Worktree/Branch-Ansatz von
  [selfsteer.ts](src/main/selfsteer.ts), weil der Chat den LIVE-Ordner editiert): pure `parseStatus`
  (`git status --porcelain` → strukturierte Liste, testbar) + dünne git/fs-IO `isGitRepo` / `changedFiles`
  / `fileDiff` / `discardFile`. Diff pro Datei: getrackt → `git diff HEAD -- <datei>`, untracked →
  `git diff --no-index /dev/null <datei>` (komplett als „neu"). **Rücknahme** = `git checkout HEAD -- <datei>`
  (modified/deleted) bzw. pfadgeprüftes Löschen (untracked, muss innerhalb cwd liegen).
- **IPC/preload** `window.api.git` (changes/fileDiff/discard) auf `currentCwd`. **UI:** „Änderungen"-Panel
  (Topbar-Toggle in [ChatView.tsx](src/renderer/src/ChatView.tsx)) — Datei-Liste mit Status-Badge (M/A/D/U/R),
  Klick zeigt den Diff der **wiederverwendeten** [DiffView](src/renderer/src/DiffView.tsx), per-Datei „↩"
  mit Bestätigungsleiste. Kein Git-Repo / keine Änderungen → klare Meldung.

## Sicherheit
- Rücknahme ist **destruktiv** (setzt auf letzten Commit zurück / löscht neue Dateien) → **pro Datei +
  Bestätigung** im UI (kein „alles verwerfen"). Untracked-Löschen ist **pfadgeprüft** (resolve innerhalb cwd,
  kein `../`-Ausbruch). Anders als selfsteer (isolierter Worktree, ganzer Diff verwerfbar) arbeitet das hier
  am Live-Ordner — deshalb die feinere, bestätigte Granularität.

## Gate / Live-Befund (wichtig fürs nächste Mal)
- `npm run verify` grün (**277**, +6). Kern: **Integrationstest mit echtem Temp-git** (`gitwork.test.ts`) —
  commit → modify → `changedFiles` zeigt es → `fileDiff` zeigt den Diff → `discardFile` setzt zurück →
  `changedFiles` leer; untracked → Diff zeigt „+", `discardFile` löscht; `../`-Rücknahme verweigert.
  (Gotcha: nach `checkout` hat die Datei via git `core.autocrlf` CRLF → Inhalts-Assertion zeilenende-agnostisch.)
- **Live:** Panel-Shell bestätigt (Toggle, Header, „Kein Git-Repo"-Zustand auf Home-cwd).
- **⚠️ Live-Test-Grenze:** Der „mit-Änderungen"-Pfad durchs Panel ließ sich NICHT live treiben — den
  Chat-`cwd` auf ein Git-Repo zu setzen geht nur über den **nativen Ordner-Dialog**, und der ist per
  Screenshot-Automation auf dem **Multimonitor (7040px breit)** nicht zuverlässig zu bedienen (getippter Pfad
  wird im Folder-Picker nicht ins Feld übernommen). Konsequenz: Diff/Rücknahme-Logik ist deterministisch
  bewiesen (Integrationstest), die UI-Verdrahtung review- statt live-geprüft.
- **⭐ Folge-Idee (live-testbar + bessere UX):** im Ordner-Tab den cwd per **Pfad-Eingabe** setzbar machen
  (statt nur nativem Dialog) → dann sind cwd-abhängige Features (Diff-Panel) auch per Screenshot-Automation
  live prüfbar. Kandidat für 7.13/Backlog.

Verknüpft: [[index]] · [[decisions/cockpit-daily-driver]] · [[lessons/chat-sessions-multiturn-persistenz]] · [[lessons/bash-werkzeug-im-chat]] · [[lessons/gui-gate-screenshot-automation-windows]]
