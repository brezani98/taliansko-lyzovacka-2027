import { sectionEditor, trashButton } from './list-edit.mjs?v=20261219-section-edit';
import { savedAdditions } from './shared-content.mjs?v=20261216-packing-lists';

const $ = (selector, root) => root.querySelector(selector);

function listEntry(root, { save, message }) {
  const toggle = $('[data-list-add]', root);
  const form = $('[data-list-form]', root);
  const cancel = $('[data-list-cancel]', root);
  const status = $('[data-list-feedback]', form);
  const submit = $('button[type="submit"]', form);
  const input = form.elements.title;
  let draft;

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    form.hidden = !open;
    if (open) input.focus();
    else {
      form.reset();
      message(status, '');
      draft = undefined;
    }
  }

  toggle.addEventListener('click', () => {
    if (!submit.disabled) setOpen(form.hidden);
  });
  cancel.addEventListener('click', () => {
    setOpen(false);
    toggle.focus();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const title = input.value.trim().replace(/\s+/gu, ' ');
    if (!title) {
      message(status, 'Zadaj názov položky.', true);
      input.focus();
      return;
    }
    if (draft?.title !== title) draft = { id: crypto.randomUUID(), title };
    submit.disabled = cancel.disabled = input.disabled = true;
    message(status, 'Ukladám…');
    try {
      await save(draft);
      setOpen(false);
      if (!toggle.hidden) toggle.focus();
    } catch (error) {
      message(status, error.message, true);
    } finally {
      submit.disabled = cancel.disabled = input.disabled = false;
    }
  });

  return (enabled) => {
    toggle.hidden = !enabled;
    if (!enabled) setOpen(false);
  };
}

function packingItem({ id, title }) {
  const row = document.createElement('li');
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.value = id;
  input.disabled = true;
  const caption = document.createElement('span');
  caption.textContent = title;
  label.append(input, caption);
  row.append(label);
  return row;
}

function removableRows(root, list, options) {
  const { api, status, message, restore, onChange, onRemoved } = options;
  let hiddenItems = new Set();
  let saving = false;

  function update() {
    for (const row of root.querySelectorAll('[data-removable]')) row.hidden = hiddenItems.has(row.dataset.removable);
    restore.hidden = hiddenItems.size === 0;
    onChange();
  }

  function add(row, id, label) {
    if (row.hasAttribute('data-removable')) return;
    row.dataset.removable = id;
    row.hidden = hiddenItems.has(id);
    const content = document.createElement('div');
    content.className = 'packing-row-content';
    content.append(...row.childNodes);
    const remove = trashButton(`Odstrániť položku ${label} ${list === 'gear' ? 'pre všetkých' : 'zo zoznamu'}`);
    remove.dataset.rowDelete = '';
    remove.hidden = !row.closest('[data-editing]');
    row.append(content, remove);
  }

  root.addEventListener('click', async (event) => {
    const remove = event.target.closest('[data-row-delete]');
    if (!remove || saving) return;
    const row = remove.closest('[data-removable]');
    const section = row.closest('details');
    saving = remove.disabled = true;
    try {
      if (list === 'gear') {
        await api('/gear', { method: 'DELETE', body: { item: row.dataset.removable } });
        onRemoved?.(row.dataset.removable);
        row.remove();
      } else {
        await api('/packing-visibility', { method: 'PUT', body: { list, item: row.dataset.removable, hidden: true } });
        hiddenItems.add(row.dataset.removable);
      }
      update();
      section?.querySelector('[data-section-edit]')?.focus();
      message(status, list === 'gear' ? 'Spoločná vec bola odstránená pre všetkých.' : 'Položka bola odstránená z tvojho zoznamu.');
    } catch (error) { message(status, error.message, true); }
    finally { saving = remove.disabled = false; }
  });

  restore.addEventListener('click', async () => {
    if (saving) return;
    saving = restore.disabled = true;
    try {
      await api('/packing-visibility', { method: 'PUT', body: { list, hidden: false } });
      hiddenItems.clear();
      update();
      status.tabIndex = -1;
      message(status, 'Skryté položky sú obnovené.');
      status.focus();
    } catch (error) { message(status, error.message, true); }
    finally { saving = restore.disabled = false; }
  });
  return { add, setHidden(items) { if (!saving) hiddenItems = new Set(items); update(); } };
}

