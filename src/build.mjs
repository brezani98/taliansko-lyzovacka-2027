import { cp, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { cavePhoto, days, mealOptions, packing, resorts, sharedGear, sources, trip } from './trip.mjs';

const out = new URL('../dist/', import.meta.url);
await mkdir(out, { recursive: true });
await cp(new URL('../public/', import.meta.url), out, { recursive: true });
const apiBase = process.env.TRIP_API_URL?.trim().replace(/\/+$/, '') ?? '';
if (apiBase && new URL(apiBase).protocol !== 'https:') throw new Error('TRIP_API_URL musí používať HTTPS.');
const mapyKey = process.env.MAPY_API_KEY?.trim() ?? '';

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const local = (url, label, style = '') => `<a${style ? ` class="${style}"` : ''} href="${url}">${label}</a>`;
const external = (url, label, style = 'text-link') => local(escape(url), label, style);
const maps = (path, values) => `https://www.google.com/maps/${path}/?${new URLSearchParams({ api: '1', ...values })}`;
const place = (query) => maps('search', { query });
const winterMap = (resort) => `https://mapy.com/fnc/v1/showmap?${new URLSearchParams({ center: [...resort.coordinates].reverse().join(','), zoom: 14, mapset: 'winter', marker: 'true' })}`;
const toVillage = (origin, waypoints) => maps('dir', {
  origin, destination: trip.address || 'Cave del Predil, Tarvisio, Italy', travelmode: 'driving', waypoints,
});

const pages = {
  home: ['', 'Úvod'], info: ['informacie', 'Informácie'], program: ['program', 'Program'],
  resorts: ['strediska', 'Strediská'], food: ['strava', 'Strava'], weather: ['pocasie', 'Počasie'],
  budget: ['rozpocet', 'Rozpočet'], packing: ['balenie', 'Balenie'], account: ['konto', 'Konto'], map: ['mapa', 'Mapa'],
};
const hrefFor = (from, to) => `${from === 'home' ? './' : '../'}${pages[to][0] ? `${pages[to][0]}/` : ''}`;
const action = (from, to, label, secondary = false) => local(hrefFor(from, to), label, `button${secondary ? ' button-secondary' : ''}`);
const guidePhoto = (file, alt) => ({ file: `${file}.webp`, width: 900, height: 600, alt });
const snowPhoto = guidePhoto('sneh', 'Čerstvo upravená zjazdovka v zimnom rannom svetle');
const kitPhoto = guidePhoto('balenie', 'Lyžiarska prilba, okuliare a rukavice pripravené na balenie');
const sharedPhoto = guidePhoto('vydavky', 'Kalkulačka, zápisník a doklady pri okne');
const foodPhoto = guidePhoto('strava', 'Cestoviny, pečivo a syr na stole');
function photograph(root, image, { priority = false, credit = true } = {}) {
  const { file, alt, width, height, author, license, source } = image;
  const picture = file === 'balenie.webp';
  const imageTag = `<img src="${root}assets/${picture ? 'balenie.png' : file}" width="${width}" height="${height}" alt="${escape(alt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  return `<figure class="${credit && author ? 'has-credit' : 'photo-only'}">${picture ? `<picture><source srcset="${root}assets/${file}" type="image/webp">${imageTag}</picture>` : imageTag}${credit && author ? `<figcaption>${external(source, escape(author))}, ${external(`https://creativecommons.org/licenses/by-sa/${license}/`, `CC BY-SA ${license}`)}</figcaption>` : ''}</figure>`;
}
const intro = (title, body, image, actions = '') => `<header class="page-intro container"><div><h1>${title}</h1><p class="lead">${body}</p>${actions ? `<div class="actions">${actions}</div>` : ''}</div>${photograph('../', image, { priority: true })}</header>`;
const section = (title, body, id = '') => `<section class="container content-section"${id ? ` id="${id}"` : ''}><h2>${title}</h2>${body}</section>`;
const panel = (title, content) => `<article class="panel"><h3>${title}</h3>${content}</article>`;
const rowDays = (schedule) => `<ol class="schedule">${schedule.map(([date, label, name, desc]) => `<li><time datetime="${date}">${label}</time><div><h3>${name}</h3><p>${desc}</p></div></li>`).join('')}</ol>`;
const note = (body) => `<p class="note">${body}</p>`;
const labels = ['dní', 'hodín', 'minút', 'sekúnd'];

const home = () => `
  <section class="hero container" aria-labelledby="hero-title">
    <div class="hero-copy">
      <h1 id="hero-title">Lyžovačka<br>v Taliansku</h1>
      <p class="hero-lead"><span class="hero-dates">${trip.dates}</span><span class="hero-destination">Sella Nevea, Tarvisio, Cave del Predil.</span></p>
      <div class="actions">${action('home', 'program', 'Pozrieť program')}${action('home', 'packing', 'Čo si zbaliť', true)}</div>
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
  </section>
  <section class="container home-overview" aria-labelledby="overview-title">
    <div><h2 id="overview-title">Pred odchodom</h2><p class="lead">Trasa, ubytovanie a veci, ktoré treba vybaviť.</p></div>
    <div class="quick-links">
      ${[['info', 'Cesta a ubytovanie', 'Zo Žiliny a Bratislavy'], ['packing', 'Zoznam na balenie', 'Výstroj, doklady a poistenie'], ['weather', 'Počasie na svahu', 'Predpoveď pre obe strediská']].map(([key, title, caption]) => `<a href="${hrefFor('home', key)}"><span><strong>${title}</strong><small>${caption}</small></span><i class="arrow" aria-hidden="true"></i></a>`).join('')}
    </div>
  </section>
  <section class="container home-resorts" aria-labelledby="home-resorts-title"><div class="section-heading"><h2 id="home-resorts-title">Na svah</h2>${action('home', 'map', 'Mapa stredísk', true)}</div><div class="columns">${resorts.map((r) => `<article class="resort-preview">${photograph('./', r.photo)}<div><h3>${local(`./strediska/#${r.id}`, r.name)}</h3><p>${r.feature}</p></div></article>`).join('')}</div></section>
  <div class="home-band">${section('Prvé dni v Alpách', `${rowDays(days.slice(0, 3))}<div class="actions">${action('home', 'program', 'Celý program', true)}</div>`)}</div>`;

const info = () => `${intro('Základné informácie', 'Trasa na sedem nocí v Cave del Predil.', cavePhoto, action('info', 'packing', 'Otvoriť zoznam na balenie'))}
  ${section('Cesta autom', `<div class="columns">
    ${panel('Zo Žiliny', '<p>Žilina → Bratislava → Viedeň → Graz → Villach → Tarvisio → Cave del Predil.</p>' + external(toVillage('Žilina, Slovensko', 'Bratislava|Wien|Graz|Villach|Tarvisio'), 'Trasa zo Žiliny v Mapách', 'button button-secondary'))}
    ${panel('Z Bratislavy', '<p>Bratislava → Viedeň → Graz → Villach → Tarvisio → Cave del Predil.</p>' + external(toVillage('Bratislava, Slovensko', 'Wien|Graz|Villach|Tarvisio'), 'Trasa z Bratislavy v Mapách', 'button button-secondary'))}
  </div>${note('Navrhnutá trasa vedie cez Rakúsko po A2 do Talianska. Pred odchodom skontroluj premávku a uzávery. Mapy zatiaľ navigujú do obce.')}`, 'cesta')}
  ${section('Ubytovanie v Cave del Predil', `<dl class="facts">
    <div><dt>Obec</dt><dd>Cave del Predil, Tarvisio, Taliansko</dd></div>
    <div><dt>Pobyt</dt><dd>${trip.dates}</dd></div>
    <div><dt>Presná adresa</dt><dd>${escape(trip.address || 'Doplníme po potvrdení adresy.')}</dd></div>
    <div><dt>Príchod a odovzdanie</dt><dd>${escape(trip.checkIn || 'Čas príchodu upresníme.')} ${escape(trip.checkOut || 'Čas odovzdania upresníme.')}</dd></div>
    <div><dt>Parkovanie</dt><dd>${escape(trip.parking || 'Pokyny upresníme.')}</dd></div>
  </dl><div class="actions">${external(place(trip.address || 'Cave del Predil, Tarvisio'), 'Otvoriť polohu v Mapách', 'button button-secondary')}</div>`, 'ubytovanie')}
  ${section('Čo vybaviť vopred', `<ul class="prose-list">
    <li>${external(sources.vignette, 'Rakúska digitálna diaľničná známka')}. Desaťdňová od 5. 2. pokryje aj návrat 12. 2. Pred nákupom skontroluj EČV a dátum platnosti. ${external(sources.tolls, 'Pravidlá ASFINAG')}</li>
    <li>${external(sources.slovakia, 'Slovenská elektronická známka')} podľa zvolenej trasy.</li>
    <li>Cestovné poistenie so zimnými športmi. Na talianskych zjazdovkách platí povinnosť mať poistenie zodpovednosti a vhodnú prilbu. ${external(sources.rules, 'Pravidlá PromoTurismoFVG')}</li>
    <li>Skontroluj zimnú výbavu auta, reťaze a miesto na výstroj.</li>
  </ul><div class="actions">${action('info', 'packing', 'Čo zbaliť a vybaviť', true)}</div>`)} `;

const program = () => `${intro('Program lyžovačky', 'Päť plánovaných dní na svahu a jeden rezervný deň.', snowPhoto)}
  ${section('Plán po dňoch', rowDays(days) + note('Poradie lyžiarskych dní je orientačné. Ráno ho upravíme podľa vetra, snehu a otvorených lanoviek.'))}
  ${section('Keď sa program zmení', `<div class="actions">${action('program', 'weather', 'Predpoveď pre strediská')}${local('../strediska/#vylety', 'Tipy na výlety', 'button button-secondary')}</div>`)}`;

const resortsPage = () => `${intro('Strediská a výlety', 'Kam na lyže a čo vidieť v okolí.', snowPhoto, action('resorts', 'map', 'Otvoriť zimnú mapu'))}
  ${section('Kam na lyže', `<div class="columns">${resorts.map((r) => `<article class="resort-detail" id="${r.id}">${photograph('../', r.photo)}<div><h3>${r.name}</h3><p class="feature">${r.feature}</p><p>${r.description}</p><div class="actions">${external(r.skiPdf, 'Mapa v plnom rozlíšení (PDF)', 'button button-secondary')}${local(`#${r.id}-mapa`, 'Interaktívna skimap', 'text-link')}</div></div></article>`).join('')}</div>${note(`Viacdňový skipas platí v oboch areáloch na po sebe idúce dni. ${external(sources.skipass, 'Cenník 2026/27')} a ${external(sources.calendar, 'zimný kalendár PromoTurismoFVG')}.`)}`)}
  ${section('Mapy zjazdoviek', `<div class="columns">${resorts.map((r) => `<article class="embed-panel" id="${r.id}-mapa"><h3>${r.name}</h3><iframe class="resort-embed" title="Interaktívna mapa zjazdoviek, ${r.name}" src="${escape(r.skiEmbed)}" loading="lazy" allowfullscreen></iframe><div class="actions">${external(r.skiPdf, 'Originál mapy v PDF')}${external(r.map, 'Živý stav tratí')}</div></article>`).join('')}</div>`)}
  ${section('Výlety bez lyží', `<div class="columns">
    ${panel('Lago del Predil', '<p>Krátka prechádzka pri jazere pri Cave del Predil podľa stavu chodníkov.</p>' + external(sources.lake, 'Informácie o jazere'))}
    ${panel('Baňa Raibl', '<p>Bývalá baňa priamo v Cave del Predil. Vhodná alternatíva pri horšom počasí, ak sú dostupné prehliadky.</p>' + external(sources.mine, 'Múzeum a otváracie hodiny'))}
    ${panel('Jazerá Fusine', '<p>Dve ľadovcové jazerá pri Tarvisiu. Pred výletom over zimný prístup a parkovanie.</p>' + external(sources.fusine, 'Informácie o jazerách'))}
    ${panel('Monte Lussari', '<p>Horská osada s výhľadom na Alpy. Z Camporossa sa dá vyviezť kabínkovou lanovkou aj bez lyží, ak je v prevádzke.</p>' + external(sources.lussari, 'Informácie o Monte Lussari'))}
  </div>`, 'vylety')}`;

const weather = () => `${intro('Počasie na svahu', 'Predpoveď, sneh a webkamery pre obe strediská.', snowPhoto)}
  ${section('Predpoveď po dňoch', `<div data-forecast data-days="${escape(JSON.stringify(days.map(([day]) => day)))}" data-points="${escape(JSON.stringify(resorts.map(({ name, forecastPoint }) => ({ name, forecastPoint }))))}">
    <div class="actions forecast-switch"><button class="button button-secondary" data-forecast-period="current" type="button" aria-pressed="true">Najbližšie dni</button><button class="button button-secondary" data-forecast-period="trip" type="button" aria-pressed="false">Termín pobytu</button></div>
    <p class="note" data-forecast-status role="status">Načítavam predpoveď…</p><div data-forecast-days></div>
    <p class="note">Teplota, nový sneh a nárazy vetra sú modelové údaje pre hornú časť stredísk. ${external('https://open-meteo.com/', 'Predpoveď Open-Meteo (CC BY 4.0)')}. ${resorts.map((r) => external(r.weather, `${r.name} na Bergfexe`)).join(' · ')}</p>
    <noscript><p>Predpoveď na tejto stránke potrebuje JavaScript. Odkazy na Bergfex sú dostupné vyššie.</p></noscript>
  </div>`)}
  ${section('Zábery z webkamier', `<div class="columns">${resorts.map((r) => `<article class="embed-panel"><h3>${r.name}</h3><p class="feature">${r.cameraLabel}</p><iframe class="webcam-embed" title="Webkamera, ${r.name}, ${r.cameraLabel}" src="${escape(r.cameraEmbed)}" loading="lazy" allow="autoplay; fullscreen" allowfullscreen></iframe><div class="actions">${external(r.cameraPage, 'Otvoriť kameru')}${external(r.camera, 'Ďalšie zábery na Bergfexe')}${r.cameraArchive ? external(r.cameraArchive, 'Archívny záber feratel (2024)') : ''}</div></article>`).join('')}</div>${note(`Zábery poskytujú ${external('https://2665.panomax.com/', 'Panomax')} a ${external('https://couchtourist.com/cams/italy/friuli-venezia-giulia/monte-lussari-sanctuary/', 'CouchTourist')}. ${external('https://www.turismofvg.it/en/webcam', 'Webkamery PromoTurismoFVG')}.`)}`)}
  ${section('Aktuálne otvorené trate', `<div class="actions">${resorts.map((r) => external(r.map, r.name, 'button button-secondary')).join('')}</div>`)}`;

const mealHints = [
  'Príchod. Na ubytku môže byť zeleninová polievka.', 'Pečené kura po prvom dni na svahu.', 'Tortily s kuracinou a zeleninou.', 'Trhané bravčové mäso.',
  'Prvý možný večer na pizzu v Tarvisiu.', 'Zeleninová polievka alebo pečené kura.', 'Druhý možný večer na pizzu.', 'Odchod. Jedlo prispôsobíme času návratu.',
];
const mealLabels = { breakfast: 'Raňajky', dinner: 'Skorá večera' };
const mealForm = (day, key, options) => `<form data-meal-vote data-day="${day}" data-meal="${key}"><label>${mealLabels[key]}<select name="choice" disabled><option value="">Bez výberu</option>${options.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></label><p class="note" data-meal-result>Zatiaľ bez hlasov.</p></form>`;
const food = () => `${intro('Strava', 'Vyber raňajky a skorú večeru na každý deň pobytu.', foodPhoto)}
  ${section('Jedlo po dňoch', `<div data-meals>
    <p>Hlavné jedlo bude po lyžovaní na ubytovaní ako skorá večera. Na jeden alebo dva večery vyberieme pizzu v Tarvisiu.</p>
    <details class="menu-options"><summary>Možnosti raňajok a skorej večere</summary><div class="columns">${Object.entries(mealOptions).map(([key, options]) => `<div><h3>${mealLabels[key]}</h3><ul>${options.map(([, title]) => `<li>${title}</li>`).join('')}</ul></div>`).join('')}</div></details>
    <p class="note" data-meal-status role="status">Načítavam voľby skupiny…</p><p data-meal-login hidden>${local('../konto/', 'Prihlásiť sa a hlasovať', 'text-link')}</p>
    <p class="note" data-pizza-result>Predbežný výber na pizzu je 9. alebo 11. februára.</p>
    <div class="meal-days">${days.map(([day, label], index) => `<details class="meal-day"${index === 0 ? ' open' : ''}><summary><time datetime="${day}">${label}</time><span>${mealHints[index]}</span></summary><div class="columns">${Object.entries(mealOptions).map(([key, options]) => mealForm(day, key, options)).join('')}</div></details>`).join('')}</div>
  </div>`)}
  ${section('Na svah a na večer', `<div class="columns">
    ${panel('Do batoha na svah', '<p>Energetické tyčinky, sladkosti, energetické nápoje, voda a čaj do termosky.</p>')}
    ${panel('Na ubytovanie', '<p>Chipsy, chrumky, nealko, Jägermeister, gin s tonikom a pivo.</p>')}
  </div>`)}
  ${section('Spoločný nákup', `<div class="columns">
    ${panel('Nákup po ceste', '<p>Prvý väčší nákup môžeme spraviť v Tarvisiu. Otváracie hodiny si pozrieme podľa príchodu.</p>' + external(place('supermarket Tarvisio, Italy'), 'Potraviny v Tarvisiu'))}
    ${panel('Dohodnúť pred odchodom', '<p>Koľko toho kúpiť, kto nakúpi a čo vieme variť v ubytovaní. Alergie a diéty si dohodneme súkromne.</p><div class="actions">' + local('../rozpocet/', 'Pridať nákup do rozpočtu', 'text-link') + local('../balenie/#spolocne-veci', 'Zapísať sa k spoločným veciam', 'text-link') + '</div>')}
  </div>`)}`;

const packingPage = () => `${intro('Zoznam na balenie', 'Čo vybaviť a čo zbaliť. Každé konto má vlastný zoznam.', kitPhoto)}
  <div class="container packing-summary" data-packing-summary>
    <p data-packing-message role="status">Na odškrtávanie sa prihlás do konta.</p>${action('packing', 'account', 'Otvoriť konto')}
    <div class="progress-wrap" hidden><label for="packing-progress" data-progress-label>0 zbalených</label><progress id="packing-progress" value="0" max="${packing.flatMap(([, items]) => items).length}"></progress></div>
  </div>
  <div class="container columns packing-columns" data-packing>${packing.map(([title, items]) => `<section class="panel"><h2>${title}</h2><ul class="checklist">${items.map(([id, label, url]) => `<li><label><input type="checkbox" value="${id}" disabled><span>${label}</span></label>${url ? external(url, 'Odkaz', 'item-link') : ''}</li>`).join('')}</ul></section>`).join('')}</div>
  ${section('Spoločné veci', `<div data-gear><p>Pripíš sa k veci, ktorú prinesieš. Pri každej veci stačí jeden človek.</p><p class="note" data-gear-status role="status">Načítavam spoločný zoznam…</p><p data-gear-login hidden>${local('../konto/', 'Prihlásiť sa', 'text-link')}</p><ul class="gear-list">${sharedGear.map(([id, title]) => `<li data-gear-item="${id}"><strong>${title}</strong><span>Voľné</span><button class="button button-secondary" type="button" hidden>Prinesiem</button></li>`).join('')}</ul></div>`, 'spolocne-veci')}`;

const accountFields = (create) => `<label>Meno alebo prezývka<input name="name" minlength="2" maxlength="32" autocomplete="username" required></label><label>Heslo<input name="password" type="password" ${create ? 'minlength="8" ' : ''}maxlength="128" autocomplete="${create ? 'new-password' : 'current-password'}" required${create ? ' placeholder="Aspoň 8 znakov"' : ''}></label>`;
const account = () => `${intro('Tvoje konto', 'Meno a heslo ti stačia na balenie aj rozpočet.', kitPhoto)}
  <div class="container content-section" data-account>
    <p class="note" data-account-message role="status">Kontrolujem dostupnosť konta…</p>
    <div class="columns" data-account-start hidden>
      <section class="panel"><h2>Prihlásiť sa</h2><form data-sign-in>${accountFields(false)}<button class="button" type="submit">Prihlásiť sa</button></form></section>
      <section class="panel"><h2>Vytvoriť konto</h2><form data-create-account>${accountFields(true)}<button class="button button-secondary" type="submit">Vytvoriť konto</button></form></section>
    </div>
    <section class="panel account-panel" data-account-current hidden>
      <h2 data-account-name></h2>
      <form data-upgrade-account hidden><p>Nastav si meno a heslo. Tvoj zoznam zostane v konte.</p>${accountFields(true)}<button class="button" type="submit">Nastaviť heslo</button></form>
      <div class="actions">${action('account', 'packing', 'Otvoriť balenie')}${action('account', 'map', 'Mapa skupiny', true)}<button class="plain-button" data-sign-out type="button">Odhlásiť sa</button></div>
    </section>
    <noscript><p>Na používanie konta povoľ JavaScript.</p></noscript>
  </div>`;

const costInput = (name, label, value, max = 100000) => `<label>${label}<input type="number" name="${name}" min="${name === 'people' ? 1 : 0}" max="${max}" step="${name === 'people' ? 1 : 0.01}" value="${value}" required></label>`;
const budget = () => `${intro('Rozpočet lyžovačky', 'Odhadni náklady a rozdeľ spoločné výdavky.', sharedPhoto)}
  ${section('Odhad na osobu', `<div class="estimate-layout" data-estimate>
    <form class="form-grid" data-estimate-form>
      ${costInput('people', 'Počet ľudí', 8, 100)}${costInput('stay', 'Ubytovanie spolu (€)', 1400)}${costInput('transport', 'Doprava a poplatky spolu (€)', 440)}${costInput('food', 'Spoločné jedlo spolu (€)', 400)}${costInput('passes', 'Skipas na osobu (€)', 250)}${costInput('insurance', 'Poistenie na osobu (€)', 30)}
    </form>
    <div class="estimate-total panel"><span>Odhad na osobu</span><output data-per-person>560,00 €</output><p>Celá skupina <strong data-group-total>4 480,00 €</strong></p></div>
  </div>${note(`Predvyplnené sumy a počet osôb sú iba príklad. Prenájom výstroja, individuálne jedlá a výlety prirátaj podľa potreby. ${external(sources.skipass, 'Oficiálny cenník skipasov')}.`)}`)}
  ${section('Spoločné položky', `<div data-budget>
    <p class="note" data-budget-message role="status">Načítavam spoločný rozpočet…</p>
    <div class="budget-totals" hidden data-budget-totals><p>Spolu <strong data-budget-total></strong></p><div data-by-payer></div></div>
    <div class="table-wrap" data-budget-table hidden><table aria-label="Spoločné výdavky"><thead><tr><th scope="col">Položka</th><th scope="col">Suma</th><th scope="col">Platí</th><th scope="col">Rozdelenie</th><th scope="col">Stav</th><th scope="col"><span class="visually-hidden">Úprava</span></th></tr></thead><tbody data-expenses></tbody></table></div>
    <section class="panel settlement" data-settlement hidden><h3>Kto komu pošle</h3><p class="note">Vyrovnanie počítame zo zaplatených položiek s uvedenými účastníkmi. Každá položka sa medzi nich delí rovnakým dielom.</p><ul data-settlement-list></ul></section>
    <div class="actions"><button class="button button-secondary" data-budget-reload type="button" hidden>Obnoviť položky</button></div>
    <p data-budget-sign-in hidden>${local('../konto/', 'Vytvor si konto alebo sa prihlás', 'text-link')}, aby si mohol pridať položku.</p>
    <section class="panel budget-form" data-expense-editor hidden><h3 data-editor-title>Pridať položku</h3>
      <form class="form-grid" data-expense-form>
        <label>Názov položky<input name="label" maxlength="80" required></label>
        <label>Suma (€)<input name="amount" type="number" min="0.01" max="100000" step="0.01" required></label>
        <label>Kto zaplatí?<input name="payer" maxlength="40" placeholder="Prezývka platcu" required></label>
        <label>Stav<select name="state"><option value="planned">Plánované</option><option value="paid">Zaplatené</option></select></label>
        <label class="field-wide">Medzi koho rozdeliť?<textarea name="participants" maxlength="1250" rows="2" placeholder="Miro, Zuzka, Samo" aria-describedby="split-help"></textarea><small id="split-help">Mená oddeľ čiarkou. Ak má mať podiel aj platca, uveď ho medzi menami.</small></label>
        <div class="actions"><button type="submit" class="button" data-expense-submit>Pridať položku</button><button type="button" class="button button-secondary" data-expense-cancel hidden>Zrušiť úpravu</button></div>
      </form>
      <p class="note">Položky vidí každý návštevník. Pri platcovi stačí prezývka.</p>
    </section>
    <noscript><p>Na používanie spoločného rozpočtu povoľ JavaScript.</p></noscript>
  </div>`)} `;

const map = () => `${intro('Zimná mapa', 'Pozri si svahy a dobrovoľne zdieľaj polohu so skupinou.', snowPhoto)}
  ${section('Kde budeme', `<figure class="area-sketch"><div class="places-plot"><span class="plot-north">Sever</span><i class="plot-road road-north" aria-hidden="true"></i><i class="plot-road road-west" aria-hidden="true"></i>
    <a class="plot-place plot-tarvisio" href="../strediska/#tarvisio"><strong>Tarvisio</strong><small>Monte Lussari</small></a>
    <a class="plot-place plot-cave" href="../informacie/#ubytovanie"><strong>Cave del Predil</strong><small>Ubytovanie</small></a>
    <a class="plot-place plot-sella" href="../strediska/#sella-nevea"><strong>Sella Nevea</strong><small>Canin</small></a></div><figcaption>Schéma ukazuje vzájomnú polohu. Na navigáciu použi mapu nižšie.</figcaption></figure>`)}
  <div class="container map-layout" data-group-map data-resorts="${escape(JSON.stringify(resorts.map(({ name, id, coordinates }) => ({ name, id, coordinates }))))}">
    <section class="map-panel" aria-labelledby="map-title">
      <div class="section-heading"><h2 id="map-title">Sella Nevea a Tarvisio</h2><div class="actions map-controls"><button class="button button-secondary" data-view="all" type="button">Obe strediská</button>${resorts.map((r) => `<button class="button button-secondary" data-view="${r.id}" type="button">${r.name}</button>`).join('')}</div></div>
      <div class="map-canvas" data-map-canvas aria-label="Interaktívna mapa stredísk"></div>
      <ul class="map-legend" data-map-legend hidden><li class="legend-easy">Ľahká zjazdovka</li><li class="legend-mid">Stredná</li><li class="legend-hard">Ťažká</li><li class="legend-unknown">Bez klasifikácie</li><li class="legend-lift">Lanovka alebo vlek</li></ul>
      <p class="note" data-tile-status hidden>Mapový podklad sa nepodarilo načítať. Otvor zimnú mapu cez jeden z odkazov.</p>
      <div class="actions map-links">${resorts.map((r) => external(winterMap(r), `${r.name} na Mapy.com`)).join('')}</div>
      <noscript><p>Na interaktívnu mapu povoľ JavaScript. Odkazy na zimné mapy vyššie fungujú aj bez neho.</p></noscript>
    </section>
    <section class="panel group-panel"><h2>Mapa skupiny</h2><p>Polohu vidia iba prihlásení s kódom skupiny. Zdieľaš ju, kým máš túto stránku zobrazenú.</p>
      <p class="note" data-map-message role="status"></p>
      <p data-map-sign-in hidden>${local('../konto/', 'Prihlásiť sa', 'text-link')}</p>
      <form data-map-join hidden><label>Kód skupiny<input name="code" type="password" maxlength="128" required></label><button class="button" type="submit">Otvoriť mapu skupiny</button></form>
      <div class="group-controls" data-map-controls hidden><button class="button" data-location-toggle type="button">Zdieľať moju polohu</button><button class="plain-button" data-map-leave type="button">Zavrieť mapu skupiny</button><ul class="people-positions" data-positions></ul></div>
    </section>
  </div>`;

const content = { home, info, program, resorts: resortsPage, food, weather, budget, packing: packingPage, account, map };

function template(key) {
  const root = hrefFor(key, 'home');
  const nav = ['info', 'program', 'resorts', 'map', 'food', 'weather', 'budget'].map((name) =>
    `<a href="${hrefFor(key, name)}"${key === name ? ' aria-current="page"' : ''}>${pages[name][1]}</a>`).join('');
  const title = key === 'home' ? 'Taliansko 2027 · Lyžovačka v Julských Alpách' : `${pages[key][1]} · Taliansko 2027`;
  return `<!doctype html>
<html lang="sk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="Lyžovačka v Sella Nevea a Tarvisiu, 5. až 12. februára 2027. Program, cesta, počasie a spoločný rozpočet.">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="trip-api" content="${escape(apiBase)}">
  ${key === 'map' ? `<meta name="mapy-api-key" content="${escape(mapyKey)}"><link rel="stylesheet" href="${root}assets/leaflet/leaflet.css"><script defer src="${root}assets/leaflet/leaflet.js"></script>` : ''}
  <title>${title}</title>
  <link rel="stylesheet" href="${root}assets/site.css">
  <script type="module" src="${root}assets/site.mjs"></script>
</head>
<body data-page="${key}" data-account-url="${hrefFor(key, 'account')}">
  <a class="skip-link" href="#obsah">Preskočiť na obsah</a>
  <header class="site-header container"><div class="navigation">
    <a class="brand" href="${root}" aria-label="Taliansko 2027, úvod"${key === 'home' ? ' aria-current="page"' : ''}><span class="brand-mark" aria-hidden="true"></span><span>Taliansko 2027</span></a>
    <nav class="desktop-nav" aria-label="Hlavná navigácia">${nav}</nav>
    <a class="button button-secondary account-link" href="${hrefFor(key, 'account')}"${key === 'account' ? ' aria-current="page"' : ''}>Konto</a>
    <details class="mobile-nav"><summary>Menu</summary><nav aria-label="Hlavná navigácia">${nav}</nav></details>
  </div></header>
  <main id="obsah">${content[key]()}</main>
  <footer class="site-footer"><div class="container footer-inner"><div><a class="brand" href="${root}"><span class="brand-mark" aria-hidden="true"></span>Taliansko 2027</a><p>${trip.dates}, Cave del Predil</p></div>
    <div class="footer-links">${local(hrefFor(key, 'packing'), 'Balenie', 'text-link')}${local(hrefFor(key, 'info'), 'Cesta a ubytovanie', 'text-link')}</div>
  </div>${key === 'home' ? '<p class="container image-credit">Úvodná fotografia je ilustračná, vytvorená pomocou ImageGen.</p>' : ''}</footer>
</body>
</html>`;
}

for (const [key, [path]] of Object.entries(pages)) {
  const file = new URL(join(path, 'index.html').replaceAll('\\', '/'), out);
  await mkdir(new URL(`./${dirname(join(path, 'index.html')).replaceAll('\\', '/')}/`, out), { recursive: true });
  await writeFile(file, template(key), 'utf8');
}
await writeFile(new URL('.nojekyll', out), '');
