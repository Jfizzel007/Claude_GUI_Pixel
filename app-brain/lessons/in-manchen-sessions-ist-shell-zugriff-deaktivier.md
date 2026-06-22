---
area: infra
tags: [global, merke_global]
---

# In manchen Sessions ist Shell-Zugriff deaktiviert — Gate kann nicht selbst gelaufen werden

Es kann vorkommen, dass bash/PowerShell im Agent-Kontext deaktiviert ist; dann lässt sich `tools/verify.ps1` (Gate) NICHT selbst ausführen. Vorgehen: Änderungen sorgfältig per Code-Review gegenlesen (geänderte Datei komplett, Layout-/Positions-Mathematik nachrechnen, mit Grep prüfen ob Konstanten/Signaturen woanders verwendet werden und Tests betroffen sind), dann den User explizit den Gate-Lauf + Sichtprüfung anstoßen lassen. Ehrlich kommunizieren, dass Gate/Live-Optik nicht selbst verifiziert wurde.

Verknüpft: [[index]]
