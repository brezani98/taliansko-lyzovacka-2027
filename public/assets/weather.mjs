import { cameraTimeline } from './cameras.mjs?v=20261220-native-ui';

const locale = document.documentElement.lang === 'cs' ? 'cs-CZ' : document.documentElement.lang === 'en' ? 'en-GB' : 'sk-SK';
const measurement = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

const conditions = new Map([
  [0, ['Jasno', 'sun', '☀️']], [1, ['Prevažne jasno', 'sun', '🌤️']], [2, ['Polooblačno', 'cloud', '⛅']], [3, ['Zamračené', 'cloud', '☁️']],
  [45, ['Hmla', 'cloud', '🌫️']], [48, ['Namŕzajúca hmla', 'cloud', '🌫️']],
  [51, ['Mrholenie', 'rain', '🌦️']], [53, ['Mrholenie', 'rain', '🌦️']], [55, ['Silnejšie mrholenie', 'rain', '🌧️']],
  [56, ['Mrznúce mrholenie', 'rain', '🌧️']], [57, ['Mrznúce mrholenie', 'rain', '🌧️']],
  [61, ['Slabý dážď', 'rain', '🌦️']], [63, ['Dážď', 'rain', '🌧️']], [65, ['Silný dážď', 'rain', '🌧️']], [66, ['Mrznúci dážď', 'rain', '🌧️']], [67, ['Mrznúci dážď', 'rain', '🌧️']],
  [71, ['Slabé sneženie', 'snow', '🌨️']], [73, ['Sneženie', 'snow', '❄️']], [75, ['Silné sneženie', 'snow', '❄️']], [77, ['Snehové zrná', 'snow', '🌨️']],
  [80, ['Prehánky', 'rain', '🌦️']], [81, ['Prehánky', 'rain', '🌧️']], [82, ['Silné prehánky', 'rain', '🌧️']], [85, ['Snehové prehánky', 'snow', '🌨️']], [86, ['Silné snehové prehánky', 'snow', '❄️']],
  [95, ['Búrka', 'storm', '⛈️']], [96, ['Búrka s krúpami', 'storm', '⛈️']], [99, ['Búrka s krúpami', 'storm', '⛈️']],
]);

const calendar = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'Europe/Rome' });
const dateLabel = (day) => calendar.format(new Date(`${day}T12:00:00Z`));
const element = (tag, text, css = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (css) node.className = css;
  return node;
};

const localHour = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
});
const currentHour = () => `${localHour.format().replace(' ', 'T')}:00`;

function forecastCard(forecast, index, hourly) {
  const date = forecast.time[index];
  const item = element('li', '', 'forecast-day');
  const time = element('time', hourly ? date.slice(11, 16) : dateLabel(date));
  time.dateTime = date;
  if (hourly) time.append(element('small', dateLabel(date.slice(0, 10))));
  item.append(time);
  if (!Number.isFinite(forecast.weather_code?.[index])) {
    item.append(element('span', 'Zatiaľ bez predpovede', 'weather-unavailable'));
    return item;
  }

  const [description, style, icon] = conditions.get(forecast.weather_code[index]) ?? ['Premenlivé', 'cloud', '☁️'];
  const condition = element('span', '', `weather-condition weather-${style}`);
  const symbol = element('span', icon, 'weather-icon');
  symbol.setAttribute('aria-hidden', 'true');
  condition.append(symbol, document.createTextNode(description));
  const min = forecast.temperature_2m_min?.[index];
  const max = forecast.temperature_2m_max?.[index];
  const temperature = forecast.temperature_2m?.[index];
  const snow = hourly ? forecast.snowfall?.[index] : forecast.snowfall_sum?.[index];
  const wind = hourly ? forecast.wind_gusts_10m?.[index] : forecast.wind_gusts_10m_max?.[index];
  item.append(condition);
  if (hourly && Number.isFinite(temperature)) item.append(element('strong', `${Math.round(temperature)} °C`));
  if (!hourly && Number.isFinite(min) && Number.isFinite(max)) item.append(element('strong', `${Math.round(min)}° / ${Math.round(max)}°`));
  if (Number.isFinite(snow)) item.append(element('small', `Sneh ${measurement.format(snow)} cm`));
  if (Number.isFinite(wind)) item.append(element('small', `Nárazy ${Math.round(wind)} km/h`));
  return item;
}

