const measurement = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 1 });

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

const calendar = new Intl.DateTimeFormat('sk-SK', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'Europe/Rome' });
const dateLabel = (day) => calendar.format(new Date(`${day}T12:00:00Z`));
const element = (tag, text, css = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (css) node.className = css;
  return node;
};

export async function weatherForecast(root) {
  const resorts = JSON.parse(root.dataset.points);
  const locationButtons = [...root.querySelectorAll('[data-weather-location]')];
  const target = root.querySelector('[data-forecast-days]');
  const status = root.querySelector('[data-forecast-status]');
  let selectedLocation = locationButtons[0]?.dataset.weatherLocation;
  let model = [];
  let failed = false;

  function render() {
    locationButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.weatherLocation === selectedLocation)));
    const availableDays = model[0]?.daily?.time ?? [];
    const dates = availableDays.slice(0, 8);
    target.replaceChildren();
    status.textContent = failed ? 'Predpoveď sa nepodarilo načítať.' : dates.length ? '' : 'Načítavam predpoveď…';
    for (const [resortIndex, point] of resorts.entries()) {
      if (point.locationId !== selectedLocation || !dates.length) continue;
      const daily = model[resortIndex]?.daily;
      const resort = element('section', '', 'forecast-resort');
      const heading = element('h3', `${point.name} · ${point.forecastPoint[2]} m`);
      const list = element('ol', '', 'forecast-strip');
      list.tabIndex = 0;
      list.setAttribute('aria-label', `Predpoveď po dňoch, ${point.name}`);
      for (const date of dates) {
        const index = daily?.time.indexOf(date) ?? -1;
        const item = element('li', '', 'forecast-day');
        const time = element('time', dateLabel(date));
        time.dateTime = date;
        item.append(time);
        if (index >= 0 && Number.isFinite(daily.weather_code[index])) {
          const [description, style, icon] = conditions.get(daily.weather_code[index]) ?? ['Premenlivé', 'cloud', '☁️'];
          const min = daily.temperature_2m_min[index];
          const max = daily.temperature_2m_max[index];
          const snow = daily.snowfall_sum[index];
          const wind = daily.wind_gusts_10m_max[index];
          const condition = element('span', '', `weather-condition weather-${style}`);
          const symbol = element('span', icon, 'weather-icon');
          symbol.setAttribute('aria-hidden', 'true');
          condition.append(symbol, document.createTextNode(description));
          item.append(condition);
          item.append(element('strong', Number.isFinite(min) && Number.isFinite(max) ? `${Math.round(min)}° / ${Math.round(max)}°` : 'Bez teploty'));
          if (Number.isFinite(snow)) item.append(element('small', `Sneh ${measurement.format(snow)} cm`));
          if (Number.isFinite(wind)) item.append(element('small', `Nárazy ${Math.round(wind)} km/h`));
        } else item.append(element('span', 'Zatiaľ bez predpovede', 'weather-unavailable'));
        list.append(item);
      }
      resort.append(heading, list);
      target.append(resort);
    }
  }

  for (const button of locationButtons) button.addEventListener('click', () => {
    selectedLocation = button.dataset.weatherLocation;
    render();
  });
  const query = new URLSearchParams({
    latitude: resorts.map(({ forecastPoint }) => forecastPoint[0]).join(','),
    longitude: resorts.map(({ forecastPoint }) => forecastPoint[1]).join(','),
    elevation: resorts.map(({ forecastPoint }) => forecastPoint[2]).join(','),
    timezone: 'Europe/Rome', forecast_days: '8',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max',
  });
  try {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Predpoveď je nedostupná.');
    model = await response.json();
    if (!Array.isArray(model) || !model.every(({ daily }) => Array.isArray(daily?.time))) throw new Error('Chybné údaje predpovede.');
  } catch { failed = true; model = []; }
  render();
}
