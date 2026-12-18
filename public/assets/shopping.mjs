const euros = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' });
const price = (cents) => euros.format(cents / 100);
const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

function shoppingRow(item, canEdit) {
  const row = document.createElement('li');
  row.dataset.shoppingRow = item.id;
  const label = document.createElement('span');
  label.append(make('strong', item.title));
  if (item.quantity) label.append(make('small', item.quantity));
  row.append(label, make('span', item.cents === null ? 'Bez odhadu' : price(item.cents)));
  if (canEdit) {
    const remove = make('button', 'Odobrať');
    remove.type = 'button';
    remove.className = 'plain-button shopping-remove';
    remove.dataset.shoppingRemove = item.id;
    remove.setAttribute('aria-label', `Odobrať ${item.title} zo spoločného nákupu`);
    row.append(remove);
  }
  return row;
}

export function shopping(root, { api, token, message }) {
  const status = root.querySelector('[data-shopping-status]');
  const total = root.querySelector('[data-shopping-total]');
  const signIn = root.querySelector('[data-shopping-sign-in]');
  const undo = root.querySelector('[data-shopping-undo]');
  const groups = new Map([...root.querySelectorAll('[data-shopping-group]')].map((group) => [group.dataset.shoppingGroup, group]));
  let canEdit = false;
  let lastRemoved;
  let busy = false;
  let revision = 0;

  function render(items) {
    const byGroup = new Map([...groups.keys()].map((id) => [id, []]));
    for (const item of items) byGroup.get(item.group)?.push(item);
    for (const [id, group] of groups) {
      const entries = byGroup.get(id) ?? [];
      const rows = group.querySelector('[data-shopping-rows]');
      rows.replaceChildren(...entries.map((item) => shoppingRow(item, canEdit)));
      if (!entries.length) rows.append(make('li', 'Zatiaľ bez položiek.'));
      group.querySelector('[data-shopping-add]').hidden = !canEdit;
    }
    for (const category of root.querySelectorAll('[data-shopping-category]')) {
      const subtotal = [...category.querySelectorAll('[data-shopping-group]')]
        .flatMap((group) => byGroup.get(group.dataset.shoppingGroup) ?? [])
        .reduce((sum, item) => sum + (item.cents ?? 0), 0);
      category.querySelector('[data-shopping-subtotal]').textContent = price(subtotal);
    }
    total.textContent = price(items.reduce((sum, item) => sum + (item.cents ?? 0), 0));
    const unpriced = items.filter(({ cents }) => cents === null).length;
    total.parentElement.querySelector('[data-shopping-unpriced]')?.remove();
    if (unpriced) {
      const note = make('small', `Položky bez odhadu: ${unpriced}`);
      note.dataset.shoppingUnpriced = '';
      total.after(note);
    }
  }

  async function refresh(success = '') {
    const request = ++revision;
    try {
      let data;
      try { data = await api('/shopping'); }
      catch (error) {
        if (error.status !== 401) throw error;
        data = await api('/shopping', { credential: '' });
      }
      if (request !== revision) return;
      canEdit = data.canEdit;
      signIn.hidden = canEdit;
      render(data.items);
      message(status, success || (token && !canEdit ? 'Prihlás sa znova, ak chceš zoznam upraviť.' : ''));
    } catch (error) {
      if (request === revision) message(status, `Spoločný zoznam sa nepodarilo načítať. ${error.message}`, true);
    }
  }

  for (const [group, section] of groups) {
    const form = section.querySelector('[data-shopping-form]');
    const toggle = section.querySelector('[data-shopping-add]');
    const cancel = form.querySelector('[data-shopping-cancel]');
    const submit = form.querySelector('button[type="submit"]');
    const feedback = form.querySelector('[data-shopping-form-status]');
    let draft;

    function openForm(open) {
      form.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) form.elements.title.focus();
      else {
        form.reset();
        draft = undefined;
        message(feedback, '');
        toggle.focus();
      }
    }

    toggle.addEventListener('click', () => { if (!busy) openForm(form.hidden); });
    cancel.addEventListener('click', () => { if (!busy) openForm(false); });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      const title = form.elements.title.value.trim();
      const quantity = form.elements.quantity.value.trim();
      const amount = form.elements.price.valueAsNumber;
      const cents = Number.isNaN(amount) ? null : Math.round(amount * 100);
      if (!title) { message(feedback, 'Zadaj názov položky.', true); return; }
      if (draft?.title !== title || draft.quantity !== quantity || draft.cents !== cents) {
        draft = { id: crypto.randomUUID(), group, title, quantity, cents };
      }
      busy = submit.disabled = true;
      ++revision;
      try {
        await api('/shopping', { method: 'POST', body: draft });
        openForm(false);
        await refresh('Položka je pridaná do spoločného nákupu.');
      } catch (error) { message(feedback, error.message, true); }
      finally { busy = submit.disabled = false; }
    });
  }

  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-shopping-remove], [data-shopping-undo]');
    if (!button || busy || !canEdit) return;
    const removing = button !== undo;
    const id = removing ? button.dataset.shoppingRemove : lastRemoved;
    if (!id) return;
    busy = button.disabled = true;
    ++revision;
    try {
      await api('/shopping', { method: removing ? 'DELETE' : 'PUT', body: { id } });
      lastRemoved = removing ? id : undefined;
      undo.hidden = !lastRemoved;
      if (removing) button.closest('[data-shopping-group]').querySelector('h3').focus();
      else {
        status.tabIndex = -1;
        status.focus();
      }
      await refresh(removing ? 'Položka je odobratá zo spoločného nákupu.' : 'Položka je obnovená.');
    } catch (error) { message(status, error.message, true); }
    finally { busy = button.disabled = false; }
  });

  refresh();
  window.addEventListener('focus', () => { if (!busy) refresh(); });
}
