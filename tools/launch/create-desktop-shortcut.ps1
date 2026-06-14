# Erstellt eine Desktop-Verknuepfung "Claude GUI Pixel.lnk", die die App per Doppelklick startet.
# Nach einer Neuinstallation/Formatierung einfach erneut ausfuehren:
#   powershell -ExecutionPolicy Bypass -File tools\launch\create-desktop-shortcut.ps1
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)   # ..\.. = Repo-Root
$bat  = Join-Path $repo "tools\launch\start-claude-gui.bat"
$ico  = Join-Path $repo "tools\launch\claude-gui.ico"
$lnk  = Join-Path ([Environment]::GetFolderPath('Desktop')) "Claude GUI Pixel.lnk"
$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($lnk)
$sc.TargetPath = $bat
$sc.WorkingDirectory = $repo
$sc.IconLocation = "$ico,0"
$sc.WindowStyle = 7          # minimiert (Konsole im Hintergrund)
$sc.Description = "Claude GUI Pixel starten"
$sc.Save()
Write-Output "Verknuepfung erstellt: $lnk"
