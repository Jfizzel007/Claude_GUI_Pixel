---
area: infra
tags: [global, merke_global]
---

# Godot --headless beendet sich bei Script-/Parse-Fehlern NICHT mit Exit≠0

Bei `godot --headless -s script.gd` ist `$LASTEXITCODE` KEIN verlässlicher Gesundheitsindikator: Godot druckt `SCRIPT ERROR`/`Parse Error` nur auf stderr und beendet trotzdem mit 0. Verify-Skripte müssen daher den Output erfassen (`2>&1 | Out-String`) und zusätzlich auf Fehler-Marker scannen (`SCRIPT ERROR|Parse Error|ERROR: .*\.gd|Failed to (load|instantiate)`), sonst ist das Gate grün, obwohl das Spiel nicht startet. Hinweis: `--headless` impliziert in Godot 4 bereits `--display-driver headless` — daran ist nichts zu fixen.

Verknüpft: [[index]]
