import { calculateSettlement } from './split.mjs';

const $ = (selector, root = document) => root.querySelector(selector);
const tokenKey = 'taliansko-2027-account';
const savedApi = $('meta[name="trip-api"]').content;
const isLocal = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
const apiBase = savedApi || (isLocal && location.protocol === 'http:' ? location.origin : '');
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
    throw error;
  }
  return data;
}

function countdown(root) {
  const numbers = [...root.querySelectorAll('[data-clock]')];
  const title = $('[data-countdown-title]', root);
  const summary = $('[data-countdown-summary]', root);
  const departure = new Date(root.dataset.departure).getTime();
  function tick() {
    const remaining = Math.max(0, Math.ceil((departure - Date.now()) / 1000));
    const values = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];
    numbers.forEach((element, index) => { element.textContent = digits.format(values[index]); });
    summary.textContent = `Dni: ${values[0]}, hodiny: ${values[1]}, minúty: ${values[2]}, sekundy: ${values[3]}.`;
    if (remaining > 0) setTimeout(tick, 1000);
    else title.textContent = 'Termín odchodu nastal';
  }
  tick();
}

async function dashboardScreen(root) {
  const list = $('[data-discussions]', root);
  const status = $('[data-discussion-status]', root);
  const form = $('[data-thread-form]', root);
  const login = $('[data-discussion-login]', root);
  if (!apiBase) { message(status, offline, true); return; }
  login.hidden = Boolean(token);
  form.hidden = !token;
  const render = async () => {
    const data = await api('/discussions');
    list.replaceChildren();
    for (const thread of data.threads) {
      const card = document.createElement('article'); card.className = 'panel discussion-thread';
      const heading = document.createElement('h3'); heading.textContent = thread.subject;
      const meta = document.createElement('small'); meta.textContent = `${thread.author} · ${thread.replies} komentárov`;
      const replies = document.createElement('div'); replies.className = 'discussion-replies';
      for (const post of data.posts.filter((item) => item.thread_id === thread.id)) {
        const reply = document.createElement('p'); reply.textContent = `${post.author}: ${post.message}`; replies.append(reply);
      }
      card.append(heading, meta, replies);
      if (token) {
        const replyForm = document.createElement('form'); replyForm.className = 'discussion-reply';
        const field = document.createElement('textarea'); field.name = 'message'; field.maxLength = 1200; field.rows = 2; field.required = true; field.placeholder = 'Pridaj komentár';
        const button = document.createElement('button'); button.className = 'button button-secondary'; button.textContent = 'Odpovedať';
        replyForm.append(field, button); replyForm.addEventListener('submit', async (event) => { event.preventDefault(); await api('/discussions', { method: 'POST', body: { threadId: thread.id, message: field.value } }); await render(); }); card.append(replyForm);
      }
      list.append(card);
    }
    message(status, data.threads.length ? 'Otvorené témy skupiny.' : 'Zatiaľ tu nie sú témy.');
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); const values = new FormData(form);
    try { await api('/discussions', { method: 'POST', body: { subject: values.get('subject'), message: values.get('message') } }); form.reset(); await render(); }
    catch (error) { message(status, error.message, true); }
  });
  try { await render(); } catch (error) { message(status, error.message, true); }
}

const linkIcons = new Map([['/informacie/', '↗'], ['/program/', '▤'], ['/strava/', '◉'], ['/rozpocet/', '€'], ['/dashboard/', '☰'], ['/mapa/', '⌖'], ['/strediska/', '❄'], ['/pocasie/', '☁'], ['/balenie/', '✓'], ['/ubytovanie/', '⌂'], ['/konto/', '●']]);
for (const link of document.querySelectorAll('a')) {
  if (link.querySelector('[aria-hidden="true"]')) continue;
  const path = new URL(link.href, location.href).pathname;
  const icon = linkIcons.get(path.replace(/\/$/, '/'));
  if (!icon || !link.textContent.trim()) continue;
  const mark = document.createElement('span'); mark.className = 'link-icon'; mark.setAttribute('aria-hidden', 'true'); mark.textContent = icon;
  link.prepend(mark);
}

