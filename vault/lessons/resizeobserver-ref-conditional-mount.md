---
area: ui
---

# Lesson: ResizeObserver-Effekt (`[]`-Deps) hängt sich nie an, wenn das Ref-Element erst nach Async-Daten erscheint

**Symptom (Gehirn-Graph):** Beim ERSTEN Öffnen der Graph-Ansicht war der Vault-Graph verzerrt
(für `800×500`-Default gelayoutet); nach Toggle Seiten→Graph plötzlich korrekt.

## Ursache
`VaultGraph` maß die Containergröße per `ResizeObserver` in einem `useEffect(() => {…}, [])` (läuft nur
**einmal** beim Mount). Im Leerzustand (`data.nodes.length === 0`) gab die Komponente aber einen **anderen**
`<div>` **ohne** `wrapRef` zurück. Ablauf beim ersten Graph-Aufruf: Daten werden async geladen → erster
Render = Leer-Div ohne Ref → der Mount-Effekt findet `wrapRef.current === null`, `return` → ResizeObserver
**nie angehängt**. Daten kommen an → Re-Render mit Canvas+Ref, aber der `[]`-Effekt läuft **nicht erneut** →
`size` bleibt für immer auf dem `800×500`-Default. Erst Toggle = Re-Mount **mit** schon geladenen Daten →
Ref ab Mount da → korrekt gemessen.

## Fix
**Das Ref-tragende Container-Element IMMER rendern**, den Leer-/Lade-Zustand als **Kind** darin (statt eines
separaten Early-Return-Divs). So ist der Ref ab dem ersten Mount vorhanden, der ResizeObserver hängt sich an
und misst korrekt, bevor/sobald die Daten gezeichnet werden. Zusätzlich nur **echte (>0)** Messwerte
übernehmen (ein 0er-Messwert eines noch nicht gelayouteten Containers darf den Default nicht überschreiben).

## Verallgemeinert
- Effekte mit `[]`-Deps, die auf einen **bedingt gerenderten** Ref zugreifen, sind fragil: läuft der Mount
  vor dem ersten Erscheinen des Ref-Elements, hängt sich nie etwas an. Entweder den Ref-Knoten **stabil**
  (immer) rendern, oder den Effekt von einer Bedingung abhängig machen, die sich beim Erscheinen ändert,
  oder eine Ref-Callback nutzen.
- Verwandt: [[lessons/raf-loop-stale-closure-react]] (Loop-Effekt liest veralteten State).

## Nebenbei (gleicher Commit): „kaputte Wikilinks"-Fehlzähler
Der Graph zählte `[[…]]` in **Code-Beispielen** (`` `[[slug]]` ``, Fences) als kaputte Links (12 von 13
„kaputten" waren Doku-Beispiele). Fix: `extractWikilinkTargets` strippt vor dem Match Inline-Code + Fences.
Echte Links (nie backtickt, z. B. „Verknüpft: [[index]]") bleiben. Querverweise nach **außerhalb** des Vaults
(`app-brain/…`) als backtickten **Pfad** schreiben, nicht als `[[Wikilink]]` (der Vault-Graph kennt nur Vault-Seiten).

Verknüpft: [[index]] · [[lessons/raf-loop-stale-closure-react]] · [[lessons/debounced-autosave-flush-unmount]]
