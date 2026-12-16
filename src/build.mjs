import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { days, mealSchedule, packing, resorts, sharedGear, sources, trip } from './trip.mjs';
import { sharedScopes } from './shared-scopes.mjs';
import { icon } from './icons.mjs';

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
const mapyKey = process.env.MAPY_API_KEY?.trim() ?? '';
const assetVersion = '20261216-camera-slider';
const cameraFrameCount = 6;

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const local = (url, label, style = '') => `<a${style ? ` class="${style}"` : ''} href="${url}">${label}</a>`;
const external = (url, label, style = 'text-link') => local(escape(url), label, style);
const maps = (path, values) => `https://www.google.com/maps/${path}/?${new URLSearchParams({ api: '1', ...values })}`;
const place = (query) => maps('search', { query });
const winterMap = (resort) => `https://mapy.com/fnc/v1/showmap?${new URLSearchParams({ center: [...resort.coordinates].reverse().join(','), zoom: 14, mapset: 'winter', marker: 'true' })}`;
const areaMap = `https://mapy.com/fnc/v1/showmap?${new URLSearchParams({ center: [trip.stay.longitude, trip.stay.latitude].join(','), zoom: 11, mapset: 'basic', marker: 'true' })}`;
const stayPoint = `${trip.stay.latitude},${trip.stay.longitude}`;
function navigationLinks(origin) {
  const directions = [
    ['Google Maps', maps('dir', { ...(origin && { origin }), destination: stayPoint, travelmode: 'driving' })],
    ['Waze', `https://waze.com/ul?${new URLSearchParams({ ll: stayPoint, navigate: 'yes' })}`],
    ['Apple Mapy', `https://maps.apple.com/directions?${new URLSearchParams({ ...(origin && { source: origin }), destination: stayPoint, mode: 'driving' })}`],
  ];
  return `<div class="actions route-apps">${directions.map(([name, url]) => external(url, name, 'button button-secondary')).join('')}</div>`;
}

