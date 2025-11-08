# Weather Dashboard

A lightweight weather dashboard (vanilla JS) using Open‑Meteo geocoding + forecast APIs (no API key).

Features
- Search with autocomplete (Open‑Meteo geocoding).
- Current weather (temperature, wind, humidity, time).
- 7-day forecast cards.
- 7-day temperature chart (Chart.js via CDN).
- Unit toggle (°C / °F).
- Progressive Web App: manifest + service worker; caches UI assets and the last-weather response for offline use.
- No build tools required — static HTML/CSS/JS.

Files
- index.html
- style.css
- script.js
- manifest.json
- service-worker.js
- README.md

APIs used
- Geocoding: https://geocoding-api.open-meteo.com/v1/search
- Weather: https://api.open-meteo.com/v1/forecast

How to run locally
1. Save files in a folder.
2. Serve with a static server (recommended for PWA & some browsers):
   - Quick: `npx http-server -c-1` or `python -m http.server 8000`
3. Open http://localhost:8080 (or the port your server uses).

How to publish (GitHub)
1. Create a repo on GitHub (example: `weather-dashboard`).
2. From your project directory:
```
   git init
   git add .
   git commit -m "Initial weather dashboard"
   git branch -M main
   # create remote repo on GitHub (via web UI) OR use CLI:
   # gh repo create <USERNAME>/weather-dashboard --public --source=. --remote=origin --push
   git remote add origin https://github.com/<USERNAME>/weather-dashboard.git
   git push -u origin main
```
3. Go to repository Settings → Pages and select branch `main` and `/ (root)` to enable GitHub Pages. Your site will be at `https://<USERNAME>.github.io/weather-dashboard/`.

Notes & privacy
- Open‑Meteo is CORS-enabled and requires no key.
- Chart.js is loaded from CDN.
- The app caches static files and the last API response for offline use; no external analytics or ads are included.

License: MIT
