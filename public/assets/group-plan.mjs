const $ = (selector, root) => root.querySelector(selector);

async function loadGroup(api, path, account) {
  try { return { data: await api(path), signedIn: Boolean(account) }; }
  catch (error) {
    if (error.status !== 401) throw error;
    return { data: await api(path, { credential: '' }), signedIn: false };
  }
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
