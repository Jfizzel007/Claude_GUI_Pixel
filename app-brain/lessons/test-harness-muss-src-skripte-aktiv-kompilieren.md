---
area: infra
tags: [global, merke_global]
---

# Test-Harness muss src/-Skripte aktiv kompilieren

Ein Harness, der nur `tests/cases/test_*.gd` lädt, übersieht Compile-Fehler in Produktivcode (`src/`) → falsches Grün. Fix: vor der Testschleife rekursiv alle `res://src`-`.gd` per `load(path)` + `s.reload(true) != OK` prüfen (`GDScript.reload()` liefert bei Parse-Fehler ≠OK). Ebenso: Runtime-Fehler in `inst.call(method)` brechen den Call nicht ab — abstürzende Tests zählen sonst fälschlich als passed.

Verknüpft: [[index]]
