import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { apresSki, days, mealSchedule, packing, resorts, sharedGear, sources, trip } from './trip.mjs';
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
const assetVersion = '20261216-weather-map-2';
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
  home: ['', 'Úvod'], info: ['informacie', 'Informácie'], stay: ['ubytovanie', 'Ubytovanie'], program: ['program', 'Program'],
  food: ['strava', 'Strava'], weather: ['pocasie', 'Počasie'],
  packing: ['balenie', 'Balenie a úlohy'], account: ['konto', 'Konto'], map: ['mapa', 'Mapa'],
};
const hrefFor = (from, to) => `${from === 'home' ? './' : '../'}${pages[to][0] ? `${pages[to][0]}/` : ''}`;
const action = (from, to, label, secondary = false) => local(hrefFor(from, to), label, `button${secondary ? ' button-secondary' : ''}`);
const guidePhoto = (file, alt) => ({ file: `${file}.webp`, width: 900, height: 600, alt });
const foodPhoto = guidePhoto('strava', 'Cestoviny, pečivo a syr na stole');
function photograph(root, { file, alt, width, height }, priority = false) {
  return `<figure class="photo"><img src="${root}assets/${escape(file)}" width="${width}" height="${height}" alt="${escape(alt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></figure>`;
}
const intro = (title, visual, actions = '', subtitle = '') => `<header class="page-intro container"><div class="intro-card${typeof visual === 'object' ? ' with-photo' : ''}"><div class="intro-copy"><h1>${title}</h1>${subtitle ? `<p class="lead">${subtitle}</p>` : ''}${actions ? `<div class="actions">${actions}</div>` : ''}</div>${typeof visual === 'object' ? photograph('../', visual, true) : `<span class="intro-symbol">${icon(visual)}</span>`}</div></header>`;
const shared = (scope) => scope ? ` data-shared-scope="${scope}" data-shared-kind="${sharedScopes.get(scope)}"` : '';
const sharedFooter = (scope) => scope ? `<div class="shared-foot"><ul class="shared-list" data-shared-list hidden></ul><button class="plain-button shared-add" type="button" data-shared-add hidden>Pridať položku</button></div>` : '';
const section = (title, body, id = '', scope = '', hideTitle = false) => `<section class="container content-section"${id ? ` id="${id}"` : ''}${shared(scope)}><h2${hideTitle ? ' class="visually-hidden"' : ''}>${title}</h2>${body}${sharedFooter(scope)}</section>`;
const editable = (id, tag, body, label = 'Text', css = '') => `<${tag} data-shared-field="base-${id}" data-field-label="${escape(label)}"${css ? ` class="${css}"` : ''}>${escape(body)}</${tag}>`;
const panel = (title, content) => `<article class="panel"><h3>${title}</h3>${content}</article>`;
const dayIcon = (index) => index === 0 || index === 7 ? 'car' : index === 6 ? 'map' : 'mountain';
const longDay = new Intl.DateTimeFormat('sk-SK', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const formattedDay = (date) => longDay.format(new Date(date));
const rowDays = (schedule) => `<ol class="schedule">${schedule.map(([date, label, name, desc], index) => `<li><span class="tile-icon">${icon(dayIcon(index))}</span><div class="schedule-entry"><time datetime="${date}">${formattedDay(date)}</time>${editable(`${date}-title`, 'h3', name, `Názov programu ${label}`)}${editable(`${date}-plan`, 'p', desc, `Program ${label}`)}</div></li>`).join('')}</ol>`;
const note = (body) => `<p class="note">${body}</p>`;
const labels = ['dní', 'hodín', 'minút', 'sekúnd'];
const navIcons = { info: 'info', program: 'calendar', stay: 'house', food: 'food', weather: 'cloud', packing: 'checklist', map: 'map' };
const quickLinks = ['program', 'map', 'stay', 'food'];
const departureDate = new Date(trip.departure);
const departureTime = new Intl.DateTimeFormat('sk-SK', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Bratislava',
});
const departureDay = new Intl.DateTimeFormat('sk-SK', { dateStyle: 'long', timeZone: 'Europe/Bratislava' });