export async function weatherForecast(root) {
  const points = JSON.parse(root.dataset.points);
  const track = root.querySelector('[data-weather-track]');
  const locationCards = [...track.querySelectorAll('[data-weather-location]')];
  const stepButtons = [...root.querySelectorAll('[data-weather-step]')];
  const stations = [...root.querySelectorAll('[data-weather-station]')];
  const periods = [...root.querySelectorAll('[data-weather-period]')];
  const cameraSection = root.querySelector('.weather-cameras');
  const cameras = [...cameraSection.querySelectorAll('[data-camera]')];
  const target = root.querySelector('[data-forecast-days]');
  const status = root.querySelector('[data-forecast-status]');
  const retry = root.querySelector('[data-forecast-retry]');
  const stationControl = root.querySelector('[data-weather-stations]');
  const activeCameras = new Map();
  let selectedLocation = locationCards[0].dataset.weatherLocation;
  let selectedStation = 'lower';
  let period = 'daily';
  let model;
  let failed = false;

  function render() {
    const available = points.filter(({ locationId }) => locationId === selectedLocation);
    stationControl.hidden = available.length < 2;
    const point = available.find(({ station }) => station === selectedStation) ?? available[0];
    const hourly = period === 'hourly';
    const forecast = model?.[points.indexOf(point)]?.[period];
    const now = hourly ? currentHour() : '';
    const start = hourly ? forecast?.time.findIndex((time) => time >= now) : 0;
    const length = start >= 0 ? Math.min(hourly ? 24 : 8, (forecast?.time.length ?? 0) - start) : 0;
    status.textContent = failed || (model && !length) ? 'Predpoveď je nedostupná.' : length ? '' : 'Načítavam predpoveď…';
    status.toggleAttribute('data-error', failed);
    retry.hidden = !failed;
    target.replaceChildren();
    if (!length) return;

    const heading = element('h3', `${point.name} · ${point.forecastPoint[2]} m`);
    const list = element('ol', '', 'forecast-strip');
    list.tabIndex = 0;
    list.setAttribute('aria-label', hourly ? 'Predpoveď na 24 hodín' : 'Predpoveď na 8 dní');
    for (let index = start; index < start + length; index++) {
      list.append(forecastCard(forecast, index, hourly));
    }
    const section = element('section', '', 'forecast-resort');
    section.append(heading, list);
    target.append(section);
  }

  function selectLocation(id) {
    selectedLocation = id;
    const index = locationCards.findIndex((card) => card.dataset.weatherLocation === id);
    locationCards.forEach((card, position) => card.setAttribute('aria-pressed', String(position === index)));
    for (const button of stepButtons) {
      const next = index + Number(button.dataset.weatherStep);
      button.setAttribute('aria-disabled', String(!locationCards[next]));
    }
    const selected = cameras.find((camera) => camera.dataset.camera === id);
    cameraSection.hidden = !selected;
    for (const camera of cameras) camera.hidden = camera !== selected;
    if (selected) {
      if (!activeCameras.has(selected)) activeCameras.set(selected, cameraTimeline(selected));
      else activeCameras.get(selected)();
    }
    render();
  }

  const center = ({ left, width }) => left + width / 2;
  function showLocation(card, behavior = 'auto') {
    selectLocation(card.dataset.weatherLocation);
    if (track.scrollWidth > track.clientWidth) {
      const offset = center(card.getBoundingClientRect()) - center(track.getBoundingClientRect());
      track.scrollBy({ left: offset, behavior });
    }
  }

  function selectVisibleLocation() {
    if (track.scrollWidth <= track.clientWidth) return;
    const midpoint = center(track.getBoundingClientRect());
    const nearest = locationCards.reduce((closest, card) => {
      const distance = Math.abs(center(card.getBoundingClientRect()) - midpoint);
      return distance < closest.distance ? { card, distance } : closest;
    }, { distance: Infinity }).card;
    if (nearest.dataset.weatherLocation !== selectedLocation) selectLocation(nearest.dataset.weatherLocation);
  }

  function updatePreviews() {
    for (const card of locationCards) {
      const pointIndex = points.findIndex(({ locationId }) => locationId === card.dataset.weatherLocation);
      const daily = model?.[pointIndex]?.daily;
      const preview = card.querySelector('[data-weather-preview]');
      const min = daily?.temperature_2m_min?.[0];
      const max = daily?.temperature_2m_max?.[0];
      const condition = conditions.get(daily?.weather_code?.[0]);
      preview.textContent = Number.isFinite(min) && Number.isFinite(max)
        ? `Dnes ${Math.round(min)}° / ${Math.round(max)}°${condition ? ` · ${condition[0]}` : ''}`
        : 'Predpoveď je nedostupná';
    }
  }

  function selectLinkedCamera() {
    const linked = cameras.find((camera) => `#${camera.id}` === location.hash);
    if (linked) showLocation(locationCards.find((card) => card.dataset.weatherLocation === linked.dataset.camera));
    return Boolean(linked);
  }

  for (const card of locationCards) {
    card.addEventListener('click', () => showLocation(card));
  }
  for (const button of stepButtons) {
    button.addEventListener('click', () => {
      const index = locationCards.findIndex((card) => card.dataset.weatherLocation === selectedLocation);
      const next = locationCards[index + Number(button.dataset.weatherStep)];
      const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (next) showLocation(next, reduceMotion ? 'instant' : 'smooth');
    });
  }
  let scrollTimer;
  track.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(selectVisibleLocation, 140);
  }, { passive: true });
  for (const button of stations) button.addEventListener('click', () => {
    selectedStation = button.dataset.weatherStation;
    stations.forEach((station) => station.setAttribute('aria-pressed', String(station === button)));
    render();
  });
  for (const button of periods) button.addEventListener('click', () => {
    period = button.dataset.weatherPeriod;
    periods.forEach((option) => option.setAttribute('aria-pressed', String(option === button)));
    render();
  });
  if (!selectLinkedCamera()) selectLocation(selectedLocation);
  window.addEventListener('hashchange', selectLinkedCamera);

  const query = new URLSearchParams({
    latitude: points.map(({ forecastPoint }) => forecastPoint[0]).join(','),
    longitude: points.map(({ forecastPoint }) => forecastPoint[1]).join(','),
    elevation: points.map(({ forecastPoint }) => forecastPoint[2]).join(','),
    timezone: 'Europe/Rome', forecast_days: '8',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max',
    hourly: 'weather_code,temperature_2m,snowfall,wind_gusts_10m',
  });
  async function loadForecast() {
    failed = false;
    render();
    try {
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error('Predpoveď je nedostupná.');
      const data = await response.json();
      if (!Array.isArray(data) || data.length !== points.length || !data.every(({ daily, hourly }) =>
        Array.isArray(daily?.time) && Array.isArray(hourly?.time))) throw new Error('Chybné údaje predpovede.');
      model = data;
    } catch { failed = true; }
    updatePreviews();
    render();
  }
  retry.addEventListener('click', loadForecast);
  await loadForecast();
}
