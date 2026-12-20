import { calculateSettlement, nameKey } from './split.mjs?v=20261219-settlement';

const euros = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' });
const price = (cents) => euros.format(cents / 100);
const make = (tag, text, css = '') => Object.assign(document.createElement(tag), { textContent: text, className: css });
const symbols = {
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  pencil: '<path d="m4 20 4-1 12-12-3-3L5 16l-1 4Zm11-14 3 3"/>',
  payer: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18m-14 5h4"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
  receipt: '<path d="M5 3l2 2 3-2 2 2 3-2 2 2 2-2v18l-3-2-3 2-3-2-3 2-2-2zM9 10h6m-6 4h6"/>',
};
function symbol(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'icon' })) svg.setAttribute(key, value);
  svg.innerHTML = symbols[name];
  return svg;
}
function detailBadge(type, title, value) {
  const badge = make('div', '', 'expense-detail expense-detail-' + type);
  const copy = make('div', '', 'expense-detail-copy');
  copy.append(make('span', title, 'expense-detail-label'), make('strong', value));
  badge.append(symbol(type), copy);
  return badge;
}
const action = (label, css, callback) => {
  const button = make('button', label, css);
  button.type = 'button';
  button.addEventListener('click', callback);
  return button;
};

function readReceipt(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Účtenku sa nepodarilo načítať.'));
    reader.readAsDataURL(file);
  });
}