const home = () => `
  <section class="container countdown" aria-labelledby="countdown-caption" data-departure="${trip.departure}">
    <div class="countdown-card">
      <h1 id="countdown-caption" data-countdown-title>Do odchodu</h1>
      <div class="clock" aria-hidden="true">${labels.map((label, index) => `<div><span class="clock-number" data-clock="${index}">…</span><span>${label}</span></div>`).join('')}</div>
      <p data-countdown-summary class="visually-hidden">Odchod ${escape(departureDay.format(departureDate))}.</p>
      <p class="clock-note">${trip.departureConfirmed ? escape(departureTime.format(departureDate)) : 'Presný čas odchodu upresníme.'}</p>
    </div>
  </section>
  <section class="container content-section home-overview" aria-labelledby="overview-title">
    <div class="home-trip">
      <div><h2 id="overview-title">Lyžovačka v Taliansku</h2><p>${trip.dates} · Cave del Predil</p></div>
      ${action('home', 'info', 'Informácie o ceste', true)}
    </div>
    <div class="quick-links">${quickLinks.map((key) => `<a href="${hrefFor('home', key)}"><span class="tile-icon">${icon(navIcons[key])}</span><strong>${pages[key][1]}</strong>${icon('arrow')}</a>`).join('')}</div>
  </section>`;

const info = () => `${intro('Informácie', 'info')}
  ${section('Termín a cieľ', `<dl class="facts"><div><dt>Pobyt</dt><dd>${trip.dates}</dd></div><div><dt>Ubytovanie</dt><dd>${local('../ubytovanie/', 'Julian Alps Apartment · Cave del Predil')}</dd></div></dl>`, 'termin')}
  ${section('Cesta autom', `<div class="actions">${local('../mapa/#navigacia', `${icon('navigation')} Navigácia`, 'button')}</div>`, 'cesta', 'info-travel')}
  ${section('Čo vybaviť vopred', `<ul class="prose-list">
    <li>${external(sources.vignette, 'Rakúska diaľničná známka')}. Desaťdňová od 5. 2. pokryje aj návrat 12. 2. Skontroluj EČV a platnosť. ${external(sources.tolls, 'Pravidlá')}</li>
    <li>${external(sources.slovakia, 'Slovenská elektronická známka')} podľa zvolenej trasy.</li>
    <li>Cestovné poistenie so zimnými športmi. Na talianskych zjazdovkách platí povinnosť mať poistenie zodpovednosti a vhodnú prilbu. ${external(sources.rules, 'Pravidlá na svahu')}</li>
    <li>${editable('winter-car', 'span', 'Zimná výbava auta, reťaze a miesto na výstroj.', 'Zimná výbava auta')}</li>
  </ul><div class="actions">${action('info', 'packing', 'Balenie a úlohy', true)}</div>`, '', 'info-ready')}`;

