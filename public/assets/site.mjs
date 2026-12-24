import { initializeLanguage } from './language.mjs?v=20261220-mapy-worker';

initializeLanguage();
const assetVersion = '20261224-install';
const $ = (selector, root = document) => root.querySelector(selector);
const tokenKey = 'taliansko-2027-account';
const savedApi = $('meta[name="trip-api"]').content;
const isLocal = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const apiBase = isLocal && location.protocol === 'http:' ? location.origin : savedApi;
const offline = 'Spoločné ukladanie zatiaľ nie je pripojené.';
const euros = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' });
const digits = new Intl.NumberFormat('sk-SK', { useGrouping: false, minimumIntegerDigits: 2 });
let token = '';
try { token = localStorage.getItem(tokenKey) ?? ''; } catch { /* The personal link still works for this page. */ }

function saveToken(value) {
  token = value;
  try {
    if (value) localStorage.setItem(tokenKey, value);
    else localStorage.removeItem(tokenKey);
  } catch { /* Keep the token in memory when storage is blocked. */ }
}

function message(element, value, error = false) {
  element.textContent = value;
  element.toggleAttribute('data-error', error);
}

function confirmFormPassword(form) {
  const confirmation = form.elements.confirmation;
  if (!confirmation || confirmation.disabled) return true;
  const mismatch = { sk: 'Heslá sa nezhodujú.', cs: 'Hesla se neshodují.', en: 'Passwords do not match.' };
  const validate = () => confirmation.setCustomValidity(
    confirmation.value === form.elements.password.value ? '' : mismatch[document.documentElement.lang] || mismatch.sk,
  );
  validate();
  if (!confirmation.checkValidity()) { confirmation.reportValidity(); return false; }
  return true;
}

for (const form of document.querySelectorAll('form:has(input[name="confirmation"])')) {
  form.addEventListener('input', () => form.elements.confirmation.setCustomValidity(''));
}

function appearanceControls() {
  const root = document.documentElement;
  const themeButtons = [...document.querySelectorAll('[data-theme-toggle]')];
  const snowButtons = [...document.querySelectorAll('[data-snow-toggle]')];
  const preference = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* The current page still reflects the chosen setting. */ } };
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let theme = preference('taliansko-2027-theme') || (systemDark ? 'dark' : 'light');
  let snow = preference('taliansko-2027-snow') || (reducedMotion ? 'off' : 'on');

  const render = () => {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    themeButtons.forEach((button) => button.setAttribute('aria-pressed', String(theme === 'dark')));
    root.dataset.snow = snow;
    snowButtons.forEach((button) => button.setAttribute('aria-pressed', String(snow === 'on')));
  };
  render();
  themeButtons.forEach((themeButton) => themeButton.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    store('taliansko-2027-theme', theme);
    render();
  }));
  snowButtons.forEach((snowButton) => snowButton.addEventListener('click', () => {
    snow = snow === 'on' ? 'off' : 'on';
    store('taliansko-2027-snow', snow);
    render();
  }));
}

async function api(path, { method = 'GET', body, credential = token, headers = {}, keepalive = false } = {}) {
  if (!apiBase) throw new Error(offline);
  if (credential) headers.Authorization = `Bearer ${credential}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(`${apiBase}/api${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), keepalive,
      signal: AbortSignal.timeout(12000),
    });
  } catch { throw new Error('Spojenie s úložiskom sa nepodarilo. Skús to znova.'); }
  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error ?? 'Úložisko je dočasne nedostupné.');
    error.status = response.status;
    if (response.status === 401 && credential === token && /^\/(packing|expenses|gear|shopping)(?:\/|$)/.test(path)) {
      document.dispatchEvent(new Event('private-session-expired'));
    }
    throw error;
  }
  return data;
}

