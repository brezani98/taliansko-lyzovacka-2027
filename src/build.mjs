import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { apresSki, days, hourlyPasses, mealSchedule, packing, resorts, sharedGear, sources, standardPasses, trip } from './trip.mjs';
import { icon } from './icons.mjs';
import { shoppingCategories } from './shopping.mjs';
import { buildPwa } from './pwa.mjs';

const out = new URL('../dist/', import.meta.url);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const legacyPhotos = new Set(['cave-del-predil.jpg', 'sella-nevea.jpg', 'tarvisio.jpg']);
await cp(new URL('../public/', import.meta.url), out, {
  recursive: true,
  filter: (source) => !legacyPhotos.has(basename(source)),
});
const apiBase = process.env.TRIP_API_URL?.trim().replace(/\/+$/, '') || 'https://taliansko-lyzovacka-2027.taliansko-lyzovacka-2027.workers.dev';
if (apiBase && new URL(apiBase).protocol !== 'https:') throw new Error('TRIP_API_URL musí používať HTTPS.');
const assetVersion = '20261224-install';
const stayAssetVersion = '20261219-stay-thumbnails';
const expenseAssetVersion = '20261219-expense-delete';
const packingAssetVersion = '20261219-permanent-delete';
const skipassAssetVersion = '20261219-skipass-view-layout';
const cameraFrameCount = 6;

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const local = (url, label, style = '') => `<a${style ? ` class="${style}"` : ''} href="${url}">${label}</a>`;
const external = (url, label, style = 'text-link') => local(escape(url), label, style);
const maps = (path, values) => `https://www.google.com/maps/${path}/?${new URLSearchParams({ api: '1', ...values })}`;
const place = (query) => maps('search', { query });
const destinations = [
  { id: 'stay', name: trip.stay.name, place: trip.village, coordinates: [trip.stay.latitude, trip.stay.longitude] },
  ...resorts,
];