export async function packing(root, { api, token, hasBackend, message, onSessionExpired }) {
  const summary = $('[data-packing-summary]', document);
  const status = $('[data-packing-message]', summary);
  const progress = $('progress', summary);
  const personal = $('[data-personal]', root);
  const personalItems = $('[data-personal-items]', personal);
  const emptyPersonal = $('[data-personal-empty]', personal);
  const groups = new Map([...root.querySelectorAll('[data-packing-group]')].map((list) => [list.dataset.packingGroup, list]));
  const rows = removableRows(root, 'packing', { api, status, message, restore: $('[data-restore-rows]', summary), onChange: updateProgress });
  let canHide = false;
  let completed;

  function updateProgress() {
    const all = [...root.querySelectorAll('input[type="checkbox"]')].filter((input) => !input.closest('li').hidden);
    const count = all.filter((input) => input.checked).length;
    progress.max = all.length;
    progress.value = count;
    $('[data-progress-label]', summary).textContent = `${completed ? count : '—'} / ${all.length}`;
    personalItems.hidden = ![...personalItems.children].some((row) => !row.hidden);
    emptyPersonal.hidden = !personalItems.hidden;
  }
  function initializeInputs() {
    if (completed) {
      for (const input of root.querySelectorAll('input[type="checkbox"]')) {
        if (canHide && !input.closest('li').hasAttribute('data-removable')) {
          rows.add(input.closest('li'), input.value, input.closest('label').textContent.trim());
        }
        if (input.hasAttribute('aria-busy')) continue;
        input.checked = completed.has(input.value);
        input.disabled = false;
      }
    }
    updateProgress();
  }

  function addPersonal(items) {
    for (const item of items) (groups.get(item.scope) ?? personalItems).append(packingItem(item));
    personalItems.hidden = !personalItems.children.length;
    emptyPersonal.hidden = !personalItems.hidden;
    initializeInputs();
  }
  function showPersonal(items) {
    personal.hidden = false;
    if (!Array.isArray(items)) {
      emptyPersonal.textContent = 'Pridávanie osobných položiek čaká na aktualizáciu úložiska.';
      return;
    }
    for (const [scope, list] of [['personal', personalItems], ...groups]) {
      sectionEditor(list.closest('details'))(canHide);
      listEntry(list.closest('details'), {
        message,
        async save(draft) {
          const item = await api('/packing', { method: 'POST', body: { ...draft, scope } });
          addPersonal([item]);
          message(status, 'Položka je pridaná.');
        },
      })(scope === 'personal' || canHide);
    }
    addPersonal(items);
  }

  if (!hasBackend) { message(status, 'Úložisko je nedostupné.', true); return; }
  // Existing additions to the standard list remain visible, including to signed-out visitors.
  savedAdditions(api, [...groups.keys()]).then((entries) => {
    for (const entry of entries) groups.get(entry.scope)?.append(packingItem(entry));
    initializeInputs();
  }).catch(() => { /* The built-in list is still available. */ });

  if (!token) return;
  try {
    const { items, personalItems: own, hiddenItems } = await api('/packing');
    canHide = Array.isArray(hiddenItems);
    completed = new Set(items);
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
        message(status, 'Zoznam je uložený.');
      } catch (error) {
        input.checked = !checked;
        message(status, error.message, true);
        updateProgress();
      } finally {
        input.disabled = false;
        input.removeAttribute('aria-busy');
      }
    });
    progress.hidden = false;
    showPersonal(own);
    initializeInputs();
    rows.setHidden(hiddenItems ?? []);
    $('[data-packing-sign-in]', summary).hidden = true;
    message(status, '');
  } catch (error) {
    if (error.status === 401) onSessionExpired();
    message(status, error.message, true);
  }
}

async function loadGroup(api, token) {
  try { return { data: await api('/gear'), signedIn: Boolean(token) }; }
  catch (error) {
    if (error.status !== 401) throw error;
    return { data: await api('/gear', { credential: '' }), signedIn: false };
  }
}

