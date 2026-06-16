---
area: engine
---

# Lesson: Agent-native Schreib-Seite via in-process-MCP — und die reservierte-Dateinamen-Falle

**Kontext (7.22):** Das globale Gehirn (7.20) konnte gelesen, aber nicht bequem beschrieben werden. `merke_global`
(`mcp__gehirn__merke_global`) gibt dem Chat-Agenten „merk dir das projektübergreifend": schreibt eine Lesson
nach `app-brain/lessons/` (+ Index) — aus JEDEM Projekt, da das Ziel das GUI-Repo ist (nicht der cwd).

## Muster (mirror `createPixellabMcp`)
- **Pure Builder** in `brain.ts` (`buildGlobalLesson`, `globalLessonRelPath`, `appendGlobalIndexLine`) → ohne
  FS/Electron testbar.
- **Thin IO** `writeGlobalLesson(lessonsDir, …)` in `gehirn-tools.ts` (fs) → mit Temp-Ordner integrationstestbar.
- **MCP** `createGehirnMcp(lessonsDir)`: SDK+zod **dynamisch** importiert (ESM-only; statischer Import = ERR_REQUIRE_ESM im CJS-Main).
- **Wiring** in `ipc.ts` an 4 Stellen, alle mit pixellab als Vorbild: `mcpServers` (immer mounten wenn aktiv),
  `canUseTool` (auto-allow, aber `disabledTools` VOR dem Allow prüfen → Werkzeuge-Schalter greift echt),
  `toolsList` (Katalog), `toolsSetEnabled` (known-Check). Schreibziel = `appBrainLessonsDir()` (app.getAppPath()-
  Kandidaten wie `readGlobalBrainIndex`).

## Der Bug, den der Reviewer fing (Doer≠Judge zahlt sich aus)
Ein Schreib-Tool, dessen **Dateiname aus Agent-Input** abgeleitet wird (`slugify(title)+'.md'`), kann mit einer
**Sonderdatei** kollidieren: Titel „index" → `index.md` → der Lauf hätte den **kuratierten globalen Index**
mit dem Lesson-Body **überschrieben** (stiller Datenverlust). Pfad-Traversal war dank `slugify` (kollabiert
`/ \ .` zu `-`) ausgeschlossen — aber die **Reserved-Name-Kollision** nicht.
- **Fix:** reservierten Slug umlenken (`index` → `index-lesson`) + Test über alle Casing-/Whitespace-Varianten
  UND ein Integrationstest, der beweist, dass ein vorhandener `index.md` erhalten bleibt.
- **Verallgemeinert:** Bei jedem Tool, das aus Input einen Dateinamen baut, NICHT nur Traversal prüfen, sondern
  auch **Kollision mit Spezial-/Index-/Config-Dateien** im selben Ordner. Same-Slug-Kollision mit einer
  *gewöhnlichen* Datei = gewolltes Update (ok, sofern der Index idempotent bleibt) — die *Sonderdatei* ist die Falle.

## Idempotenz
`appendGlobalIndexLine` prüft `includes('[[slug]]')` (mit beiden Klammern → kein Teilstring-Fehlalarm, `[[cache]]`
≠ Teil von `[[cache-ttl]]`). Gleicher Titel zweimal → Datei überschrieben (Update), genau **ein** Index-Bullet.

## Live-Grenze
Der Agent-Aufruf von `merke_global` im echten Chat (braucht Login) wurde nicht live getrieben; Schreiblogik +
Wiring sind voll getestet/reviewt, die Cross-Projekt-Sichtbarkeit ist 7.20 (separat bewiesen).

Verknüpft: [[index]] · [[lessons/globales-gehirn-schichten]] (7.20, Lese-Seite) · [[lessons/in-process-mcp-chat-faehigkeiten]] ·
[[app-brain/lessons/leitplanke-als-code]]
