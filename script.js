// Weather Dashboard (vanilla JS)
// Open-Meteo geocoding + forecast (no API key).
// Chart.js is used via CDN for the forecast chart.

const form = document.getElementById('search-form');
const cityInput = document.getElementById('city');
const suggestionsEl = document.getElementById('suggestions');
const statusEl = document.getElementById('status');

const currentSection = document.getElementById('current');
const locationNameEl = document.getElementById('location-name');
const currentTempEl = document.getElementById('current-temp');
const currentDescEl = document.getElementById('current-desc');
const currentWindEl = document.getElementById('current-wind');
const currentHumidityEl = document.getElementById('current-humidity');
const currentTimeEl = document.getElementById('current-time');

const forecastSection = document.getElementById('forecast');
const forecastCards = document.getElementById('forecast-cards');
const unitSelect = document.getElementById('unit');

const installBtn = document.getElementById('install-btn');

let chart = null;
let debounceTimer = 0;
const CACHE_KEY_LAST = 'wd:last-weather';
const CACHE_KEY_LAST_LOCATION = 'wd:last-location';
const WEATHER_API_BASE = 'https://api.open-meteo.com/v1/forecast';
const GEO_API_BASE = 'https://geocoding-api.open-meteo.com/v1/search';

// map Open-Meteo weather codes to description + emoji
const weatherCodeMap = {
  0: ['Clear', '☀️'],
  1: ['Mainly clear', '🌤️'],
  2: ['Partly cloudy', '⛅'],
  3: ['Overcast', '☁️'],
  45: ['Fog', '🌫️'],
  48: ['Depositing rime fog', '🌫️'],
  51: ['Light drizzle', '🌦️'],
  53: ['Moderate drizzle', '🌦️'],
  55: ['Dense drizzle', '🌧️'],
  56: ['Freezing drizzle', '🌧️'],
  57: ['Dense freezing drizzle', '🌧️'],
  61: ['Slight rain', '🌧️'],
  63: ['Moderate rain', '🌧️'],
  65: ['Heavy rain', '⛈️'],
  66: ['Freezing rain', '🌧️'],
  67: ['Heavy freezing rain', '🌧️'],
  71: ['Slight snow', '🌨️'],
  73: ['Moderate snow', '🌨️'],
  75: ['Heavy snow', '❄️'],
  80: ['Rain showers', '🌦️'],
  81: ['Moderate showers', '🌧️'],
  82: ['Violent showers', '⛈️'],
  95: ['Thunderstorm', '⛈️'],
  96: ['Thunderstorm w/ hail', '⛈️'],
  99: ['Severe thunderstorm', '⛈️']
};

// small helpers
function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? '#ffb4b4' : '';
}
function clearChildren(el) { while (el.firstChild) el.removeChild(el.firstChild); }
function celsiusToF(c){ return (c * 9/5) + 32; }
function formatTemp(tempC, unit){ return unit === 'F' ? `${Math.round(celsiusToF(tempC))}°F` : `${Math.round(tempC)}°C`; }