async function prepareReceipt(file) {
  const limit = 1000000;
  if (file.type === 'application/pdf') {
    if (file.size > limit) throw new Error('PDF účtenka môže mať najviac 1 MB.');
    return readReceipt(file);
  }
  if (!file.type.startsWith('image/')) throw new Error('Vyber obrázok alebo PDF účtenky.');
  if (file.size <= limit && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return readReceipt(file);

  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('Fotku sa nepodarilo spracovať. Skús ju uložiť ako JPG.'); }
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    let scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 8; attempt++) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const quality = Math.max(0.55, 0.88 - attempt * 0.045);
      const compressed = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (compressed && compressed.size <= limit) return readReceipt(compressed);
      if (attempt >= 2) scale *= 0.8;
    }
    throw new Error('Fotku sa nepodarilo zmenšiť pod 1 MB.');
  } finally { bitmap.close(); }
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
  const { label, amount, payer, participants, receipt, paid } = form?.elements ?? {};
  const formStatus = find('[data-expense-form-status]');
  const save = form?.querySelector('button[type="submit"]');
  const cancel = find('[data-expense-cancel]');
  const choices = find('[data-expense-name-options]');
  const removeReceipt = find('[data-remove-receipt]');
  const receiptName = find('[data-receipt-name]');
  let viewer;
  let users = [];
  let selected = new Set();
  let editing;
  let draft;
  let removeExistingReceipt = false;
  let busy = false;
  let generation = 0;

  function updateChoices() {
    participants.value = JSON.stringify([...selected]);
    for (const button of choices.children) {
      button.setAttribute('aria-pressed', String(selected.has(button.dataset.participant)));
    }
  }

  function openEditor(entry) {
    if (busy) return;
    editing = entry;
    draft = undefined;
    removeExistingReceipt = false;
    form.reset();
    label.value = entry?.label ?? '';
    amount.value = entry ? (entry.cents / 100).toFixed(2) : '';
    paid.checked = entry?.state !== 'planned';
    find('[data-expense-planned]').hidden = entry?.state !== 'planned';
    find('[data-expense-editor-title]').textContent = entry ? 'Upraviť výdavok' : 'Pridať výdavok';
    const options = [...new Set([...users, viewer, entry?.payer, ...(entry?.participants ?? [])].filter(Boolean))];
    payer.replaceChildren(...options.map((name) => {
      const option = Object.assign(document.createElement('option'), { value: name, textContent: name });
      option.setAttribute('translate', 'no');
      return option;
    }));
    payer.value = entry?.payer ?? viewer;
    selected = new Set(entry?.participants ?? [viewer].filter(Boolean));
    choices.replaceChildren(...options.map((name) => {
      const choice = action(name, 'button button-secondary', () => {
      if (selected.has(name)) selected.delete(name);
      else if (selected.size < 30) selected.add(name);
      updateChoices();
      });
      choice.dataset.participant = name;
      choice.setAttribute('translate', 'no');
      return choice;
    }));
    updateChoices();
    receiptName.textContent = entry?.hasReceipt ? 'Účtenka je priložená.' : '';
    removeReceipt.hidden = !entry?.hasReceipt;
    message(formStatus, '');
    editor.hidden = false;
    label.focus();
  }

  async function showReceipt(id) {
    try {
      const { receipt: data } = await api('/expense-receipts/' + id);
      const dialog = document.createElement('dialog');
      dialog.className = 'expense-receipt-dialog';
      const close = action('Zavrieť', 'button button-secondary', () => dialog.close());
      const content = data.startsWith('data:image/')
        ? Object.assign(document.createElement('img'), { src: data, alt: 'Účtenka' })
        : Object.assign(document.createElement('a'), { href: data, download: 'uctenka.pdf', textContent: 'Stiahnuť PDF', className: 'button' });
      dialog.append(close, content);
      dialog.addEventListener('close', () => dialog.remove(), { once: true });
      document.body.append(dialog);
      dialog.showModal();
    } catch (error) { message(status, error.message, true); }
  }

  async function deleteExpense(entry) {
    if (busy || !window.confirm(`Naozaj chceš vymazať „${entry.kind === 'transfer' ? 'Prevod' : entry.label}“? Záznam sa odstráni pre všetkých.`)) return;
    busy = true;
    ++generation;
    try {
      await api('/expenses/' + entry.id, { method: 'DELETE', body: { revision: entry.revision } });
      await refresh('Záznam bol vymazaný.');
    } catch (error) {
      await refresh();
      message(status, error.message, true);
    } finally { busy = false; }
  }

  function render(expenses) {
    find('[data-expense-total]').textContent = price(expenses.reduce((total, entry) =>
      total + (entry.kind !== 'transfer' && entry.state === 'paid' ? entry.cents : 0), 0));
    const { transfers, included, minimum } = calculateSettlement(expenses);
    settlement.hidden = !included;
    find('[data-expense-minimum]').textContent = transfers.length
      ? minimum ? `Najmenší počet prevodov: ${transfers.length}.` : `Navrhnuté prevody: ${transfers.length}.`
      : 'Všetky zaplatené položky sú vyrovnané.';
    find('[data-expense-transfers]').replaceChildren(...transfers.map((transfer) => {
      const row = make('li', '', 'expense-row');
      row.append(make('strong', price(transfer.cents)), make('span', `${transfer.from} → ${transfer.to}`));
      return row;
    }));
    find('[data-expense-empty]').hidden = !!expenses.length;
    find('[data-expense-rows]').replaceChildren(...expenses.map((entry) => {
      const row = make('li', '', 'expense-item');
      const transfer = entry.kind === 'transfer';
      const heading = make('div', '', 'expense-item-heading');
      heading.append(make('strong', transfer ? 'Prevod' : entry.label, 'expense-item-title'),
        detailBadge('payer', transfer ? 'Od' : entry.state === 'paid' ? 'Zaplatil' : 'Plánovaný platca', entry.payer));
      const people = detailBadge('people', transfer ? 'Komu' : 'Skladá sa', entry.participants.join(', '));
      const side = make('div', '', 'expense-item-side');
      side.append(make('strong', price(entry.cents), 'expense-amount'));
      row.append(heading, side, people);
      const actions = make('div', '', 'expense-item-actions');
      if (entry.hasReceipt) {
        const receiptButton = action('', 'expense-icon-button', () => showReceipt(entry.id));
        receiptButton.setAttribute('aria-label', 'Zobraziť účtenku');
        receiptButton.title = 'Zobraziť účtenku';
        receiptButton.append(symbol('receipt'));
        actions.append(receiptButton);
      }
      if (!transfer) {
        const edit = Object.assign(document.createElement('a'), {
          className: 'expense-icon-button', href: './pridat/?edit=' + encodeURIComponent(entry.id),
          title: 'Upraviť výdavok',
        });
        edit.setAttribute('aria-label', 'Upraviť výdavok: ' + entry.label);
        edit.append(symbol('pencil'));
        actions.append(edit);
      }
      const remove = action('', 'expense-icon-button expense-delete-button', () => deleteExpense(entry));
      remove.setAttribute('aria-label', 'Vymazať: ' + (transfer ? 'Prevod' : entry.label));
      remove.title = 'Vymazať záznam';
      remove.append(symbol('trash'));
      actions.append(remove);
      side.append(actions);
      return row;
    }));
  }

  async function refresh(success = '') {
    const current = ++generation;
    try {
      const data = await api('/expenses');
      if (current !== generation) return;
      viewer = data.viewer;
      const names = new Map();
      for (const name of [viewer, ...(data.users ?? []), ...data.expenses.flatMap((entry) => [entry.payer, ...entry.participants])]) {
        if (name && !names.has(nameKey(name))) names.set(nameKey(name), name);
      }
      users = [...names.values()].sort((a, b) => a.localeCompare(b, 'sk'));
      if (overview) render(data.expenses);
      if (editor && !editing) {
        const id = new URLSearchParams(location.search).get('edit');
        const entry = id ? data.expenses.find((item) => item.id === id && item.kind !== 'transfer') : undefined;
        if (id && !entry) {
          message(status, 'Výdavok sa nenašiel.', true);
          signIn.hidden = true;
          return;
        }
        openEditor(entry);
      }
      signIn.hidden = true;
      if (overview) overview.hidden = false;
      message(status, success || (overview && new URLSearchParams(location.search).has('saved') ? 'Výdavok je uložený.' : ''));
    } catch (error) {
      if (current !== generation) return;
      if (error.status === 401) {
        for (const section of [overview, editor, settlement, history]) if (section) section.hidden = true;
        signIn.hidden = false;
      }
      message(status, error.message, true);
    }
  }

  if (form) {
  receipt.addEventListener('change', () => {
    const file = receipt.files[0];
    receiptName.textContent = file?.name ?? (editing?.hasReceipt && !removeExistingReceipt ? 'Účtenka je priložená.' : '');
    if (file) removeReceipt.hidden = false;
  });
  removeReceipt.addEventListener('click', () => {
    receipt.value = '';
    removeExistingReceipt = true;
    receiptName.textContent = '';
    removeReceipt.hidden = true;
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!selected.size || selected.size > 30) {
      message(formStatus, 'Vyber aspoň jedného účastníka, najviac 30.', true);
      return;
    }
    const file = receipt.files[0];
    busy = save.disabled = true;
    cancel.setAttribute('aria-disabled', 'true');
    ++generation;
    try {
      const data = {
        kind: 'expense', label: label.value.trim(), cents: Math.round(amount.valueAsNumber * 100),
        payer: payer.value, state: paid.checked ? 'paid' : 'planned', participants: [...selected],
      };
      if (file) {
        message(formStatus, 'Spracúvam účtenku…');
        data.receipt = await prepareReceipt(file);
      }
      else if (removeExistingReceipt) data.receipt = null;
      const fingerprint = JSON.stringify(data);
      if (draft?.fingerprint !== fingerprint) draft = { id: crypto.randomUUID(), fingerprint };
      if (editing) await api('/expenses/' + editing.id, { method: 'PUT', body: { ...data, revision: editing.revision } });
      else await api('/expenses', { method: 'POST', body: { ...data, id: draft.id } });
      location.assign('../?saved=1');
    } catch (error) { message(formStatus, error.message, true); }
    finally { busy = save.disabled = false; cancel.removeAttribute('aria-disabled'); }
  });
  cancel.addEventListener('click', (event) => { if (busy) event.preventDefault(); });
  }
  if (token) refresh();
  window.addEventListener('focus', () => { if (token && !busy) refresh(); });
}