const stay = () => `${intro(trip.stay.name, 'house', local('../mapa/#navigacia', `${icon('navigation')} Navigácia`, 'button') + local('#izby', 'Izby', 'button button-secondary'), trip.village)}
  ${section('Kapacita', `<dl class="stay-facts"><div><dt>Kapacita</dt><dd>10 + 2</dd><small>lôžok a prísteliek</small></div><div><dt>Terasa</dt><dd>27 m²</dd></div><div><dt>Toalety</dt><dd>2</dd></div></dl>`, 'kapacita', 'info-stay', true)}
  ${section('Príchod a odchod', `<dl class="facts"><div><dt>Príchod</dt><dd>${trip.checkIn || 'Upresníme'}</dd></div><div><dt>Odovzdanie</dt><dd>${trip.checkOut || 'Upresníme'}</dd></div></dl>`, 'poloha', 'info-travel')}
  ${section('Spálne a obývacia izba', `<div class="stay-rooms">${[
    ['Hlavná spálňa', 'Manželská posteľ a dve samostatné postele (200 × 80 cm).', 'Písací stôl so stoličkou a skriňa.'],
    ['Druhá spálňa', 'Manželská posteľ a dve samostatné postele (200 × 80 cm).', 'Skriňa.'],
    ['Obývacia izba', 'Rozkladací gauč (145 cm) a dve prístelky (200 × 80 cm).', 'TV s Disney+ a O2 TV.'],
  ].map(([title, beds, extras]) => panel(title, `<p class="feature">${beds}</p><p>${extras}</p>`)).join('')}</div>`, 'izby', 'info-stay')}
  ${section('Vybavenie', `<div class="columns stay-feature"><article class="panel"><h3>Kuchyňa</h3><p>Chladnička, mikrovlnka, umývačka a stôl pre 10 ľudí.</p><p>Dolce Gusto, moka kanvica, rýchlovarná kanvica a toastovač. Kapsule si prines.</p></article><article class="panel"><h3>Kúpeľňa a ostatné</h3><p>Sprcha, uteráky, toaletné potreby, fén, práčka, sušička a sušiak na lyžiarky.</p><p>Wi-Fi, spoločenské hry a parkovanie. Domáce zvieratá nie sú povolené.</p></article></div>`, 'vybavenie', 'info-stay')}
  ${section('Terasa', '<div class="panel"><p>Gril a sedenie pre 10 až 12 ľudí.</p></div>', 'terasa', 'info-stay')}
  ${trip.stay.photos.length ? section('Fotografie apartmánu', `<div class="stay-gallery">${trip.stay.photos.map((photo) => photograph('../', photo)).join('')}</div>`, 'fotografie') : ''}`;

const program = () => `${intro('Program', 'calendar')}
  ${section('Plán po dňoch', rowDays(days) + editable('flexibility', 'p', 'Poradie lyžiarskych dní závisí od počasia a prevádzky lanoviek.', 'Poznámka k programu', 'note'), '', 'program-days', true)}
  ${section('Počasie a výlety', `<div class="actions">${action('program', 'weather', 'Predpoveď')}${local('../mapa/#vylety', 'Výlety', 'button button-secondary')}</div>`, '', 'program-changes', true)}`;

const pisteMaps = () => section('Mapy zjazdoviek', `<div data-piste-maps>
  <div class="segmented-control" role="group" aria-label="Mapa strediska" data-piste-switch hidden>${resorts.map((r, index) => `<button type="button" class="button button-secondary" data-piste-select="${r.id}" aria-controls="${r.id}-mapa" aria-pressed="${index === 0}">${r.name}</button>`).join('')}</div>
  ${resorts.map((r) => `<article class="piste-card" id="${r.id}-mapa" data-piste-map="${r.id}">
    <figure class="piste-preview">
      ${external(r.skiPdf, `<img src="../assets/${r.skiImage.file}" width="${r.skiImage.width}" height="${r.skiImage.height}" alt="Mapa zjazdoviek, ${r.name}. Otvoriť originálne PDF." loading="lazy" decoding="async">`, 'piste-pdf')}
      ${r.id === apresSki.resort ? local('#apreski', `${icon('pin')} ${apresSki.name}`, 'piste-apres') : ''}
    </figure>
    <div class="actions">${external(r.skiPdf, 'PDF v plnej kvalite', 'button button-secondary')}${external(r.skiEmbed, `${icon('external')} Interaktívna mapa`, 'button')}${external(r.map, 'Stav tratí')}</div>
  </article>`).join('')}
</div>`, 'zjazdovky', 'resorts-maps');

