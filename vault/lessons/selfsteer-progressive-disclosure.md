---
area: ui
tags: [self-steering, ux, progressive-disclosure, ui-verify]
---

# Self-Steering-UX: „⚙ Erweitert" + Primär-Pfad (Sprint D)

**Problem:** Der Nutzer fand Self-Steering kompliziert — „die 2 Scripts oben" (Gate-Befehl +
Probe-Befehl) plus Apply-Modus + Zeitplan standen als dauerhafter Wust im Kopf der View, vor dem
eigentlichen Knopf.

**Lösung (progressive Disclosure):** Die selten genutzte Konfiguration (Gate, Probe, Apply-Modus,
Zeitplan) in einen einklappbaren **„⚙ Erweitert"**-Block falten (Default eingeklappt). Der
Primär-Pfad bleibt: Ziel-Repo → **„🤖 Auto-Verbessern starten"** (nach oben gezogen) → Modus/Aufgabe.

## Bausteine
- **Auto-Aufklappen genau EINMAL:** `didAutoExpand`-Ref + Effekt auf `hasSavedConfig`
  (`gateCmd||probeCmd||applyMode==='pr'||schedule.enabled`) → öffnet den Block einmalig, wenn schon
  etwas konfiguriert ist, respektiert danach das manuelle Auf-/Zuklappen. Plus Badge (●) am Schalter,
  damit gesetzte Config im eingeklappten Zustand nicht „verschwindet".
- **`gateSuggestion` als Placeholder, NIE persistiert:** `SelfSteerTarget.gateSuggestion` kommt aus
  `readProjectProfile(repo).gateHints[0]` (nur Fremd-Projekt; GUI/no-repo = null) und landet
  AUSSCHLIESSLICH im `placeholder`-Attribut des Gate-Inputs. Speichern bleibt eine bewusste
  Nutzer-Aktion (`gateConfigSet`) — die Struktur erzwingt das (kein Schreibpfad), nicht nur ein
  Versprechen (vgl. [[leitplanke-als-code-nicht-prompt]]).

## ui-verify-Muster für gefaltete UI (wichtig)
Wird etwas hinter eine Disclosure gefaltet, müssen die Presence-Invarianten den Block ERST per echtem
Klick (`aria-expanded`-geführt, idempotent) aufklappen — und ihn **danach wieder einklappen**, bevor
ein layout-sensitiver Folge-Schritt kommt: ein offener Block verschiebt das Layout, und ein
`.click().catch(()=>{})` auf eine darunterliegende Zeile scheitert dann STILL (geschluckt) → der
Folge-Check bricht ohne Fehlermeldung. Hier brach so der Verlauf-Aufklapp-Test (reviewNote/Kopieren).
**Kein Produkt-Bug** — reine Test-Stabilität (Playwright-Actionability bei Layout-Shift).

Gate: verify **628**, test:ui **37** (neue „⚙ Erweitert-Schalter"-Invariante). Reviewer PASS (nur Nits).
Verwandt: [[design-tokens-theme-system]] · [[css-token-existenz-pruefen-nicht-verwendung]] · [[agent-native-ui-verify-playwright]]
