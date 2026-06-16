---
area: infra
---

# Lesson: Die UI-Eval-Suite als opt-in Gate-Schritt — die App bewacht ihre eigene Qualität beim Selbstumbau

**Kontext (7.24):** Self-Steering konnte Code ändern, der `npm run verify`+`build` grün lässt, aber die **UI
kaputt** macht (Tests decken nicht alles ab). Die headless-UI-Eval (7.18, `scripts/ui-verify.mjs`) gab es schon —
sie war nur nicht Teil des Self-Steering-Gates.

## Lösung: ein optionaler `gate:eval`-Schritt
- `deriveGateSteps` (7.23) hängt **nach** `build` ein `['run','gate:eval']` an — **nur falls das Ziel-`package.json`
  ein `gate:eval`-Skript hat**. Die GUI definiert `gate:eval = node scripts/ui-verify.mjs`. Fremd-Projekte ohne
  → Schritt entfällt (kein Crash). Jedes Projekt kann so eigene Extra-Checks opt-in machen.
- **Reihenfolge zählt:** `gate:eval` läuft NACH `build`, weil die UI-Eval das gebaute `out/` startet. Darum
  `gate:eval = node scripts/ui-verify.mjs` OHNE eigenen Build (den macht der Gate-Build-Schritt) — kein Doppel-Build.
  `test:ui` bleibt der manuelle Einstieg MIT Build.
- **Nicht in `verify`/CI** einhängen (braucht ein Display) — bewusst getrennt (vgl. [[lessons/agent-native-ui-verify-playwright]]).

## Warum das sicher + ehrlich ist
- **Ehrlichkeits-Kette (empirisch per Live-Probe bestätigt):** gebrochene Invariante → `ui-verify` `process.exit(1)`
  → `npm run gate:eval` exit≠0 → `runGate` close-Handler (`code!==0`) → `{ok:false}` → Gate rot → Schritt nicht
  angewandt → `main` unberührt. Ein eingeschleuster Fake-Tab machte den Lauf nachweislich rot.
- **`waitForFunction(...).catch(()=>{})` ist sicher**, WEIL danach ein hartes `check(getAttribute === tab)` den
  echten Zustand liest — ein kaputter Tab wird so trotzdem rot (das `.catch` schluckt nur das Warte-Timeout, nicht
  die Prüfung).
- **Isolierte Electron-Instanz** (`--user-data-dir=<temp>`) → stört die laufende App / den self-steernden Prozess nicht.

## Übertragbar
- **Selbstmodifizierende Systeme brauchen einen Eval, den die Modifikation grün halten MUSS** — sonst ist
  „kann sich ändern" nicht „ändert sich *sicher*". Den Eval an die EINE Engstelle (Gate) hängen, nicht nur als
  Konvention.
- **Opt-in über eine Skript-Konvention** (`gate:eval`) hält es generisch (Fremd-Projekte brechen nicht) und
  erweiterbar (Suite wächst durch mehr Invarianten in einer Datei).

Verknüpft: [[index]] · [[lessons/agent-native-ui-verify-playwright]] (7.18, die Eval selbst) ·
[[lessons/self-steering-fremd-projekte]] (7.23, deriveGateSteps) · [[decisions/self-steering-gui-endstate]]