function prism(canvas) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const palette = getComputedStyle(canvas);
  const colors = ['--prism-cool', '--prism-white', '--prism-aqua', '--prism-warm']
    .map((name) => palette.getPropertyValue(name).trim());
  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.scale(ratio, ratio);
    context.globalCompositeOperation = 'screen';
    const vx = width * 0.41;
    const vy = height * 0.98;
    for (const [index, color] of colors.entries()) {
      const spread = index * width * 0.065;
      const beam = context.createLinearGradient(vx, vy, width, height * 0.61);
      beam.addColorStop(0, 'transparent');
      beam.addColorStop(0.39, color);
      beam.addColorStop(1, 'transparent');
      context.globalAlpha = [0.2, 0.27, 0.17, 0.2][index];
      context.fillStyle = beam;
      context.beginPath();
      context.moveTo(vx + spread * 0.28, vy);
      context.lineTo(width, height * 0.58 + spread);
      context.lineTo(width, height * 0.625 + spread);
      context.closePath();
      context.fill();
    }
  }
  new ResizeObserver(draw).observe(canvas);
}

async function accountScreen(root) {
  const status = $('[data-account-message]', root);
  const start = $('[data-account-start]', root);
  const current = $('[data-account-current]', root);
  const create = $('[data-create-account]', root);
  const switchMode = $('[data-account-switch]', root);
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
    $('[data-account-form-title]', start).textContent = registering
      ? 'Nie si registrovaný na tento parádny výlet? Tak neváhaj!'
      : 'Vitaj späť! Prihlás sa do svojho konta.';
    $('[data-account-submit]', create).textContent = registering ? 'Vytvoriť konto' : 'Prihlásiť sa';
    switchMode.dataset.mode = mode;
    switchMode.textContent = registering ? 'Už konto máš? Prihlás sa.' : 'Ešte nemáš konto? Zaregistruj sa.';
  }

  async function submit(event, path, method, success) {
    event.preventDefault();
    const form = event.currentTarget;
    const buttons = [...root.querySelectorAll('form button')];
    buttons.forEach((button) => { button.disabled = true; });
    message(status, 'Otváram konto…');
    try {
      const request = { name: form.elements.name.value, password: form.elements.password.value };
      const endpoint = form.dataset.mode === 'register' ? '/accounts' : '/sessions';
      const account = await api(endpoint, { method, body: request, credential: method === 'PUT' ? token : '' });
      saveToken(account.token);
      form.reset();
      show(account);
      message(status, success);
    }
    catch (error) { message(status, error.message, true); }
    finally { buttons.forEach((button) => { button.disabled = false; }); }
  }

  if (!apiBase) {
    start.hidden = false;
    start.querySelectorAll('input, button').forEach((control) => { control.disabled = true; });
    message(status, offline, true);
    return;
  }
  create.addEventListener('submit', (event) => submit(event, '/accounts', 'POST', 'Konto je pripravené.'));
  switchMode.addEventListener('click', () => setAccountMode(switchMode.dataset.mode === 'register' ? 'login' : 'register'));
  upgrade.addEventListener('submit', (event) => submit(event, '/me/password', 'PUT', 'Meno a heslo sú nastavené.'));
  $('[data-sign-out]', root).addEventListener('click', async () => {
    const credential = token;
    saveToken('');
    show(null);
    message(status, 'Konto je odhlásené na tomto zariadení.');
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
      setAccountMode('register');
      show(null);
      message(status, '');
    }
  } catch (error) {
    if (error.status === 401) saveToken('');
    setAccountMode('register');
    show(null);
    message(status, error.message, true);
  }
}

