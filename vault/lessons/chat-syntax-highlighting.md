---
area: ui
tags: [markdown, highlight.js, code-block, syntax-highlighting, design-tokens, xss, streaming]
---

# Chat-Code-Blöcke: Syntax-Highlighting + Copy/Label (token-konform, XSS-sicher)

**Befund (aus einer Cross-Check-Debatte):** Code-Blöcke im Chat waren einfarbig grau — die sichtbarste
„wirkt unfertig vs. VSCode"-Lücke, trifft jede Antwort. Schritt 2 nach dem Render-Pfad-Memo
([[chatview-render-pfad-memo]]) — bewusst NACH der Memoisierung, weil ein Highlighter den ungememoizten
Pfad sonst verschlimmert hätte.

## Umsetzung
- `highlight.js` (`import hljs from 'highlight.js/lib/common'` — ~37 gängige Sprachen, schlanker als das
  Vollpaket). Installation `--ignore-scripts` (pure JS, kein electron-rebuild für node-pty nötig).
- **Zwei MarkdownIt-Instanzen + gemeinsamer Fence-Renderer** (`makeFence(withHighlight)`): `md` (kein
  Highlight) für die **streamende** Bubble, `mdHl` (hljs) sobald die Nachricht steht. `MessageBubble` wählt
  per `item.state` (`streaming ? md : mdHl`), useMemo-Deps `[item.role, item.text, item.state]` → das
  Highlight-Upgrade greift beim Finalize, ohne die Memoisierung zu brechen.
- **Warum das Streaming-Gate:** der Highlighter darf nicht pro Token auf wachsendem/halboffenem Code laufen
  (teuer + Flackern). Plain während des Stroms, gehighlightet wenn fertig. „Plain bis finalize" gilt also NUR
  für den Highlight-Pass, NICHT fürs Markdown selbst (das rendert weiter live — [[chatview-render-pfad-memo]]).
- **Fence-Renderer** baut `<div class="code-block">` mit Kopf (Sprach-Label + Copy-Button) + `<pre><code class="hljs">`.
  Typen aus der RenderRule-Signatur ableiten: `makeFence = (hl): NonNullable<typeof md.renderer.rules.fence> => (tokens, idx) => …`
  (kein manuelles Token-Typing).
- **Copy via Event-Delegation** (`handleMsgClick`, Modul-scope, stabil → memo-grenzentauglich): Klick auf
  `.code-block__copy` → `closest('.code-block')?.querySelector('code')?.textContent` → `clipboard.writeText`.
  `textContent` liefert den Originalcode (Tags weg, Entities zurück). Link-Pfad im selben Handler.

## Die scharfen Punkte
- **XSS (String-HTML aus Modell-Output!):** Der Fence-Renderer umgeht markdown-its Standard-Escaping →
  selbst escapen. `hljs.highlight().value` escaped seinen Input selbst; im **Fallback / bei unbekannter
  Sprache** `escapeHtml(token.content)`; das modell-kontrollierte **`lang`** vor Ausgabe `escapeHtml(lang||'text')`
  (+ `split(/\s+/)[0]`, + `getLanguage()`-Match). Geprüft: `</script>`, `"`-im-lang, `<img onerror>` brechen
  nicht aus. `html:false` auf beiden Instanzen.
- **Token-Gate (Projekt-Regel):** Highlight-Farben NICHT in App.css hartkodieren. Rollen-basiert: viele
  `hljs-*`-Klassen → **7 Tokens** `--hl-keyword/string/comment/number/function/variable/meta`. Definiert als
  **Light/Dark-Paar** in `:root` + `.dark` (NICHT pro Theme — Kontrast hängt am hellen/dunklen `--bg2`, nicht
  am Theme; Atom One Light/Dark als bewährte Paletten). App.css nutzt nur `var(--hl-*)`. Token-Existenz an der
  **Definition** geprüft ([[css-token-existenz-pruefen-nicht-verwendung]]).
- **CSS-Naht:** Kopf `border-bottom:none` + `.code-block pre { border-top:none }` → durchgehender Rahmen ohne
  Doppelstrich. Indented (nicht-fenced) Code behält die alte `.msg__md pre`-Optik ohne Kopf (kein Crash).

Gate: verify **653**, test:ui **37** + Node-Render-Probe (fertig → Label/Copy/hljs-Spans; streaming → plain;
unbekannte Sprache → escaped). Reviewer **PASS** (XSS-Fläche durchgeprüft). Zweiter umgesetzter Cross-Check-
Hebel (Lauf 3, Schritt 2). Visuelle Abnahme: App neu starten + Code-Block im Chat ansehen (Light + Dark).
Verwandt: [[chatview-render-pfad-memo]] · [[chat-markdown-rendering]] · [[css-token-existenz-pruefen-nicht-verwendung]]
