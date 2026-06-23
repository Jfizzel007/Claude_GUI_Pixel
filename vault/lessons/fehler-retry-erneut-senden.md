---
area: ui
tags: [chat, fehler, retry, erneut-senden, event-injektion, ui-verify, daily-driver]
---

# Fehler-Retry: „Erneut senden" statt totem [Fehler:]-Item

**Befund (aus einer Cross-Check-Debatte, off-happy-path):** Schlug ein Turn fehl (Netz/SDK-Abbruch bei
langer Anfrage), blieb nur ein totes `[Fehler: …]`-Text-Item — der Nutzer musste den ganzen Prompt neu
tippen. Off-happy-path-Check, den die Debatte einforderte (CLAUDE.md „mind. eine Probe abseits des Happy Path").

## Umsetzung
- `handleSend(overridePrompt?)`: `const prompt = (overridePrompt ?? input).trim()` — derselbe Pfad für
  normales Senden (aus `input`) UND Retry (gespeicherter Prompt). Bei Retry KEIN `setInput('')`/Anhänge-Clear
  (`fromInput = overridePrompt === undefined`) → ein getippter Draft bleibt erhalten; Retry sendet nur den Text
  ohne (evtl. fremde) Anhänge.
- `lastPromptRef` (Ref) wird beim Senden SYNCHRON gesetzt (vor jedem `await`) → im einmal registrierten
  `onEvent`-Closure lesbar. Im `error`-Branch: `if (lastPromptRef.current) setRetryPrompt(lastPromptRef.current)`.
- Leiste `[data-verify="chat-retry"]` rendert nur `retryPrompt && !running` (über dem Composer), mit „⟳ Erneut
  senden" (→ `handleSend(retryPrompt)`) + Verwerfen-✕. Token-basiert (`--st-err`/`--on-accent`/`color-mix`).
- **NUR `error`, nicht `aborted`** — ein Abbruch ist gewollt, kein Defekt (kein Retry-Angebot).
- **Reset-Trio** wie beim Auto-Scroll-Guard: `retryPrompt` (+ `lastPromptRef` als Härtung) in handleSend-Start,
  `resetToNew`, `openSession` löschen → keine veraltete Leiste über Sessions/erfolgreiche Sends.

## Deterministisch testbar — die „nicht auslösbar"-Annahme war FALSCH (Reviewer-Fund)
Erster Reflex: „der `error`-Event ist headless nicht auslösbar (kein Login)" → als Test-Lücke deklariert.
**Widerlegt durch die eigene Lesson [[event-injektion-visual-demo]]:** synthetische Agent-Events lassen sich
aus dem Main injizieren — `app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.send('agent:event', {kind:'error', message:'…'}))`.
ui-verify-Invariante: (1) Leiste anfangs abwesend · (2) senden (setzt `lastPromptRef` synchron) → error
injizieren → Leiste erscheint. Diskriminierend: ohne `setRetryPrompt`-Zeile bleibt die Leiste weg → rot.
**Lehre:** „braucht echten Agent/Login" vor dem Behaupten gegen die Injektions-Technik prüfen — der
auslösende Event ist direkt sendbar, anders als der echte Stream-Yank-Fall ([[auto-scroll-guard]]), wo jeder
headless-Append den Guard zwingend resettet.

Gate: verify **659**, test:ui **42** (+2). Reviewer **PASS** (Feature korrekt/regressionsfrei; einziger
substanzieller Punkt: die Test-Lücke war schließbar → geschlossen + Härtung `lastPromptRef`-Reset).
Vierter umgesetzter Cross-Check-Hebel. Verwandt: [[auto-scroll-guard]] · [[event-injektion-visual-demo]] · [[chatview-render-pfad-memo]]