async function packingScreen(root) {
  const summary = $('[data-packing-summary]');
  const messageNode = $('[data-packing-message]', summary);
  const progress = $('progress', summary);
  const checkboxes = () => [...root.querySelectorAll('input[type="checkbox"]')];
  function updateProgress() {
    const all = checkboxes();
    const count = all.filter((input) => input.checked).length;
    progress.max = all.length;
    progress.value = count;
    $('[data-progress-label]', summary).textContent = `${count} / ${all.length} hotových`;
  }
  if (!apiBase) { message(messageNode, offline, true); return; }
  if (!token) return;
  try {
    const { items } = await api('/packing');
    const completed = new Set(items);
    function initializeInputs() {
      for (const input of checkboxes()) {
        if (input.hasAttribute('aria-busy')) continue;
        input.checked = completed.has(input.value);
        input.disabled = false;
      }
      updateProgress();
    }
    root.addEventListener('change', async ({ target: input }) => {
      if (!input.matches('input[type="checkbox"]')) return;
      const checked = input.checked;
      input.setAttribute('aria-busy', 'true');
      input.disabled = true;
      updateProgress();
      try {
        await api(`/packing/${input.value}`, { method: 'PUT', body: { checked } });
        if (checked) completed.add(input.value);
        else completed.delete(input.value);
        message(messageNode, 'Zoznam je uložený.');
      } catch (error) {
        input.checked = !checked;
        message(messageNode, error.message, true);
        updateProgress();
      } finally {
        input.disabled = false;
        input.removeAttribute('aria-busy');
      }
    });
    document.addEventListener('trip-content-change', ({ detail }) => { if (detail.kind === 'packing') initializeInputs(); });
    $('.progress-wrap', summary).hidden = false;
    initializeInputs();
    message(messageNode, 'Tvoj osobný zoznam.');
  } catch (error) {
    if (error.status === 401) saveToken('');
    message(messageNode, error.message, true);
  }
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

function budgetScreen(root) {
  const status = $('[data-budget-message]', root);
  const reload = $('[data-budget-reload]', root);
  const add = $('[data-budget-add]', root);
  const table = $('[data-budget-table]', root);
  const totals = $('[data-budget-totals]', root);
  const editor = $('[data-expense-editor]', root);
  const form = $('[data-expense-form]', root);
  const submit = $('[data-expense-submit]', root);
  const cancel = $('[data-expense-cancel]', root);
  const feedback = $('[data-expense-message]', root);
  const signIn = $('[data-budget-sign-in]', root);
  let editing = null;
  let draftId = null;

  function edit(expense, show = true) {
    editing = expense;
    draftId = null;
    form.reset();
    editor.hidden = !show;
    message(feedback, 'Položky vidí každý návštevník. Pri platcovi stačí prezývka.');
    if (expense) {
      form.elements.label.value = expense.label;
      form.elements.amount.value = (expense.cents / 100).toFixed(2);
      form.elements.payer.value = expense.payer;
      form.elements.state.value = expense.state;
      form.elements.participants.value = expense.participants.join(', ');
    }
    $('[data-editor-title]', root).textContent = expense ? 'Upraviť výdavok' : 'Pridať výdavok';
    if (show) form.elements.label.focus();
  }

  function render(expenses) {
    const rows = $('[data-expenses]', root);
    rows.replaceChildren();
    const byPayer = new Map();
    let total = 0;
    for (const expense of expenses) {
      const { label, payer, cents, state, editable, participants } = expense;
      const row = rows.insertRow();
      const payerKey = payer.toLocaleLowerCase('sk');
      const group = byPayer.get(payerKey) ?? { name: payer, cents: 0 };
      group.cents += cents;
      byPayer.set(payerKey, group);
      total += cents;
      const share = participants.length ? `${participants.join(', ')} (${euros.format(Math.floor(cents / participants.length) / 100)}${cents % participants.length ? ' až ' + euros.format(Math.ceil(cents / participants.length) / 100) : ''} na osobu)` : 'Nerozdelené';
      for (const [heading, value] of [['Položka', label], ['Suma', euros.format(cents / 100)], ['Platí', payer], ['Rozdelenie', share], ['Stav', state === 'paid' ? 'Zaplatené' : 'Plánované']]) {
        const cell = row.insertCell();
        cell.dataset.column = heading;
        cell.textContent = value;
      }
      const action = row.insertCell();
      if (editable) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'plain-button';
        button.textContent = 'Upraviť';
        button.setAttribute('aria-label', `Upraviť položku ${label}`);
        button.addEventListener('click', () => edit(expense));
        action.append(button);
      }
    }
    $('[data-budget-total]', root).textContent = euros.format(total / 100);
    const payerList = $('[data-by-payer]', root);
    payerList.replaceChildren(...[...byPayer.values()].map(({ name, cents }) => {
      const line = document.createElement('p');
      line.textContent = `${name} – ${euros.format(cents / 100)}`;
      return line;
    }));
    totals.hidden = !expenses.length;
    table.hidden = !expenses.length;
    const settlement = $('[data-settlement]', root);
    const { transfers, included } = calculateSettlement(expenses);
    settlement.hidden = !included;
    const details = transfers.map(({ from, to, cents }) => `${from} pošle ${euros.format(cents / 100)} → ${to}`);
    $('[data-settlement-list]', root).replaceChildren(...(details.length ? details : ['Zadané zaplatené položky sú vyrovnané.']).map((line) => {
      const item = document.createElement('li');
      item.textContent = line;
      return item;
    }));
  }

  async function refresh(success = '') {
    reload.disabled = true;
    message(status, 'Načítavam spoločný rozpočet…');
    try {
      let data;
      try { data = await api('/expenses'); }
      catch (error) {
        if (error.status !== 401) throw error;
        saveToken('');
        data = await api('/expenses');
      }
      render(data.expenses);
      add.hidden = !token;
      if (!token) editor.hidden = true;
      signIn.hidden = Boolean(token);
      message(status, success || (data.expenses.length ? '' : 'V rozpočte zatiaľ nie sú žiadne položky.'));
    } catch (error) { message(status, error.message, true); }
    finally { reload.disabled = false; }
  }

  if (!apiBase) { message(status, offline, true); return; }
  reload.hidden = false;
  reload.addEventListener('click', () => refresh());
  add.addEventListener('click', () => edit(null));
  cancel.addEventListener('click', () => { edit(null, false); add.focus(); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    cancel.disabled = true;
    message(feedback, 'Ukladám položku…');
    const fields = new FormData(form);
    const body = {
      label: fields.get('label'), cents: Math.round(form.elements.amount.valueAsNumber * 100),
      payer: fields.get('payer'), state: fields.get('state'),
      participants: fields.get('participants').split(/[,;\n]+/).map((name) => name.trim()).filter(Boolean),
    };
    const expenseId = editing?.id;
    try {
      if (expenseId) await api(`/expenses/${expenseId}`, { method: 'PUT', body: { ...body, revision: editing.revision } });
      else {
        draftId ??= crypto.randomUUID();
        await api('/expenses', { method: 'POST', body: { ...body, id: draftId } });
      }
      edit(null, false);
      await refresh('Položka je uložená.');
    } catch (error) { message(feedback, error.message, true); }
    finally { submit.disabled = false; cancel.disabled = false; }
  });
  refresh();
}