const pages = {
  home: ['', 'Úvod'], stay: ['ubytovanie', 'Ubytovanie'], program: ['program', 'Program'],
  skipasses: ['skipasy', 'Skipasy'], food: ['strava', 'Strava'], weather: ['pocasie', 'Počasie'],
  packing: ['balenie', 'Balenie a úlohy'], account: ['konto', 'Konto'], map: ['mapa', 'Mapa'],
  settings: ['nastavenia', 'Profil'], password: ['nastavenia/heslo', 'Zmena hesla'],
  expenses: ['vyuctovanie', 'Vyúčtovanie'], expenseNew: ['vyuctovanie/pridat', 'Pridať výdavok'],
};
const hrefFor = (from, to) => `${from === 'home' ? './' : '../'.repeat(pages[from][0].split('/').length)}${pages[to][0] ? `${pages[to][0]}/` : ''}`;
const action = (from, to, label, secondary = false) => local(hrefFor(from, to), label, `button${secondary ? ' button-secondary' : ''}`);
const guidePhoto = (file, alt) => ({ file: `${file}.webp`, width: 900, height: 600, alt });
const foodPhoto = guidePhoto('strava', 'Cestoviny, pečivo a syr na stole');
function photograph(root, { file, alt, width, height }, priority = false, preview = false) {
  const src = `${root}assets/${escape(file)}?v=${assetVersion}`;
  const thumbnail = (size) => `${root}assets/${escape(file.replace(/\.jpg$/i, `-${size}.webp`))}?v=${stayAssetVersion}`;
  const responsive = preview
    ? ` srcset="${thumbnail(480)} 480w, ${thumbnail(960)} 960w" sizes="(max-width: 44rem) calc(100vw - 64px), (max-width: 60rem) 45vw, 32vw"`
    : '';
  const image = `<img src="${preview ? thumbnail(480) : src}"${responsive} width="${width}" height="${height}" alt="${escape(alt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  return `<figure class="photo">${preview ? `<a href="${src}" data-stay-photo aria-label="${escape(`Zväčšiť fotografiu: ${alt}`)}">${image}</a>` : image}</figure>`;
}
const intro = (title, visual, actions = '', subtitle = '') => `<header class="page-intro container"><div class="intro-card${typeof visual === 'object' ? ' with-photo' : ''}"><div class="intro-copy"><h1>${title}</h1>${subtitle ? `<p class="lead">${subtitle}</p>` : ''}${actions ? `<div class="actions">${actions}</div>` : ''}</div>${typeof visual === 'object' ? photograph('../', visual, true) : `<span class="intro-symbol">${icon(visual)}</span>`}</div></header>`;
const section = (title, body, id = '', hideTitle = false) => `<section class="container content-section"${id ? ` id="${id}"` : ''}><h2${hideTitle ? ' class="visually-hidden"' : ''}>${title}</h2>${body}</section>`;
const text = (tag, body, css = '') => `<${tag}${css ? ` class="${css}"` : ''}>${escape(body)}</${tag}>`;
const panel = (title, content, id = '') => `<article class="panel"${id ? ` id="${id}"` : ''}><h3>${title}</h3>${content}</article>`;
const longDay = new Intl.DateTimeFormat('sk-SK', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const formattedDay = (date) => longDay.format(new Date(date));
const programDays = [
  { type: 'travel', symbol: 'car', navigation: true },
  { type: 'sella', symbol: 'mountain', link: ['../mapa/#sella-nevea-mapa', 'Mapa zjazdoviek'] },
  { type: 'tarvisio', symbol: 'mountain', link: ['../mapa/#tarvisio-mapa', 'Mapa zjazdoviek'] },
  { type: 'rest', symbol: 'house' },
  { type: 'sella', symbol: 'mountain', link: ['../mapa/#sella-nevea-mapa', 'Mapa zjazdoviek'] },
  { type: 'outing', symbol: 'map', link: ['../mapa/#vylety', 'Tipy na výlety'] },
  { type: 'flexible', symbol: 'mountain', link: ['../pocasie/', 'Predpoveď'] },
  { type: 'travel', symbol: 'house' },
];
const rowDays = (schedule) => `<ol class="schedule">${schedule.map(([date, , name, desc], index) => {
  const { type, symbol, link, navigation } = programDays[index];
  const action = navigation
    ? destinationLink(destinations[0], `Navigácia ${icon('arrow')}`, 'schedule-link')
    : link ? local(link[0], `${link[1]} ${icon('arrow')}`, 'schedule-link') : '';
  return `<li data-day-type="${type}">
    <div class="schedule-card-top"><time datetime="${date}">${formattedDay(date)}</time><span class="tile-icon">${icon(symbol)}</span></div>
    <div class="schedule-entry">${text('h3', name)}${desc ? text('p', desc) : ''}
      ${action}
    </div>
  </li>`;
}).join('')}</ol>`;
const note = (body) => `<p class="note">${body}</p>`;
const labels = ['dní', 'hodín', 'minút', 'sekúnd'];
const navIcons = { program: 'calendar', skipasses: 'ticket', stay: 'house', food: 'food', weather: 'cloud', packing: 'checklist', map: 'map', expenses: 'receipt' };
const quickLinks = ['packing', 'map', 'stay', 'food'];
const departureDate = new Date(trip.departure);
const departureTime = new Intl.DateTimeFormat('sk-SK', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Bratislava',
});
const departureDay = new Intl.DateTimeFormat('sk-SK', { dateStyle: 'long', timeZone: 'Europe/Bratislava' });

const home = () => `
  <section class="container home-hero" aria-labelledby="hero-title">
    <div class="home-stage">
      <div class="home-copy">
        <svg class="home-sun" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4 57 29 76 12 70 36 96 33 76 50 96 67 70 64 76 88 57 71 50 96 43 71 24 88 30 64 4 67 24 50 4 33 30 36 24 12 43 29Z"></path><circle cx="50" cy="50" r="13"></circle></svg>
        <h1 id="hero-title">Lyžovačka<br>v Taliansku</h1>
        <p class="home-date"><strong>${trip.dates}</strong><span>Sella Nevea, Tarvisio, Cave del Predil.</span></p>
        <div class="actions">${action('home', 'program', icon('calendar') + ' Program')}</div>
      </div>
      <div class="home-visual">
        <svg class="home-edge" viewBox="0 0 32 400" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H12C30 72 2 122 13 198S29 323 10 400H0Z"></path></svg>
        <img class="home-image" src="./assets/julske-alpy.jpg" width="1536" height="1024" alt="Ilustračný zimný pohľad na zasnežené vrcholy a lesy Julských Álp" fetchpriority="high">
        <section class="countdown" aria-labelledby="countdown-caption" data-departure="${trip.departure}"${trip.departureConfirmed ? '' : ' data-days-only'}>
          <div class="countdown-card">
            <h2 id="countdown-caption" data-countdown-title>Do odchodu</h2>
            <div class="clock" aria-hidden="true">${(trip.departureConfirmed ? labels : labels.slice(0, 1)).map((label, index) => `<div><span class="clock-number" data-clock="${index}">…</span><span data-clock-unit>${label}</span></div>`).join('')}</div>
            <p data-countdown-summary class="visually-hidden">Odchod ${escape(departureDay.format(departureDate))}.</p>
            <p class="clock-note">${trip.departureConfirmed ? escape(departureTime.format(departureDate)) : 'Presný čas odchodu upresníme.'}</p>
          </div>
        </section>
      </div>
    </div>
  </section>
  <section class="container content-section home-overview" aria-labelledby="overview-title">
    <h2 id="overview-title">Rýchly prístup</h2>
    <div class="quick-links">${quickLinks.map((key) => `<a href="${hrefFor('home', key)}"><span class="tile-icon">${icon(navIcons[key])}</span><strong>${pages[key][1]}</strong>${icon('arrow')}</a>`).join('')}</div>
  </section>`;
function stayPhoto(key) {
  const photo = trip.stay.photos[key];
  return photo ? photograph('../', photo, false, true) : '';
}

function stayAmenities(items) {
  return `<ul class="stay-amenities" role="list">${items.map(([symbol, label, count]) =>
    `<li>${icon(symbol)}<span>${count ? `<strong>${count}×</strong> ` : ''}${escape(label)}</span></li>`
  ).join('')}</ul>`;
}

const bedroomBeds = [
  ['doubleBed', 'Manželská posteľ', 1],
  ['bed', 'Samostatná posteľ (200 × 80 cm)', 2],
];

const stay = () => `<div class="container stay-summary">
  ${intro(trip.stay.name, 'house', destinationLink(destinations[0], `${icon('navigation')} Navigácia`, 'button'), trip.village)}
  ${section('Kapacita a toalety', `<dl class="stay-facts"><div><dt>Kapacita</dt><dd>10 + 2 <small>lôžok a prísteliek</small></dd></div><div><dt>Toalety</dt><dd>2</dd></div></dl>`, 'kapacita', true)}
  </div>
  ${section('Vybavenie', `<div class="stay-shared">${stayAmenities([
    ['wifi', 'Wi-Fi'],
    ['car', 'Parkovanie'],
    ['noPets', 'Domáce zvieratá nie sú povolené'],
  ])}</div>`, 'vybavenie')}
  ${section('Spálne a obývacia izba', `<div class="stay-rooms" id="fotografie">${[
    ['bedroomOne', 'Hlavná spálňa', [...bedroomBeds, ['desk', 'Písací stôl'], ['chair', 'Stolička'], ['wardrobe', 'Skriňa']]],
    ['bedroomTwo', 'Druhá spálňa', [...bedroomBeds, ['wardrobe', 'Skriňa']]],
    ['livingRoom', 'Obývacia izba', [
      ['sofa', 'Rozkladací gauč (145 cm)', 1],
      ['bed', 'Prístelka (200 × 80 cm)', 2],
      ['tv', 'TV s Disney+ a O2 TV'],
      ['cabinet', 'Skrinka pod TV'],
      ['dice', 'Spoločenské hry'],
    ]],
  ].map(([photo, title, items]) => panel(title, stayAmenities(items) + stayPhoto(photo))).join('')}</div>`, 'izby', true)}
  ${section('Kuchyňa, kúpeľne a terasa', `<div class="columns stay-feature">
    ${panel('Kuchyňa', stayAmenities([
      ['food', 'Riad, poháre a kuchynské náčinie'],
      ['fridge', 'Chladnička'],
      ['microwave', 'Mikrovlnka'],
      ['dishwasher', 'Umývačka'],
      ['table', 'Stôl pre 10 ľudí'],
      ['coffee', 'Dolce Gusto (kapsule si prines)'],
      ['moka', 'Moka kanvica'],
      ['kettle', 'Rýchlovarná kanvica'],
      ['toaster', 'Toastovač'],
    ]) + stayPhoto('kitchen'))}
    ${panel('Prvá kúpeľňa', stayAmenities([
      ['shower', 'Sprcha'],
      ['towel', 'Uteráky'],
      ['soap', 'Toaletné potreby'],
      ['hairdryer', 'Fén'],
      ['toilet', 'Záchod'],
    ]) + stayPhoto('bathroom'))}
    ${panel('Druhá kúpeľňa', stayAmenities([
      ['washer', 'Práčka'],
      ['dryer', 'Sušička'],
      ['boot', 'Sušiak na lyžiarky'],
      ['toilet', 'Záchod'],
    ]) + note('Bez fotografie'))}
    ${panel('Terasa', stayAmenities([
      ['grill', 'Gril'],
      ['table', 'Sedenie pre 10 až 12 ľudí'],
    ]) + stayPhoto('terrace'), 'terasa')}
  </div>`, 'kuchyna-kupelna', true)}
  <dialog class="stay-photo-dialog" aria-label="Náhľad fotografie">
    <div class="stay-photo-toolbar">
      <button type="button" class="button button-secondary" data-photo-close autofocus>${icon('close')} Zavrieť</button>
    </div>
    <img alt="">
  </dialog>`;

const program = () => `${intro('Program', 'calendar', '', trip.dates)}
  ${section('Plán po dňoch', text('p', 'Poradie lyžiarskych dní závisí od počasia a prevádzky lanoviek.', 'schedule-note') + rowDays(days), '', true)}`;

const resortVideos = (r) => r.videos?.length ? `<div class="resort-videos">
  ${r.videos.map(({ id, title }) => `<div class="resort-video" data-video="${id}">
    <button class="video-preview" type="button" data-video-play aria-label="Prehrať video: ${escape(title)}">
      <img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy" decoding="async">
      <span class="video-play" aria-hidden="true">▶</span>
    </button>
    <span class="video-title">${escape(title)}</span>
    <a class="text-link" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">YouTube ${icon('external')}</a>
  </div>`).join('')}
</div>` : '';

const pisteMaps = () => section('Mapy zjazdoviek', `<div data-piste-maps>
  <div class="segmented-control" role="group" aria-label="Mapa strediska" data-piste-switch hidden>${resorts.map((r, index) => `<button type="button" class="button button-secondary" data-piste-select="${r.id}" aria-controls="${r.id}-mapa" aria-pressed="${index === 0}">${r.name}</button>`).join('')}</div>
  ${resorts.map((r) => `<article class="piste-card" id="${r.id}-mapa" data-piste-map="${r.id}">
    <figure class="piste-preview">
      ${external(r.skiPdf, `<img src="../assets/${r.skiImage.file}" width="${r.skiImage.width}" height="${r.skiImage.height}" alt="Mapa zjazdoviek, ${r.name}. Otvoriť originálne PDF." loading="lazy" decoding="async">`, 'piste-pdf')}
      ${r.id === apresSki.resort ? local('#apreski', `${icon('pin')} ${apresSki.name}`, 'piste-apres') : ''}
    </figure>
    <div class="actions">${external(r.skiPdf, 'PDF v plnej kvalite', 'button button-secondary')}${external(r.skiEmbed, `${icon('external')} Interaktívna mapa`, 'button')}${external(r.map, 'Stav tratí')}</div>
  </article>`).join('')}
</div>`, 'zjazdovky');

const resortDetails = () => `${section('Strediská', `<div class="columns">${resorts.map((r) => `<article class="panel resort-detail" id="${r.id}"><h3>${r.name}</h3>${text('p', r.feature, 'feature')}${text('p', r.description)}<div class="actions">${local(`#${r.id}-mapa`, 'Mapa zjazdoviek', 'button button-secondary')}</div>${resortVideos(r)}</article>`).join('')}</div>${note(`Viacdňový skipas platí v oboch areáloch na po sebe idúce dni. ${external(sources.skipass, 'Cenník 2026/27')} a ${external(sources.calendar, 'zimný kalendár')}.`)}`, '')}
  ${section('Výlety', `<div class="columns">
    ${panel('Lago del Predil', text('p', 'Prechádzka pri jazere podľa stavu chodníkov.') + external(sources.lake, 'Informácie o jazere'))}
    ${panel('Baňa Raibl', text('p', 'Prehliadky bývalej bane v Cave del Predil.') + external(sources.mine, 'Otváracie hodiny'))}
    ${panel('Jazerá Fusine', text('p', 'Dve ľadovcové jazerá pri Tarvisiu. Over zimný prístup a parkovanie.') + external(sources.fusine, 'Informácie o jazerách'))}
    ${panel('Monte Lussari', text('p', 'Kabínková lanovka z Camporossa aj pre peších.') + external(sources.lussari, 'Informácie o výlete'))}
  </div>`, 'vylety')}`;

const weatherLocations = [
  { id: 'sella-nevea', name: 'Sella Nevea', points: [
    { station: 'lower', name: 'Dolná stanica', forecastPoint: [...resorts[0].coordinates, 1190] },
    { station: 'upper', name: 'Horná stanica', forecastPoint: resorts[0].forecastPoint },
  ] },
  { id: 'tarvisio', name: 'Tarvisio', points: [
    { station: 'lower', name: 'Camporosso', forecastPoint: [...resorts[1].coordinates, 820] },
    { station: 'upper', name: 'Monte Lussari', forecastPoint: resorts[1].forecastPoint },
  ] },
  { id: 'cave-del-predil', name: 'Cave del Predil', points: [
    { name: 'Obec', forecastPoint: [trip.stay.latitude, trip.stay.longitude, 900] },
  ] },
];

const cameraCard = (r, index) => `<article class="camera-card" id="kamera-${r.id}"${index ? ' hidden' : ''} data-camera="${r.id}" data-camera-archive="${escape(JSON.stringify(r.cameraArchive))}" data-camera-limit="${cameraFrameCount}">
    <div class="camera-head"><div><h2>Webkamera</h2><p>${r.cameraLabel}</p></div></div>
    <div class="camera-image"><img src="${escape(r.cameraImage)}" alt="Webkamera, ${r.name}, ${r.cameraLabel}" loading="lazy" decoding="async">
      <p class="camera-loading" data-camera-loading role="status" hidden>Načítavam záber…</p>
      <div class="camera-error" data-camera-error hidden><p>Snímka je dočasne nedostupná.</p>${external(r.cameraPage, 'Otvoriť kameru', 'button button-secondary')}</div>
    </div>
    <div class="camera-timeline" data-camera-timeline hidden>
      <div class="camera-timeline-head">
        <p data-camera-status role="status">Načítavam zábery…</p>
        <span data-camera-index aria-hidden="true"></span>
      </div>
      <div class="camera-slider" role="group" aria-label="Časová os, ${r.name}" data-camera-controls hidden>
        <button class="icon-button camera-step" type="button" aria-label="Staršia snímka" data-camera-previous>${icon('arrow')}</button>
        <input type="range" min="0" max="0" value="0" aria-label="Snímka z archívu, ${r.name}" data-camera-range>
        <button class="icon-button camera-step" type="button" aria-label="Novšia snímka" data-camera-next>${icon('arrow')}</button>
      </div>
    </div>
  </article>`;

const weather = () => `${intro('Počasie', 'cloud')}
  <div class="container content-section weather-layout" data-forecast data-points="${escape(JSON.stringify(weatherLocations.flatMap((location) => location.points.map((point) => ({ ...point, locationId: location.id })))))}">
    <div class="weather-location">
      <div class="weather-location-track" role="group" aria-label="Lokalita predpovede" data-weather-track>
        ${weatherLocations.map(({ id, name }, index) => `<button class="weather-location-card" type="button" data-weather-location="${id}" aria-pressed="${index === 0}" aria-controls="predpoved" aria-label="${name}">
          <span class="tile-icon">${icon(index === 2 ? 'house' : 'mountain')}</span>
          <strong>${name}</strong>
          <span data-weather-preview>Načítavam predpoveď…</span>
        </button>`).join('')}
      </div>
      <div class="weather-location-arrows" aria-label="Listovanie lokalitami" role="group">
        <button class="icon-button" type="button" data-weather-step="-1" aria-label="Predchádzajúca lokalita" aria-disabled="true">${icon('arrow')}</button>
        <button class="icon-button" type="button" data-weather-step="1" aria-label="Nasledujúca lokalita">${icon('arrow')}</button>
      </div>
    </div>
    <section class="weather-forecast" id="predpoved">
      <h2>Predpoveď počasia</h2>
      <div class="weather-options">
        <div class="segmented-control" role="group" aria-label="Stanica" data-weather-stations>
          <button class="button button-secondary" data-weather-station="lower" type="button" aria-pressed="true">Dolná stanica</button>
          <button class="button button-secondary" data-weather-station="upper" type="button" aria-pressed="false">Horná stanica</button>
        </div>
        <div class="segmented-control" role="group" aria-label="Rozlíšenie predpovede">
          <button class="button button-secondary" data-weather-period="daily" type="button" aria-pressed="true">Denná</button>
          <button class="button button-secondary" data-weather-period="hourly" type="button" aria-pressed="false">Hodinová</button>
        </div>
      </div>
      <p class="note" data-forecast-status role="status">Načítavam predpoveď…</p>
      <button class="plain-button" type="button" data-forecast-retry hidden>Skúsiť znova</button><div data-forecast-days></div>
      <p class="attribution">${external('https://open-meteo.com/', 'Open-Meteo')} · ${external('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}</p>
      <noscript><p>Predpoveď potrebuje JavaScript.</p></noscript>
    </section>
    <section class="weather-cameras" id="kamery">${resorts.map(cameraCard).join('')}</section>
  </div>`;

const food = () => `${intro('Predbežný jedálniček', foodPhoto)}
  <div class="container food-shopping-link">${local('../balenie/#nakupny-zoznam', `${icon('plus')} Pridať do nákupného zoznamu`, 'button')}</div>
  ${section('Jedlo po dňoch', `<ol class="meal-days">${days.map(([date]) => {
    const [breakfast, dinner] = mealSchedule[date] ?? [];
    return `<li class="meal-day"><h3><time datetime="${date}">${formattedDay(date)}</time></h3><dl>
      <div><dt>${icon('sun')} Raňajky</dt><dd${breakfast ? '' : ' class="pending"'}>${escape(breakfast || 'Upresníme')}</dd></div>
      <div><dt>${icon('food')} Skorá večera</dt><dd${dinner ? '' : ' class="pending"'}>${escape(dinner || 'Upresníme')}</dd></div>
    </dl></li>`;
  }).join('')}</ol>`, 'jedalnicek', '', true)}
  ${section('Občerstvenie', `<div class="columns">
    ${panel('Na svah', text('p', 'Tyčinky, sladkosti, energetické nápoje, voda a čaj.'))}
    ${panel('Na ubytovanie', text('p', 'Chipsy, chrumky, nealko, Jägermeister, gin s tonikom a pivo.'))}
  </div>`, '')}
  ${section('Spoločný nákup', `<div class="columns">
    ${panel('Nákup po ceste', external(place('supermarket Tarvisio, Italy'), 'Potraviny v Tarvisiu'))}
    ${panel('Dohoda pred odchodom', text('p', 'Rozdeľme si nákup a varenie. Alergie a diéty riešme súkromne.') + local('../balenie/#nakupny-zoznam', `${icon('checklist')} Otvoriť nákupný zoznam`, 'button button-secondary'))}
  </div>`, '')}`;

const packingTotal = packing.reduce((total, [, items]) => total + items.length, 0);
const addListButton = (group, label) => `<button type="button" class="button button-secondary list-add" data-list-add aria-label="${label}" title="${label}" aria-controls="${group}-entry" aria-expanded="false" hidden>${icon('plus')}</button>`;
const addListForm = (group) => `<form id="${group}-entry" class="list-entry" data-list-form hidden>
  <label>Názov položky<input name="title" maxlength="160" required></label>
  <div class="actions"><button type="submit" class="button">Pridať</button><button type="button" class="button button-secondary" data-list-cancel>Zrušiť</button></div>
  <p class="note" role="status" data-list-feedback></p>
</form>`;
const sectionEdit = () => '<button type="button" class="section-edit" data-section-edit aria-pressed="false" hidden>Upraviť</button>';
const packingHeading = (title, symbol, editable = false) => `<summary class="packing-heading"><span class="tile-icon">${icon(symbol)}</span><span class="packing-heading-title">${title}</span>${editable ? sectionEdit() : ''}${icon('more')}</summary>`;
const shoppingList = () => `<section class="container content-section" id="nakupny-zoznam" data-shopping>
  <h2>Nákupný zoznam</h2>
  <div class="shopping-feedback" data-shopping-feedback>
    <p data-shopping-sign-in>${local('../konto/', 'Prihlásiť sa na úpravy nákupu', 'text-link')}</p>
    <p class="note" role="status" data-shopping-status></p>
  </div>
  <div class="shopping-categories">
  ${shoppingCategories.map(({ title, icon: symbol, groups }, index) => `<details class="packing-section" data-shopping-category${index === 0 ? ' open' : ''}>
    ${packingHeading(title, symbol)}
    <div class="packing-section-content shopping-meals">${groups.map(([group, dish, items]) => `<section class="shopping-meal" data-shopping-group="${group}">
      <div class="shopping-heading"><h3 tabindex="-1">${dish}</h3>${sectionEdit()}</div>
      <ul class="shopping-rows" data-shopping-rows>${items.map(([id, name, quantity]) => `<li data-shopping-row="base-${id}"><span><strong>${name}</strong><small>${quantity}</small></span></li>`).join('')}</ul>
      <button class="button button-secondary shopping-add" type="button" data-shopping-add aria-label="Pridať položku" title="Pridať položku" aria-expanded="false" aria-controls="shopping-${group}" hidden>${icon('plus')}</button>
      <form class="list-entry shopping-form" id="shopping-${group}" data-shopping-form hidden>
        <label>Názov položky<input name="title" maxlength="160" required></label>
        <label>Množstvo (voliteľné)<input name="quantity" maxlength="80" placeholder="napr. 2 balenia"></label>
        <div class="actions"><button type="submit" class="button">Pridať</button><button type="button" class="button button-secondary" data-shopping-cancel>Zrušiť</button></div>
        <p class="note" role="status" data-shopping-form-status></p>
      </form>
    </section>`).join('')}</div>
  </details>`).join('')}
  </div>
</section>`;
const packingPage = () => `${intro('Balenie a úlohy', 'checklist')}
  <div class="container packing-summary" data-packing-summary>
    <div class="progress-wrap"><label for="packing-progress">Vybavené <strong data-progress-label>— / ${packingTotal}</strong></label><progress id="packing-progress" value="0" max="${packingTotal}" hidden></progress></div>
    <a class="button" href="${hrefFor('packing', 'account')}" data-packing-sign-in>Prihlásiť sa na úpravy</a><p class="note" data-packing-message role="status"></p>
  </div>
  <div class="container columns packing-columns" data-packing>
    <details class="packing-section packing-personal" data-personal open hidden>
      ${packingHeading('Osobné položky', 'profile', true)}
      <div class="packing-section-content"><p class="note" data-personal-empty>Zatiaľ bez vlastných položiek.</p>
      <ul class="checklist" data-personal-items hidden></ul>
      ${addListButton('personal', 'Pridať osobnú položku')}${addListForm('personal')}</div>
    </details>
    ${packing.map(([title, items], index) => {
      const scope = ['packing-ready', 'packing-equipment', 'packing-clothes', 'packing-meds'][index];
      const symbol = ['checklist', 'mountain', 'clothes', 'medicine'][index];
      return `<details class="packing-section" open>${packingHeading(title, symbol, true)}
        <div class="packing-section-content"><ul class="checklist" data-packing-group="${scope}">${items.map(([id, label, url]) => `<li><label><input type="checkbox" value="${id}" disabled>${text('span', label)}</label>${url ? external(url, 'Odkaz', 'item-link') : ''}</li>`).join('')}</ul>
        ${addListButton(scope, `Pridať riadok do sekcie ${title}`)}${addListForm(scope)}</div></details>`;
    }).join('')}
  </div>
  <section class="container content-section" id="spolocne-veci" data-gear>
    <details class="packing-section" open>${packingHeading('Spoločné veci', 'gear', true)}
    <div class="packing-section-content">
    <p class="note" data-gear-status role="status">Načítavam zoznam…</p>
    <p data-gear-login hidden>${local('../konto/', 'Prihlásiť sa', 'text-link')}</p>
    <ul class="gear-list" data-gear-items>${sharedGear.map(([id, title]) => `<li data-gear-item="${id}">${text('strong', title)}<span data-gear-person>Voľné</span><button class="button button-secondary" type="button" data-gear-action hidden>Prinesiem</button></li>`).join('')}</ul>
    ${addListButton('gear', 'Pridať spoločnú vec')}${addListForm('gear')}
    </div></details>
  </section>
  ${shoppingList()}`;

const confirmationField = () => '<label>Zopakuj heslo<input name="confirmation" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label>';
const accountFields = (create) => `<label>Meno alebo prezývka<input name="name" minlength="2" maxlength="32" autocomplete="username" required></label><label>Heslo<input name="password" type="password" ${create ? 'minlength="8" ' : ''}maxlength="128" autocomplete="${create ? 'new-password' : 'current-password'}" required></label>${create ? confirmationField() : ''}`;
const account = () => `${intro('Konto', 'profile')}
  <div class="container content-section" data-account>
    <p class="note" data-account-message role="status">Načítavam konto…</p>
    <section class="panel account-panel" data-account-start hidden>
      <div class="account-switch" role="group" aria-label="Spôsob prístupu">
        <button type="button" data-account-mode="login" aria-pressed="true">Prihlásenie</button>
        <button type="button" data-account-mode="register" aria-pressed="false">Registrácia</button>
      </div>
      <h2 class="visually-hidden" data-account-form-title>Prihlásenie</h2>
      <form data-create-account><label>Meno alebo prezývka<input name="name" minlength="2" maxlength="32" autocomplete="username" required></label>
        <label>Heslo<input name="password" type="password" maxlength="128" autocomplete="current-password" required></label>
        <div data-account-confirm hidden>${confirmationField()}</div>
        <button class="button" type="submit" data-account-submit>Prihlásiť sa</button>
      </form>
    </section>
    <section class="panel account-panel" data-account-current hidden>
      <h2 data-account-name></h2>
      <form data-upgrade-account hidden><p>Po nastavení hesla zostane zoznam v konte.</p>${accountFields(true)}<button class="button" type="submit">Nastaviť heslo</button></form>
      <div class="actions">${action('account', 'settings', 'Profil')}${action('account', 'packing', 'Balenie', true)}${action('account', 'expenses', 'Vyúčtovanie', true)}${local('../mapa/#skupina', 'Mapa skupiny', 'button button-secondary')}<button class="plain-button" data-sign-out type="button">Odhlásiť sa</button></div>
    </section>
    <noscript><p>Na používanie konta povoľ JavaScript.</p></noscript>
  </div>`;

const settings = () => `${intro('Profil', 'profile')}
  <div class="container settings-layout" data-settings>
    <section class="panel settings-panel" data-install-section>
      <h2>Pridať na plochu</h2>
      <button class="button" type="button" data-install-app hidden>Pridať aplikáciu</button>
      <details><summary>Postup pre iPhone a Android</summary><ul class="prose-list">
        <li>iPhone · Safari → Zdieľať → Pridať na plochu.</li>
        <li>Android · Menu prehliadača → Inštalovať aplikáciu alebo Pridať na plochu.</li>
      </ul></details>
    </section>
    <section class="panel settings-panel"><h2>Vzhľad</h2>
      <button class="setting-row" type="button" data-theme-toggle aria-pressed="false">${icon('moon')} Tmavý režim<span class="setting-switch" aria-hidden="true"></span></button>
      <button class="setting-row" type="button" data-snow-toggle aria-pressed="true">${icon('snow')} Padajúci sneh<span class="setting-switch" aria-hidden="true"></span></button>
    </section>
    <section class="panel settings-panel"><h2>Jazyk</h2>
      <div class="account-switch" role="group" aria-label="Jazyk">
        <button type="button" data-language="sk" aria-pressed="true">Slovenčina</button>
        <button type="button" data-language="cs" aria-pressed="false">Čeština</button>
        <button type="button" data-language="en" aria-pressed="false">English</button>
      </div>
    </section>
    <section class="panel settings-panel"><h2>Konto</h2>
      <p data-settings-status role="status" class="note"></p>
      <a class="button" data-settings-login href="../konto/" hidden>Prihlásiť sa</a>
      <div class="actions profile-actions" data-profile-actions hidden>
        <a class="button" data-profile-password href="./heslo/">Zmeniť heslo</a>
        <button class="button button-danger" data-profile-sign-out type="button">Odhlásiť sa</button>
      </div>
    </section>
  </div>`;

const password = () => `${intro('Zmena hesla', 'profile')}
  <div class="container settings-layout" data-password-page>
    <section class="panel settings-panel">
      <p data-settings-status role="status" class="note"></p>
      <a class="button" data-settings-login href="../../konto/" hidden>Prihlásiť sa</a>
      <form data-change-password hidden>
        <label>Súčasné heslo<input name="currentPassword" type="password" autocomplete="current-password" maxlength="128" required></label>
        <label>Nové heslo<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label>
        ${confirmationField()}
        <button class="button" type="submit">Zmeniť heslo</button>
      </form>
      ${local('../', 'Späť na profil', 'button button-secondary')}
    </section>
  </div>`;

function destinationLink({ name, coordinates }, label, style = '') {
  const destination = coordinates.join(',');
  const href = maps('dir', { destination, travelmode: 'driving' });
  return `<a${style ? ` class="${style}"` : ''} href="${escape(href)}" data-destination="${destination}" data-destination-name="${escape(name)}">${label}</a>`;
}

const navigation = () => section('Navigácia', `<ul class="destination-list">${destinations.map((destination) => `<li>${destinationLink(destination,
  `<span><strong>${destination.name}</strong><small>${destination.place}</small></span><span class="tile-icon">${icon('navigation')}</span>`)}</li>`).join('')}</ul>`, 'navigacia');

const map = () => `${intro('Mapa a strediská', 'map', [
    local('#navigacia', `${icon('navigation')} Navigácia`, 'button button-secondary'),
    local('#mapa-okolia', `${icon('map')} Mapa okolia`, 'button button-secondary'),
    local('#zjazdovky', `${icon('mountain')} Zjazdovky`, 'button button-secondary'),
  ].join(''))}
  ${navigation()}
  <div class="container content-section map-layout" data-group-map data-places="${escape(JSON.stringify([...destinations, apresSki].map(({ id, name, place, coordinates }) => ({ id, name, place, coordinates }))))}">
    <section class="map-panel panel" id="mapa-okolia" aria-labelledby="map-title">
      <h2 id="map-title">Ubytovanie a strediská</h2>
      <div class="segmented-control map-view-switch" role="group" aria-label="Zobrazenie mapy">
        <button class="button button-secondary" type="button" data-map-mode="mapy" aria-pressed="true">Mapy.com</button>
        <button class="button button-secondary" type="button" data-map-mode="points" aria-pressed="false">Body a skupina</button>
      </div>
      <div data-map-mode-panel="mapy">
        <iframe class="mapy-embed" src="https://mapy.com/s/gucepamafo" title="Zimná mapa okolia Sella Nevea a Tarvisia na Mapy.com" loading="lazy" allowfullscreen></iframe>
      </div>
      <div data-map-mode-panel="points" hidden>
      <div class="map-controls" role="group" aria-label="Miesta na mape">${[
        ['all', 'Celá oblasť', 'map'], ['stay', 'Ubytovanie', 'house'], ...resorts.map(({ id, name }) => [id, name, 'mountain']),
        [apresSki.id, apresSki.name, 'pin'],
      ].map(([id, name, symbol]) => `<button class="button button-secondary"${id === apresSki.id ? ` id="${id}"` : ''} data-view="${id}" aria-pressed="${id === 'all'}" type="button">${icon(symbol)}${name}</button>`).join('')}</div>
      <div class="map-style-controls" data-map-style-controls hidden role="group" aria-label="Podklad Mapy.com">
        <button type="button" class="button button-secondary" data-map-style="winter" aria-pressed="true">Zimná</button>
        <button type="button" class="button button-secondary" data-map-style="outdoor" aria-pressed="false">Turistická</button>
        <button type="button" class="button button-secondary" data-map-style="basic" aria-pressed="false">Základná</button>
      </div>
      <div class="map-canvas" data-map-canvas aria-label="Interaktívna mapa stredísk"></div>
      <div class="actions map-external">
        <a class="button button-secondary" data-mapy-link href="https://mapy.com/fnc/v1/showmap?mapset=winter&amp;center=13.50,46.446&amp;zoom=11" target="_blank" rel="noopener noreferrer">${icon('external')} Zimná mapa Mapy.com</a>
        <p class="note" data-mapy-status hidden>Podklad Mapy.com sa nepodarilo načítať.</p>
      </div>
      <ul class="map-legend" data-map-legend hidden><li class="legend-easy">Ľahká zjazdovka</li><li class="legend-mid">Stredná</li><li class="legend-hard">Ťažká</li><li class="legend-unknown">Bez klasifikácie</li><li class="legend-lift">Lanovka alebo vlek</li></ul>
      <p class="note" data-tile-status hidden>Podklad je nedostupný. ${local('#zjazdovky', 'Pozri si mapy zjazdoviek.', 'text-link')}</p>
      </div>
      <noscript><p>Na interaktívnu mapu povoľ JavaScript.</p></noscript>
    </section>
    <aside class="map-sidebar">
    <section class="panel group-panel" id="skupina"><h2>Mapa skupiny</h2><p>Polohu vidia iba prihlásení s kódom skupiny, kým máš stránku zobrazenú.</p>
      <button class="button button-secondary" type="button" data-show-group-map>Zobraziť skupinu na mape</button>
      <p class="note" data-map-message role="status"></p>
      <p data-map-sign-in hidden>${local('../konto/', 'Prihlásiť sa', 'button button-secondary')}</p>
      <form data-map-join hidden><label>Kód skupiny<input name="code" type="password" maxlength="128" required></label><button class="button" type="submit">Otvoriť mapu skupiny</button></form>
      <div class="group-controls" data-map-controls hidden><button class="button" data-location-toggle type="button">Zdieľať moju polohu</button><button class="plain-button" data-map-leave type="button">Zavrieť mapu skupiny</button><ul class="people-positions" data-positions></ul></div>
    </section>
    </aside>
  </div>
  ${pisteMaps()}
  ${resortDetails()}`;

const skipassPrice = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' });
const skipassFee = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

function skipassCard({ hours, price, family }, cardFee = 0) {
  const total = price + cardFee;
  const duration = `${hours} ${hours < 5 ? 'hodiny' : 'hodín'}`;
  return `<article class="skipass-card">
    <h3>${duration}${cardFee ? `<span>${family ? 'Rodinný' : 'Individuálny'}</span>` : ''}</h3>
    <div>
      <p class="skipass-price"><span class="visually-hidden">Celková cena </span>${skipassPrice.format(total)}</p>
      <p class="skipass-card-fee">${cardFee ? `${skipassFee.format(price)} + ${skipassFee.format(cardFee)} za kartu` : 'Bez poplatku za kartu'}</p>
    </div>
    <p class="skipass-rate">${skipassPrice.format(total / hours)} / hod.</p>
    <div class="skipass-terms">
      <p>${cardFee ? 'Celá sezóna vo všetkých strediskách FVG.' : 'Jeden deň v stredisku, ktoré skipas vydalo.'}</p>
      ${family ? '<p>Min. 3 členovia jednej domácnosti.</p>' : ''}
    </div>
  </article>`;
}

const skipassSwitch = (attribute, options) => `<div class="segmented-control skipass-switch" role="group" aria-label="${attribute.label}" data-skipass-controls hidden>
  ${options.map(([value, label], index) => `<button type="button" class="button button-secondary" data-skipass-${attribute.name}="${value}" aria-pressed="${index === 0}">${label}</button>`).join('')}
</div>`;
const hourSwitch = (hours) => skipassSwitch({ name: 'hours', label: 'Počet hodín' }, hours.map((h) => [h, `${h} hod.`]));
const standardCategories = [
  ['adult', 'Dospelý', '1963 – 2007'],
  ['senior', 'Senior', '1952 – 1962'],
  ['reduced', 'Junior / 75+', '2008 – 2019 alebo 1951 a skôr'],
  ['baby', 'Dieťa', '2020 – 2024'],
];
function standardCard(period, { duration, prices }) {
  const title = period === 'hours' ? `${duration} ${duration < 5 ? 'hodiny' : 'hodín'}` : period === 'day' ? 'Celodenný skipas' : `${duration} ${duration < 5 ? 'dni' : 'dní'}`;
  const terms = period === 'hours' ? 'Platí v stredisku, kde bol vydaný, od prvého vstupu.'
    : period === 'day' ? 'Platí jeden deň vo všetkých strediskách PromoTurismoFVG.'
    : 'Platí v strediskách PromoTurismoFVG počas po sebe idúcich dní.';
  return `<article class="skipass-card" data-standard-option="${period}" data-duration="${duration}">
    <h3>${title}</h3>
    ${standardCategories.map(([id, label, years], index) => `<div data-standard-category-panel="${id}">
      <p class="skipass-card-fee">${label} · ročníky ${years}</p>
      <p class="skipass-price">${skipassPrice.format(prices[index])}</p>
      ${period === 'day' ? '' : `<p class="skipass-rate">${skipassPrice.format(prices[index] / duration)} / ${period === 'hours' ? 'hod.' : 'deň'}</p>`}
    </div>`).join('')}
    <p class="skipass-terms">${terms}</p>
  </article>`;
}
function standardPriceTable() {
  const groups = [
    ['Hodinové', standardPasses.hourly, (n) => `${n} hod.`],
    ['Celodenné', standardPasses.daily, () => '1 deň'],
    ['Viacdňové', standardPasses.multi, (n) => `${n} dní`],
  ];
  return `<div class="skipass-table-scroll" tabindex="0" role="region" aria-label="Cenník bežných vstupov">
    <table class="skipass-price-table">
      <thead><tr><th scope="col">Vstup</th>${standardCategories.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      ${groups.map(([label, passes, durationLabel]) => `<tbody>
        <tr class="skipass-table-group"><th colspan="5" scope="rowgroup">${label}</th></tr>
        ${passes.map(({ duration, prices }) => `<tr><th scope="row">${durationLabel(duration)}</th>${prices.map((price) => `<td>${skipassPrice.format(price)}</td>`).join('')}</tr>`).join('')}
      </tbody>`).join('')}
    </table>
  </div>`;
}
function cardPriceTable() {
  const hours = [...new Set(hourlyPasses.seasonal.map((pass) => pass.hours))];
  return `<div class="skipass-table-scroll" tabindex="0" role="region" aria-label="Cenník vstupov na kartu">
    <table class="skipass-price-table">
      <thead><tr><th scope="col">Vstup</th><th scope="col">Individuálny</th><th scope="col">Rodinný</th></tr></thead>
      <tbody>${hours.map((duration) => `<tr><th scope="row">${duration} hod.</th>${[false, true].map((family) => {
        const pass = hourlyPasses.seasonal.find((item) => item.hours === duration && Boolean(item.family) === family);
        return `<td>${pass ? skipassPrice.format(pass.price + hourlyPasses.cardFee) : '–'}</td>`;
      }).join('')}</tr>`).join('')}</tbody>
    </table>
  </div><p class="skipass-note">Rodinný vstup je pre minimálne 3 členov jednej domácnosti.</p>`;
}
const skipasses = () => `${intro('Skipasy', 'ticket', '', 'Ceny skipasov na sezónu 2026/27.')}
  <div class="container content-section skipass-picker" data-skipass-picker>
    <div class="skipass-view-switch" role="group" aria-label="Zobrazenie cien" data-skipass-view-controls hidden>
      <button type="button" data-skipass-view-button="table" aria-pressed="true">Cenník</button>
      <button type="button" data-skipass-view-button="selection" aria-pressed="false">Výber vstupu</button>
    </div>
    <div class="skipass-view-content" data-skipass-view="table">
      <section class="panel skipass-type-panel skipass-entry">
        <h2>Bežné vstupy</h2>
        ${standardPriceTable()}
        <p class="skipass-note">Ceny pre nerezidentov FVG, hlavná sezóna 19. 12. 2026 – 14. 3. 2027.</p>
        <div class="actions">
          ${external(sources.dayPass, 'Cenník denných vstupov')}
          ${external(sources.skipass, 'Cenník viacdňových vstupov')}
        </div>
      </section>
      <section class="panel skipass-type-panel skipass-entry">
        <h2>Prenosné vstupy na kartu</h2>
        ${cardPriceTable()}
        <p class="skipass-note">Cena zahŕňa jednorazový poplatok ${skipassFee.format(hourlyPasses.cardFee)} za čipovú kartu.</p>
        <div class="actions">
          ${external(sources.skipassShop, 'Otvoriť e-shop ' + icon('external'), 'button')}
          ${external(sources.sciSempre, 'Oficiálny cenník a podmienky')}
        </div>
      </section>
    </div>
    <div class="skipass-view-content" data-skipass-view="selection" hidden>
    <div class="skipass-control-group">
      <p>Prenosnosť vstupu</p>
      ${skipassSwitch({ name: 'type', label: 'Prenosnosť vstupu' }, [['card', 'Prenosné'], ['daily', 'Neprenosné']])}
    </div>
    <section class="panel skipass-type-panel skipass-entry" data-skipass-type-panel="daily">
      <h2>Vstupy</h2>
      <div class="skipass-selection">
      <div class="skipass-control-group">
        <p>Platnosť vstupu</p>
        ${skipassSwitch({ name: 'period', label: 'Platnosť vstupu' }, [['hours', 'Hodinový'], ['day', 'Celodenný'], ['multi', 'Viacdňový']])}
      </div>
      <div class="skipass-control-group">
        <p>Veková kategória</p>
        ${skipassSwitch({ name: 'category', label: 'Veková kategória' }, standardCategories.map(([id, label]) => [id, label]))}
      </div>
      <div data-standard-duration="hours">${hourSwitch(standardPasses.hourly.map(({ duration }) => duration))}</div>
      <div data-standard-duration="multi">
        <label class="skipass-select" data-skipass-controls hidden>
          <span>Počet dní</span>
          <select data-skipass-days-select>
            ${standardPasses.multi.map(({ duration }) => `<option value="${duration}">${duration} ${duration < 5 ? 'dni' : 'dní'}</option>`).join('')}
          </select>
        </label>
      </div>
      ${standardPasses.hourly.map((pass) => standardCard('hours', pass)).join('')}
      ${standardPasses.daily.map((pass) => standardCard('day', pass)).join('')}
      ${standardPasses.multi.map((pass) => standardCard('multi', pass)).join('')}
      </div>
      <p class="skipass-note">Ceny pre nerezidentov FVG, hlavná sezóna 19. 12. 2026 – 14. 3. 2027.</p>
      <div class="actions">
        ${external(sources.dayPass, 'Cenník denných vstupov')}
        ${external(sources.skipass, 'Cenník viacdňových vstupov')}
      </div>
    </section>
    <section class="panel skipass-type-panel skipass-entry" data-skipass-type-panel="card">
      <h2>Prenosné vstupy</h2>
      <div class="skipass-selection">
      ${hourSwitch([...new Set(hourlyPasses.seasonal.map(({ hours }) => hours))])}
      ${skipassSwitch({ name: 'kind', label: 'Typ karty' }, [['individual', 'Individuálny'], ['family', 'Rodinný']])}
      ${hourlyPasses.seasonal.map((pass) => `<div data-skipass-option data-hours="${pass.hours}" data-kind="${pass.family ? 'family' : 'individual'}">${skipassCard(pass, hourlyPasses.cardFee)}</div>`).join('')}
      </div>
      <p class="skipass-note">Cena zahŕňa jednorazový poplatok <strong>${skipassFee.format(hourlyPasses.cardFee)}</strong> za čipovú kartu. Ak už kartu máte, odpočítajte ${skipassFee.format(hourlyPasses.cardFee)}.</p>
      <div class="actions">
        ${external(sources.skipassShop, 'Otvoriť e-shop ' + icon('external'), 'button')}
        ${external(sources.sciSempre, 'Oficiálny cenník a podmienky')}
      </div>
    </section>
    </div>
    <noscript><p class="note">Bez JavaScriptu sa zobrazujú všetky možnosti.</p></noscript>
  </div>`;

const expenses = () => `${intro('Vyúčtovanie', 'receipt')}
  <div class="container expense-page" data-expense-page data-expense-mode="overview">
    <p role="status" class="note" data-expense-status></p>
    <a class="button" href="../konto/" data-expense-sign-in>Prihlásiť sa na vyúčtovanie</a>
    <section class="panel expense-overview" data-expense-overview data-expense-history hidden>
      <div class="expense-overview-heading"><h2>Prehľad položiek</h2>
        <a class="button expense-add" href="./pridat/" aria-label="Pridať výdavok" title="Pridať výdavok">${icon('plus')}</a>
      </div>
      <div class="expense-overview-total"><span>Zaplatené výdavky</span><strong data-expense-total>0 €</strong></div>
      <p class="note" data-expense-empty hidden>Zatiaľ nie sú pridané žiadne výdavky.</p>
      <ul class="expense-list" data-expense-rows></ul>
    </section>
    <section class="panel expense-settlement" data-expense-settlement hidden>
      <h2>Kto komu pošle</h2>
      <p class="note" data-expense-minimum></p>
      <ul class="expense-list" data-expense-transfers></ul>
    </section>
  </div>`;

const expenseNew = () => `${intro('Pridať výdavok', 'receipt')}
  <div class="container expense-page" data-expense-page data-expense-mode="create">
    <p role="status" class="note" data-expense-status></p>
    <a class="button" href="../../konto/" data-expense-sign-in>Prihlásiť sa na vyúčtovanie</a>
    <section class="panel expense-editor" data-expense-editor hidden>
      <h2 data-expense-editor-title>Pridať výdavok</h2>
      <form data-expense-form>
        <div class="expense-description">
          <label data-expense-label>Čo si platil<input name="label" maxlength="80" placeholder="Napríklad nákup v Lidli" required></label>
          <label class="expense-receipt button button-secondary">${icon('receipt')} Pridať účtenku
            <input type="file" name="receipt" accept="image/*,application/pdf">
          </label>
        </div>
        <p class="note" data-receipt-name></p>
        <button type="button" class="plain-button" data-remove-receipt hidden>Odstrániť účtenku</button>
        <div class="expense-fields">
          <label>Suma v €<input name="amount" type="number" min="0.01" max="100000" step="0.01" inputmode="decimal" required></label>
          <label>Kto zaplatil<select name="payer" required></select></label>
        </div>
        <div data-expense-split>
          <p>Kto sa skladá</p>
          <input type="hidden" name="participants">
          <div class="expense-name-options" data-expense-name-options></div>
        </div>
        <label class="expense-planned" data-expense-planned hidden><input type="checkbox" name="paid"> Výdavok je zaplatený</label>
        <p role="status" class="note" data-expense-form-status></p>
        <div class="expense-actions"><button type="submit" class="button">Uložiť</button><a class="button button-secondary" href="../" data-expense-cancel>Zrušiť</a></div>
      </form>
    </section>
  </div>`;

const content = { home, stay, program, skipasses, food, weather, packing: packingPage, account, settings, password, map, expenses, expenseNew };

const snowflakes = Array.from({ length: 12 }, (_, index) => {
  const left = [4, 12, 21, 29, 38, 47, 56, 65, 73, 82, 91, 98][index];
  const delay = [1, 4.5, 2, 6, 3.5, 0, 5, 2.5, 7, 1.5, 4, 0.5][index];
  return `<div class="snowflake" style="--snow-left:${left}%;--snow-delay:-${delay}s"><div class="inner">❅</div></div>`;
}).join('');

function template(key) {
  const root = hrefFor(key, 'home');
  const primary = ['program', 'skipasses', 'stay', 'food', 'weather', 'map'];
  const secondary = ['packing', 'expenses'];
  const navLink = (name, withIcon = true) => `<a href="${hrefFor(key, name)}"${key === name ? ' aria-current="page"' : ''}>${withIcon ? icon(navIcons[name]) : ''}${pages[name][1]}</a>`;
  const title = key === 'home' ? 'Taliansko 2027 · Lyžovačka v Julských Alpách' : `${pages[key][1]} · Taliansko 2027`;
  return `<!doctype html>
<html lang="sk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="description" content="Lyžovačka v Sella Nevea a Tarvisiu, 5. až 12. februára 2027. Cesta, ubytovanie, program a počasie.">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="trip-api" content="${escape(apiBase)}">
  <meta name="theme-color" content="#18374b">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Taliansko 2027">
  <link rel="manifest" href="${root}manifest.webmanifest">
  <link rel="apple-touch-icon" sizes="180x180" href="${root}assets/apple-touch-icon.png">
  <link rel="icon" type="image/png" sizes="192x192" href="${root}assets/app-icon-192.png">
  ${key === 'map' ? `<link rel="stylesheet" href="${root}assets/leaflet/leaflet.css"><script defer src="${root}assets/leaflet/leaflet.js"></script>` : ''}
  <title>${title}</title>
  <link rel="stylesheet" href="${root}assets/site.css?v=${assetVersion}">
  <script type="module" src="${root}assets/site.mjs?v=${assetVersion}"></script>
  ${key === 'stay' ? `<script type="module" src="${root}assets/stay-photos.mjs?v=${stayAssetVersion}"></script>` : ''}
</head>
<body data-page="${key}" data-account-url="${hrefFor(key, 'account')}">
  <a class="skip-link" href="#obsah">Preskočiť na obsah</a>
  <div class="snowflakes" data-snowfall aria-hidden="true">${snowflakes}</div>
  <header class="site-header container"><div class="navigation">
    <a class="brand" href="${root}" aria-label="Taliansko 2027, úvod"${key === 'home' ? ' aria-current="page"' : ''}><span class="brand-mark">${icon('mountain')}</span><span>Taliansko <strong>2027</strong></span></a>
    <nav class="desktop-nav" aria-label="Hlavná navigácia">${primary.map((name) => navLink(name)).join('')}<details class="nav-more" data-nav-menu${secondary.includes(key) ? ' data-active' : ''}><summary>Ďalšie ${icon('more')}</summary><div class="nav-dropdown">${secondary.map((name) => navLink(name, true)).join('')}</div></details></nav>
    <div class="header-actions">
      <a class="icon-button account-link" href="${hrefFor(key, 'settings')}" aria-label="Profil"${['settings', 'password'].includes(key) ? ' aria-current="page"' : ''}>${icon('profile')}</a>
      <details class="mobile-nav" data-nav-menu>
        <summary class="icon-button" aria-label="Menu">${icon('menu')}${icon('close')}</summary>
        <nav class="nav-dropdown" aria-label="Hlavná navigácia"><ul>${[...primary, ...secondary].map((name) => `<li>${navLink(name, true)}</li>`).join('')}</ul></nav>
      </details>
    </div>
  </div></header>
  <main id="obsah">${['packing', 'expenses', 'expenseNew'].includes(key) ? `
    <section class="container private-gate" data-private-gate aria-live="polite">
      <div class="panel private-card">
        <span class="private-icon">${icon('profile')}</span>
        <h1>Prihlásenie je potrebné</h1>
        <p data-private-status>Overujem prihlásenie…</p>
        <a class="button" data-private-login href="${hrefFor(key, 'account')}" hidden>Prihlásiť sa</a>
        <button class="button button-secondary" data-private-retry type="button" hidden>Skúsiť znova</button>
      </div>
    </section>
    <div data-private-content hidden>${content[key]()}</div>` : content[key]()}</main>
</body>
</html>`;
}

for (const [key, [path]] of Object.entries(pages)) {
  const file = new URL(join(path, 'index.html').replaceAll('\\', '/'), out);
  await mkdir(new URL(`./${dirname(join(path, 'index.html')).replaceAll('\\', '/')}/`, out), { recursive: true });
  await writeFile(file, template(key), 'utf8');
}
for (const [oldPath, destination, title] of [['kamery', '../pocasie/', 'Počasie'], ['strediska', '../mapa/', 'Mapa a strediská']]) {
  const folder = new URL(`${oldPath}/`, out);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('index.html', folder), `<!doctype html>
<html lang="sk"><meta charset="utf-8"><title>${title} · Taliansko 2027</title>
<script>location.replace(${JSON.stringify(destination)} + location.hash);</script>
<noscript><meta http-equiv="refresh" content="0;url=${destination}"></noscript>
<p>${local(destination, title)}</p></html>`, 'utf8');
}
await writeFile(new URL('.nojekyll', out), '');
await buildPwa(out);
