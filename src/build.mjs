import { cp, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { days, packing, resorts, sources, trip } from './trip.mjs';

const out = new URL('../dist/', import.meta.url);
await mkdir(out, { recursive: true });
await cp(new URL('../public/', import.meta.url), out, { recursive: true });
const apiBase = process.env.TRIP_API_URL?.trim().replace(/\/+$/, '') ?? '';
if (apiBase && new URL(apiBase).protocol !== 'https:') throw new Error('TRIP_API_URL musí používať HTTPS.');

const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const local = (url, label, style = '') => `<a${style ? ` class="${style}"` : ''} href="${url}">${label}</a>`;
const external = (url, label, style = 'text-link') => local(escape(url), label, style);
const maps = (path, values) => `https://www.google.com/maps/${path}/?${new URLSearchParams({ api: '1', ...values })}`;
const place = (query) => maps('search', { query });
const toVillage = (origin, waypoints) => maps('dir', {
  origin, destination: trip.address || 'Cave del Predil, Tarvisio, Italy', travelmode: 'driving', waypoints,
});

const pages = {
  home: ['', 'Úvod'], info: ['informacie', 'Informácie'], program: ['program', 'Program'],
  resorts: ['strediska', 'Strediská'], food: ['strava', 'Strava'], weather: ['pocasie', 'Počasie'],
  budget: ['rozpocet', 'Rozpočet'], packing: ['balenie', 'Balenie'], account: ['konto', 'Konto'],
};
const hrefFor = (from, to) => `${from === 'home' ? './' : '../'}${pages[to][0] ? `${pages[to][0]}/` : ''}`;
const action = (from, to, label, secondary = false) => local(hrefFor(from, to), label, `button${secondary ? ' button-secondary' : ''}`);
const intro = (title, body, actions = '') => `<header class="page-intro container"><h1>${title}</h1><p class="lead">${body}</p>${actions ? `<div class="actions">${actions}</div>` : ''}</header>`;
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
  <div class="home-band">${section('Prvé dni v Alpách', `${rowDays(days.slice(0, 3))}<div class="actions">${action('home', 'program', 'Celý program', true)}</div>`)}</div>
  <section class="container home-resorts" aria-labelledby="home-resorts-title"><h2 id="home-resorts-title">Na svah</h2><div class="columns">${resorts.map((r) => panel(r.name, `<p>${r.feature}</p>${local(`./strediska/#${r.id}`, 'O stredisku', 'text-link')}`)).join('')}</div></section>`;

const info = () => `${intro('Základné informácie', 'Trasa na sedem nocí v Cave del Predil.', action('info', 'packing', 'Otvoriť zoznam na balenie'))}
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

const program = () => `${intro('Program lyžovačky', 'Päť plánovaných dní na svahu a jeden rezervný deň.')}
  ${section('Plán po dňoch', rowDays(days) + note('Poradie lyžiarskych dní je orientačné. Ráno ho upravíme podľa vetra, snehu a otvorených lanoviek.'))}
  ${section('Keď sa program zmení', `<div class="actions">${action('program', 'weather', 'Predpoveď pre strediská')}${local('../strediska/#vylety', 'Tipy na výlety', 'button button-secondary')}</div>`)}`;

const resortsPage = () => `${intro('Strediská a výlety', 'Dve strediská v Julských Alpách a pár nápadov na deň bez lyží.')}
  ${section('Kam na lyže', `<div class="columns">${resorts.map((r) => `<article class="panel" id="${r.id}"><h3>${r.name}</h3><p class="feature">${r.feature}</p><p>${r.description}</p><div class="actions">${external(r.map, 'Zjazdovky a lanovky', 'button button-secondary')}${external(place(r.place), 'Nástup v Mapách')}</div></article>`).join('')}</div>${note(`Viacdňový skipas platí v oboch areáloch na po sebe idúce dni. ${external(sources.skipass, 'Cenník 2026/27')} a ${external(sources.calendar, 'zimný kalendár PromoTurismoFVG')}.`)}`)}
  ${section('Výlety bez lyží', `<div class="columns">
    ${panel('Lago del Predil', '<p>Krátka prechádzka pri jazere pri Cave del Predil podľa stavu chodníkov.</p>' + external(sources.lake, 'Informácie o jazere'))}
    ${panel('Baňa Raibl', '<p>Bývalá baňa priamo v Cave del Predil. Vhodná alternatíva pri horšom počasí, ak sú dostupné prehliadky.</p>' + external(sources.mine, 'Múzeum a otváracie hodiny'))}
    ${panel('Jazerá Fusine', '<p>Dve ľadovcové jazerá pri Tarvisiu. Pred výletom over zimný prístup a parkovanie.</p>' + external(sources.fusine, 'Informácie o jazerách'))}
    ${panel('Monte Lussari', '<p>Horská osada s výhľadom na Alpy. Z Camporossa sa dá vyviezť kabínkovou lanovkou aj bez lyží, ak je v prevádzke.</p>' + external(sources.lussari, 'Informácie o Monte Lussari'))}
  </div>`, 'vylety')}`;

const weather = () => `${intro('Počasie na svahu', 'Predpoveď, vietor na vrchole, sneh a webkamery pre obe strediská.')}
  ${section('Predpoveď na Bergfexe', `<div class="columns">${resorts.map((r) => panel(r.name, `<div class="actions">${external(r.weather, 'Otvoriť predpoveď', 'button')}${external(r.camera, 'Webkamery')}</div>`)).join('')}</div>${note('Bergfex zobrazuje krátkodobú predpoveď. Podmienky na termín pobytu si pozri tesne pred odchodom.')}`)}
  ${section('Aktuálne otvorené trate', `<div class="actions">${resorts.map((r) => external(r.map, r.name, 'button button-secondary')).join('')}</div>`)}`;

const food = () => `${intro('Strava', 'Spoločné raňajky a večere, obedy podľa chuti na svahu.')}
  ${section('Čo môžeme jesť', `<dl class="facts">
    <div><dt>Raňajky</dt><dd>Pečivo, vajcia, syr, jogurt alebo ovsená kaša. Káva a čaj.</dd></div>
    <div><dt>Obed na svah</dt><dd>Sendvič alebo wrap, ovocie, tyčinka a termoska. Alternatívou je obed na chate.</dd></div>
    <div><dt>Večere</dt><dd>Na prvý večer niečo jednoduché. Ďalšie dni napríklad cestoviny, rizoto, polievka a jeden večer pizza v Tarvisiu.</dd></div>
  </dl>`)}
  ${section('Spoločný nákup', `<div class="columns">
    ${panel('Nákup po ceste', '<p>Prvý väčší nákup môžeme spraviť v Tarvisiu. Otváracie hodiny si pozrieme podľa príchodu.</p>' + external(place('supermarket Tarvisio, Italy'), 'Potraviny v Tarvisiu'))}
    ${panel('Dohodnúť pred odchodom', '<p>Kto nakúpi, čo vieme variť v ubytovaní a aké jedlá prispôsobiť alergiám alebo diéte. Zloženie skupiny si dohodneme súkromne.</p>' + local('../rozpocet/', 'Pridať nákup do rozpočtu', 'text-link'))}
  </div>`)}`;

const packingPage = () => `${intro('Zoznam na balenie', 'Odškrtni si, čo máš vybavené a zbalené. Každé konto má vlastný zoznam.')}
  <div class="container packing-summary" data-packing-summary>
    <p data-packing-message role="status">Na odškrtávanie sa prihlás do konta.</p>${action('packing', 'account', 'Otvoriť konto')}
    <div class="progress-wrap" hidden><label for="packing-progress" data-progress-label>0 zbalených</label><progress id="packing-progress" value="0" max="${packing.flatMap(([, items]) => items).length}"></progress></div>
  </div>
  <div class="container columns packing-columns" data-packing>${packing.map(([title, items]) => `<section class="panel"><h2>${title}</h2><ul class="checklist">${items.map(([id, label, url]) => `<li><label><input type="checkbox" value="${id}" disabled><span>${label}</span></label>${url ? external(url, 'Odkaz', 'item-link') : ''}</li>`).join('')}</ul></section>`).join('')}</div>`;

const account = () => `${intro('Tvoje konto', 'Prihlás sa osobným odkazom a otvor svoj zoznam na balenie.')}
  <div class="container content-section" data-account>
    <p class="note" data-account-message role="status">Kontrolujem dostupnosť konta…</p>
    <div class="columns" data-account-start hidden>
      <section class="panel"><h2>Vytvor si konto</h2><form data-create-account><label>Prezývka<input name="name" minlength="2" maxlength="32" autocomplete="nickname" required></label><button class="button" type="submit">Vytvoriť konto</button></form></section>
      <section class="panel"><h2>Už máš konto?</h2><form data-sign-in><label>Osobný odkaz alebo kód<input name="code" maxlength="600" autocomplete="off" required></label><button class="button button-secondary" type="submit">Otvoriť konto</button></form></section>
    </div>
    <section class="panel account-panel" data-account-current hidden>
      <h2 data-account-name></h2><p>Osobný odkaz si odlož. Každý, kto ho má, môže otvoriť tvoje konto.</p>
      <label>Osobný odkaz<input data-personal-link readonly></label>
      <div class="actions"><button class="button button-secondary" data-copy-link type="button">Kopírovať odkaz</button>${action('account', 'packing', 'Otvoriť balenie')}<button class="plain-button" data-sign-out type="button">Odhlásiť sa</button></div>
    </section>
    <noscript><p>Na používanie konta povoľ JavaScript.</p></noscript>
  </div>`;

const costInput = (name, label, value, max = 100000) => `<label>${label}<input type="number" name="${name}" min="${name === 'people' ? 1 : 0}" max="${max}" step="${name === 'people' ? 1 : 0.01}" value="${value}" required></label>`;
const budget = () => `${intro('Rozpočet lyžovačky', 'Vypočítaj odhad na osobu a priraď platcu k spoločným výdavkom.')}
  ${section('Odhad na osobu', `<div class="estimate-layout" data-estimate>
    <form class="form-grid" data-estimate-form>
      ${costInput('people', 'Počet ľudí', 8, 100)}${costInput('stay', 'Ubytovanie spolu (€)', 1400)}${costInput('transport', 'Doprava a poplatky spolu (€)', 440)}${costInput('food', 'Spoločné jedlo spolu (€)', 400)}${costInput('passes', 'Skipas na osobu (€)', 250)}${costInput('insurance', 'Poistenie na osobu (€)', 30)}
    </form>
    <div class="estimate-total panel"><span>Odhad na osobu</span><output data-per-person>560,00 €</output><p>Celá skupina <strong data-group-total>4 480,00 €</strong></p></div>
  </div>${note(`Predvyplnené sumy a počet osôb sú iba príklad. Prenájom výstroja, individuálne jedlá a výlety prirátaj podľa potreby. ${external(sources.skipass, 'Oficiálny cenník skipasov')}.`)}`)}
  ${section('Spoločné položky', `<div data-budget>
    <p class="note" data-budget-message role="status">Načítavam spoločný rozpočet…</p>
    <div class="budget-totals" hidden data-budget-totals><p>Spolu <strong data-budget-total></strong></p><div data-by-payer></div></div>
    <div class="table-wrap" data-budget-table hidden><table><thead><tr><th scope="col">Položka</th><th scope="col">Suma</th><th scope="col">Platí</th><th scope="col">Stav</th><th scope="col"><span class="visually-hidden">Úprava</span></th></tr></thead><tbody data-expenses></tbody></table></div>
    <div class="actions"><button class="button button-secondary" data-budget-reload type="button" hidden>Obnoviť položky</button></div>
    <p data-budget-sign-in hidden>${local('../konto/', 'Vytvor si konto alebo sa prihlás', 'text-link')}, aby si mohol pridať položku.</p>
    <section class="panel budget-form" data-expense-editor hidden><h3 data-editor-title>Pridať položku</h3>
      <form class="form-grid" data-expense-form>
        <label>Názov položky<input name="label" maxlength="80" required></label>
        <label>Suma (€)<input name="amount" type="number" min="0.01" max="100000" step="0.01" required></label>
        <label>Kto zaplatí?<input name="payer" maxlength="40" placeholder="Prezývka alebo Spoločne" required></label>
        <label>Stav<select name="state"><option value="planned">Plánované</option><option value="paid">Zaplatené</option></select></label>
        <div class="actions"><button type="submit" class="button" data-expense-submit>Pridať položku</button><button type="button" class="button button-secondary" data-expense-cancel hidden>Zrušiť úpravu</button></div>
      </form>
      <p class="note">Položky vidí každý návštevník. Pri platcovi stačí prezývka.</p>
    </section>
    <noscript><p>Na používanie spoločného rozpočtu povoľ JavaScript.</p></noscript>
  </div>`)} `;

const content = { home, info, program, resorts: resortsPage, food, weather, budget, packing: packingPage, account };

function template(key) {
  const root = hrefFor(key, 'home');
  const nav = ['info', 'program', 'resorts', 'food', 'weather', 'budget'].map((name) =>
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
  <title>${title}</title>
  <link rel="stylesheet" href="${root}assets/site.css">
  <script type="module" src="${root}assets/site.mjs"></script>
</head>
<body data-page="${key}" data-account-url="${hrefFor(key, 'account')}">
  <a class="skip-link" href="#obsah">Preskočiť na obsah</a>
  <header class="site-header container"><div class="navigation">
    <a class="brand" href="${root}" aria-label="Taliansko 2027, úvod"${key === 'home' ? ' aria-current="page"' : ''}><span class="brand-mark" aria-hidden="true"></span><span>Taliansko 2027</span></a>
    <nav aria-label="Hlavná navigácia">${nav}</nav>
    <a class="button button-secondary account-link" href="${hrefFor(key, 'account')}"${key === 'account' ? ' aria-current="page"' : ''}>Konto</a>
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
