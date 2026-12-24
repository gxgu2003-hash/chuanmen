@echo off
rem Double-click to preview the site locally. Close this window to stop.
cd /d "%~dp0"
start "" http://localhost:5175/
python serve.py 5175
