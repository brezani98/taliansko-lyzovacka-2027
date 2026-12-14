import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { cavePhoto, days, mealOptions, packing, resorts, sharedGear, sources, trip } from './trip.mjs';
import { sharedScopes } from './shared-scopes.mjs';

const out = new URL('../dist/', import.meta.url);
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(new URL('../public/', import.meta.url), out, { recursive: true });
const apiBase = process.env.TRIP_API_URL?.trim().replace(/\/+$/, '') || 'https://taliansko-lyzovacka-2027.taliansko-lyzovacka-2027.workers.dev';
if (apiBase && new URL(apiBase).protocol !== 'https:') throw new Error('TRIP_API_URL musí používať HTTPS.');
const mapyKey = process.env.MAPY_API_KEY?.trim() ?? '';
const assetVersion = '20261214-6';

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
const iconLink = (url, label, icon, style = 'text-link') => `<a class="${style} icon-link" href="${escape(url)}"><span aria-hidden="true">${icon}</span>${label}</a>`;
const guidePhoto = (file, alt) => ({ file: `${file}.webp`, width: 900, height: 600, alt });
const snowPhoto = guidePhoto('sneh', 'Čerstvo upravená zjazdovka v zimnom rannom svetle');
const kitPhoto = guidePhoto('balenie', 'Lyžiarska prilba, okuliare a rukavice pripravené na balenie');
const foodPhoto = guidePhoto('strava', 'Cestoviny, pečivo a syr na stole');
function photograph(root, image, { priority = false, credit = true } = {}) {
  const { file, alt, width, height, author, license, source } = image;
  const picture = file === 'balenie.webp';
  const imageTag = `<img src="${root}assets/${picture ? 'balenie.png' : file}" width="${width}" height="${height}" alt="${escape(alt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  return `<figure class="${credit && author ? 'has-credit' : 'photo-only'}">${picture ? `<picture><source srcset="${root}assets/${file}" type="image/webp">${imageTag}</picture>` : imageTag}${credit && author ? `<figcaption>${external(source, escape(author))}, ${external(`https://creativecommons.org/licenses/by-sa/${license}/`, `CC BY-SA ${license}`)}</figcaption>` : ''}</figure>`;
}
const intro = (title, body, image, actions = '') => `<header class="page-intro container"><div><h1>${title}</h1><p class="lead">${body}</p>${actions ? `<div class="actions">${actions}</div>` : ''}</div>${photograph('../', image, { priority: true })}</header>`;
const shared = (scope) => scope ? ` data-shared-scope="${scope}" data-shared-kind="${sharedScopes.get(scope)}"` : '';
const sharedFooter = (scope) => scope ? `<div class="shared-foot"><ul class="shared-list" data-shared-list hidden></ul><button class="plain-button shared-add" type="button" data-shared-add hidden>Pridať položku</button></div>` : '';
const section = (title, body, id = '', scope = '') => `<section class="container content-section"${id ? ` id="${id}"` : ''}${shared(scope)}><h2>${title}</h2>${body}${sharedFooter(scope)}</section>`;
const editable = (id, tag, body, label = 'Text', css = '') => `<${tag} data-shared-field="base-${id}" data-field-label="${escape(label)}"${css ? ` class="${css}"` : ''}>${escape(body)}</${tag}>`;
const panel = (title, content) => `<article class="panel"><h3>${title}</h3>${content}</article>`;
const dayIcon = (index) => ['🚗', '🎿', '🎿', '🎿', '🎿', '🎿', '🥾', '↩️'][index] ?? '❄️';
const rowDays = (schedule) => `<div class="schedule-table"><div class="schedule-head" aria-hidden="true"><span>Deň</span><span>Denný plán</span></div><ol class="schedule">${schedule.map(([date, label, name, desc], index) => `<li><time datetime="${date}"><span class="schedule-icon" aria-hidden="true">${dayIcon(index)}</span>${label}</time><div class="schedule-entry">${editable(`${date}-title`, 'h3', name, `Názov programu ${label}`)}${editable(`${date}-plan`, 'p', desc, `Program ${label}`)}</div></li>`).join('')}</ol></div>`;
const note = (body) => `<p class="note">${body}</p>`;
const labels = ['dní', 'hodín', 'minút', 'sekúnd'];

const home = () => `
  <section class="hero container" aria-labelledby="hero-title">
    <div class="hero-copy">
      <h1 id="hero-title">Lyžovačka<br>v Taliansku</h1>
      <p class="hero-lead"><span class="hero-dates">${trip.dates}</span><span class="hero-destination">Sella Nevea, Tarvisio, Cave del Predil.</span></p>
      <div class="actions">${action('home', 'info', 'Všetky informácie')}${action('home', 'program', 'Program', true)}</div>
    </div>
    <div class="hero-visual">
      <div class="hero-photo"><img src="./assets/julske-alpy.jpg" width="1536" height="1024" alt="Ilustračný zimný pohľad na zasnežené vrcholy a lesy Julských Álp" fetchpriority="high"><canvas class="light" aria-hidden="true"></canvas></div>
      <section class="countdown clear" aria-labelledby="countdown-caption" data-departure="${trip.departure}">
        <h2 id="countdown-caption" data-countdown-title>Do odchodu</h2>
        <div class="clock" aria-hidden="true">${labels.map((label, index) => `<div><span class="clock-number" data-clock="${index}">…</span><span>${label}</span></div>`).join('')}</div>
        <p data-countdown-summary class="visually-hidden">Odchod v piatok 5. februára 2027.</p>
      <p class="clock-note">${trip.departureConfirmed ? escape(new Intl.DateTimeFormat('sk-SK', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Bratislava' }).format(new Date(trip.departure))) : 'Čas odchodu 5. februára upresníme.'}</p>
      </section>
    </div>
  </section>`;

const info = () => `${intro('Základné informácie', 'Termín, cesta a príprava pred odchodom. Podrobnosti o apartmáne, strediskách a počasí majú vlastné stránky.', cavePhoto, action('info', 'packing', 'Balenie a úlohy'))}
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

const stay = () => `${intro('Julian Alps Apartment', 'Priestranný apartmán v Cave del Predil pre spoločnú lyžovačku až dvanástich ľudí.', cavePhoto, external(trip.stay.map, 'Otvoriť miesto na mape', 'button button-secondary'))}
  ${section('Priestor pre celú partiu', `<p class="lead">Pohodlné lôžka až pre 10 ľudí a dve prístelky. Veľká kuchyňa a terasa dávajú dosť miesta na spoločné jedlo, oddych aj plánovanie ďalšieho dňa.</p><div class="stay-facts"><article><strong>10 + 2</strong><span>lôžok a prísteliek</span></article><article><strong>27 m²</strong><span>terasa pre 10 až 12 ľudí</span></article><article><strong>2</strong><span>toalety</span></article></div>`, 'kapacita', 'info-stay')}
  ${section('Spálne a obývacia izba', `<div class="stay-rooms"><article class="panel stay-room"><span class="stay-number">01</span><h3>Hlavná spálňa</h3><p>Manželská posteľ a dve samostatné postele s rozmermi 200 × 80 cm. Súčasťou izby je pracovný stôl so stoličkou a skriňa.</p></article><article class="panel stay-room"><span class="stay-number">02</span><h3>Druhá spálňa</h3><p>Manželská posteľ, dve samostatné postele s rozmermi 200 × 80 cm a skriňa.</p></article><article class="panel stay-room"><span class="stay-number">03</span><h3>Obývacia izba</h3><p>Rozkladací gauč so šírkou 145 cm a dve samostatné prístelky s rozmermi 200 × 80 cm. Priestor dopĺňa televízor.</p></article></div>`, 'izby', 'info-stay')}
  ${section('Kuchyňa a kúpeľňa', `<div class="columns stay-feature"><article class="panel"><h3>Veľká kuchyňa a jedáleň</h3><p>Plne vybavená kuchyňa s chladničkou, mikrovlnkou a umývačkou riadu. Jedálenský stôl pohodlne usadí desať ľudí.</p><p>K dispozícii je kávovar Dolce Gusto, moka kanvica, rýchlovarná kanvica a toastovač. Kapsule Dolce Gusto si treba priniesť.</p></article><article class="panel"><h3>Kúpeľňa a praktické vybavenie</h3><p>Sprcha, dve toalety, uteráky a základné toaletné potreby. Fén, práčka, sušička aj sušiak na lyžiarky pomôžu po dni na svahu.</p><p>V apartmáne je Wi-Fi, televízor s Disney+ a O2 TV, spoločenské hry a parkovanie. Domáce zvieratá nie sú povolené.</p></article></div>`, 'vybavenie', 'info-stay')}
  ${section('Terasa na spoločné večery', `<div class="stay-terrace"><div><p class="lead">27 m² priestoru na čerstvom vzduchu.</p><p>Na terase je jedálenský stôl a sedenie pre 10 až 12 ľudí. K dispozícii je aj gril.</p></div><div class="stay-media-placeholder" role="img" aria-label="Priestor pripravený na fotografiu terasy"><span>Terasa apartmánu</span><small>Fotografie pribudnú čoskoro</small></div></div>`, 'terasa', 'info-stay')}
  ${section('Poloha a príchod', `<dl class="facts"><div><dt>Adresa</dt><dd>${external(trip.stay.map, `${trip.stay.name}, Cave del Predil`)}</dd></div><div><dt>Pobyt</dt><dd>${trip.dates}</dd></div><div><dt>Príchod</dt><dd>${trip.checkIn || 'Čas príchodu upresníme.'}</dd></div><div><dt>Odovzdanie</dt><dd>${trip.checkOut || 'Čas odovzdania upresníme.'}</dd></div></dl><div class="actions">${navigationLinks()}</div>`, '', 'info-travel')}`;

const program = () => `<header class="program-heading container"><div><h1>Program lyžovačky</h1><p class="lead">Päť plánovaných dní na svahu a jeden rezervný deň. Poradie upravíme podľa podmienok.</p></div></header>
  ${section('Plán po dňoch', rowDays(days) + editable('flexibility', 'p', 'Poradie lyžiarskych dní je orientačné. Ráno ho upravíme podľa vetra, snehu a otvorených lanoviek.', 'Poznámka k programu', 'note'), '', 'program-days')}
  ${section('Keď sa program zmení', `<div class="actions">${action('program', 'weather', 'Predpoveď pre strediská')}${local('../strediska/#vylety', 'Tipy na výlety', 'button button-secondary')}</div>`, '', 'program-changes')}`;

const resortsPage = () => `${intro('Strediská a výlety', 'Kam na lyže a čo vidieť v okolí.', snowPhoto, action('resorts', 'map', 'Otvoriť zimnú mapu'))}
  ${section('Kam na lyže', `<div class="columns">${resorts.map((r) => `<article class="resort-detail" id="${r.id}">${photograph('../', r.photo)}<div><h3>${r.name}</h3>${editable(`${r.id}-feature`, 'p', r.feature, `Popis ${r.name}`, 'feature')}${editable(`${r.id}-details`, 'p', r.description, `Informácie o ${r.name}`)}<div class="actions">${external(r.skiPdf, 'Mapa v plnom rozlíšení (PDF)', 'button button-secondary')}${local(`#${r.id}-mapa`, 'Interaktívna skimap', 'text-link')}</div></div></article>`).join('')}</div>${note(`Viacdňový skipas platí v oboch areáloch na po sebe idúce dni. ${external(sources.skipass, 'Cenník 2026/27')} a ${external(sources.calendar, 'zimný kalendár PromoTurismoFVG')}.`)}`, '', 'resorts-ski')}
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

const weather = () => `<header class="program-heading container"><div><h1>Počasie</h1><p class="lead">Predpoveď na najbližšie dni pre vybranú lokalitu.</p></div></header>
  ${section('Predpoveď po dňoch', `<div data-forecast data-points="${escape(JSON.stringify(weatherLocations.flatMap((location) => location.points.map((point) => ({ ...point, locationId: location.id })))))}">
    <div class="weather-location-switch" role="group" aria-label="Vyber lokalitu">${weatherLocations.map(({ id, name }, index) => `<button class="button button-secondary" data-weather-location="${id}" type="button" aria-pressed="${index === 0}">${name}</button>`).join('')}</div>
    <p class="note" data-forecast-status role="status">Načítavam predpoveď…</p><div data-forecast-days></div>${external('https://open-meteo.com/', 'Zdroj: Open-Meteo · CC BY 4.0')}
    <noscript><p>Predpoveď na tejto stránke potrebuje JavaScript.</p></noscript>
  </div>`, '', 'weather-forecast')}`;

const camerasPage = () => `${intro('Webkamery', 'Živé zábery zo stredísk Sella Nevea a Tarvisio.', snowPhoto)}
  ${section('Vyber stredisko', `<div class="actions">${resorts.map((r) => local(`#kamera-${r.id}`, r.name, 'button button-secondary')).join('')}</div>`)}
  ${section('Živé zábery', `<div class="columns">${resorts.map((r) => `<article class="embed-panel" id="kamera-${r.id}"><h3>${r.name}</h3><p class="feature">${r.cameraLabel}</p><iframe class="webcam-embed" title="Webkamera, ${r.name}, ${r.cameraLabel}" src="${escape(r.cameraEmbed)}" loading="lazy" allow="autoplay; fullscreen" allowfullscreen></iframe><div class="actions">${external(r.cameraPage, 'Otvoriť kameru', 'button button-secondary')}${external(r.camera, 'Ďalšie zábery na Bergfexe', 'text-link')}</div></article>`).join('')}</div>`)}`;

const mealHints = [
  'Príchod. Na ubytku môže byť zeleninová polievka.', 'Pečené kura po prvom dni na svahu.', 'Tortily s kuracinou a zeleninou.', 'Trhané bravčové mäso.',
  'Prvý možný večer na pizzu v Tarvisiu.', 'Zeleninová polievka alebo pečené kura.', 'Druhý možný večer na pizzu.', 'Odchod. Jedlo prispôsobíme času návratu.',
];
const mealLabels = { breakfast: 'Raňajky', dinner: 'Skorá večera' };
const mealForm = (day, key, options) => `<form data-meal-vote data-day="${day}" data-meal="${key}"><label>${mealLabels[key]}<select name="choice" disabled><option value="">Bez výberu</option>${options.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label><p class="note" data-meal-result>Zatiaľ bez hlasov.</p></form>`;
const food = () => `${intro('Strava', 'Vyber raňajky a skorú večeru na každý deň pobytu.', foodPhoto)}
  ${section('Jedlo po dňoch', `<div data-meals>
    ${editable('plan', 'p', 'Hlasuj za jedlo na každý deň, aby sme vedeli pripraviť spoločný nákup.', 'Pokyny k jedlu')}
    <details class="menu-options"><summary>Možnosti raňajok a skorej večere</summary><div class="columns">${Object.entries(mealOptions).map(([key, options]) => `<div${shared(`food-${key}`)}><h3>${mealLabels[key]}</h3><ul data-shared-target>${options.map(([id, title]) => `<li data-meal-option="${id}">${editable(id, 'span', title, mealLabels[key])}</li>`).join('')}</ul>${sharedFooter(`food-${key}`)}</div>`).join('')}</div></details>
    <p class="note" data-meal-status role="status">Načítavam voľby skupiny…</p><p data-meal-login hidden>${local('../konto/', 'Prihlásiť sa a hlasovať', 'text-link')}</p>
    <p class="note" data-pizza-result>Predbežný výber na pizzu je 9. alebo 11. februára.</p>
    <div class="meal-days">${days.map(([day, label], index) => `<details class="meal-day"${index === 0 ? ' open' : ''}><summary><time datetime="${day}">${label}</time>${editable(day, 'span', mealHints[index], `Jedlo ${label}`)}</summary><div class="columns">${Object.entries(mealOptions).map(([key, options]) => mealForm(day, key, options)).join('')}</div></details>`).join('')}</div>
  </div>`, '', 'food-plan')}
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
const account = () => `${intro('Tvoje konto', 'Pridaj sa k partii. Meno a heslo ti stačia na spoločné plánovanie.', kitPhoto)}
  <div class="container content-section" data-account>
    <p class="note" data-account-message role="status">Kontrolujem dostupnosť konta…</p>
    <section class="panel account-panel" data-account-start hidden>
      <h2 data-account-form-title>Nie si registrovaný na tento parádny výlet? Tak neváhaj!</h2>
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

const map = () => `<header class="program-heading container"><div><h1>Mapa okolia</h1><p class="lead">Cave del Predil medzi Sella Nevea a Tarvisiom.</p></div></header>
  <div class="container map-layout" data-group-map data-stay="${escape(stayPoint)}" data-stay-name="${escape(trip.stay.name)}" data-resorts="${escape(JSON.stringify(resorts.map(({ name, id, coordinates }) => ({ name, id, coordinates }))))}">
    <section class="map-panel" aria-labelledby="map-title">
      <div class="section-heading"><div><h2 id="map-title">Prehľad stredísk a ubytovania</h2><p class="note">Všetky miesta sú vyznačené na mape. Zdieľaná poloha partie sa zobrazí po prihlásení.</p></div><div class="actions map-controls"><button class="button button-secondary" data-view="all" type="button">Celá oblasť</button>${resorts.map((r) => `<button class="button button-secondary" data-view="${r.id}" type="button">${r.name}</button>`).join('')}</div></div>
      <div class="map-canvas" data-map-canvas aria-label="Interaktívna mapa stredísk"></div>
      <ul class="map-legend" data-map-legend hidden><li class="legend-easy">Ľahká zjazdovka</li><li class="legend-mid">Stredná</li><li class="legend-hard">Ťažká</li><li class="legend-unknown">Bez klasifikácie</li><li class="legend-lift">Lanovka alebo vlek</li></ul>
      <p class="note" data-tile-status hidden>Mapový podklad sa nepodarilo načítať. Otvor zimnú mapu cez jeden z odkazov.</p>
      <div class="map-place-links"><a href="${escape(areaMap)}"><span aria-hidden="true">🗺️</span><span><strong>Celá oblasť</strong><small>Základná mapa Mapy.com</small></span><span aria-hidden="true">↗</span></a>${resorts.map((r) => `<a href="${escape(winterMap(r))}"><span aria-hidden="true">🎿</span><span><strong>${r.name}</strong><small>Zimná mapa strediska</small></span><span aria-hidden="true">↗</span></a>`).join('')}<a href="${escape(trip.stay.map)}"><span aria-hidden="true">⌂</span><span><strong>Cave del Predil</strong><small>Presný bod ubytovania</small></span><span aria-hidden="true">↗</span></a></div>
      <noscript><p>Na interaktívnu mapu povoľ JavaScript. Odkazy na zimné mapy vyššie fungujú aj bez neho.</p></noscript>
    </section>
    <section class="panel group-panel"${shared('map-group')}><h2>Mapa skupiny</h2><p>Polohu vidia iba prihlásení s kódom skupiny. Zdieľaš ju, kým máš túto stránku zobrazenú.</p>
      <p class="note" data-map-message role="status"></p>
      <p data-map-sign-in hidden>${local('../konto/', 'Prihlásiť sa', 'text-link')}</p>
      <form data-map-join hidden><label>Kód skupiny<input name="code" type="password" maxlength="128" required></label><button class="button" type="submit">Otvoriť mapu skupiny</button></form>
      <div class="group-controls" data-map-controls hidden><button class="button" data-location-toggle type="button">Zdieľať moju polohu</button><button class="plain-button" data-map-leave type="button">Zavrieť mapu skupiny</button><ul class="people-positions" data-positions></ul></div>
      ${sharedFooter('map-group')}
    </section>
  </div>`;

const content = { home, info, stay, program, resorts: resortsPage, food, weather, cameras: camerasPage, packing: packingPage, account, map };

const snowflakes = Array.from({ length: 12 }, (_, index) => {
  const left = [4, 12, 21, 29, 38, 47, 56, 65, 73, 82, 91, 98][index];
  const delay = [1, 4.5, 2, 6, 3.5, 0, 5, 2.5, 7, 1.5, 4, 0.5][index];
  return `<div class="snowflake" style="--snow-left:${left}%;--snow-delay:-${delay}s"><div class="inner">❅</div></div>`;
}).join('');

function template(key) {
  const root = hrefFor(key, 'home');
  const navIcons = { info: 'info', program: 'program', stay: 'stay', resorts: 'resorts', food: 'food', weather: 'weather', cameras: 'resorts', packing: 'packing', map: 'map' };
  const navLabels = { info: 'Informácie', program: 'Program', stay: 'Ubytovanie', resorts: 'Strediská', food: 'Strava', weather: 'Počasie', cameras: 'Kamery', packing: 'Balenie', map: 'Mapa' };
  const nav = ['info', 'program', 'stay', 'resorts', 'food', 'weather', 'cameras', 'packing', 'map'].map((name) =>
    `<a href="${hrefFor(key, name)}" aria-label="${navLabels[name]}"${key === name ? ' aria-current="page"' : ''}><span class="nav-icon nav-icon-${navIcons[name]}" aria-hidden="true"></span>${navLabels[name]}</a>`).join('');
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
    <a class="brand" href="${root}" aria-label="Taliansko 2027, úvod"${key === 'home' ? ' aria-current="page"' : ''}><span class="brand-mark" aria-hidden="true"></span><span>Taliansko 2027</span></a>
    <nav class="desktop-nav" aria-label="Hlavná navigácia">${nav}</nav>
    <div class="header-actions">
      <a class="icon-button account-link" href="${hrefFor(key, 'account')}" aria-label="Konto" title="Konto"${key === 'account' ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"></circle><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"></path></svg></a>
      <button class="icon-button" type="button" data-theme-toggle aria-label="Zapnúť tmavý režim" aria-pressed="false" title="Tmavý režim"><svg data-theme-icon="dark" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.7 14.2A8.7 8.7 0 0 1 9.8 3.3 8.9 8.9 0 1 0 20.7 14.2Z"></path></svg><svg data-theme-icon="light" viewBox="0 0 24 24" aria-hidden="true" hidden><circle cx="12" cy="12" r="3.7"></circle><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path></svg></button>
      <button class="icon-button snow-toggle" type="button" data-snow-toggle aria-label="Vypnúť padajúce vločky" aria-pressed="true" title="Padajúce vločky"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M8.5 4l3.5 2 3.5-2M8.5 20l3.5-2 3.5 2M4.7 9.5 4.3 6l3.1.3m12 11.4.3-3.1-3.1.3M4.7 14.5l-.4 3.1 3.1-.3m12-11.4.3 3.1-3.1-.3"></path><path class="snow-off-slash" d="m4 4 16 16"></path></svg></button>
      <details class="mobile-nav"><summary aria-label="Otvoriť menu"><span aria-hidden="true">☰</span></summary><nav aria-label="Hlavná navigácia">${nav}</nav></details>
    </div>
  </div></header>
  ${key === 'account' ? '' : '<div class="container shared-toolbar" data-shared-toolbar hidden><button type="button" class="button button-secondary" data-shared-toggle aria-pressed="false">Upraviť plán</button><p data-shared-status role="status"></p></div>'}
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
