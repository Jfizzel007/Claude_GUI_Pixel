# Purpose — Claude GUI Pixel

## Ziel
Persönliches Claude-Code-Desktop-Cockpit im bunten Pixel-Art-Stil — **eine Codebase für Windows
und CachyOS** — voller Funktionsumfang ohne Einschränkungen gegenüber der VS-Code-Extension,
mit animierten Pixel-Charakteren, die live auf Agent-Events reagieren.

## Scope (MVP)
**Stufe 1:** Electron-App mit Claude-Chat über Max-Abo (Agent SDK), Tool-Aufrufe als grafische
Blöcke, Ordnerwahl für den Arbeitsbereich, Permission-Schalter. Danach stufenweise: Pixel-Design,
Tool-Schieber, Obsidian-„Gehirn", Charaktere, Training-Tab mit XP-System, CachyOS-Validierung.

## Nicht-Ziele (vorerst)
- Keine öffentliche Version / kein Vertrieb (privates Repo, nur für Jfizzel007).
- **Kein OS-Fork** — Windows- und Linux-Version sind dasselbe Repo
  ([[decisions/cross-platform-ein-codebase]]).
- Kein Nachbau IDE-spezifischer VS-Code-Features 1:1 — stattdessen eigene GUI-Äquivalente
  (z. B. Diff-Ansicht in der App).
- Kein API-Key-Betrieb — Max-Abo-Login ist gesetzt.
- Kein Multi-User, keine Cloud-Synchronisation.

## Erfolgskriterien
- „Erster Abend" auf Windows: Stufe 1 läuft ohne Absturz (Chat, Tool-Blöcke, Ordnerwahl, Permissions).
- Nach dem CachyOS-Umzug: alle Stufe-1-Gates auch dort grün (Meilenstein 7), ohne Code-Fork.
- Alltag ohne Funktionsverlust gegenüber VS-Code-Extension.
- Charaktere spiegeln Sessions live korrekt (kein hängender Zustand).
- Dark/Light = reiner Paletten-Wechsel.
- Training erzeugt messbar bessere Artefakte (Eval-Score steigt), nicht nur XP-Optik.

## Zielgruppe / Kontext
Jfizzel007 persönlich. **Aktive Entwicklung: Windows 11** (Ordner `Claude_GUI_Pixel_W`, seit 2026-06-13);
CachyOS folgt nach der Linux-Installation (Laptop wird formatiert — GitHub ist das Backup).
Scaffold ursprünglich am 2026-06-11 erstellt. Repo:
`https://github.com/Jfizzel007/Claude_GUI_Pixel` (privat).