if ($('[data-departure]')) countdown($('[data-departure]'));
if ($('.light')) prism($('.light'));
if ($('[data-account]')) accountScreen($('[data-account]'));
if ($('[data-discussions]')) dashboardScreen($('[data-discussions]').closest('main'));
if ($('[data-packing]')) packingScreen($('[data-packing]'));
if ($('[data-estimate]')) estimate($('[data-estimate]'));
if ($('[data-budget]')) budgetScreen($('[data-budget]'));
if (apiBase && $('[data-shared-scope]')) import('./shared-content.mjs').then(({ sharedContent }) => sharedContent({ api, token, message }));
if ($('[data-forecast]')) import('./weather.mjs').then(({ weatherForecast }) => weatherForecast($('[data-forecast]')));
if ($('[data-meals]') || $('[data-gear]')) import('./group-plan.mjs').then(({ meals, gear }) => {
  const options = { api, token, hasBackend: Boolean(apiBase), message };
  if ($('[data-meals]')) meals($('[data-meals]'), options);
  if ($('[data-gear]')) gear($('[data-gear]'), options);
});
if ($('[data-group-map]')) {
  const root = $('[data-group-map]');
  const initMap = async () => {
    const { groupMap } = await import('./map.mjs');
    groupMap(root, { api, token, hasBackend: Boolean(apiBase), message });
  };
  if (document.readyState === 'complete') initMap();
  else window.addEventListener('load', initMap, { once: true });
}
