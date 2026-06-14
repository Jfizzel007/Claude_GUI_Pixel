# Desktop-Start (Launcher)

Startet die App per Doppelklick über ein Desktop-Icon (Dev-Modus, `npm start`).

## Dateien
- `start-claude-gui.bat` — wechselt ins Repo-Root (`%~dp0..\..`) und ruft `npm start`.
- `claude-gui.ico` — App-Icon (aus dem Charakter-Sprite generiert).
- `create-desktop-shortcut.ps1` — legt die Desktop-Verknüpfung „Claude GUI Pixel.lnk" an
  (Ziel = `.bat`, Icon = `.ico`, Arbeitsverzeichnis = Repo, minimierte Konsole).

## Verknüpfung (neu) anlegen
Nach Neuinstallation/Formatierung einmalig:
```
powershell -ExecutionPolicy Bypass -File tools\launch\create-desktop-shortcut.ps1
```
Voraussetzung: Node/npm installiert und im PATH, Repo lokal vorhanden.

> Hinweis: Dies startet den **Dev-Modus** (electron-vite). Eine eigenständige paketierte `.exe`
> (electron-builder) ist als möglicher Folge-Schritt vorgesehen, aber noch nicht eingerichtet.
