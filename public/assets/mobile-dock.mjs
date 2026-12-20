const mobile = matchMedia('(max-width: 44rem)');
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root) => [...root.querySelectorAll(selector)];
const paths = {
  sliders: '<path d="M4 7h10m4 0h2M4 17h2m4 0h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  cloud: '<path d="M6 17a4 4 0 0 1 0-8 6 6 0 0 1 11-2 5 5 0 0 1 1 10H6Z"/>',
  ticket: '<path d="M3 8V5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4V8Zm12-3v3m0 3v2m0 3v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  navigation: '<path d="m3 11 18-8-8 18-2-8-8-2Z"/>',
  mountain: '<path d="m2 19 7-13 5 9 3-5 5 9H2Z"/>',
  house: '<path d="m3 10 9-7 9 7v11h-7v-7h-4v7H3V10Z"/>',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'icon' })) svg.setAttribute(key, value);
  svg.innerHTML = paths[name];
  return svg;
}
function button(label, callback, symbol, css = '') {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = css;
  if (symbol) el.append(icon(symbol));
  const span = document.createElement('span');
  span.textContent = label;
  el.append(span);
  el.addEventListener('click', callback);
  return el;
}
function visible(el) { return !el.closest('[hidden]'); }
function labelOf(el) { return el.getAttribute('aria-label') || el.textContent.trim(); }