function countdown(root) {
  const numbers = [...root.querySelectorAll('[data-clock]')];
  const title = $('[data-countdown-title]', root);
  const summary = $('[data-countdown-summary]', root);
  const departure = new Date(root.dataset.departure).getTime();
  const daysOnly = root.hasAttribute('data-days-only');
  const slovakDate = new Intl.DateTimeFormat('sk-SK', { timeZone: 'Europe/Bratislava', year: 'numeric', month: 'numeric', day: 'numeric' });
  function calendarDay(timestamp) {
    const parts = Object.fromEntries(slovakDate.formatToParts(timestamp).map(({ type, value }) => [type, value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  }
  const departureDay = calendarDay(departure);
  function tick() {
    const now = Date.now();
    const remaining = Math.max(0, Math.ceil((departure - now) / 1000));
    if (daysOnly) {
      const days = Math.max(0, (departureDay - calendarDay(now)) / 86400000);
      numbers[0].textContent = String(days);
      const unit = days === 1 ? 'deň' : days >= 2 && days <= 4 ? 'dni' : 'dní';
      $('[data-clock-unit]', root).textContent = unit;
      summary.textContent = days > 0 ? `Do odchodu ${days} ${unit}.` : 'Termín odchodu nastal.';
    } else {
      const values = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];
      numbers.forEach((element, index) => { element.textContent = digits.format(values[index]); });
      summary.textContent = `Dni: ${values[0]}, hodiny: ${values[1]}, minúty: ${values[2]}, sekundy: ${values[3]}.`;
    }
    if (remaining > 0) setTimeout(tick, daysOnly ? Math.min(60000, remaining * 1000) : 1000);
    else title.textContent = 'Termín odchodu nastal';
  }
  tick();
}

const menus = [...document.querySelectorAll('[data-nav-menu]')];
document.addEventListener('click', (event) => {
  for (const menu of menus) {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  for (const menu of menus) {
    if (!menu.open) continue;
    menu.open = false;
    $('summary', menu).focus();
  }
});

async function accountScreen(root) {
  const status = $('[data-account-message]', root);
  const start = $('[data-account-start]', root);
  const current = $('[data-account-current]', root);
  const create = $('[data-create-account]', root);
  const switchModes = [...root.querySelectorAll('[data-account-mode]')];
  const upgrade = $('[data-upgrade-account]', root);

  function show(account) {
    start.hidden = Boolean(account);
    current.hidden = !account;
    if (!account) return;
    $('[data-account-name]', root).textContent = account.name;
    upgrade.hidden = !account.legacy;
    if (account.legacy) upgrade.elements.name.value = account.name;
  }

  function setAccountMode(mode) {
    const registering = mode === 'register';
    const password = create.elements.password;
    create.dataset.mode = mode;
    password.minLength = registering ? 8 : 1;
    password.autocomplete = registering ? 'new-password' : 'current-password';
    password.placeholder = registering ? 'Aspoň 8 znakov' : '';
    const confirmation = create.elements.confirmation;
    $('[data-account-confirm]', root).hidden = !registering;
    confirmation.disabled = !registering;
    confirmation.required = registering;
    $('[data-account-form-title]', start).textContent = registering
      ? 'Registrácia'
      : 'Prihlásenie';
    $('[data-account-submit]', create).textContent = registering ? 'Vytvoriť konto' : 'Prihlásiť sa';
    switchModes.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.accountMode === mode)));
  }

  async function submit(event, path, method, success) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!confirmFormPassword(form)) return;
    const buttons = [...root.querySelectorAll('form button')];
    buttons.forEach((button) => { button.disabled = true; });
    message(status, 'Otváram konto…');
    try {
      const request = { name: form.elements.name.value, password: form.elements.password.value,
        confirmation: form.elements.confirmation?.value };
      const endpoint = path === '/me/password' ? path : form.dataset.mode === 'register' ? '/accounts' : '/sessions';
      const account = await api(endpoint, { method, body: request, credential: method === 'PUT' ? token : '' });
      saveToken(account.token);
      form.reset();
      show(account);
      message(status, success);
      if (path === '/accounts') {
        const destination = new URLSearchParams(location.search).get('return');
        if (destination) {
          try {
            const target = new URL(destination, location.origin);
            const base = new URL('../', new URL(document.body.dataset.accountUrl, location.href));
            if (target.origin === location.origin && target.pathname.startsWith(base.pathname)) location.assign(target.href);
          } catch { /* Ignore an invalid return address. */ }
        }
      }
    }
    catch (error) { message(status, error.message, true); }
    finally { buttons.forEach((button) => { button.disabled = false; }); }
  }

  setAccountMode('login');
  if (!apiBase) {
    start.hidden = false;
    start.querySelectorAll('input, button').forEach((control) => { control.disabled = true; });
    message(status, offline, true);
    return;
  }
  create.addEventListener('submit', (event) => submit(event, '/accounts', 'POST', 'Konto je pripravené.'));
  switchModes.forEach((button) => button.addEventListener('click', () => setAccountMode(button.dataset.accountMode)));
  upgrade.addEventListener('submit', (event) => submit(event, '/me/password', 'PUT', 'Meno a heslo sú nastavené.'));
  $('[data-sign-out]', root).addEventListener('click', async () => {
    const credential = token;
    saveToken('');
    show(null);
    message(status, 'Odhlásené.');
    setAccountMode('login');
    create.elements.name.focus();
    try { await api('/sessions', { method: 'DELETE', credential }); } catch { /* The browser no longer holds the session. */ }
  });

  const oldLink = new URLSearchParams(location.hash.slice(1)).get('kluc');
  if (oldLink !== null) history.replaceState(null, '', location.pathname + location.search);
  try {
    const credential = token || oldLink;
    if (credential) {
      const account = await api('/me', { credential });
      saveToken(credential);
      show(account);
      message(status, '');
    } else {
      await api('/health');
      setAccountMode('login');
      show(null);
      message(status, '');
    }
  } catch (error) {
    if (error.status === 401) saveToken('');
    setAccountMode('login');
    show(null);
    message(status, error.message, true);
  }
}

