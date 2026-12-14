const $ = (selector, root = document) => root.querySelector(selector);
const keyFor = (scope, id) => `${scope}/${id}`;

function node(tag, value = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = value;
  element.className = className;
  return element;
}

export async function sharedContent({ api, token, message }) {
  const toolbar = $('[data-shared-toolbar]');
  const scopes = [...document.querySelectorAll('[data-shared-scope]')];
  if (!toolbar || !scopes.length) return;
  const toggle = $('[data-shared-toggle]', toolbar);
  const status = $('[data-shared-status]', toolbar);
  const scopesQuery = encodeURIComponent([...new Set(scopes.map((scope) => scope.dataset.sharedScope))].join(','));
  const url = `/content?scopes=${scopesQuery}`;
  const originals = new Map();
  const records = new Map();
  const additions = new WeakMap();
  let canEdit = false;
  let editing = false;
  let draft;

  const dialog = node('dialog', '', 'shared-dialog');
  dialog.setAttribute('aria-labelledby', 'shared-dialog-title');
  dialog.innerHTML = `<form><h2 id="shared-dialog-title">Spoločný plán</h2>
    <label data-shared-name>Názov<input name="title" maxlength="160" required></label>
    <label data-shared-details>Text<textarea name="details" maxlength="1200" rows="4"></textarea></label>
    <p class="note" data-shared-feedback role="status"></p>
    <div class="actions"><button class="button" type="submit">Uložiť</button><button type="button" class="button button-secondary" data-shared-cancel>Zrušiť</button></div></form>`;
  document.body.append(dialog);
  const form = $('form', dialog);
  const save = $('button[type="submit"]', form);
  const feedback = $('[data-shared-feedback]', dialog);

  function applyMode() {
    toggle.setAttribute('aria-pressed', String(editing));
    toggle.textContent = editing ? 'Ukončiť úpravy' : 'Upraviť plán';
    for (const control of document.querySelectorAll('[data-shared-add], [data-shared-edit]')) control.hidden = !editing;
  }

  function open(scope, id, label = '') {
    const stored = records.get(keyFor(scope.dataset.sharedScope, id));
    const field = id?.startsWith('base-');
    const kind = scope.dataset.sharedKind;
    draft = { scope: scope.dataset.sharedScope, id: id ?? crypto.randomUUID(), revision: stored?.revision ?? 0 };
    form.reset();
    $('#shared-dialog-title', dialog).textContent = field ? label : stored ? 'Upraviť položku' : kind === 'meal' ? 'Pridať jedlo' : 'Pridať položku';
    $('[data-shared-name]', form).hidden = Boolean(field);
    form.elements.title.required = !field;
    $('[data-shared-details]', form).hidden = !field && kind !== 'notes';
    form.elements.details.required = Boolean(field);
    form.elements.title.value = field ? label : stored?.title ?? '';
    form.elements.details.value = stored?.details ?? originals.get(keyFor(draft.scope, draft.id)) ?? '';
    message(feedback, '');
    dialog.showModal();
    (field ? form.elements.details : form.elements.title).focus();
  }

  function editButton(scope, id, label) {
    const button = node('button', 'Upraviť', 'plain-button shared-edit');
    button.hidden = !editing;
    button.type = 'button';
    button.dataset.sharedEdit = '';
    button.setAttribute('aria-label', `Upraviť: ${label}`);
    button.addEventListener('click', (event) => { event.stopPropagation(); open(scope, id, label); });
    return button;
  }

  function syncMeals(scope, id, title) {
    const meal = scope.dataset.sharedScope.split('-')[1];
    for (const select of document.querySelectorAll(`[data-meal="${meal}"] select`)) {
      let option = [...select.options].find((item) => item.value === id);
      if (!option) { option = new Option(title, id); select.add(option); }
      else option.textContent = title;
    }
  }

  function addOrUpdate(scope, entry) {
    const { id, title, details } = entry;
    const kind = scope.dataset.sharedKind;
    const target = $('[data-shared-target]', scope) ?? $('[data-shared-list]', scope);
    if (!target) return;
    const rowById = additions.get(scope);
    let row = rowById.get(id);
    if (!row) {
      row = node('li');
      if (kind === 'packing') {
        const label = node('label');
        const choice = document.createElement('input');
        choice.type = 'checkbox';
        choice.value = id;
        choice.disabled = true;
        const text = node('span', title);
        text.dataset.sharedValue = '';
        label.append(choice, text);
        row.append(label);
      } else {
        const text = node(kind === 'meal' ? 'span' : 'strong', title);
        text.dataset.sharedValue = '';
        row.append(text);
      }
      if (kind === 'gear') {
        row.dataset.gearItem = id;
        const person = node('span', 'Voľné');
        person.dataset.gearPerson = '';
        const claim = node('button', 'Prinesiem', 'button button-secondary');
        claim.type = 'button';
        claim.dataset.gearAction = '';
        claim.hidden = true;
        row.append(person, claim);
      }
      if (kind === 'notes') {
        const description = node('p', details, 'shared-details');
        row.append(description);
      }
      if (canEdit) row.append(editButton(scope, id, title));
      rowById.set(id, row);
      target.append(row);
      target.hidden = false;
    }
    $('[data-shared-value]', row).textContent = title;
    const description = $('.shared-details', row);
    if (description) { description.textContent = details; description.hidden = !details; }
    const manage = $('[data-shared-edit]', row);
    if (manage) manage.setAttribute('aria-label', `Upraviť: ${title}`);
    if (kind === 'meal') syncMeals(scope, id, title);
  }

  function render(entries) {
    const touched = new Set();
    for (const record of entries) {
      const key = keyFor(record.scope, record.id);
      if ((records.get(key)?.revision ?? 0) >= record.revision) continue;
      records.set(key, record);
      for (const scope of scopes.filter((element) => element.dataset.sharedScope === record.scope)) {
        if (record.id.startsWith('base-')) {
          const field = $(`[data-shared-field="${record.id}"]`, scope);
          if (field) field.textContent = record.details;
          const mealOption = field?.closest('[data-meal-option]');
          if (mealOption) syncMeals(scope, mealOption.dataset.mealOption, record.details);
        } else addOrUpdate(scope, record);
        touched.add(scope.dataset.sharedKind);
      }
    }
    for (const kind of touched) document.dispatchEvent(new CustomEvent('trip-content-change', { detail: { kind } }));
  }

  async function refresh() {
    try { render((await api(url, { credential: '' })).entries); }
    catch (error) { if (canEdit) message(status, error.message, true); }
  }

  try { if (token) { await api('/me'); canEdit = true; } } catch { /* Visitors can still read group notes. */ }
  for (const scope of scopes) {
    additions.set(scope, new Map());
    for (const field of scope.querySelectorAll('[data-shared-field]')) {
      if (field.closest('[data-shared-scope]') !== scope) continue;
      const id = field.dataset.sharedField;
      originals.set(keyFor(scope.dataset.sharedScope, id), field.textContent);
      if (canEdit) (field.closest('label, summary') ?? field).after(editButton(scope, id, field.dataset.fieldLabel));
    }
    if (!canEdit) continue;
    const add = [...scope.querySelectorAll('[data-shared-add]')].find((button) => button.closest('[data-shared-scope]') === scope);
    if (add) {
      if (scope.dataset.sharedKind === 'meal') add.textContent = 'Pridať jedlo';
      add.addEventListener('click', () => open(scope));
    }
  }

  toolbar.hidden = !canEdit;
  toggle.addEventListener('click', () => {
    editing = !editing;
    applyMode();
    message(status, editing ? 'Vyber, čo chceš upraviť, alebo pridaj položku do sekcie.' : '');
  });
  $('[data-shared-cancel]', form).addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    message(feedback, 'Ukladám…');
    try {
      const record = await api('/content', {
        method: 'PUT', body: { ...draft, title: form.elements.title.value, details: form.elements.details.value },
      });
      render([record]);
      dialog.close();
      message(status, 'Zmena je uložená pre všetkých.');
    } catch (error) { message(feedback, error.message, true); }
    finally { save.disabled = false; }
  });
  await refresh();
  window.addEventListener('focus', refresh);
}
