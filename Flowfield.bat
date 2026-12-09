@echo off
rem Opens Flowfield in its own app window (Microsoft Edge app mode, no browser UI).
set "APP=%~dp0index.html"
set "APP=%APP:\=/%"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
start "" "%EDGE%" --app="file:///%APP%" --window-size=1200,820
