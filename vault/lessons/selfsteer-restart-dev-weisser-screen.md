---
area: infra
tags: [self-steering, electron, electron-vite, dev, app-relaunch, weisser-screen, ipc]
---

# Lesson: `app.relaunch()` macht im electron-vite-Dev-Modus einen weißen Screen

- **Datum:** 2026-06-14 · **Auslöser:** G5.3 „App neu starten" geklickt → App schloss, startete neu, blieb **weiß**.

## Symptom
Nach `selfsteer.restart()` (Button **oder** G5.3-Auto-Anwenden-Countdown) schließt die App und kommt mit
**leerem weißem Fenster** wieder hoch. Kein Renderer, keine UI.

## Ursache
`selfsteerRestart` rief `app.relaunch(); app.exit(0)`. Im **Dev** wird der Renderer vom **Vite-Dev-Server**
(`localhost:5173`) geliefert, der als **Kind** des `npm start` / `scripts/launch.mjs`-Prozesses läuft.
`app.exit(0)` beendet diesen Prozessbaum → der Dev-Server stirbt mit. Das per `app.relaunch()` **detached**
neu gestartete Electron findet `localhost:5173` nicht mehr → weißer Screen. In einer **gepackten** `.exe`
ist das kein Problem (Renderer kommt aus lokalen Dateien), nur im Dev.

## Fix (`src/main/ipc.ts`, `selfsteerRestart`)
```ts
if (app.isPackaged) {
  app.relaunch(); app.exit(0)            // Prod: echter Neustart, korrekt
} else {
  if (!window.isDestroyed()) window.webContents.reload()  // Dev: nur Renderer neu laden
}
```
Im Dev genügt der Renderer-Reload: **Main-/Preload-Änderungen restartet electron-vite selbst**, sobald sich
die Quelldateien ändern (eingebauter Watcher). `app.isPackaged` unterscheidet Dev↔Prod zuverlässig.
Betrifft den „App neu starten"-Button UND den G5.3-Countdown-Neustart.

## Sofort-Recovery, falls es doch passiert
Verwaistes Electron + tote Node-Prozesse killen, dann frisch starten:
```powershell
Get-CimInstance Win32_Process -Filter "Name='electron.exe' OR Name='node.exe'" |
  ? { $_.CommandLine -match 'Claude_GUI_Pixel_W' } | % { Stop-Process -Id $_.ProcessId -Force }
npm start
```
Daten gehen nicht verloren: ein Auto-Anwenden ist da längst auf `main` committet + gepusht (nur das Fenster fehlt).

## Merksatz
Self-Restart einer Electron-App ist **dev-modus-spezifisch**: `app.relaunch()` nur gepackt; im Dev den
Renderer reloaden (oder dem externen Launcher überlassen). Verwandt: [[lessons/electron-run-as-node-vscode]] ·
[[lessons/cjs-main-esm-dep-startfehler]] · [[decisions/gehirn-architektur]] (G5.3).
