---
area: engine
tags: [selfsteer, builder, mcp, sicherheit, builder-exec, run_probe]
---
# Builder-Exec Stufe 1: read-only Probe-Kanal für den Builder (`run_probe`)

**Kontext/Auslöser:** Datenprojekt-Praxistest — der Builder konnte die neue Funktion bauen, aber **nicht empirisch
prüfen** (Spalten/JSON-Keys/Happy-+Error-Pfad); ein Mensch (Claude + Bash) musste das tun. Das Gate prüft nur
Bestehendes ([[lessons/gate-blind-fuer-neue-funktion-reviewer-faengt-crash]]). Stufe 1 schließt das **als Code**.

## Lösung
Ein zweites in-process-MCP-Tool **`run_probe`** (neben `run_gate`, FP.3): führt EINEN pro Repo human-
konfigurierten **READ-ONLY** Befehl im isolierten Worktree aus → der Builder kann sein NEU hinzugefügtes
Verhalten selbst inspizieren. Spiegelt das `run_gate`-Sicherheitsmodell 1:1. Simpler als `runGate`: **kein
npm-Vorrang** (immer genau dieser Befehl), `{ok,ran}` statt `{ok,gated}`.

## Schlüssel-Erkenntnis (sonst wäre es nutzlos gewesen)
`createSteerMcp` (run_gate) lief bisher **nur im agentic-Loop**. Der **inline „Ziel Mehrschritt"-Loop**
(agentic AUS) — genau der Modus aus dem Datenprojekt-Test — gab dem Builder **gar kein** Steer-MCP. Stufe 1
verdrahtet `createSteerMcp` deshalb **auch dort** (`ipc.ts`, einmal vor der Schleife → `mcpServers: builderMcp`
an der Builder-`runQuery`). Erst dadurch profitiert der reale Workflow. Lehre: **Capability dort verdrahten,
wo der Nutzer tatsächlich arbeitet — nicht nur im „schönen" autonomen Pfad.**

## Sicherheit (am Code erzwungen — Reviewer VERDICT PASS, 6 Garantien belegt)
- Tool-Schema `{}` (kein Modell-Input); `worktreeDir`+`probeCommand` per **Closure fixiert** → Befehl/Ort nie
  vom Agenten wählbar.
- **Nur der Builder** bekommt `mcpServers: builderMcp` (Reviewer/Decider/Chat nicht — Trennung über
  Tool-Registrierung, nicht `canUseTool`).
- **Bash bleibt gesperrt** (`BUILDER_DISABLED` unverändert) — `run_probe` ist eng, kein Shell.
- **Rein informativ:** `runProbe`-Ergebnis fließt NIE in `ok`/`gated`/Apply → kein neues Merge-Risiko.
- Default leer → `{ran:false}`, opt-in; Config in `userData/selfsteer-probes.json` (Ziel-Repo unberührt).
- „Read-only" ist Konvention (human-getippt) — und selbst ein Fehlgriff trifft nur den **wegwerfbaren Worktree**.

## Bewusst offen (Stufe 2)
Beliebige / agenten-vorgeschlagene Befehle mit Pro-Befehl-Freigabe. Stufe 1 = **ein fixer, human-getippter** Befehl.

## ✅ Live bewiesen (2026-06-21, Datenprojekt-Kopie, Einzelschritt)
Probe-Befehl `python Workflow/db_health.py --days 7` gesetzt → Einzelschritt mit additiver Mini-Änderung →
Builder-Transkript: `Read → Edit → 🔧 mcp__steer__run_probe → „✓ Probe ok (exit 0)"`. Der Builder rief das
**echte MCP-Tool** auf (kein Glob-Skript-Suchen), führte `db_health` read-only im Worktree aus (exit 0 → Daten
im Worktree vorhanden, kein „Tracker fehlt") und meldete die Ausgabe zurück. Gate (`verify_parity`) PASS,
Reviewer PASS. **Die Eigen-Verifikations-Lücke aus dem Datenprojekt-Test ist live geschlossen.**

**Befund aus dem Live-Test (warum testen zählt):** Der ERSTE Versuch meldete „no run_probe tool available" — der
**Einzelschritt**-Handler (`selfsteerStart`) ist ein **DRITTER** Builder-`runQuery`, der bei der Verdrahtung
fehlte (nur Mehrschritt-Loop + agentic waren dran). Fix `cbfa23e`: `createSteerMcp` auch dort. **Lehre: ALLE
Builder-Eingänge zählen, nicht nur der „Haupt"-Loop.** (Zudem zeigte das 📋-Copy-Format den Builder-Tool-Aufruf
nicht → `### Builder`-Abschnitt ergänzt, `e14fb95`.)

**Tiefere Tests (2026-06-21, alle live grün auf der Datenprojekt-Kopie):**
- **(A) Output-Nutzung:** Builder liest die Probe-**Ausgabe** und meldet den echten Wert (0 Abweichungen) — nicht nur exit 0.
- **(B) Fehler-Pfad:** Probe = `python -c "sys.exit(3)"` → Builder bekommt „Probe: exit ≠ 0" wörtlich, attribuiert korrekt (Probe-Befehl, nicht sein Code), **Lauf läuft durch, Gate grün** → rot ist rein informativ, blockiert nichts.
- **(A2/A3) Erzwungene Fehler abgefangen:** falscher Variablenname (`recon`) → Builder liest Code → nutzt `sr`; `sr[0]` auf leerer Liste → Builder **antizipiert** den IndexError per Reasoning → `if sr:`-Guard + `.get(…, '?')`. Die literale rot→fix-Schleife feuerte **nie, weil der Builder zu kompetent ist** (fängt Fehler durch Lesen/Reasoning ab).
- **Merksatz:** Alle **Komponenten** der Korrektur-Schleife sind einzeln belegt (Probe läuft, rot wird korrekt + nicht-blockierend empfangen [B], Builder handelt auf Output [A/A2/A3]) → das Netz greift, falls der Builder je doch falsch liegt. **Feature über alle Pfade wasserdicht.**

*Gate: verify 553 + test:ui 29 grün; unabhängiger Reviewer VERDICT PASS. Commits 2d2b745→e14fb95.
Verallgemeinert [[lessons/builder-verifiziert-via-gate-tool-kein-shell]] vom Gate-Schritt auf die Eigen-Probe.*
Verknüpft: [[lessons/gui-auf-fremd-projekten-faehigkeiten-grenzen]] · [[index]]