export function mobileDock() {
  const page = document.body.dataset.page;
  const config = {
    weather: { root: '[data-forecast]', symbol: 'cloud', title: 'Nastavenia predpovede' },
    map: { root: '[data-group-map]', symbol: 'map', title: 'Mapa a navigácia' },
    skipasses: { root: '[data-skipass-picker]', symbol: 'ticket', title: 'Výber skipasu' },
    expenses: { root: '[data-expense-page]', symbol: 'plus', title: 'Vyúčtovanie' },
    expenseNew: { root: '[data-expense-page]', symbol: 'check', title: 'Výdavok' },
  }[page];
  if (!config) return;
  const root = $(config.root);
  if (!root) return;

  const dock = document.createElement('nav');
  dock.className = 'mobile-dock';
  dock.setAttribute('aria-label', 'Ovládanie stránky');
  const dialog = document.createElement('dialog');
  dialog.className = 'mobile-sheet';
  dialog.setAttribute('aria-labelledby', 'mobile-sheet-title');
  const heading = document.createElement('h2');
  heading.id = 'mobile-sheet-title';
  heading.textContent = config.title;
  const close = button('Zavrieť', () => dialog.close(), 'close', 'sheet-close');
  const head = document.createElement('div');
  head.className = 'sheet-head';
  head.append(heading, close);
  const content = document.createElement('div');
  content.className = 'sheet-content';
  dialog.append(head, content);
  document.body.append(dock, dialog);

  const trigger = button('', () => { fill(); dialog.showModal(); }, ['weather', 'map'].includes(page) ? 'sliders' : config.symbol, 'dock-trigger');
  trigger.setAttribute('aria-haspopup', 'dialog');
  const summary = document.createElement('span');
  summary.className = 'dock-summary';
  trigger.lastElementChild.replaceWith(summary);
  const title = document.createElement('strong');
  const subtitle = document.createElement('small');
  summary.append(title, subtitle);
  const context = document.createElement('p');
  context.className = 'mobile-context';
  if (page === 'weather') $('.weather-forecast', root).prepend(context);
  const anchor = (label, selector, symbol) => {
    const link = button(label, () => {
      dialog.close();
      const target = $(selector);
      if (target) {
        if (target.tagName === 'DETAILS') target.open = true;
        const disclosure = $('details.map-disclosure', target);
        if (disclosure) disclosure.open = true;
        target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }
    }, symbol, 'sheet-option');
    return link;
  };
  function group(label, controls) {
    if (!controls.length) return;
    const section = document.createElement('section');
    section.className = 'sheet-group';
    const name = document.createElement('h3');
    name.textContent = label;
    const row = document.createElement('div');
    row.className = 'sheet-options';
    for (const original of controls) {
      if (original.tagName === 'SELECT') {
        const select = document.createElement('select');
        select.setAttribute('aria-label', label);
        select.append(...[...original.options].map((option) => option.cloneNode(true)));
        select.value = original.value;
        select.addEventListener('change', () => {
          original.value = select.value;
          original.dispatchEvent(new Event('change', { bubbles: true }));
          update();
        });
        row.append(select);
        continue;
      }
      const option = button(labelOf(original), () => {
        const index = [...row.children].indexOf(option);
        const groupIndex = [...content.querySelectorAll('.sheet-group')].indexOf(section);
        original.click();
        update();
        fill();
        content.querySelectorAll('.sheet-group')[groupIndex]?.querySelector('.sheet-options')?.children[index]?.focus();
      }, null, 'sheet-option');
      option.setAttribute('aria-pressed', original.getAttribute('aria-pressed') ?? 'false');
      row.append(option);
    }
    section.append(name, row);
    content.append(section);
  }
  function fill() {
    content.replaceChildren();
    if (page === 'weather') {
      group('Lokalita', $$( '[data-weather-location]', root));
      const stations = $('[data-weather-stations]', root);
      if (!stations.hidden) group('Stanica', $$( '[data-weather-station]', root));
      group('Predpoveď', $$( '[data-weather-period]', root));
    } else if (page === 'map') {
      group('Zobrazenie mapy', $$( '[data-map-mode]', root));
      group('Zobraziť na mape', $$( '[data-view]', root));
      const links = document.createElement('section');
      links.className = 'sheet-group';
      const name = document.createElement('h3');
      name.textContent = 'Ďalšie časti';
      links.append(name, anchor('Navigácia', '#navigacia', 'navigation'), anchor('Mapa skupiny', '#skupina', 'map'), anchor('Zjazdovky', '#zjazdovky', 'ticket'));
      content.append(links);
    } else if (page === 'skipasses') {
      group('Zobrazenie', $$( '[data-skipass-view-button]', root));
      if (!$('[data-skipass-view="selection"]', root).hidden) {
        for (const controls of $$( '[data-skipass-controls]', root).filter(visible)) {
          const options = $$( 'button, select', controls);
          const label = controls.getAttribute('aria-label') || $('span', controls)?.textContent || 'Výber';
          group(label, options);
        }
      }
    }
  }
  function update() {
    if (!mobile.matches) {
      dock.hidden = true;
      document.body.classList.remove('has-mobile-dock');
      if (dialog.open) dialog.close();
      return;
    }
    const focusedKey = dock.contains(document.activeElement) ? document.activeElement.dataset.dockKey : '';
    dock.replaceChildren();
    function quickChoice(original, label, symbol, key) {
      const choice = button(label, () => original.click(), symbol, 'dock-choice');
      choice.dataset.dockKey = key;
      choice.setAttribute('aria-label', labelOf(original));
      choice.setAttribute('aria-pressed', original.getAttribute('aria-pressed'));
      dock.append(choice);
    }
    let active = true;
    if (page === 'weather') {
      const location = $('[data-weather-location][aria-pressed="true"]', root);
      title.textContent = 'Počasie';
      subtitle.textContent = labelOf(location);
      context.textContent = labelOf(location);
      for (const card of $$( '[data-weather-location]', root)) {
        quickChoice(card, labelOf(card), card.dataset.weatherLocation === 'cave-del-predil' ? 'house' : 'mountain', card.dataset.weatherLocation);
      }
    } else if (page === 'map') {
      const view = $('[data-view][aria-pressed="true"]', root);
      title.textContent = 'Mapa';
      subtitle.textContent = view.textContent.trim();
      for (const id of ['all', 'sella-nevea', 'tarvisio']) {
        const choice = $('[data-view="' + id + '"]', root);
        if (choice) quickChoice(choice, id === 'all' ? 'Oblasť' : labelOf(choice), id === 'all' ? 'map' : 'mountain', id);
      }
    } else if (page === 'skipasses') {
      title.textContent = 'Skipasy';
      const view = $('[data-skipass-view-button][aria-pressed="true"]', root);
      const period = $('[data-skipass-period][aria-pressed="true"]', root);
      subtitle.textContent = view?.dataset.skipassViewButton === 'selection' ? 'Výber vstupu · ' + period.textContent.trim() : 'Cenník';
    } else if (page === 'expenses') {
      active = !$('[data-expense-overview]', root).hidden;
      if (active) {
        const link = $('.expense-add', root);
        const add = document.createElement('a');
        add.href = link.href;
        add.className = 'dock-primary';
        add.append(icon('plus'), document.createTextNode('Pridať výdavok'));
        dock.append(add);
      }
    } else if (page === 'expenseNew') {
      active = !$('[data-expense-editor]', root).hidden;
      if (active) {
        const cancel = button('Späť', () => $('[data-expense-cancel]', root).click(), 'back', 'dock-cancel');
        const save = button('Uložiť', () => $('[data-expense-form] button[type="submit"]', root).click(), 'check', 'dock-primary');
        save.disabled = $('[data-expense-form] button[type="submit"]', root).disabled;
        dock.append(cancel, save);
      }
    }
    if (active && !page.startsWith('expense')) {
      const compact = page === 'weather' || page === 'map';
      trigger.classList.toggle('dock-more', compact);
      trigger.dataset.dockKey = 'settings';
      trigger.setAttribute('aria-label', config.title);
      dock.append(trigger);
    }
    dock.hidden = !active;
    document.body.classList.toggle('has-mobile-dock', active);
    if (focusedKey) dock.querySelector('[data-dock-key="' + focusedKey + '"]')?.focus({ preventScroll: true });
  }
  if (page === 'map') {
    const nav = $('#navigacia');
    const map = $('[data-group-map]');
    const placeholder = document.createComment('navigation position');
    nav.before(placeholder);
    const disclosures = [nav, $('#skupina')].map((section) => {
      const heading = $('h2', section);
      const details = document.createElement('details');
      details.className = 'map-disclosure';
      const summary = document.createElement('summary');
      summary.textContent = heading.textContent;
      details.append(summary);
      for (const child of [...section.children]) if (child !== heading) details.append(child);
      section.append(details);
      return details;
    });
    function arrange() {
      disclosures.forEach((details) => { details.open = !mobile.matches; });
      if (mobile.matches) map.after(nav);
      else placeholder.after(nav);
    }
    mobile.addEventListener('change', arrange);
    arrange();
  }
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right) dialog.close();
    }
  });
  const observer = new MutationObserver(update);
  observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-pressed', 'disabled'] });
  mobile.addEventListener('change', update);
  update();
}