// Network: geocoding
async function geocode(query) {
  const url = `${GEO_API_BASE}?name=${encodeURIComponent(query)}&count=6&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Geocoding failed');
  const data = await res.json();
  return data.results || [];
}

// Network: weather
async function fetchWeather(lat, lon, days = 7) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current_weather: 'true',
    timezone: 'auto',
    daily: ['temperature_2m_max', 'temperature_2m_min', 'weathercode'].join(','),
    forecast_days: String(days)
  });
  const url = `${WEATHER_API_BASE}?${params.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather fetch failed');
  return res.json();
}

// UI: suggestions
function renderSuggestions(list) {
  clearChildren(suggestionsEl);
  if (!list.length) {
    suggestionsEl.classList.add('hidden');
    return;
  }
  suggestionsEl.classList.remove('hidden');
  list.forEach(item => {
    const li = document.createElement('li');
    li.textContent = `${item.name}${item.admin1 ? ', ' + item.admin1 : ''}${item.country ? ', ' + item.country : ''}`;
    li.tabIndex = 0;
    li.addEventListener('click', () => selectLocation(item));
    li.addEventListener('keydown', e => { if (e.key === 'Enter') selectLocation(item); });
    suggestionsEl.appendChild(li);
  });
}

function selectLocation(item) {
  const readable = `${item.name}${item.admin1 ? ', ' + item.admin1 : ''}${item.country ? ', ' + item.country : ''}`;
  cityInput.value = readable;
  clearChildren(suggestionsEl);
  suggestionsEl.classList.add('hidden');
  loadWeatherFor(item.latitude, item.longitude, readable);
}

// Render weather to DOM
function renderWeather(data, overrideName) {
  // save last response for offline use
  try {
    localStorage.setItem(CACHE_KEY_LAST, JSON.stringify({ ts: Date.now(), data }));
    if (overrideName) localStorage.setItem(CACHE_KEY_LAST_LOCATION, overrideName);
  } catch (e) {}

  // Current
  if (data.current_weather) {
    const cw = data.current_weather;
    const name = overrideName || (data.latitude && data.longitude ? `${data.latitude.toFixed(2)}, ${data.longitude.toFixed(2)}` : 'Location');
    locationNameEl.textContent = name;
    const unit = unitSelect.value;
    currentTempEl.textContent = formatTemp(cw.temperature, unit);
    const code = cw.weathercode;
    const [desc, icon] = weatherCodeMap[code] || ['Unknown', '❔'];
    currentDescEl.textContent = `${icon} ${desc} (code ${code})`;
    currentWindEl.textContent = `Wind: ${cw.windspeed} m/s`;
    currentHumidityEl.textContent = ''; // Open-Meteo current_weather does not include humidity by default
    currentTimeEl.textContent = new Date(cw.time).toLocaleString();
    currentSection.classList.remove('hidden');
  } else {
    currentSection.classList.add('hidden');
  }

  // Forecast cards and chart
  if (data.daily && data.daily.time && data.daily.time.length) {
    clearChildren(forecastCards);
    const times = data.daily.time;
    const tMax = data.daily.temperature_2m_max || [];
    const tMin = data.daily.temperature_2m_min || [];
    const codes = data.daily.weathercode || [];

    const labels = times.map(day => {
      const dt = new Date(day);
      return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    });

    // build chart datasets (in Celsius internally)
    const datasetMax = tMax.map(v => v ?? null);
    const datasetMin = tMin.map(v => v ?? null);

    // Render cards
    times.forEach((day, i) => {
      const card = document.createElement('div');
      card.className = 'card';
      const dt = new Date(day);
      const dayLabel = dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      const [desc, icon] = weatherCodeMap[codes[i]] || ['—', '❔'];

      card.innerHTML = `
        <div class="day">${dayLabel}</div>
        <div class="icon">${icon}</div>
        <div class="temps"><span>${Math.round(datasetMax[i] ?? 0)}° / ${Math.round(datasetMin[i] ?? 0)}°</span></div>
        <div class="small">${desc}</div>
      `;
      forecastCards.appendChild(card);
    });

    forecastSection.classList.remove('hidden');
    // draw chart (convert to chosen unit)
    drawChart(labels, datasetMax, datasetMin);
  } else {
    forecastSection.classList.add('hidden');
  }
}

function drawChart(labels, maxArr, minArr) {
  const unit = unitSelect.value;
  const convert = (arr) => arr.map(v => v == null ? null : (unit === 'F' ? Math.round(celsiusToF(v)) : Math.round(v)));
  const maxData = convert(maxArr);
  const minData = convert(minArr);

  const ctx = document.getElementById('temp-chart').getContext('2d');
  if (chart) {
    chart.data.labels = labels;
    chart.data.datasets[0].data = maxData;
    chart.data.datasets[1].data = minData;
    chart.options.scales.y.ticks.callback = v => unit === 'F' ? `${v}°F` : `${v}°C`;
    chart.update();
    return;
  }

  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'High',
          data: maxData,
          borderColor: '#ff8a65',
          backgroundColor: 'rgba(255,138,101,0.12)',
          tension: 0.3,
          fill: true
        },
        {
          label: 'Low',
          data: minData,
          borderColor: '#64b5f6',
          backgroundColor: 'rgba(100,181,246,0.08)',
          tension: 0.3,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: '#cfe6ff' } } },
      scales: {
        x: { ticks: { color: '#cfe6ff' } },
        y: {
          ticks: { color: '#cfe6ff', callback: v => unit === 'F' ? `${v}°F` : `${v}°C` },
          grid: { color: 'rgba(255,255,255,0.03)' }
        }
      }
    }
  });
}

// load & render flow
async function loadWeatherFor(lat, lon, readableName = '') {
  try {
    setStatus('Loading weather...');
    const data = await fetchWeather(lat, lon);
    setStatus('');
    renderWeather(data, readableName);
  } catch (err) {
    console.error(err);
    setStatus('Could not fetch weather. Showing last cached data if available.', true);
    // show cached data if present
    const cached = localStorage.getItem(CACHE_KEY_LAST);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        renderWeather(parsed.data, localStorage.getItem(CACHE_KEY_LAST_LOCATION) || '');
        setStatus('Offline / cached data', false);
      } catch (e) {
        setStatus('No cached data available', true);
      }
    }
  }
}

// Event wiring
cityInput.addEventListener('input', async (e) => {
  const q = e.target.value.trim();
  if (!q) {
    clearChildren(suggestionsEl);
    suggestionsEl.classList.add('hidden');
    return;
  }
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(async () => {
    try {
      setStatus('Searching locations...');
      const results = await geocode(q);
      setStatus('');
      renderSuggestions(results.slice(0, 6));
    } catch (err) {
      console.error(err);
      setStatus('Location search failed', true);
    }
  }, 350);
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = cityInput.value.trim();
  if (!q) return;
  setStatus('Resolving location...');
  try {
    const results = await geocode(q);
    if (!results.length) {
      setStatus('No matching location found', true);
      return;
    }
    const pick = results[0];
    setStatus('');
    selectLocation(pick);
  } catch (err) {
    console.error(err);
    setStatus('Could not resolve location', true);
  }
});

unitSelect.addEventListener('change', () => {
  // re-render cached data if present in memory/localStorage
  const cached = localStorage.getItem(CACHE_KEY_LAST);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      renderWeather(parsed.data, localStorage.getItem(CACHE_KEY_LAST_LOCATION) || '');
    } catch (e) {}
  }
});

// On load, try geolocation then cached data
window.addEventListener('load', async () => {
  // register service worker for offline support
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  }

  // PWA install prompt (optional)
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.classList.remove('hidden');
    installBtn.addEventListener('click', async () => {
      installBtn.classList.add('hidden');
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt = null;
    });
  });

  // Try to use geolocation first
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords;
      loadWeatherFor(latitude, longitude, 'Your location');
    }, () => {
      // fallback to cached
      const cached = localStorage.getItem(CACHE_KEY_LAST);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          renderWeather(parsed.data, localStorage.getItem(CACHE_KEY_LAST_LOCATION) || '');
          setStatus('Offline / cached data', false);
        } catch (e) {}
      }
    });
  } else {
    const cached = localStorage.getItem(CACHE_KEY_LAST);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        renderWeather(parsed.data, localStorage.getItem(CACHE_KEY_LAST_LOCATION) || '');
        setStatus('Offline / cached data', false);
      } catch (e) {}
    }
  }
});