const resortDetails = () => `${section('Strediská', `<div class="columns">${resorts.map((r) => `<article class="panel resort-detail" id="${r.id}"><h3>${r.name}</h3>${editable(`${r.id}-feature`, 'p', r.feature, `Popis ${r.name}`, 'feature')}${editable(`${r.id}-details`, 'p', r.description, `Informácie o ${r.name}`)}<div class="actions">${local(`#${r.id}-mapa`, 'Mapa zjazdoviek', 'button button-secondary')}</div></article>`).join('')}</div>${note(`Viacdňový skipas platí v oboch areáloch na po sebe idúce dni. ${external(sources.skipass, 'Cenník 2026/27')} a ${external(sources.calendar, 'zimný kalendár')}.`)}`, '', 'resorts-ski')}
  ${section('Výlety', `<div class="columns">
    ${panel('Lago del Predil', editable('predil', 'p', 'Prechádzka pri jazere podľa stavu chodníkov.', 'Lago del Predil') + external(sources.lake, 'Informácie o jazere'))}
    ${panel('Baňa Raibl', editable('raibl', 'p', 'Prehliadky bývalej bane v Cave del Predil.', 'Baňa Raibl') + external(sources.mine, 'Otváracie hodiny'))}
    ${panel('Jazerá Fusine', editable('fusine', 'p', 'Dve ľadovcové jazerá pri Tarvisiu. Over zimný prístup a parkovanie.', 'Jazerá Fusine') + external(sources.fusine, 'Informácie o jazerách'))}
    ${panel('Monte Lussari', editable('lussari', 'p', 'Kabínková lanovka z Camporossa aj pre peších.', 'Monte Lussari') + external(sources.lussari, 'Informácie o výlete'))}
  </div>`, 'vylety', 'resorts-trips')}`;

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
    <div class="segmented-control" role="group" aria-label="Lokalita">${weatherLocations.map(({ id, name }, index) => `<button class="button button-secondary" data-weather-location="${id}" type="button" aria-pressed="${index === 0}">${name}</button>`).join('')}</div>
    <section class="weather-cameras" id="kamery"${shared('weather-cameras')}>${resorts.map(cameraCard).join('')}${sharedFooter('weather-cameras')}</section>
    <section class="weather-forecast"${shared('weather-forecast')}>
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
      ${sharedFooter('weather-forecast')}
    </section>
  </div>`;

const food = () => `${intro('Predbežný jedálniček', foodPhoto)}
  ${section('Jedlo po dňoch', `<ol class="meal-days">${days.map(([date]) => {
    const [breakfast, dinner] = mealSchedule[date] ?? [];
    return `<li class="meal-day"><h3><time datetime="${date}">${formattedDay(date)}</time></h3><dl>
      <div><dt>${icon('sun')} Raňajky</dt><dd${breakfast ? '' : ' class="pending"'}>${escape(breakfast || 'Upresníme')}</dd></div>
      <div><dt>${icon('food')} Skorá večera</dt><dd${dinner ? '' : ' class="pending"'}>${escape(dinner || 'Upresníme')}</dd></div>
    </dl></li>`;
  }).join('')}</ol>`, 'jedalnicek', '', true)}
  ${section('Občerstvenie', `<div class="columns">
    ${panel('Na svah', editable('slope', 'p', 'Tyčinky, sladkosti, energetické nápoje, voda a čaj.', 'Do batoha na svah'))}
    ${panel('Na ubytovanie', editable('stay', 'p', 'Chipsy, chrumky, nealko, Jägermeister, gin s tonikom a pivo.', 'Na ubytovanie'))}
  </div>`, '', 'food-snacks')}
  ${section('Spoločný nákup', `<div class="columns">
    ${panel('Nákup po ceste', external(place('supermarket Tarvisio, Italy'), 'Potraviny v Tarvisiu'))}
    ${panel('Dohoda pred odchodom', editable('shopping', 'p', 'Rozdeľme si nákup a varenie. Alergie a diéty riešme súkromne.', 'Dohoda o nákupe') + local('../balenie/#spolocne-veci', 'Spoločné veci', 'text-link'))}
  </div>`, '', 'food-shopping')}`;

const packingTotal = packing.reduce((total, [, items]) => total + items.length, 0);
const packingPage = () => `${intro('Balenie a úlohy', 'checklist')}
  <div class="container packing-summary" data-packing-summary>
    <div class="progress-wrap"><label for="packing-progress">Vybavené <strong data-progress-label>— / ${packingTotal}</strong></label><progress id="packing-progress" value="0" max="${packingTotal}" hidden></progress></div>
    <a class="button" href="${hrefFor('packing', 'account')}" data-packing-sign-in>Prihlásiť sa na odškrtávanie</a><p class="note" data-packing-message role="status"></p>
  </div>
  <div class="container columns packing-columns" data-packing>${packing.map(([title, items], index) => {
    const scope = ['packing-ready', 'packing-equipment', 'packing-clothes', 'packing-meds'][index];
    return `<section class="panel"${shared(scope)}><h2>${title}</h2><ul class="checklist" data-shared-target>${items.map(([id, label, url]) => `<li><label><input type="checkbox" value="${id}" disabled>${editable(id, 'span', label, 'Položka na balenie')}</label>${url ? external(url, 'Odkaz', 'item-link') : ''}</li>`).join('')}</ul>${sharedFooter(scope)}</section>`;
  }).join('')}</div>
  ${section('Spoločné veci', `<div data-gear><p class="note" data-gear-status role="status">Načítavam zoznam…</p><p data-gear-login hidden>${local('../konto/', 'Prihlásiť sa', 'text-link')}</p><ul class="gear-list" data-shared-target>${sharedGear.map(([id, title]) => `<li data-gear-item="${id}">${editable(id, 'strong', title, 'Spoločná vec')}<span data-gear-person>Voľné</span><button class="button button-secondary" type="button" data-gear-action hidden>Prinesiem</button></li>`).join('')}</ul></div>`, 'spolocne-veci', 'packing-gear')}`;

const accountFields = (create) => `<label>Meno alebo prezývka<input name="name" minlength="2" maxlength="32" autocomplete="username" required></label><label>Heslo<input name="password" type="password" ${create ? 'minlength="8" ' : ''}maxlength="128" autocomplete="${create ? 'new-password' : 'current-password'}" required${create ? ' placeholder="Aspoň 8 znakov"' : ''}></label>`;
const account = () => `${intro('Konto', 'profile')}
  <div class="container content-section" data-account>
    <p class="note" data-account-message role="status">Načítavam konto…</p>
    <section class="panel account-panel" data-account-start hidden>
      <h2 data-account-form-title>Registrácia</h2>
      <form data-create-account>${accountFields(true)}<button class="button" type="submit" data-account-submit>Vytvoriť konto</button></form>
      <button class="plain-button" data-account-switch type="button" data-mode="register">Už mám konto</button>
    </section>
    <section class="panel account-panel" data-account-current hidden>
      <h2 data-account-name></h2>
      <form data-upgrade-account hidden><p>Po nastavení hesla zostane zoznam v konte.</p>${accountFields(true)}<button class="button" type="submit">Nastaviť heslo</button></form>
      <div class="actions">${action('account', 'packing', 'Balenie')}${local('../mapa/#skupina', 'Mapa skupiny', 'button button-secondary')}<button class="plain-button" data-sign-out type="button">Odhlásiť sa</button></div>
    </section>
    <noscript><p>Na používanie konta povoľ JavaScript.</p></noscript>
  </div>`;

const navigation = () => section('Navigácia', `<ul class="destination-list">${destinations.map(({ name, place, coordinates }) => `<li>
  <a href="${escape(maps('dir', { destination: coordinates.join(','), travelmode: 'driving' }))}" data-destination="${coordinates.join(',')}" data-destination-name="${escape(name)}">
    <span><strong>${name}</strong><small>${place}</small></span><span class="tile-icon">${icon('navigation')}</span>
  </a>
</li>`).join('')}</ul>`, 'navigacia');

const map = () => `${intro('Mapa a strediská', 'map', local('#navigacia', `${icon('navigation')} Navigácia`, 'button button-secondary'))}
  ${pisteMaps()}
  ${navigation()}
  <div class="container content-section map-layout" data-group-map data-places="${escape(JSON.stringify([...destinations, apresSki].map(({ id, name, place, coordinates }) => ({ id, name, place, coordinates }))))}">
    <section class="map-panel panel" aria-labelledby="map-title">
      <h2 id="map-title">Ubytovanie a strediská</h2>
      <div class="map-controls" role="group" aria-label="Miesta na mape">${[
        ['all', 'Celá oblasť', 'map'], ['stay', 'Ubytovanie', 'house'], ...resorts.map(({ id, name }) => [id, name, 'mountain']),
        [apresSki.id, apresSki.name, 'pin'],
      ].map(([id, name, symbol]) => `<button class="button button-secondary"${id === apresSki.id ? ` id="${id}"` : ''} data-view="${id}" aria-pressed="${id === 'all'}" type="button">${icon(symbol)}${name}</button>`).join('')}</div>
      <div class="map-canvas" data-map-canvas aria-label="Interaktívna mapa stredísk"></div>
      <ul class="map-legend" data-map-legend hidden><li class="legend-easy">Ľahká zjazdovka</li><li class="legend-mid">Stredná</li><li class="legend-hard">Ťažká</li><li class="legend-unknown">Bez klasifikácie</li><li class="legend-lift">Lanovka alebo vlek</li></ul>
      <p class="note" data-tile-status hidden>Podklad je nedostupný. Použi mapy zjazdoviek vyššie.</p>
      <noscript><p>Na interaktívnu mapu povoľ JavaScript.</p></noscript>
    </section>
    <aside class="map-sidebar">
    <section class="panel group-panel" id="skupina"${shared('map-group')}><h2>Mapa skupiny</h2><p>Polohu vidia iba prihlásení s kódom skupiny, kým máš stránku zobrazenú.</p>
      <p class="note" data-map-message role="status"></p>
      <p data-map-sign-in hidden>${local('../konto/', 'Prihlásiť sa', 'button button-secondary')}</p>
      <form data-map-join hidden><label>Kód skupiny<input name="code" type="password" maxlength="128" required></label><button class="button" type="submit">Otvoriť mapu skupiny</button></form>
      <div class="group-controls" data-map-controls hidden><button class="button" data-location-toggle type="button">Zdieľať moju polohu</button><button class="plain-button" data-map-leave type="button">Zavrieť mapu skupiny</button><ul class="people-positions" data-positions></ul></div>
      ${sharedFooter('map-group')}
    </section>
    </aside>
  </div>
  ${resortDetails()}`;

const content = { home, info, stay, program, food, weather, packing: packingPage, account, map };

const snowflakes = Array.from({ length: 12 }, (_, index) => {
  const left = [4, 12, 21, 29, 38, 47, 56, 65, 73, 82, 91, 98][index];
  const delay = [1, 4.5, 2, 6, 3.5, 0, 5, 2.5, 7, 1.5, 4, 0.5][index];
  return `<div class="snowflake" style="--snow-left:${left}%;--snow-delay:-${delay}s"><div class="inner">❅</div></div>`;
}).join('');

function template(key) {
  const root = hrefFor(key, 'home');
  const primary = ['program', 'stay', 'food', 'weather', 'map'];
  const secondary = ['info', 'packing'];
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
  ${['home', 'account'].includes(key) ? '' : '<div class="container shared-toolbar" data-shared-toolbar hidden><button type="button" class="button button-secondary" data-shared-toggle aria-pressed="false">Upraviť plán</button><p data-shared-status role="status"></p></div>'}
  <main id="obsah">${content[key]()}</main>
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
