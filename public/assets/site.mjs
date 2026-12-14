const $ = (selector, root = document) => root.querySelector(selector);
const tokenKey = 'taliansko-2027-account';
const tokenPattern = /^[a-f0-9]{64}$/;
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

async function api(path, { method = 'GET', body, credential = token } = {}) {
  if (!apiBase) throw new Error(offline);
  const headers = {};
  if (credential) headers.Authorization = `Bearer ${credential}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(`${apiBase}/api${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
  } catch { throw new Error('Spojenie s úložiskom sa nepodarilo. Skús to znova.'); }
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

function enterToken(input) {
  const value = input.trim();
  if (tokenPattern.test(value)) return value;
  try {
    const code = new URLSearchParams(new URL(value).hash.slice(1)).get('kluc');
    if (code && tokenPattern.test(code)) return code;
  } catch { /* Show the same message for malformed links. */ }
  throw new Error('Vlož celý osobný odkaz alebo kód z odkazu.');
}

async function accountScreen(root) {
  const status = $('[data-account-message]', root);
  const start = $('[data-account-start]', root);
  const current = $('[data-account-current]', root);
  const personal = $('[data-personal-link]', root);
  const create = $('[data-create-account]', root);
  const signIn = $('[data-sign-in]', root);

  function show(account) {
    start.hidden = Boolean(account);
    current.hidden = !account;
    if (!account) {
      personal.value = '';
      return;
    }
    $('[data-account-name]', root).textContent = account.name;
    const link = new URL(document.body.dataset.accountUrl, location.href);
    link.hash = `kluc=${token}`;
    personal.value = link.href;
  }

  async function submit(event, run) {
    event.preventDefault();
    const buttons = [...start.querySelectorAll('button')];
    buttons.forEach((button) => { button.disabled = true; });
    message(status, 'Otváram konto…');
    try { await run(); }
    catch (error) { message(status, error.message, true); }
    finally { buttons.forEach((button) => { button.disabled = false; }); }
  }

  if (!apiBase) { message(status, offline, true); return; }
  create.addEventListener('submit', (event) => submit(event, async () => {
    const { name, token: issued } = await api('/accounts', { method: 'POST', body: { name: create.elements.name.value }, credential: '' });
    saveToken(issued);
    create.reset();
    show({ name });
    message(status, 'Konto je pripravené. Ulož si osobný odkaz.');
  }));
  signIn.addEventListener('submit', (event) => submit(event, async () => {
    const code = enterToken(signIn.elements.code.value);
    const account = await api('/me', { credential: code });
    saveToken(code);
    signIn.reset();
    show(account);
    message(status, 'Si prihlásený.');
  }));
  $('[data-copy-link]', root).addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(personal.value); message(status, 'Osobný odkaz je skopírovaný.'); }
    catch { personal.focus(); personal.select(); message(status, 'Odkaz je označený. Skopíruj ho ručne.'); }
  });
  $('[data-sign-out]', root).addEventListener('click', () => {
    saveToken('');
    show(null);
    message(status, 'Konto je odhlásené na tomto zariadení.');
    create.elements.name.focus();
  });

  const incoming = new URLSearchParams(location.hash.slice(1)).get('kluc');
  if (incoming !== null) history.replaceState(null, '', location.pathname + location.search);
  try {
    if (incoming !== null && !tokenPattern.test(incoming)) throw new Error('Osobný odkaz má neplatný formát.');
    const credential = incoming ?? token;
    if (credential) {
      const account = await api('/me', { credential });
      saveToken(credential);
      show(account);
      message(status, '');
    } else {
      await api('/health');
      show(null);
      message(status, '');
    }
  } catch (error) {
    if (incoming) signIn.elements.code.value = incoming;
    if (incoming === null && error.status === 401) saveToken('');
    show(null);
    message(status, error.message, true);
  }
}

async function packingScreen(root) {
  const checkboxes = [...root.querySelectorAll('input[type="checkbox"]')];
  const summary = $('[data-packing-summary]');
  const messageNode = $('[data-packing-message]', summary);
  const progress = $('progress', summary);
  function updateProgress() {
    const count = checkboxes.filter((input) => input.checked).length;
    progress.value = count;
    $('[data-progress-label]', summary).textContent = `${count} / ${checkboxes.length} hotových`;
  }
  if (!apiBase) { message(messageNode, offline, true); return; }
  if (!token) return;
  try {
    const { items } = await api('/packing');
    for (const input of checkboxes) {
      input.checked = items.includes(input.value);
      input.disabled = false;
      input.addEventListener('change', async () => {
        const checked = input.checked;
        input.setAttribute('aria-busy', 'true');
        input.disabled = true;
        updateProgress();
        try {
          await api(`/packing/${input.value}`, { method: 'PUT', body: { checked } });
          if (!messageNode.hasAttribute('data-error')) message(messageNode, 'Zoznam je uložený.');
        } catch (error) {
          input.checked = !checked;
          message(messageNode, error.message, true);
          updateProgress();
        } finally {
          input.disabled = false;
          input.removeAttribute('aria-busy');
        }
      });
    }
    $('.progress-wrap', summary).hidden = false;
    updateProgress();
    message(messageNode, 'Tvoj osobný zoznam.');
  } catch (error) {
    if (error.status === 401) saveToken('');
    message(messageNode, error.message, true);
  }
}

