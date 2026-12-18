import { calculateSettlement, nameKey } from './split.mjs?v=20261219-settlement';

const euros = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' });
const price = (cents) => euros.format(cents / 100);
const make = (tag, text, css = '') => Object.assign(document.createElement(tag), { textContent: text, className: css });
const parsePeople = (text) => text.split(/[,;\n]+/).map((name) => name.trim()).filter(Boolean);

function action(label, css, callback) {
  const button = make('button', label, css);
  button.type = 'button';
  button.addEventListener('click', callback);
  return button;
}

export function expensePage(root, { api, token, message }) {
  const find = (selector) => root.querySelector(selector);
  const status = find('[data-expense-status]');
  const signIn = find('[data-expense-sign-in]');
  const overview = find('[data-expense-overview]');
  const editor = find('[data-expense-editor]');
  const settlement = find('[data-expense-settlement]');
  const history = find('[data-expense-history]');
  const form = find('[data-expense-form]');
  const { label, amount, payer, participants, recipient, paid } = form.elements;
  const formStatus = find('[data-expense-form-status]');
  const save = form.querySelector('button[type="submit"]');
  const cancel = find('[data-expense-cancel]');
  const create = find('[data-new-expense]');
  const choices = find('[data-expense-name-options]');
  let editing;
  let draft;
  let kind;
  let viewer;
  let busy = false;
  let generation = 0;

  function updateChoices() {
    const selected = new Set(parsePeople(participants.value).map(nameKey));
    for (const button of choices.children) button.setAttribute('aria-pressed', String(selected.has(nameKey(button.textContent))));
  }

  function openEditor(nextKind, entry, suggested) {
    if (busy) return;
    editing = entry;
    draft = undefined;
    kind = nextKind;
    const transfer = kind === 'transfer';
    form.reset();
    find('[data-expense-label]').hidden = transfer;
    label.required = !transfer;
    find('[data-expense-split]').hidden = transfer;
    participants.required = !transfer;
    find('[data-expense-recipient]').hidden = !transfer;
    recipient.required = transfer;
    find('[data-expense-payer-label]').textContent = transfer ? 'Kto poslal' : 'Kto zaplatil';
    find('[data-expense-planned]').hidden = transfer || entry?.state !== 'planned';
    paid.checked = entry?.state !== 'planned';
    find('[data-expense-editor-title]').textContent = entry ? 'Upraviť položku' : transfer ? 'Zaznamenať uskutočnený prevod' : 'Pridať výdavok';
    payer.value = entry?.payer ?? suggested?.from ?? viewer ?? '';
    if (entry || suggested) amount.value = ((entry ?? suggested).cents / 100).toFixed(2);
    if (transfer) recipient.value = entry?.participants[0] ?? suggested?.to ?? '';
    if (entry && !transfer) {
      label.value = entry.label;
      participants.value = entry.participants.join(', ');
    }
    updateChoices();
    message(formStatus, transfer ? 'Zaznamenaj sumu, ktorú ste si už poslali.' : '');
    editor.hidden = false;
    (transfer ? amount : label).focus();
  }

  function render(expenses) {
    const names = new Map();
    for (const name of [viewer, ...expenses.flatMap((entry) => [entry.payer, ...entry.participants])]) {
      if (name && !names.has(nameKey(name))) names.set(nameKey(name), name);
    }
    const options = [...names.values()].sort((a, b) => a.localeCompare(b, 'sk'));
    find('#expense-names').replaceChildren(...options.map((name) => Object.assign(document.createElement('option'), { value: name })));
    choices.replaceChildren(...options.slice(0, 30).map((name) => action(name, 'button button-secondary', () => {
      const current = parsePeople(participants.value);
      const match = current.some((person) => nameKey(person) === nameKey(name));
      participants.value = (match ? current.filter((person) => nameKey(person) !== nameKey(name)) : [...current, name]).join(', ');
      updateChoices();
    })));
    updateChoices();
    find('[data-expense-total]').textContent = price(expenses.reduce((total, entry) =>
      total + (entry.kind !== 'transfer' && entry.state === 'paid' ? entry.cents : 0), 0));

    const { transfers, included, minimum } = calculateSettlement(expenses);
    settlement.hidden = !included;
    find('[data-expense-minimum]').textContent = transfers.length
      ? minimum ? `Najmenší počet prevodov: ${transfers.length}.` : `Navrhnuté prevody: ${transfers.length}. Pri viac ako 20 ľuďoch s nenulovým zostatkom je počet orientačný.`
      : 'Všetky zaplatené položky sú vyrovnané.';
    find('[data-expense-transfers]').replaceChildren(...transfers.map((transfer) => {
      const row = make('li', '', 'expense-row');
      const route = make('div', '');
      route.append(make('strong', price(transfer.cents)), make('p', `${transfer.from} → ${transfer.to}`));
      const record = action('Zaznamenať prevod', 'plain-button', () => openEditor('transfer', undefined, transfer));
      record.setAttribute('aria-label', `Zaznamenať prevod od ${transfer.from} pre ${transfer.to}`);
      row.append(route, record);
      return row;
    }));

    history.hidden = !expenses.length;
    find('[data-expense-rows]').replaceChildren(...expenses.map((entry) => {
      const transfer = entry.kind === 'transfer';
      const row = make('li', '', 'expense-row');
      const item = make('div', '');
      const details = transfer ? `${entry.payer} → ${entry.participants[0]}`
        : `${entry.state === 'paid' ? 'Zaplatil' : 'Plánovaný platca'}: ${entry.payer}${entry.participants.length ? ` · Skladá sa: ${entry.participants.join(', ')}` : ''}`;
      item.append(make('strong', transfer ? 'Prevod' : entry.label), make('p', details, 'note'));
      const edit = action('Upraviť', 'plain-button', () => openEditor(entry.kind ?? 'expense', entry));
      edit.setAttribute('aria-label', `Upraviť ${transfer ? 'prevod' : entry.label}`);
      row.append(item, make('strong', price(entry.cents), 'expense-amount'), edit);
      return row;
    }));
  }

  async function refresh(success = '') {
    const current = ++generation;
    try {
      const data = await api('/expenses');
      if (current !== generation) return;
      viewer = data.viewer;
      render(data.expenses);
      signIn.hidden = true;
      overview.hidden = false;
      message(status, success || (data.expenses.length ? '' : 'Pridaj prvý spoločný výdavok.'));
    } catch (error) {
      if (current !== generation) return;
      if (error.status === 401) {
        overview.hidden = editor.hidden = settlement.hidden = history.hidden = true;
        signIn.hidden = false;
      }
      message(status, error.message, true);
    }
  }

  participants.addEventListener('input', updateChoices);
  create.addEventListener('click', () => openEditor('expense'));
  find('[data-new-transfer]').addEventListener('click', () => openEditor('transfer'));
  find('[data-refresh-expenses]').addEventListener('click', () => { if (!busy) refresh(); });
  cancel.addEventListener('click', () => { editor.hidden = true; create.focus(); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const transfer = kind === 'transfer';
    const people = transfer ? [recipient.value.trim()] : parsePeople(participants.value);
    if (!people.length || people.some((name) => !name || name.length > 40) || people.length > 30) {
      message(formStatus, 'Zadaj platné mená účastníkov. Každé môže mať najviac 40 znakov.', true);
      return;
    }
    const data = {
      kind,
      label: transfer ? 'Prevod' : label.value.trim(),
      cents: Math.round(amount.valueAsNumber * 100),
      payer: payer.value.trim(),
      state: transfer || paid.checked ? 'paid' : 'planned',
      participants: people,
    };
    const fingerprint = JSON.stringify(data);
    if (draft?.fingerprint !== fingerprint) draft = { id: crypto.randomUUID(), fingerprint };
    busy = save.disabled = cancel.disabled = true;
    ++generation;
    try {
      if (editing) await api(`/expenses/${editing.id}`, { method: 'PUT', body: { ...data, revision: editing.revision } });
      else await api('/expenses', { method: 'POST', body: { ...data, id: draft.id } });
      editor.hidden = true;
      create.focus();
      await refresh(transfer ? 'Uskutočnený prevod je zapísaný.' : 'Výdavok je uložený.');
    } catch (error) { message(formStatus, error.message, true); }
    finally { busy = save.disabled = cancel.disabled = false; }
  });
  if (token) refresh();
  window.addEventListener('focus', () => { if (token && !busy) refresh(); });
}
