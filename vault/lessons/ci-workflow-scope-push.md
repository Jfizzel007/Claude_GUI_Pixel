---
area: infra
---

# Lesson: GitHub-Workflow-Dateien brauchen `workflow`-Token-Scope — Web-Commit als Workaround

**Problem:** `git push` einer `.github/workflows/*.yml`-Datei wurde vom GitHub-**Server** abgelehnt:
`refusing to allow a Personal Access Token to create or update workflow ... without 'workflow' scope`.
Normale Code-Dateien gingen mit demselben Token durch — die Sperre gilt **spezifisch für Workflow-Dateien**.

**Ursache:** Der HTTPS-PAT hat keinen `workflow`-Scope. Die Regel betrifft nur PAT/OAuth-Token. Andere
Wege auf dieser Maschine zu: SSH (kein Key hinterlegt → `Permission denied (publickey)`), `gh`-CLI (nicht
installiert).

**Lösung (gewählt):** Datei im **GitHub-Browser** anlegen (*Add file → Create new file* → Pfad
`.github/workflows/ci.yml` → Inhalt → *Commit directly to main*) — Web-Commits dürfen Workflow-Dateien.
Danach lokal synchronisieren: erst die untracked lokale Kopie löschen (`rm .github/workflows/ci.yml`),
dann `git pull --ff-only` (sonst „untracked working tree files would be overwritten").

**Alternativen:** PAT um `workflow`-Scope erweitern · SSH-Key einrichten · `gh` installieren + authen.

**Fürs nächste Mal:** Soll ich Workflow-Dateien aus der Session pushen, VORHER klären, ob der Token den
`workflow`-Scope hat — sonst direkt den Web-Commit-Weg vorschlagen statt am Push zu scheitern. Den Commit,
der die Workflow-Datei enthielt, sauber via `git reset --soft` + Unstage aus der lokalen History nehmen,
damit der Rest pushbar bleibt.

Verknüpft: [[index]] · [[lessons/git-commit-message-powershell]]