async function settingsScreen(root) {
  const status = $('[data-settings-status]', root);
  const login = $('[data-settings-login]', root);
  const actions = $('[data-profile-actions]', root);
  const signOut = $('[data-profile-sign-out]', root);
  if (!token) { login.hidden = false; return; }
  try {
    const account = await api('/me');
    if (account.legacy) {
      message(status, 'Najprv nastav meno a heslo v konte.');
      login.textContent = 'Otvoriť konto';
      login.hidden = false;
      $('[data-profile-password]', root).hidden = true;
    }
    actions.hidden = false;
  } catch (error) {
    if (error.status === 401) saveToken('');
    message(status, error.message, true);
    login.hidden = false;
  }
  signOut.addEventListener('click', async () => {
    const credential = token;
    signOut.disabled = true;
    saveToken('');
    actions.hidden = true;
    login.hidden = false;
    message(status, 'Odhlásené.');
    try { await api('/sessions', { method: 'DELETE', credential, keepalive: true }); }
    catch { /* The browser no longer holds the session. */ }
    finally { signOut.disabled = false; }
  });
}

async function passwordScreen(root) {
  const status = $('[data-settings-status]', root);
  const login = $('[data-settings-login]', root);
  const form = $('[data-change-password]', root);
  const loginUrl = new URL(login.href);
  loginUrl.searchParams.set('return', location.pathname + location.search);
  login.href = loginUrl.href;
  if (!token) { login.hidden = false; return; }
  try {
    const account = await api('/me');
    if (account.legacy) {
      message(status, 'Najprv nastav meno a heslo v konte.');
      login.textContent = 'Otvoriť konto';
      login.href = '../../konto/';
      login.hidden = false;
    } else form.hidden = false;
  } catch (error) {
    if (error.status === 401) saveToken('');
    message(status, error.message, true);
    login.hidden = false;
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!confirmFormPassword(form)) return;
    const submit = $('button[type="submit"]', form);
    submit.disabled = true;
    message(status, 'Mením heslo…');
    try {
      const { currentPassword, password, confirmation } = form.elements;
      const account = await api('/me/change-password', { method: 'PUT', body: {
        currentPassword: currentPassword.value, password: password.value, confirmation: confirmation.value,
      } });
      saveToken(account.token);
      form.reset();
      message(status, 'Heslo bolo zmenené. Ostatné prihlásenia boli ukončené.');
    } catch (error) { message(status, error.message, true); }
    finally { submit.disabled = false; }
  });
}


function estimate(root) {
  const form = $('[data-estimate-form]', root);
  const rates = JSON.parse(root.dataset.rates);
  const read = (field) => form.elements[field].valueAsNumber;
  function calculate() {
    const valid = [...form.elements].every((field) => field.validity.valid);
    const people = read('people');
    const days = Number(form.elements.days.value);
    const pass = rates.fourHourAdult * days;
    const shared = read('stay') + read('transport') + read('food');
    const mealCount = Number(root.dataset.mealCount || 0);
    const mealTotal = mealCount * read('meal-price');
    const other = shared / people + mealTotal / people;
    const total = shared + mealTotal + pass * people;
    $('[data-pass-cost]', root).textContent = euros.format(pass);
    $('[data-other-cost]', root).textContent = valid ? euros.format(other) : '–';
    $('[data-meal-cost]', root).textContent = valid ? euros.format(mealTotal / people) : '–';
    $('[data-per-person]', root).textContent = valid ? euros.format(total / people) : '–';
    $('[data-group-total]', root).textContent = valid ? euros.format(total) : '–';
  }
  form.addEventListener('input', calculate);
  form.addEventListener('submit', (event) => event.preventDefault());
  calculate();
  api('/meals').then(({ totals }) => {
    root.dataset.mealCount = totals.reduce((sum, meal) => sum + meal.votes, 0);
    calculate();
    $('[data-meal-budget-note]', root).textContent = `Započítané hlasy za jedlo: ${root.dataset.mealCount}. Cena jedla je orientačný priemer, ktorý môžeš upraviť.`;
  }).catch(() => { $('[data-meal-budget-note]', root).textContent = 'Hlasovanie za jedlo sa načíta po pripojení spoločného úložiska.'; });
}

