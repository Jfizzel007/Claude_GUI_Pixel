---
area: ui
tags: [chat, markdown, markdown-it, rendering, hmr, electron-vite, gate]
---

# Lesson: Chat rendert Markdown (vorher roher `<pre>`-Text)

- **Datum:** 2026-06-15
- **Kontext/Auslöser:** Live-Lauf (7.7-Gate) zeigte literale Backticks/`**`/Listen im Chat. Befund: der
  Chat gab Assistenten-Text **roh in `<pre>`** aus ([ChatView.tsx](src/renderer/src/ChatView.tsx)) — gar
  kein Markdown, während Gehirn-/Training-Tab `markdown-it` nutzen. Für ein Claude-Cockpit ein echter
  Daily-Driver-Mangel (Claude antwortet in Markdown).
- **Gilt für (Rolle/Bereich):** ui — Chat-/Verlaufs-Darstellung.

## Lösung
- `markdown-it` (`html:false` = kein Roh-HTML/XSS, `linkify`, `breaks:true`) wie GehirnView; **nur
  Assistenten-Nachrichten** mit Text werden gerendert (`dangerouslySetInnerHTML`), User-Text + leerer
  Streaming-Zustand bleiben `<pre>` (kein Markdown auf Nutzereingabe; „…" beim Streamen).
- **Links sicher:** Klick-Handler öffnet `http(s)` extern (`window.api.vault.openExternal`), zusätzlich
  greift der globale `will-navigate`/`setWindowOpenHandler`-Schutz ([index.ts](src/main/index.ts)).
- **CSS** `.msg__md` token-basiert (kompakt; p/ul/ol/code/pre/blockquote/h1-3/a/strong/em), vgl.
  `.gehirn__content`.

## Gate / Gotcha (wichtig für künftige UI-Live-Checks)
- `npm run verify` grün (254). **Live bestätigt** (Screenshot-Automation): nach dem Fix rendern `**fett**`
  + Slug-`code` sauber, literale Backticks weg.
- **⚠️ electron-vite Dev-HMR übernahm die ChatView-Änderung NICHT in die laufende Instanz** — der
  Screenshot zeigte weiter den alten rohen Stand. Erst ein **Renderer-Reload (`Ctrl+R` via SendKeys)** zog
  den neuen Code (leert den Verlauf → Frage neu stellen). Regel: bei UI-Gates nach Code-Änderung **Reload
  erzwingen**, nicht auf HMR verlassen.

Verknüpft: [[index]] · [[lessons/gui-gate-screenshot-automation-windows]] · [[lessons/vault-viewer-electron-sicherheit]]
