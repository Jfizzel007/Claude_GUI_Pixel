---
area: engine
tags: [test, in-process-mcp, factory, esm-dynamic-import, hermetisch, naht, smoke]
---

# Die createXMcp-Bau-Naht hermetisch testen (nicht Built-Main-Smoke)

**Befund (aus einer Cross-Check-Debatte):** Die vier in-process-MCP-Factories (`createCodemapMcp`/
`createMeasureMcp`/`createGehirnMcp`/`createPixellabMcp`) bauen ihre Tool-Deskriptoren über
`await import('@anthropic-ai/claude-agent-sdk')` + zod (ESM-only). Die **reinen Helfer** (codemap.ts/
measure.ts/brain.ts) sind getestet — **nicht** aber dieser Bau-Pfad. Bricht ein dynamischer Import oder
lehnt das SDK ein zod-Schema ab, fällt die **ganze Werkzeug-Schicht des Agenten beim Start still aus**
(verify/build trügen). `gehirn-tools.test.ts` sagt das selbst: „createGehirnMcp … wird hier NICHT angefasst."

## Richtig dimensioniert: hermetischer vitest, KEIN Built-Main-Smoke
Erster Debatten-Vorschlag war ein Smoke, der das gebaute `out/main`-Bundle lädt (wegen vermeintlicher CJS/
asar-Realität). Am Code falsifiziert: **`asar: false`** (electron-builder.yml) → die CJS/asar-Bruchklasse
existiert im Produkt nicht; die Factories nutzen bereits korrekt `await import()` (dynamisch, node-versions-
unkritisch). Also reicht ein **hermetischer vitest** ([[../../src/main/tools-factory.test]]): jede Factory
einmal bauen + die registrierten Tool-IDs prüfen. Kein Login, kein Netz, kein Key — der Bau erzeugt nur einen
Deskriptor. „Eine Maschine, wo ein Unit-Test reicht" → der Unit-Test.

## Die zwei nicht-offensichtlichen Kniffe
- **Tool-IDs aus dem Deskriptor holen:** `createSdkMcpServer` gibt `{ type:'sdk', name, instance }`; die
  registrierten Tools stehen in **`instance._registeredTools`** (SDK-intern, gekeyt nach **Kurznamen** wie
  `generate`). Der Agent sieht sie als `mcp__<servername>__<kurz>`. Im Test die volle ID **rekonstruieren**
  (`mcp__${name}__${kurz}`) und gegen die exportierten `*_TOOL_IDS` vergleichen → prüft zugleich, dass
  **Server-`name` + Tool-Namen exakt zum Vertrag komponieren** (driftet der `name`, matcht canUseTool/
  disabledTools die laufende ID nie → echter Permission-Bug; der Test fängt ihn, weil `name` und `*_TOOL_IDS`
  zwei unabhängige Literal-Quellen sind).
- **Nicht-vakuum durch fail-loud:** benennt das SDK sein Interna um oder registriert die Factory nichts →
  `toolIdsOf` liefert `[]`, und weil alle `*_TOOL_IDS` non-empty sind, wird der Test **rot** (nicht still grün).
  Verifiziert: falscher Tool-Name, falscher Server-`name`, `tools:[]`, erfundene Erwartung → alle rot.

## Hermetik-Beleg
`createPixellabMcp`: `requireKey()`/mkdir nur in den Handlern, der `outDir`-String ist reine Pfad-Komposition.
`createGehirnMcp`: `writeGlobalLesson` nur im Handler. Frisches Sandbox als `root` bleibt nach dem Bau leer.

Gate: verify **653** (+4), test:ui **37**. Reviewer **PASS** (empirisch nicht-vakuum bestätigt).
Löst die Backlog-Idee aus [[cjs-main-esm-dep-startfehler]] ein. Verwandt: [[reducer-rein-aber-event-sequenz-bricht]] (verify-grün ≠ Laufzeit).