const pages = {
  home: ['', 'Úvod'], info: ['informacie', 'Informácie'], stay: ['ubytovanie', 'Ubytovanie'], program: ['program', 'Program'],
  resorts: ['strediska', 'Strediská'], food: ['strava', 'Strava'], weather: ['pocasie', 'Počasie'],
  cameras: ['kamery', 'Kamery'], packing: ['balenie', 'Balenie a úlohy'], account: ['konto', 'Konto'], map: ['mapa', 'Mapa'],
};
const hrefFor = (from, to) => `${from === 'home' ? './' : '../'}${pages[to][0] ? `${pages[to][0]}/` : ''}`;
const action = (from, to, label, secondary = false) => local(hrefFor(from, to), label, `button${secondary ? ' button-secondary' : ''}`);
const guidePhoto = (file, alt) => ({ file: `${file}.webp`, width: 900, height: 600, alt });
const alpsPhoto = { file: 'julske-alpy.jpg', width: 1536, height: 1024, alt: 'Ilustračný pohľad na zasnežené Julské Alpy' };
const snowPhoto = guidePhoto('sneh', 'Čerstvo upravená zjazdovka v zimnom rannom svetle');
const kitPhoto = guidePhoto('balenie', 'Lyžiarska prilba, okuliare a rukavice pripravené na balenie');
const foodPhoto = guidePhoto('strava', 'Cestoviny, pečivo a syr na stole');
function photograph(root, { file, alt, width, height }, priority = false) {
  return `<figure class="photo"><img src="${root}assets/${escape(file)}" width="${width}" height="${height}" alt="${escape(alt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></figure>`;
}
const intro = (title, body, visual, actions = '', label = '') => `<header class="page-intro container"><div class="intro-card${typeof visual === 'object' ? ' with-photo' : ''}"><div class="intro-copy">${label ? `<p class="kicker">${label}</p>` : ''}<h1>${title}</h1><p class="lead">${body}</p>${actions ? `<div class="actions">${actions}</div>` : ''}</div>${typeof visual === 'object' ? photograph('../', visual, true) : `<span class="intro-symbol">${icon(visual)}</span>`}</div></header>`;
const shared = (scope) => scope ? ` data-shared-scope="${scope}" data-shared-kind="${sharedScopes.get(scope)}"` : '';
const sharedFooter = (scope) => scope ? `<div class="shared-foot"><ul class="shared-list" data-shared-list hidden></ul><button class="plain-button shared-add" type="button" data-shared-add hidden>Pridať položku</button></div>` : '';
const section = (title, body, id = '', scope = '') => `<section class="container content-section"${id ? ` id="${id}"` : ''}${shared(scope)}><h2>${title}</h2>${body}${sharedFooter(scope)}</section>`;
const editable = (id, tag, body, label = 'Text', css = '') => `<${tag} data-shared-field="base-${id}" data-field-label="${escape(label)}"${css ? ` class="${css}"` : ''}>${escape(body)}</${tag}>`;
const panel = (title, content) => `<article class="panel"><h3>${title}</h3>${content}</article>`;
const dayIcon = (index) => index === 0 || index === 7 ? 'car' : index === 6 ? 'map' : 'mountain';
const longDay = new Intl.DateTimeFormat('sk-SK', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const formattedDay = (date) => longDay.format(new Date(date));
const rowDays = (schedule) => `<ol class="schedule">${schedule.map(([date, label, name, desc], index) => `<li><span class="tile-icon">${icon(dayIcon(index))}</span><div class="schedule-entry"><time datetime="${date}">${formattedDay(date)}</time>${editable(`${date}-title`, 'h3', name, `Názov programu ${label}`)}${editable(`${date}-plan`, 'p', desc, `Program ${label}`)}</div></li>`).join('')}</ol>`;
const note = (body) => `<p class="note">${body}</p>`;
const labels = ['dní', 'hodín', 'minút', 'sekúnd'];
const navIcons = { info: 'info', program: 'calendar', stay: 'house', resorts: 'mountain', food: 'food', weather: 'cloud', cameras: 'camera', packing: 'checklist', map: 'map' };
const quickLinks = [
  ['program', 'Plán po jednotlivých dňoch'],
  ['map', 'Strediská a poloha partie'],
  ['stay', 'Julian Alps Apartment'],
  ['food', 'Raňajky a skoré večere'],
];

const home = () => `
  <section class="hero container" aria-labelledby="hero-title">
    <div class="hero-card">
      <div class="hero-copy">
        <p class="kicker hero-date">${icon('calendar')} ${trip.dates}</p>
        <h1 id="hero-title">Lyžovačka<br><span>v Taliansku</span></h1>
        <p class="hero-destination">Sella Nevea a Tarvisio. Naša základňa v Julských Alpách je Cave del Predil.</p>
        <div class="actions">${action('home', 'program', `Pozrieť program ${icon('arrow')}`)}${action('home', 'info', 'Informácie o ceste', true)}</div>
      </div>
      <div class="hero-visual">
        ${photograph('./', alpsPhoto, true)}
        <div class="hero-location">${icon('pin')} Julské Alpy, Taliansko</div>
        <section class="countdown" aria-labelledby="countdown-caption" data-departure="${trip.departure}">
          <h2 id="countdown-caption" data-countdown-title>Do odchodu</h2>
          <div class="clock" aria-hidden="true">${labels.map((label, index) => `<div><span class="clock-number" data-clock="${index}">…</span><span>${label}</span></div>`).join('')}</div>
          <p data-countdown-summary class="visually-hidden">Odchod v piatok 5. februára 2027.</p>
          <p class="clock-note">${trip.departureConfirmed ? escape(new Intl.DateTimeFormat('sk-SK', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Bratislava' }).format(new Date(trip.departure))) : 'Čas odchodu 5. februára upresníme.'}</p>
        </section>
      </div>
    </div>
  </section>
  <section class="container content-section home-overview" aria-labelledby="overview-title">
    <h2 id="overview-title">Naplánuj si pobyt</h2>
    <div class="quick-links">${quickLinks.map(([key, description]) => `<a href="${hrefFor('home', key)}"><span class="tile-icon">${icon(navIcons[key])}</span><span><strong>${pages[key][1]}</strong><small>${description}</small></span>${icon('arrow')}</a>`).join('')}</div>
  </section>`;

const info = () => `${intro('Základné informácie', 'Termín, cesta autom a príprava pred odchodom do Cave del Predil.', 'info', action('info', 'packing', 'Balenie a úlohy'))}
  ${section('Termín a cieľ', `<dl class="facts"><div><dt>Pobyt</dt><dd>${trip.dates}</dd></div><div><dt>Ubytovanie</dt><dd>${local('../ubytovanie/', 'Julian Alps Apartment · Cave del Predil')}</dd></div><div><dt>Presný bod dojazdu</dt><dd>${external(trip.stay.map, 'Otvoriť polohu apartmánu na mape')}</dd></div></dl>`, 'termin')}
  ${section('Cesta autom', `<div class="arrival-pin"><span>Cieľ v Cave del Predil</span><strong>${external(trip.stay.map, trip.stay.name)}</strong></div><div class="columns">
    ${panel('Zo Žiliny', navigationLinks('Žilina, Slovensko'))}
    ${panel('Z Bratislavy', navigationLinks('Bratislava, Slovensko'))}
  </div>${editable('waze-help', 'p', 'Waze naviguje z aktuálnej polohy. Google Maps a Apple Mapy otvoria trasu z uvedeného mesta.', 'Pokyny k navigácii', 'note')}`, 'cesta', 'info-travel')}
  ${section('Čo vybaviť vopred', `<ul class="prose-list">
    <li>${external(sources.vignette, 'Rakúska digitálna diaľničná známka')}. Desaťdňová od 5. 2. pokryje aj návrat 12. 2. Pred nákupom skontroluj EČV a dátum platnosti. ${external(sources.tolls, 'Pravidlá ASFINAG')}</li>
    <li>${external(sources.slovakia, 'Slovenská elektronická známka')} podľa zvolenej trasy.</li>
    <li>Cestovné poistenie so zimnými športmi. Na talianskych zjazdovkách platí povinnosť mať poistenie zodpovednosti a vhodnú prilbu. ${external(sources.rules, 'Pravidlá PromoTurismoFVG')}</li>
    <li>${editable('winter-car', 'span', 'Skontroluj zimnú výbavu auta, reťaze a miesto na výstroj.', 'Zimná výbava auta')}</li>
  </ul><div class="actions">${action('info', 'packing', 'Otvoriť balenie a úlohy', true)}${action('info', 'stay', 'Informácie o ubytovaní')}${action('info', 'resorts', 'Strediská a výlety')}${action('info', 'weather', 'Počasie')}${action('info', 'cameras', 'Webkamery')}</div>`, '', 'info-ready')} `;

const stay = () => `${intro(trip.stay.name, `${trip.village} · ${trip.dates.toLocaleLowerCase('sk-SK')}`, 'house', external(trip.stay.map, `${icon('pin')} Navigovať na ubytovanie`, 'button') + local('#izby', 'Pozrieť izby', 'button button-secondary'), 'Ubytovanie')}
  ${section('Priestor pre celú partiu', `<dl class="stay-facts"><div><dt>Kapacita</dt><dd>10 + 2</dd><small>lôžok a prísteliek</small></div><div><dt>Terasa</dt><dd>27 m²</dd><small>sedenie pre 10 až 12 ľudí</small></div><div><dt>Toalety</dt><dd>2</dd><small>v apartmáne</small></div></dl>`, 'kapacita', 'info-stay')}
  ${section('Poloha a príchod', `<dl class="facts"><div><dt>Adresa</dt><dd>${external(trip.stay.map, `${trip.stay.name}, Cave del Predil`)}</dd></div><div><dt>Príchod</dt><dd>${trip.checkIn || 'Čas príchodu upresníme.'}</dd></div><div><dt>Odovzdanie</dt><dd>${trip.checkOut || 'Čas odovzdania upresníme.'}</dd></div></dl>${navigationLinks()}`, 'poloha', 'info-travel')}
  ${section('Spálne a obývacia izba', `<div class="stay-rooms">${[
    ['Hlavná spálňa', 'Manželská posteľ a dve samostatné postele (200 × 80 cm).', 'Písací stôl so stoličkou a skriňa.'],
    ['Druhá spálňa', 'Manželská posteľ a dve samostatné postele (200 × 80 cm).', 'Skriňa na odloženie vecí.'],
    ['Obývacia izba', 'Rozkladací gauč (145 cm) a dve prístelky (200 × 80 cm).', 'Televízor so službami Disney+ a O2 TV.'],
  ].map(([title, beds, extras]) => panel(title, `<p class="feature">${beds}</p><p>${extras}</p>`)).join('')}</div>`, 'izby', 'info-stay')}
  ${section('Kuchyňa a kúpeľňa', `<div class="columns stay-feature"><article class="panel"><h3>Veľká kuchyňa a jedáleň</h3><p>Plne vybavená kuchyňa s chladničkou, mikrovlnkou a umývačkou riadu. Jedálenský stôl pohodlne usadí desať ľudí.</p><p>K dispozícii je kávovar Dolce Gusto, moka kanvica, rýchlovarná kanvica a toastovač. Kapsule Dolce Gusto si treba priniesť.</p></article><article class="panel"><h3>Kúpeľňa a praktické vybavenie</h3><p>Sprcha, dve toalety, uteráky a základné toaletné potreby. Fén, práčka, sušička aj sušiak na lyžiarky pomôžu po dni na svahu.</p><p>V apartmáne je Wi-Fi, televízor s Disney+ a O2 TV, spoločenské hry a parkovanie. Domáce zvieratá nie sú povolené.</p></article></div>`, 'vybavenie', 'info-stay')}
  ${section('Terasa', '<div class="panel"><p>Na terase je gril, jedálenský stôl a sedenie pre 10 až 12 ľudí.</p></div>', 'terasa', 'info-stay')}
  ${section('Fotografie apartmánu', trip.stay.photos.length
    ? `<div class="stay-gallery">${trip.stay.photos.map((photo) => photograph('../', photo)).join('')}</div>`
    : `<div class="gallery-placeholder"><span class="tile-icon">${icon('image')}</span><p>Fotografie apartmánu pribudnú neskôr.</p></div>`, 'fotografie')}`;

const program = () => `${intro('Program lyžovačky', 'Päť plánovaných dní na svahu a jeden rezervný deň. Poradie upravíme podľa podmienok.', 'calendar')}
  ${section('Plán po dňoch', rowDays(days) + editable('flexibility', 'p', 'Poradie lyžiarskych dní je orientačné. Ráno ho upravíme podľa vetra, snehu a otvorených lanoviek.', 'Poznámka k programu', 'note'), '', 'program-days')}
  ${section('Keď sa program zmení', `<div class="actions">${action('program', 'weather', 'Predpoveď pre strediská')}${local('../strediska/#vylety', 'Tipy na výlety', 'button button-secondary')}</div>`, '', 'program-changes')}`;

const resortsPage = () => `${intro('Strediská a výlety', 'Kam na lyže a čo vidieť v okolí.', snowPhoto, action('resorts', 'map', 'Otvoriť zimnú mapu'))}
  ${section('Kam na lyže', `<div class="columns">${resorts.map((r) => `<article class="panel resort-detail" id="${r.id}"><span class="tile-icon">${icon('mountain')}</span><h3>${r.name}</h3>${editable(`${r.id}-feature`, 'p', r.feature, `Popis ${r.name}`, 'feature')}${editable(`${r.id}-details`, 'p', r.description, `Informácie o ${r.name}`)}<div class="actions">${local(`#${r.id}-mapa`, 'Interaktívna mapa', 'button button-secondary')}${external(r.skiPdf, 'Mapa v PDF')}</div></article>`).join('')}</div>${note(`Viacdňový skipas platí v oboch areáloch na po sebe idúce dni. ${external(sources.skipass, 'Cenník 2026/27')} a ${external(sources.calendar, 'zimný kalendár')}.`)}`, '', 'resorts-ski')}
  ${section('Mapy zjazdoviek', `<div class="columns">${resorts.map((r) => `<article class="embed-panel" id="${r.id}-mapa"><h3>${r.name}</h3><iframe class="resort-embed" title="Interaktívna mapa zjazdoviek, ${r.name}" src="${escape(r.skiEmbed)}" loading="lazy" allowfullscreen></iframe><div class="actions">${external(r.skiPdf, 'Originál mapy v PDF')}${external(r.map, 'Živý stav tratí')}</div></article>`).join('')}</div>`, '', 'resorts-maps')}
  ${section('Výlety bez lyží', `<div class="columns">
    ${panel('Lago del Predil', editable('predil', 'p', 'Krátka prechádzka pri jazere pri Cave del Predil podľa stavu chodníkov.', 'Lago del Predil') + external(sources.lake, 'Informácie o jazere'))}
    ${panel('Baňa Raibl', editable('raibl', 'p', 'Bývalá baňa priamo v Cave del Predil. Vhodná alternatíva pri horšom počasí, ak sú dostupné prehliadky.', 'Baňa Raibl') + external(sources.mine, 'Múzeum a otváracie hodiny'))}
    ${panel('Jazerá Fusine', editable('fusine', 'p', 'Dve ľadovcové jazerá pri Tarvisiu. Pred výletom over zimný prístup a parkovanie.', 'Jazerá Fusine') + external(sources.fusine, 'Informácie o jazerách'))}
    ${panel('Monte Lussari', editable('lussari', 'p', 'Horská osada s výhľadom na Alpy. Z Camporossa sa dá vyviezť kabínkovou lanovkou aj bez lyží, ak je v prevádzke.', 'Monte Lussari') + external(sources.lussari, 'Informácie o Monte Lussari'))}
  </div>`, 'vylety', 'resorts-trips')}`;

const weatherLocations = [
  { id: 'sella-nevea', name: 'Sella Nevea', points: [
    { name: 'Dolná stanica', forecastPoint: [46.38742, 13.4727, 1190] },
    { name: 'Horná stanica', forecastPoint: resorts[0].forecastPoint },
  ] },
  { id: 'tarvisio', name: 'Tarvisio', points: [
    { name: 'Dolná stanica · Camporosso', forecastPoint: [46.5058, 13.5290, 805] },
    { name: 'Horná stanica · Monte Lussari', forecastPoint: resorts[1].forecastPoint },
  ] },
  { id: 'cave-del-predil', name: 'Cave del Predil', points: [
    { name: 'Obec', forecastPoint: [trip.stay.latitude, trip.stay.longitude, 900] },
  ] },
];

const weather = () => `${intro('Počasie na horách', 'Osemdňová predpoveď pre strediská a Cave del Predil.', 'cloud', action('weather', 'cameras', 'Pozrieť kamery', true))}
  ${section('Predpoveď po dňoch', `<div data-forecast data-points="${escape(JSON.stringify(weatherLocations.flatMap((location) => location.points.map((point) => ({ ...point, locationId: location.id })))))}">
    <div class="weather-location-switch" role="group" aria-label="Vyber lokalitu">${weatherLocations.map(({ id, name }, index) => `<button class="button button-secondary" data-weather-location="${id}" type="button" aria-pressed="${index === 0}">${name}</button>`).join('')}</div>
    <p class="note" data-forecast-status role="status">Načítavam predpoveď…</p><div data-forecast-days></div><p class="attribution">${external('https://open-meteo.com/', 'Open-Meteo')} · ${external('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}</p>
    <noscript><p>Predpoveď na tejto stránke potrebuje JavaScript.</p></noscript>
  </div>`, '', 'weather-forecast')}`;

const camerasPage = () => `${intro('Webkamery', 'Prezri si posledné dostupné zábery zo Sella Nevea a Monte Lussari.', 'camera')}
  <div class="container columns content-section camera-grid">${resorts.map((r) => `<article class="camera-card" id="kamera-${r.id}" data-camera data-camera-archive="${escape(JSON.stringify(r.cameraArchive))}" data-camera-limit="${cameraFrameCount}">
    <div class="camera-head"><div><h2>${r.name}</h2><p>${r.cameraLabel}</p></div></div>
    <div class="camera-image"><img src="${escape(r.cameraImage)}" alt="Webkamera, ${r.name}, ${r.cameraLabel}" decoding="async">
      <div class="camera-error" data-camera-error hidden><p>Snímka je dočasne nedostupná.</p>${external(r.cameraPage, 'Otvoriť kameru', 'button button-secondary')}</div>
    </div>
    <div class="camera-timeline" data-camera-timeline hidden>
      <div class="camera-timeline-head">
        <p data-camera-status role="status">Načítavam posledné snímky…</p>
        <span data-camera-index aria-hidden="true"></span>
      </div>
      <div class="camera-slider" role="group" aria-label="Časová os, ${r.name}" data-camera-controls hidden>
        <button class="icon-button camera-step" type="button" aria-label="Staršia snímka" data-camera-previous>${icon('arrow')}</button>
        <input type="range" min="0" max="0" value="0" aria-label="Snímka z archívu, ${r.name}" data-camera-range>
        <button class="icon-button camera-step" type="button" aria-label="Novšia snímka" data-camera-next>${icon('arrow')}</button>
      </div>
    </div>
  </article>`).join('')}</div>`;

const food = () => `${intro('Jedálniček', 'Predbežný plán raňajok a skorých večerí na každý deň pobytu.', foodPhoto)}
  ${section('Jedlo po dňoch', `<ol class="meal-days">${days.map(([date]) => {
    const [breakfast, dinner] = mealSchedule[date] ?? [];
    return `<li class="meal-day"><h3><time datetime="${date}">${formattedDay(date)}</time></h3><dl>
      <div><dt>${icon('sun')} Raňajky</dt><dd${breakfast ? '' : ' class="pending"'}>${escape(breakfast || 'Upresníme')}</dd></div>
      <div><dt>${icon('food')} Skorá večera</dt><dd${dinner ? '' : ' class="pending"'}>${escape(dinner || 'Upresníme')}</dd></div>
    </dl></li>`;
  }).join('')}</ol>`, 'jedalnicek')}
  ${section('Na svah a na večer', `<div class="columns">
    ${panel('Do batoha na svah', editable('slope', 'p', 'Energetické tyčinky, sladkosti, energetické nápoje, voda a čaj do termosky.', 'Do batoha na svah'))}
    ${panel('Na ubytovanie', editable('stay', 'p', 'Chipsy, chrumky, nealko, Jägermeister, gin s tonikom a pivo.', 'Na ubytovanie'))}
  </div>`, '', 'food-snacks')}
  ${section('Spoločný nákup', `<div class="columns">
    ${panel('Nákup po ceste', '<p>Prvý väčší nákup môžeme spraviť v Tarvisiu. Otváracie hodiny si pozrieme podľa príchodu.</p>' + external(place('supermarket Tarvisio, Italy'), 'Potraviny v Tarvisiu'))}
    ${panel('Dohodnúť pred odchodom', editable('shopping', 'p', 'Koľko toho kúpiť, kto nakúpi a čo vieme variť v ubytovaní. Alergie a diéty si dohodneme súkromne.', 'Dohoda o nákupe') + '<div class="actions">' + local('../balenie/#spolocne-veci', 'Zapísať sa k spoločným veciam', 'text-link') + '</div>')}
  </div>`, '', 'food-shopping')}`;

const packingPage = () => `${intro('Balenie a úlohy', 'Čo vybaviť, zbaliť a kto prinesie spoločné veci.', kitPhoto)}
  <div class="container packing-summary" data-packing-summary>
    <p data-packing-message role="status">Na odškrtávanie sa prihlás do konta.</p>${action('packing', 'account', 'Otvoriť konto')}
    <div class="progress-wrap" hidden><label for="packing-progress" data-progress-label>0 zbalených</label><progress id="packing-progress" value="0" max="${packing.flatMap(([, items]) => items).length}"></progress></div>
  </div>
  <div class="container columns packing-columns" data-packing>${packing.map(([title, items], index) => {
    const scope = ['packing-ready', 'packing-equipment', 'packing-clothes', 'packing-meds'][index];
    return `<section class="panel"${shared(scope)}><h2>${title}</h2><ul class="checklist" data-shared-target>${items.map(([id, label, url]) => `<li><label><input type="checkbox" value="${id}" disabled>${editable(id, 'span', label, 'Položka na balenie')}</label>${url ? external(url, 'Odkaz', 'item-link') : ''}</li>`).join('')}</ul>${sharedFooter(scope)}</section>`;
  }).join('')}</div>
  ${section('Spoločné veci', `<div data-gear><p>Pripíš sa k veci, ktorú prinesieš. Pri každej veci stačí jeden človek.</p><p class="note" data-gear-status role="status">Načítavam spoločný zoznam…</p><p data-gear-login hidden>${local('../konto/', 'Prihlásiť sa', 'text-link')}</p><ul class="gear-list" data-shared-target>${sharedGear.map(([id, title]) => `<li data-gear-item="${id}">${editable(id, 'strong', title, 'Spoločná vec')}<span data-gear-person>Voľné</span><button class="button button-secondary" type="button" data-gear-action hidden>Prinesiem</button></li>`).join('')}</ul></div>`, 'spolocne-veci', 'packing-gear')}`;

const accountFields = (create) => `<label>Meno alebo prezývka<input name="name" minlength="2" maxlength="32" autocomplete="username" required></label><label>Heslo<input name="password" type="password" ${create ? 'minlength="8" ' : ''}maxlength="128" autocomplete="${create ? 'new-password' : 'current-password'}" required${create ? ' placeholder="Aspoň 8 znakov"' : ''}></label>`;
const account = () => `${intro('Tvoje konto', 'Prihlás sa pre vlastný zoznam balenia a mapu skupiny.', 'profile')}
  <div class="container content-section" data-account>
    <p class="note" data-account-message role="status">Kontrolujem dostupnosť konta…</p>
    <section class="panel account-panel" data-account-start hidden>
      <h2 data-account-form-title>Vytvor si konto</h2>
      <form data-create-account>${accountFields(true)}<button class="button" type="submit" data-account-submit>Vytvoriť konto</button></form>
      <button class="plain-button" data-account-switch type="button" data-mode="register">Už konto máš? Prihlás sa.</button>
    </section>
    <section class="panel account-panel" data-account-current hidden>
      <h2 data-account-name></h2>
      <form data-upgrade-account hidden><p>Nastav si meno a heslo. Tvoj zoznam zostane v konte.</p>${accountFields(true)}<button class="button" type="submit">Nastaviť heslo</button></form>
      <div class="actions">${action('account', 'packing', 'Otvoriť balenie')}${action('account', 'map', 'Mapa skupiny', true)}<button class="plain-button" data-sign-out type="button">Odhlásiť sa</button></div>
    </section>
    <noscript><p>Na používanie konta povoľ JavaScript.</p></noscript>
  </div>`;

const map = () => `${intro('Mapa okolia', 'Nájdi apartmán, nástupy na svah a polohu partie.', 'map')}
  <div class="container map-layout" data-group-map data-stay="${escape(stayPoint)}" data-stay-name="${escape(trip.stay.name)}" data-resorts="${escape(JSON.stringify(resorts.map(({ name, id, coordinates }) => ({ name, id, coordinates }))))}">
    <section class="map-panel panel" aria-labelledby="map-title">
      <h2 id="map-title">Ubytovanie a strediská</h2>
      <div class="map-controls" role="group" aria-label="Miesta na mape">${[
        ['all', 'Celá oblasť', 'map'], ['stay', 'Ubytovanie', 'house'], ...resorts.map(({ id, name }) => [id, name, 'mountain']),
      ].map(([id, name, symbol]) => `<button class="button button-secondary" data-view="${id}" aria-pressed="${id === 'all'}" type="button">${icon(symbol)}${name}</button>`).join('')}</div>
      <div class="map-canvas" data-map-canvas aria-label="Interaktívna mapa stredísk"></div>
      <ul class="map-legend" data-map-legend hidden><li class="legend-easy">Ľahká zjazdovka</li><li class="legend-mid">Stredná</li><li class="legend-hard">Ťažká</li><li class="legend-unknown">Bez klasifikácie</li><li class="legend-lift">Lanovka alebo vlek</li></ul>
      <p class="note" data-tile-status hidden>Mapový podklad sa nepodarilo načítať. Miesta nájdeš aj v časti Otvoriť v navigácii.</p>
      <noscript><p>Na interaktívnu mapu povoľ JavaScript.</p></noscript>
    </section>
    <aside class="map-sidebar">
    <section class="panel group-panel" id="skupina"${shared('map-group')}><h2>Mapa skupiny</h2><p>Polohu vidia iba prihlásení s kódom skupiny. Zdieľaš ju, kým máš túto stránku zobrazenú.</p>
      <p class="note" data-map-message role="status"></p>
      <p data-map-sign-in hidden>${local('../konto/', 'Prihlásiť sa', 'button button-secondary')}</p>
      <form data-map-join hidden><label>Kód skupiny<input name="code" type="password" maxlength="128" required></label><button class="button" type="submit">Otvoriť mapu skupiny</button></form>
      <div class="group-controls" data-map-controls hidden><button class="button" data-location-toggle type="button">Zdieľať moju polohu</button><button class="plain-button" data-map-leave type="button">Zavrieť mapu skupiny</button><ul class="people-positions" data-positions></ul></div>
      ${sharedFooter('map-group')}
    </section>
    <section class="panel map-places"><h2>Otvoriť v navigácii</h2><ul class="map-place-links">${[
      [trip.stay.map, trip.stay.name, 'Poloha apartmánu', 'house'],
      ...resorts.map((r) => [winterMap(r), r.name, 'Zimná mapa strediska', 'mountain']),
      [areaMap, 'Celá oblasť', 'Mapa okolia', 'map'],
    ].map(([url, name, detail, symbol]) => `<li><a href="${escape(url)}"><span class="tile-icon">${icon(symbol)}</span><span><strong>${name}</strong><small>${detail}</small></span>${icon('external')}</a></li>`).join('')}</ul></section>
    </aside>
  </div>`;

const content = { home, info, stay, program, resorts: resortsPage, food, weather, cameras: camerasPage, packing: packingPage, account, map };

const snowflakes = Array.from({ length: 12 }, (_, index) => {
  const left = [4, 12, 21, 29, 38, 47, 56, 65, 73, 82, 91, 98][index];
  const delay = [1, 4.5, 2, 6, 3.5, 0, 5, 2.5, 7, 1.5, 4, 0.5][index];
  return `<div class="snowflake" style="--snow-left:${left}%;--snow-delay:-${delay}s"><div class="inner">❅</div></div>`;
}).join('');

function template(key) {
  const root = hrefFor(key, 'home');
  const primary = ['program', 'stay', 'resorts', 'food', 'map'];
  const secondary = ['info', 'weather', 'cameras', 'packing'];
  const navLink = (name, withIcon = false) => `<a href="${hrefFor(key, name)}"${key === name ? ' aria-current="page"' : ''}>${withIcon ? icon(navIcons[name]) : ''}${pages[name][1]}</a>`;
  const title = key === 'home' ? 'Taliansko 2027 · Lyžovačka v Julských Alpách' : `${pages[key][1]} · Taliansko 2027`;
  return `<!doctype html>
<html lang="sk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Lyžovačka v Sella Nevea a Tarvisiu, 5. až 12. februára 2027. Cesta, ubytovanie, program a počasie.">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="trip-api" content="${escape(apiBase)}">
  ${key === 'map' ? `<meta name="mapy-api-key" content="${escape(mapyKey)}"><link rel="stylesheet" href="${root}assets/leaflet/leaflet.css"><script defer src="${root}assets/leaflet/leaflet.js"></script>` : ''}
  <title>${title}</title>
  <link rel="stylesheet" href="${root}assets/site.css?v=${assetVersion}">
  <script type="module" src="${root}assets/site.mjs?v=${assetVersion}"></script>
</head>
<body data-page="${key}" data-account-url="${hrefFor(key, 'account')}">
  <a class="skip-link" href="#obsah">Preskočiť na obsah</a>
  <div class="snowflakes" data-snowfall aria-hidden="true">${snowflakes}</div>
  <header class="site-header container"><div class="navigation">
    <a class="brand" href="${root}" aria-label="Taliansko 2027, úvod"${key === 'home' ? ' aria-current="page"' : ''}><span class="brand-mark">${icon('mountain')}</span><span>Taliansko <strong>2027</strong></span></a>
    <nav class="desktop-nav" aria-label="Hlavná navigácia">${primary.map((name) => navLink(name)).join('')}<details class="nav-more" data-nav-menu${secondary.includes(key) ? ' data-active' : ''}><summary>Ďalšie ${icon('more')}</summary><div class="nav-dropdown">${secondary.map((name) => navLink(name, true)).join('')}</div></details></nav>
    <div class="header-actions">
      <details class="profile-menu" data-nav-menu>
        <summary class="icon-button account-link" aria-label="Profil"${key === 'account' ? ' data-active' : ''}>${icon('profile')}</summary>
        <div class="nav-dropdown">
          <a href="${hrefFor(key, 'account')}"${key === 'account' ? ' aria-current="page"' : ''}>${icon('profile')} Tvoje konto</a>
          <button type="button" data-theme-toggle aria-pressed="false">${icon('moon')} Tmavý režim<span class="setting-switch" aria-hidden="true"></span></button>
          <button type="button" data-snow-toggle aria-pressed="true">${icon('snow')} Padajúci sneh<span class="setting-switch" aria-hidden="true"></span></button>
        </div>
      </details>
      <details class="mobile-nav" data-nav-menu>
        <summary class="icon-button" aria-label="Menu">${icon('menu')}${icon('close')}</summary>
        <nav class="nav-dropdown" aria-label="Hlavná navigácia"><ul>${[...primary, ...secondary].map((name) => `<li>${navLink(name, true)}</li>`).join('')}</ul></nav>
      </details>
    </div>
  </div></header>
  ${['home', 'account', 'cameras'].includes(key) ? '' : '<div class="container shared-toolbar" data-shared-toolbar hidden><button type="button" class="button button-secondary" data-shared-toggle aria-pressed="false">Upraviť plán</button><p data-shared-status role="status"></p></div>'}
  <main id="obsah">${content[key]()}</main>
</body>
</html>`;
}

for (const [key, [path]] of Object.entries(pages)) {
  const file = new URL(join(path, 'index.html').replaceAll('\\', '/'), out);
  await mkdir(new URL(`./${dirname(join(path, 'index.html')).replaceAll('\\', '/')}/`, out), { recursive: true });
  await writeFile(file, template(key), 'utf8');
}
await writeFile(new URL('.nojekyll', out), '');
