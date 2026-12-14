const measurement = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 1 });
const calendar = new Intl.DateTimeFormat('sk-SK', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'Europe/Rome' });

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

const dateLabel = (day) => calendar.format(new Date(`${day}T12:00:00Z`));
const element = (tag, text, css = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (css) node.className = css;
  return node;
};

export async function weatherForecast(root) {
  const resorts = JSON.parse(root.dataset.points);
  const locations = JSON.parse(root.dataset.locations);
  const tripDays = JSON.parse(root.dataset.days);
  const buttons = [...root.querySelectorAll('[data-forecast-period]')];
  const locationButtons = [...root.querySelectorAll('[data-weather-location]')];
  const target = root.querySelector('[data-forecast-days]');
  const status = root.querySelector('[data-forecast-status]');
  const weatherSource = root.querySelector('[data-weather-source] a');
  const cameraTarget = root.querySelector('[data-weather-camera]');
  let selectedLocation = locations[0]?.id;
  let requested = 'current';
  let selectedByUser = false;
  let model = [];
  let failed = false;

  function render() {
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.forecastPeriod === requested)));
    locationButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.weatherLocation === selectedLocation)));
    const availableDays = model[0]?.daily?.time ?? [];
    const dates = requested === 'trip' ? tripDays : availableDays.slice(0, 8);
    target.replaceChildren();
    if (!dates.length) {
      status.textContent = failed ? 'Predpoveď sa nepodarilo načítať. Otvor Bergfex pre vybrané stredisko.' : 'Načítavam predpoveď…';
    } else status.textContent = failed ? 'Predpoveď sa nepodarilo načítať. Otvor Bergfex pre vybrané stredisko.'
        : requested === 'trip' && !tripDays.every((day) => availableDays.includes(day)) ? 'Predpoveď na termín pobytu pribudne, keď sa dni dostanú do dosahu modelu.' : '';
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
    cameraTarget.replaceChildren();
    const location = locations.find(({ id }) => id === selectedLocation);
    weatherSource.parentElement.hidden = !location.weather;
    if (location.weather) weatherSource.href = location.weather;
    const cameraHeading = element('h3', `Webkamera · ${location.name}`);
    cameraTarget.append(cameraHeading);
    if (location.camera) {
      const label = element('p', location.camera.label, 'feature');
      const frame = element('iframe', '', 'webcam-embed');
      frame.title = `Webkamera, ${location.name}, ${location.camera.label}`;
      frame.src = location.camera.embed;
      frame.loading = 'lazy';
      frame.allow = 'autoplay; fullscreen';
      frame.allowFullscreen = true;
      const links = element('div', '', 'actions');
      for (const [href, text] of [[location.camera.page, 'Otvoriť kameru'], [location.camera.bergfex, 'Ďalšie zábery na Bergfexe']]) {
        const link = element('a', text, 'text-link');
        link.href = href;
        const mark = element('span', '↗', 'link-icon');
        mark.setAttribute('aria-hidden', 'true');
        link.prepend(mark);
        links.append(link);
      }
      cameraTarget.append(label, frame, links);
    } else {
      cameraTarget.append(element('p', 'Pre Cave del Predil nie je potvrdená samostatná živá kamera. Najbližšie zábery sú zo stredísk.'));
      const regionalCamera = element('a', 'Webkamery v regióne FVG', 'text-link');
      regionalCamera.href = 'https://www.meteo.fvg.it/home.php/webcam.php';
      const mark = element('span', '↗', 'link-icon');
      mark.setAttribute('aria-hidden', 'true');
      regionalCamera.prepend(mark);
      cameraTarget.append(regionalCamera);
    }
  }

  for (const button of buttons) button.addEventListener('click', () => {
    selectedByUser = true;
    requested = button.dataset.forecastPeriod;
    render();
  });
  for (const button of locationButtons) button.addEventListener('click', () => {
    selectedLocation = button.dataset.weatherLocation;
    render();
  });
  const query = new URLSearchParams({
    latitude: resorts.map(({ forecastPoint }) => forecastPoint[0]).join(','),
    longitude: resorts.map(({ forecastPoint }) => forecastPoint[1]).join(','),
    elevation: resorts.map(({ forecastPoint }) => forecastPoint[2]).join(','),
    timezone: 'Europe/Rome', forecast_days: '16',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,snowfall_sum,wind_gusts_10m_max',
  });
  try {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Predpoveď je nedostupná.');
    model = await response.json();
    if (!Array.isArray(model) || !model.every(({ daily }) => Array.isArray(daily?.time))) throw new Error('Chybné údaje predpovede.');
    if (!selectedByUser && model[0]?.daily?.time.some((day) => tripDays.includes(day))) requested = 'trip';
  } catch { failed = true; model = []; }
  render();
}
