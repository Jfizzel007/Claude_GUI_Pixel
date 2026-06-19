---
type: lesson
area: infra
status: bestätigt
date: 2026-06-18
---

# Eval-Suite härten = das Netz für mehr Autonomie spannen (7.32a)

**Prinzip:** Self-Steering ist genau so vertrauenswürdig, wie der **Gate eine Regression fangen würde**.
`npm run verify` beweist nur Logik (typecheck + lint + **reine** Unit-Tests). Die **einzige** Schicht, die die
echte, zusammengebaute App prüft, ist die `data-verify`/Playwright-Suite (`scripts/ui-verify.mjs`, eingehängt als
`gate:eval`). Jede nicht abgedeckte UI-Eigenschaft ist ein **blinder Fleck**, den Self-Steering grün kaputt machen
könnte. Darum: **mehr Eval-Abdeckung = höhere Autonomie-Decke** — Netz spannen, BEVOR die Leiter höher klettert
([[self-steering-gui-endstate]]). Self-Steering bleibt Werkzeug, kein Zwang (kleine, gate-abgedeckte, renderer-sichere
Änderungen delegierbar; Architektur/Visuelles/Engine-Leitplanken → Mensch, Schutzpfade blocken Auto-Merge).

## Inkrement 1 (10 → 15 Invarianten)
- **Nav-Invarianten gehärtet:** vorher prüften sie nur, ob `data-verify-tab` umschaltet. Jetzt: Tab flippte **UND**
  die View rendert ihren Kerninhalt (`[data-verify="gehirn|tools|ordner|todos|training"]`). Fängt „Tab öffnet, aber
  View crasht/leer" — was reine Unit-Tests prinzipiell verpassen (Assembly-/Integrations-Regress).
- Neu: Nachtläufe-Sektion rendert (7.27c abgesichert); Verlauf-Drawer öffnet per Toggle **+ Escape schließt**
  (sichert die 7.31b-Logik); Änderungen/Diff-Panel öffnet.

## Gelernt / Fallen
- **`data-verify`-Haken in JEDEN Render-Zweig setzen:** Views mit Lade-/Leer-/Normal-Return (GehirnView, TrainingView)
  brauchen das Attribut an **allen** Wurzeln, sonst flakt die Invariante, wenn die View in einem anderen Zustand rendert.
- **„Ehrlich vs. trivial-wahr" bewusst prüfen:** eine Invariante ist wertlos, wenn sie immer grün ist. Beispiel:
  „Chat nach Navigation vorhanden" ist trivial-wahr, weil der Chat via `hidden` IMMER gemountet ist (nicht conditional)
  — als *Vorbedingung* für die Toggle-Checks ok, aber kein echter Schutz. Neue Invarianten gegen genau das absichern.
- **Pflicht-Probe (Ehrlichkeitsbeweis):** eine Invariante temporär auf einen garantiert fehlenden Selektor zeigen →
  muss ✖ + **Exit 1** liefern (kein Falsch-Grün), danach exakt zurücksetzen. `gate:eval` läuft gegen das bestehende
  `out/` (kein Rebuild nötig, solange nur das Skript geändert wird) — schnelle Probe.
- **`waitForFunction(...).catch(()=>{})`-Muster:** der `catch` verschluckt nur den Timeout; der eigentliche `check`
  misst danach den echten DOM-Zustand → kein verstecktes Falsch-Grün, kein Warten auf den IPC-Roundtrip.
- **Attribute sind rein semantisch:** keine CSS-Regel zielt auf `[data-verify]` → kein Layout-/Dark-Light-Regress.

**Gate:** test:ui grün (15), verify grün (426), Ehrlichkeits-Probe Exit 1. Adversarialer Reviewer **PASS** (fuhr selbst
2 Bruch-Proben). Siehe [[lessons/agent-native-ui-verify-playwright]], [[lessons/eval-suite-als-gate-schritt]].

## Inkrement 2 (7.32b, 15 → 21)
Agents/Skills/Notizen-Tabs rendern Inhalt (`catalog-agents`/`catalog-skills`/`notizen`), **Job-Indikator im Leerlauf
abwesend** (`.jobind` rendert null), **Dark/Hell-Toggle** setzt/entfernt `body.dark` bei intaktem Layout (sichert das
„nur Paletten-Wechsel"-Versprechen aus [[lessons/design-tokens-theme-system]]). Muster identisch zu Inkrement 1
(data-verify-Haken + Bruch-Probe → Exit 1). Gate: test:ui grün (21), verify grün (429). Commit `bc737ac`.

## Inkrement 3 (7.32c, 21 → 22)
**Session-Persistenz** headless abgesichert (erstes „zustandsveränderndes" Eval): im Test eine Session via
`window.api.sessions.save(...)` injizieren → `page.reload()` → Verlauf-Drawer öffnen → prüfen, dass der Eintrag
(`.sessions__item-title`) da ist → wieder `remove`-n (kein Reststand; fremder `--user-data-dir` ohnehin isoliert).
Sichert „Sessions überleben Neustart" ohne Login. Muster: State über `window.api` injizieren statt LLM/Login.
Gate: test:ui grün (22), Bruch-Probe → ✖ 1/22 + Exit 1.
