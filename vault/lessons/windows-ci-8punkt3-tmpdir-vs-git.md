---
area: infra
---

# Lesson: Windows-CI rot — git-Pfade NICHT gegen `os.tmpdir()` vergleichen (8.3-Kurznamen)

**Kontext:** Der CI (7.6) war auf **windows-latest** rot (ubuntu grün) — über mehrere Pushes, seit 7.23.
Ursache: EIN Test (`repoToplevel`), nicht der Produktivcode.

## Der Fehler
```
AssertionError: expected 'C:\Users\runneradmin\…' to be 'C:\Users\RUNNER~1\…\cgp-top-dDYu67'
```
- `os.tmpdir()` (Node) liefert auf dem Windows-CI den **8.3-Kurznamen** `C:\Users\RUNNER~1\…`, weil der
  Runner-Username `runneradmin` >8 Zeichen hat.
- `git rev-parse --show-toplevel` liefert den **Langnamen** `C:\Users\runneradmin\…`.
- `fs.realpathSync` **löst 8.3-Kurznamen NICHT auf** → beide Formen blieben verschieden → Assertion rot.
- Lokal fiel es nicht auf: kurzer Username → kein 8.3-Kurzname → beide Pfade gleich. **Windows-CI-spezifisch.**

## Fix
Beide Seiten über **dieselbe Quelle** vergleichen — nicht git-Pfad gegen Node-Pfad:
`expect(repoToplevel(sub)).toBe(repoToplevel(dir))` (beide via git → konsistente Pfadform). Der Produktivcode
war korrekt (git-Toplevel ist der richtige Pfad; alle git-Operationen damit funktionieren).

## Übertragbar
- **Nie einen git-/Tool-gelieferten Pfad direkt mit einem `os.tmpdir()`/Node-Pfad string-vergleichen** —
  auf Windows differieren 8.3-Kurz- vs. Langname; `realpathSync` reconciled das nicht. Entweder beide durch
  dasselbe Tool, oder nur Basenames/Existenz prüfen.
- **CI nach Pushes prüfen.** Ich hatte mehrere Pushes auf eine rote Windows-CI gemacht, ohne den Status zu
  sehen (`gh` war nicht eingeloggt). Disziplin: Status checken; bei rot zuerst fixen, nicht weiterbauen.
  (`gh auth login` einmalig → CI-Logs per `gh run view --log-failed` selbst abrufbar.)
- Die „Node 20 actions deprecated"-Warnung der CI ist nur ein GitHub-Action-Runtime-Hinweis (checkout/setup-node),
  nicht das App-Node-20 — harmlos, keine Fehlerursache.

Verknüpft: [[index]] · [[lessons/ci-workflow-scope-push]] (7.6 CI-Setup) · [[lessons/cjs-main-esm-dep-startfehler]] (Node-Versions-Falle) ·
[[lessons/self-steering-fremd-projekte]] (repoToplevel)
