---
area: infra
tags: [windows, powershell, screenshot, gui, gate, verifikation, electron, ui-test]
---

# Lesson: UI-Gates selbst per Screenshot-Automation prüfen (Windows)

- **Datum:** 2026-06-13
- **Kontext/Auslöser:** Gate 2.4 (dezente Hintergrundszene) verlangt „Verlauf bleibt voll lesbar
  in beiden Paletten" — ein rein **visuelles** Kriterium. Bisher hing so etwas am User-Screenshot.
- **Gilt für (Rolle/Bereich):** infra/ui — jeder UI-Schritt, dessen Gate ein sichtbares Verhalten
  ist (M3/M4-Tabs, M5-Charakter-Animationen, jede Theme-/Layout-Sache).

## Problem
CLAUDE.md fordert bei UI-Schritten „App wirklich starten und das Gate-Verhalten **ansehen**". Ohne
eigenes Sehen bleibt nur Kompilieren + Hoffen oder das Warten auf einen User-Screenshot. Bei einem
Kontrast-/Lesbarkeits-Gate ist Raten unzulässig (QA = Bug-Jagd).

## Lösung
Die Electron-App im Dev-Mode im Hintergrund starten (`npm start`, `run_in_background`) und dann
**selbst** per PowerShell + Win32/System.Drawing screenshotten — Fenster gezielt, nicht den ganzen
Schirm. Ablauf, der live funktioniert hat:
1. Fenster finden: `Get-Process | ? { $_.MainWindowTitle -like "*Claude GUI Pixel*" }`.
2. Nach vorn holen: `ShowWindow($h, 9)` (= SW_RESTORE) + `SetForegroundWindow($h)`, dann ~400–700 ms warten.
3. Exakter Fenster-Crop: `GetWindowRect` → `Bitmap` + `Graphics.CopyFromScreen(left, top, 0,0, size)`
   → `Save("C:/Temp/.../shot.png")`. **Vorwärtsslashes** im Pfad.
4. Das PNG mit dem **Read-Tool ansehen** (Vision) — Form/Kontrast/Ausreißer beurteilen.
5. Interaktion simulieren, wenn das Gate Zustände braucht:
   - Klick: `SetCursorPos(x,y)` + `mouse_event(0x0002,…)`/`mouse_event(0x0004,…)` (down/up).
     Koordinaten = `RECT.Left/Top` + fenster-lokale Position (aus dem ersten Screenshot abgelesen).
   - Tippen/Senden: Composer anklicken → `[System.Windows.Forms.SendKeys]::SendWait("…")`,
     danach `"{ENTER}"`. (Achtung SendKeys-Sonderzeichen `+ ^ % ~ ( ) { }` — `~` = Enter.)
   - So ließ sich „Liste 1–35" senden → echter Text **über** der Szene → Lesbarkeit real geprüft,
     nicht nur am leeren Verlauf.

## Künftig vermeiden / Regel
- **UI-Gate = selbst ansehen, bevor der User ran muss.** Screenshot-Automation oben ist der
  Standardweg auf Windows; der User-Screenshot ist die finale Abnahme, nicht die einzige Quelle.
- Mind. **eine Probe abseits des Happy Path** auch hier: nicht den leeren Zustand abnehmen, sondern
  den befüllten/umgeschalteten (Text über Deko, beide Paletten, schmales Fenster).
- Mausklick-Koordinaten sind fragil → immer **erst** ein Übersichts-Screenshot, Position ablesen,
  **dann** klicken; danach Kontroll-Screenshot. Bei Fehlklick einfach neu screenshotten (idempotent).
- **⚠️ Vordergrund VOR jedem Keystroke verifizieren (3.1 schmerzhaft gelernt):** `SetForegroundWindow`
  (auch mit `AttachThreadInput`/`AppActivate`) **scheitert** oft am Windows-Foreground-Lock, wenn ein
  anderes Fenster (hier Chrome) vorn ist. Folge: `GetWindowRect` lieferte zwar Maße, aber das Fenster
  kam NICHT nach vorn → `SendKeys` landete in **Chrome** (mein Prompt als Such-Text). Regel: nach dem
  Fokus-Versuch `GetForegroundWindow()` == Ziel-Handle prüfen und **nur dann** tippen; sonst abbrechen
  und die Live-Interaktion dem User geben. Screenshots (CopyFromScreen) sind harmlos, aber zeigen dann
  das falsche Fenster — also auch hier am Bild prüfen, ob wirklich die App zu sehen ist.
- **⭐ Foreground-Lock UMGEHEN — `PrintWindow(h, hdc, 2)` (PW_RENDERFULLCONTENT) (live 2026-06-14):**
  Das oben als „schmerzhaft" markierte Problem (App auf Monitor 2 hinter Steam, `SetForegroundWindow`
  scheitert, `CopyFromScreen` fängt das verdeckende Fenster) ist gelöst: **`PrintWindow` mit Flag `2`
  rendert den Fensterinhalt direkt aus dem Fenster — auch verdeckt/im Hintergrund/auf Monitor 2**, ohne
  Fokuswechsel. Funktioniert für Chromium/Electron NUR mit Flag 2 (ohne Flag = schwarz/leer). Das ist
  jetzt der **bevorzugte Capture-Weg** (kein Foreground nötig, idempotent, stört den User nicht).
  Nur wenn man KLICKEN muss, braucht es echten Vordergrund — dann der AttachThreadInput-Trick:
  `GetWindowThreadProcessId(GetForegroundWindow())` + `AttachThreadInput(my,fg,true)` →
  `ShowWindow(9)`+`BringWindowToTop`+`SetForegroundWindow` → detach; danach `GetForegroundWindow()==h`
  prüfen (klappte hier, wo das simple SetForegroundWindow scheiterte), dann `SetCursorPos`+`mouse_event`.
- **Fenster prozessgenau wählen:** `Get-Process electron | ? MainWindowHandle -ne 0` — ein Titel-Filter
  `*Claude GUI Pixel*` matcht sonst auch Browser-Tabs/VS-Code mit ähnlichem Titel (Fehlziel!).
- Kandidat für ein eigenes Skill (`/shot` o. ä.), sobald es 2–3× wiederholt gebraucht wird —
  vorerst inline halten (Skill-Finder-vor-Skill-Bau). Quantitativer Pixel-Check (Luminanz/Deckung)
  geht zusätzlich über die Aseprite-`scripts/` bzw. System.Drawing, wenn Augenmaß nicht reicht.
- Auf CachyOS später: Pendant über `grim`/`import` (ImageMagick) bzw. `xdotool` — als M7-Abweichung
  in `platform.ts`-Geist dokumentieren (nur Tooling, kein App-Code).

Verknüpft: [[index]] · [[lessons/design-tokens-theme-system]] · [[lessons/electron-run-as-node-vscode]]