function installApp() {
  const section = $('[data-install-section]');
  const button = $('[data-install-app]');
  const displayMode = window.matchMedia('(display-mode: standalone)');
  const update = () => {
    if (section) section.hidden = displayMode.matches || navigator.standalone === true;
  };
  update();
  displayMode.addEventListener('change', update);
  let prompt;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    prompt = event;
    if (button) button.hidden = false;
  });
  button?.addEventListener('click', async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    prompt = null;
    button.hidden = true;
  });
  window.addEventListener('appinstalled', () => {
    prompt = null;
    if (section) section.hidden = true;
  });
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register(new URL('../sw.js', import.meta.url)).catch(() => {});
  }
}

appearanceControls();
installApp();
if ($('[data-skipass-picker]')) {
  const picker = $('[data-skipass-picker]');
  const panels = [...picker.querySelectorAll('[data-skipass-type-panel]')];
  const selection = { type: 'daily', view: 'table', hours: {}, kind: 'individual', period: 'hours', days: '2', category: 'adult' };
  for (const panel of panels) {
    selection.hours[panel.dataset.skipassTypePanel] = $('[data-skipass-hours]', panel).dataset.skipassHours;
  }
  function renderSkipasses() {
    for (const panel of panels) {
      const type = panel.dataset.skipassTypePanel;
      panel.hidden = type !== selection.type;
      for (const option of panel.querySelectorAll('[data-skipass-option]')) {
        option.hidden = option.dataset.hours !== selection.hours[type] || Boolean(option.dataset.kind && option.dataset.kind !== selection.kind);
      }
      for (const button of panel.querySelectorAll('[data-skipass-hours]')) {
        button.setAttribute('aria-pressed', String(button.dataset.skipassHours === selection.hours[type]));
      }
      for (const button of panel.querySelectorAll('[data-skipass-kind]')) {
        button.setAttribute('aria-pressed', String(button.dataset.skipassKind === selection.kind));
      }
    }
    const standard = picker.querySelector('[data-skipass-type-panel="daily"]');
    standard.querySelector('[data-skipass-days-select]').value = selection.days;
    for (const group of standard.querySelectorAll('[data-standard-duration]')) {
      group.hidden = group.dataset.standardDuration !== selection.period;
    }
    for (const option of standard.querySelectorAll('[data-standard-option]')) {
      const period = option.dataset.standardOption;
      const duration = period === 'hours' ? selection.hours.daily : period === 'multi' ? selection.days : '1';
      option.hidden = period !== selection.period || option.dataset.duration !== duration;
      for (const price of option.querySelectorAll('[data-standard-category-panel]')) {
        price.hidden = price.dataset.standardCategoryPanel !== selection.category;
      }
    }
    for (const [attribute, value] of [['period', selection.period], ['days', selection.days], ['category', selection.category]]) {
      for (const button of standard.querySelectorAll(`[data-skipass-${attribute}]`)) {
        const key = 'skipass' + attribute[0].toUpperCase() + attribute.slice(1);
        button.setAttribute('aria-pressed', String(button.dataset[key] === value));
      }
    }
    for (const button of picker.querySelectorAll('[data-skipass-type]')) {
      button.setAttribute('aria-pressed', String(button.dataset.skipassType === selection.type));
    }
    for (const view of picker.querySelectorAll('[data-skipass-view]')) {
      view.hidden = view.dataset.skipassView !== selection.view;
    }
    for (const button of picker.querySelectorAll('[data-skipass-view-button]')) {
      button.setAttribute('aria-pressed', String(button.dataset.skipassViewButton === selection.view));
    }
  }
  picker.addEventListener('change', (event) => {
    if (event.target.matches('[data-skipass-days-select]')) selection.days = event.target.value;
    else return;
    renderSkipasses();
  });
  picker.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-skipass-view-button')) selection.view = button.dataset.skipassViewButton;
    else if (button.hasAttribute('data-skipass-type')) selection.type = button.dataset.skipassType;
    else if (button.hasAttribute('data-skipass-hours')) {
      const type = button.closest('[data-skipass-type-panel]').dataset.skipassTypePanel;
      selection.hours[type] = button.dataset.skipassHours;
    }
    else if (button.hasAttribute('data-skipass-period')) selection.period = button.dataset.skipassPeriod;
    else if (button.hasAttribute('data-skipass-days')) selection.days = button.dataset.skipassDays;
    else if (button.hasAttribute('data-skipass-category')) selection.category = button.dataset.skipassCategory;
    else if (button.hasAttribute('data-skipass-kind')) selection.kind = button.dataset.skipassKind;
    else return;
    renderSkipasses();
  });
  renderSkipasses();
  for (const controls of picker.querySelectorAll('[data-skipass-controls]')) controls.hidden = false;
  picker.querySelector('[data-skipass-view-controls]').hidden = false;
}
for (const preview of document.querySelectorAll('[data-video-play]')) {
  preview.addEventListener('click', () => {
    const card = preview.closest('[data-video]');
    const id = card.dataset.video;
    if (!/^[\w-]{11}$/.test(id)) return;
    const player = document.createElement('iframe');
    player.className = 'video-player';
    player.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`;
    player.title = card.querySelector('.video-title').textContent;
    player.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    player.allowFullscreen = true;
    preview.replaceWith(player);
    player.focus();
  });
}
if ($('[data-departure]')) countdown($('[data-departure]'));
if ($('[data-account]')) accountScreen($('[data-account]'));
if ($('[data-settings]')) settingsScreen($('[data-settings]'));
if ($('[data-password-page]')) passwordScreen($('[data-password-page]'));
if ($('[data-estimate]')) estimate($('[data-estimate]'));
if ($('body:is([data-page="stay"], [data-page="program"]) [data-destination]')) {
  import(`./map.mjs${new URL(import.meta.url).search}`).then(({ destinationLinks }) => destinationLinks());
}
if ($('[data-forecast]')) import(`./weather.mjs?v=${assetVersion}`).then(({ weatherForecast }) => weatherForecast($('[data-forecast]')));
function startPrivatePage() {
  if ($('[data-expense-page]')) import(`./expenses.mjs?v=${assetVersion}`).then(({ expensePage }) => {
    expensePage($('[data-expense-page]'), { api, token, message });
  });
  if ($('[data-packing]')) import(`./group-plan.mjs?v=${assetVersion}`).then(({ packing, gear }) => {
    const options = { api, token, hasBackend: Boolean(apiBase), message, onSessionExpired: () => saveToken('') };
    packing($('[data-packing]'), options);
    gear($('[data-gear]'), options);
  });
  if ($('[data-shopping]')) import(`./shopping.mjs?v=${assetVersion}`).then(({ shopping }) => {
    shopping($('[data-shopping]'), { api, token, message });
  });
  if (['expenses', 'expenseNew'].includes(document.body.dataset.page)) {
    import(`./mobile-dock.mjs?v=${assetVersion}`).then(({ mobileDock }) => mobileDock());
  }
}

async function privatePage(gate) {
  const content = $('[data-private-content]');
  const status = $('[data-private-status]', gate);
  const login = $('[data-private-login]', gate);
  const retry = $('[data-private-retry]', gate);
  const url = new URL(login.href);
  url.searchParams.set('return', location.pathname + location.search + location.hash);
  login.href = url.href;
  let started = false;
  function lock() {
    content.hidden = true;
    gate.hidden = false;
    status.textContent = 'Na zobrazenie tejto stránky sa prihlás.';
    login.hidden = false;
    retry.hidden = true;
  }
  document.addEventListener('private-session-expired', () => { saveToken(''); lock(); });
  window.addEventListener('storage', (event) => {
    if (event.key === tokenKey && !event.newValue) { token = ''; lock(); }
  });
  async function verify() {
    login.hidden = retry.hidden = true;
    status.textContent = 'Overujem prihlásenie…';
    if (!token) { lock(); return; }
    try {
      await api('/me');
      gate.hidden = true;
      content.hidden = false;
      if (!started) { started = true; startPrivatePage(); }
    } catch (error) {
      if (error.status === 401) { saveToken(''); lock(); }
      else { status.textContent = error.message; retry.hidden = false; login.hidden = false; }
    }
  }
  retry.addEventListener('click', verify);
  await verify();
}
if ($('[data-private-gate]')) privatePage($('[data-private-gate]'));
if ($('[data-group-map]')) {
  const root = $('[data-group-map]');
  import(`./map.mjs?v=${assetVersion}`).then(({ mapPage, groupMap }) => {
    mapPage();
    const initMap = () => groupMap(root, { api, token, hasBackend: Boolean(apiBase), message });
    if (window.L || document.readyState === 'complete') initMap();
    else window.addEventListener('load', initMap, { once: true });
  });
}
if (['weather', 'map', 'skipasses'].includes(document.body.dataset.page)) {
  import('./mobile-dock.mjs?v=' + assetVersion).then(({ mobileDock }) => mobileDock());
}
