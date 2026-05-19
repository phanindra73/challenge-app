@echo off
echo Installing required packages (this only takes a moment)...
call npm install
echo Starting local backend server for Daily Coding Challenge...
echo Once the server starts, open http://localhost:3000 in your browser.
node server.js
pause
