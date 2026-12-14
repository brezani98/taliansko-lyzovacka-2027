const $ = (selector, root) => root.querySelector(selector);
const formKey = ({ day, meal }) => `${day}:${meal}`;

async function loadGroup(api, path, account) {
  try { return { data: await api(path), signedIn: Boolean(account) }; }
  catch (error) {
    if (error.status !== 401) throw error;
    return { data: await api(path, { credential: '' }), signedIn: false };
  }
}

export function meals(root, { api, token, hasBackend, message }) {
  const status = $('[data-meal-status]', root);
  const signIn = $('[data-meal-login]', root);
  const forms = [...root.querySelectorAll('[data-meal-vote]')];
  const pizza = $('[data-pizza-result]', root);
  let revision = 0;
  let updating = false;

  async function refresh(success = '') {
    const requested = ++revision;
    try {
      const { data, signedIn } = await loadGroup(api, '/meals', token);
      if (requested !== revision) return;
      const mine = new Map(data.mine.map((vote) => [formKey(vote), vote.choice]));
      const totals = new Map();
      for (const vote of data.totals) {
        const key = formKey(vote);
        const group = totals.get(key) ?? [];
        group.push(vote);
        totals.set(key, group);
      }
      for (const form of forms) {
        const select = form.elements.choice;
        const key = formKey(form.dataset);
        select.value = mine.get(key) ?? '';
        select.disabled = !signedIn || updating;
        const votes = (totals.get(key) ?? []).sort((first, second) => second.votes - first.votes);
        const lines = votes.map(({ choice, votes: total }) => `${select.querySelector(`option[value="${choice}"]`)?.textContent ?? choice} (${total})`);
        const summary = $('[data-meal-result]', form);
        summary.textContent = lines.length ? lines.join(' · ') : 'Zatiaľ bez hlasov.';
      }
      const pizzaDays = data.totals.filter(({ choice, meal }) => choice === 'pizza' && meal === 'dinner')
        .sort((a, b) => b.votes - a.votes || a.day.localeCompare(b.day)).slice(0, 2);
      if (pizzaDays.length) {
        const date = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });
        pizza.textContent = `Podľa hlasov vedie pizza ${pizzaDays.map(({ day }) => date.format(new Date(`${day}T12:00:00Z`))).join(' alebo ')}.`;
      } else pizza.textContent = 'Predbežný výber na pizzu je 9. alebo 11. februára.';
      signIn.hidden = signedIn;
      message(status, success);
    } catch (error) { message(status, error.message, true); }
  }

  if (!hasBackend) {
    message(status, 'Jedálny plán si môžeš prezrieť. Hlasovanie začne po pripojení spoločného úložiska.');
    return;
  }
  for (const form of forms) form.elements.choice.addEventListener('change', async () => {
    updating = true;
    const choice = form.elements.choice.value;
    forms.forEach((item) => { item.elements.choice.disabled = true; });
    message(status, 'Ukladám výber…');
    let updateStatus = 'Hlas je uložený.';
    let error = false;
    try { await api('/meals', { method: 'PUT', body: { ...form.dataset, choice } }); }
    catch (failure) { updateStatus = failure.message; error = true; }
    updating = false;
    await refresh(updateStatus);
    if (error && status.textContent === updateStatus) message(status, updateStatus, true);
  });
  refresh();
  document.addEventListener('trip-content-change', ({ detail }) => { if (!updating && detail.kind === 'meal') refresh(); });
  window.addEventListener('focus', () => { if (!updating) refresh(); });
}

export function gear(root, { api, token, hasBackend, message }) {
  const status = $('[data-gear-status]', root);
  const signIn = $('[data-gear-login]', root);
  const rows = () => [...root.querySelectorAll('[data-gear-item]')];
  let revision = 0;
  let updating = false;

  async function refresh(success = '') {
    const requested = ++revision;
    try {
      const { data, signedIn } = await loadGroup(api, '/gear', token);
      if (requested !== revision) return;
      const taken = new Map(data.items.map((row) => [row.item, row]));
      for (const row of rows()) {
        const item = taken.get(row.dataset.gearItem);
        const button = $('[data-gear-action]', row);
        $('[data-gear-person]', row).textContent = item ? item.name : 'Voľné';
        button.textContent = item?.mine ? 'Uvoľniť' : 'Prinesiem';
        button.setAttribute('aria-label', `${button.textContent} ${$('strong', row).textContent}`);
        button.dataset.take = String(!item);
        button.hidden = !signedIn || Boolean(item && !item.mine);
        button.disabled = updating;
      }
      signIn.hidden = signedIn;
      message(status, success);
    } catch (error) { message(status, error.message, true); }
  }

  if (!hasBackend) { message(status, 'Prihlasovanie k veciam začne po pripojení spoločného úložiska.'); return; }
  root.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-gear-action]');
    if (!action || updating) return;
    const row = action.closest('[data-gear-item]');
    updating = true;
    const take = action.dataset.take === 'true';
    rows().forEach((item) => { $('[data-gear-action]', item).disabled = true; });
    let updateStatus = take ? 'Vec je priradená k tvojmu menu.' : 'Vec je opäť voľná.';
    let error = false;
    try { await api('/gear', { method: 'PUT', body: { item: row.dataset.gearItem, take } }); }
    catch (failure) { updateStatus = failure.message; error = true; }
    updating = false;
    await refresh(updateStatus);
    if (error && status.textContent === updateStatus) message(status, updateStatus, true);
  });
  refresh();
  document.addEventListener('trip-content-change', ({ detail }) => { if (!updating && detail.kind === 'gear') refresh(); });
  window.addEventListener('focus', () => { if (!updating) refresh(); });
}
