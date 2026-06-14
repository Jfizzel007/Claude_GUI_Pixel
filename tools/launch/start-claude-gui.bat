@echo off
REM Startet die Claude GUI Pixel App (Dev-Modus). Liegt in tools/launch/ -> Repo-Root = zwei Ebenen hoch.
title Claude GUI Pixel
cd /d "%~dp0..\.."
echo Starte Claude GUI Pixel...
call npm start