function estimate(root) {
  const form = $('[data-estimate-form]', root);
  const read = (field) => form.elements[field].valueAsNumber;
  function calculate() {
    const valid = [...form.elements].every((field) => field.validity.valid);
    const people = read('people');
    const personal = read('passes') + read('insurance');
    const total = read('stay') + read('transport') + read('food') + personal * people;
    $('[data-per-person]', root).textContent = valid ? euros.format(total / people) : '–';
    $('[data-group-total]', root).textContent = valid ? euros.format(total) : '–';
  }
  form.addEventListener('input', calculate);
  form.addEventListener('submit', (event) => event.preventDefault());
  calculate();
}

function budgetScreen(root) {
  const status = $('[data-budget-message]', root);
  const reload = $('[data-budget-reload]', root);
  const table = $('[data-budget-table]', root);
  const totals = $('[data-budget-totals]', root);
  const editor = $('[data-expense-editor]', root);
  const form = $('[data-expense-form]', root);
  const submit = $('[data-expense-submit]', root);
  const cancel = $('[data-expense-cancel]', root);
  const signIn = $('[data-budget-sign-in]', root);
  let editing = null;
  let draftId = null;

  function edit(expense) {
    editing = expense;
    draftId = null;
    form.reset();
    if (expense) {
      form.elements.label.value = expense.label;
      form.elements.amount.value = (expense.cents / 100).toFixed(2);
      form.elements.payer.value = expense.payer;
      form.elements.state.value = expense.state;
      form.elements.label.focus();
    }
    $('[data-editor-title]', root).textContent = expense ? 'Upraviť položku' : 'Pridať položku';
    submit.textContent = expense ? 'Uložiť zmeny' : 'Pridať položku';
    cancel.hidden = !expense;
  }

  function render(expenses) {
    const rows = $('[data-expenses]', root);
    rows.replaceChildren();
    const byPayer = new Map();
    let total = 0;
    for (const expense of expenses) {
      const { label, payer, cents, state, editable } = expense;
      const row = rows.insertRow();
      const payerKey = payer.toLocaleLowerCase('sk');
      const group = byPayer.get(payerKey) ?? { name: payer, cents: 0 };
      group.cents += cents;
      byPayer.set(payerKey, group);
      total += cents;
      for (const value of [label, euros.format(cents / 100), payer, state === 'paid' ? 'Zaplatené' : 'Plánované']) {
        row.insertCell().textContent = value;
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
      editor.hidden = !token;
      signIn.hidden = Boolean(token);
      message(status, success || (data.expenses.length ? '' : 'V rozpočte zatiaľ nie sú žiadne položky.'));
    } catch (error) { message(status, error.message, true); }
    finally { reload.disabled = false; }
  }

  if (!apiBase) { message(status, offline, true); return; }
  reload.hidden = false;
  reload.addEventListener('click', () => refresh());
  cancel.addEventListener('click', () => { edit(null); form.elements.label.focus(); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    cancel.disabled = true;
    message(status, 'Ukladám položku…');
    const fields = new FormData(form);
    const body = {
      label: fields.get('label'), cents: Math.round(form.elements.amount.valueAsNumber * 100),
      payer: fields.get('payer'), state: fields.get('state'),
    };
    const expenseId = editing?.id;
    try {
      if (expenseId) await api(`/expenses/${expenseId}`, { method: 'PUT', body });
      else {
        draftId ??= crypto.randomUUID();
        await api('/expenses', { method: 'POST', body: { ...body, id: draftId } });
      }
      edit(null);
      await refresh('Položka je uložená.');
    } catch (error) { message(status, error.message, true); }
    finally { submit.disabled = false; cancel.disabled = false; }
  });
  refresh();
}

if ($('[data-departure]')) countdown($('[data-departure]'));
if ($('.light')) prism($('.light'));
if ($('[data-account]')) accountScreen($('[data-account]'));
if ($('[data-packing]')) packingScreen($('[data-packing]'));
if ($('[data-estimate]')) estimate($('[data-estimate]'));
if ($('[data-budget]')) budgetScreen($('[data-budget]'));
