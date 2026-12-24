@echo off
rem Preview on Windows: double-click, or run tools\preview.cmd from the repository folder. Needs Python (py) or Node (npx).
cd /d "%~dp0.."
start "" http://localhost:8801/
where py >nul 2>nul && (py -m http.server 8801 & goto :eof)
where python >nul 2>nul && (python -m http.server 8801 & goto :eof)
npx --yes http-server -p 8801 -c-1