function gearRow({ id, title }) {
  const row = document.createElement('li');
  row.dataset.gearItem = id;
  const name = document.createElement('strong');
  name.textContent = title;
  const person = document.createElement('span');
  person.dataset.gearPerson = '';
  person.textContent = 'Voľné';
  const claim = document.createElement('button');
  claim.type = 'button';
  claim.className = 'button button-secondary';
  claim.dataset.gearAction = '';
  claim.hidden = true;
  row.append(name, person, claim);
  return row;
}

export function gear(root, { api, token, hasBackend, message }) {
  const status = $('[data-gear-status]', root);
  const signIn = $('[data-gear-login]', root);
  const list = $('[data-gear-items]', root);
  const rows = new Map([...list.children].map((row) => [row.dataset.gearItem, row]));
  const removable = removableRows(root, 'gear', {
    api, status, message, restore: $('[data-restore-rows]', root), onChange() {},
    onRemoved(id) { ++revision; rows.delete(id); },
  });
  const enableEditing = sectionEditor($('details', root));
  let revision = 0;
  let updating = false;

  function append(items) {
    for (const item of items) {
      if (rows.has(item.id)) continue;
      const row = gearRow(item);
      rows.set(item.id, row);
      list.append(row);
    }
  }
  const showAdd = listEntry(root, {
    message,
    async save(draft) {
      const item = await api('/gear', { method: 'POST', body: draft });
      append([item]);
      void refresh('Spoločná vec je pridaná.');
    },
  });

  async function refresh(success = '', error = false) {
    const requested = ++revision;
    try {
      const { data, signedIn } = await loadGroup(api, token);
      const canAdd = Array.isArray(data.customItems);
      const additions = canAdd ? data.customItems : await savedAdditions(api, ['packing-gear']).catch(() => []);
      if (requested !== revision) return;
      append(additions);
      for (const id of data.removedItems ?? []) {
        rows.get(id)?.remove();
        rows.delete(id);
      }
      const taken = new Map(data.items.map((row) => [row.item, row]));
      for (const [id, row] of rows) {
        const item = taken.get(id);
        const button = $('[data-gear-action]', row);
        $('[data-gear-person]', row).textContent = item ? item.name : 'Voľné';
        button.textContent = item?.mine ? 'Uvoľniť' : 'Prinesiem';
        button.setAttribute('aria-label', `${button.textContent} ${$('strong', row).textContent}`);
        button.dataset.take = String(!item);
        button.hidden = !signedIn || Boolean(item && !item.mine);
        button.disabled = updating;
        if (signedIn && Array.isArray(data.hiddenItems)) removable.add(row, id, $('strong', row).textContent);
      }
      removable.setHidden(data.hiddenItems ?? []);
      enableEditing(signedIn && Array.isArray(data.hiddenItems));
      signIn.hidden = signedIn;
      showAdd(signedIn && canAdd);
      message(status, success || (signedIn && !canAdd ? 'Pridávanie spoločných vecí čaká na aktualizáciu úložiska.' : ''), error);
    } catch (failure) { if (requested === revision) message(status, failure.message, true); }
  }

  if (!hasBackend) { message(status, 'Úložisko je nedostupné.', true); return; }
  root.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-gear-action]');
    if (!action || updating) return;
    const row = action.closest('[data-gear-item]');
    updating = true;
    const take = action.dataset.take === 'true';
    for (const item of rows.values()) $('[data-gear-action]', item).disabled = true;
    let updateStatus = take ? 'Vec je priradená k tvojmu menu.' : 'Vec je opäť voľná.';
    let error = false;
    try { await api('/gear', { method: 'PUT', body: { item: row.dataset.gearItem, take } }); }
    catch (failure) { updateStatus = failure.message; error = true; }
    updating = false;
    for (const item of rows.values()) $('[data-gear-action]', item).disabled = false;
    await refresh(updateStatus, error);
  });
  refresh();
  window.addEventListener('focus', () => { if (!updating) refresh(); });
}
