export function trashButton(label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'list-trash';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 10v7m4-7v7"/></svg>';
  button.hidden = true;
  return button;
}

export function sectionEditor(section) {
  const toggle = section.querySelector('[data-section-edit]');
  function setEditing(editing) {
    section.toggleAttribute('data-editing', editing);
    toggle.textContent = editing ? 'Hotovo' : 'Upraviť';
    toggle.setAttribute('aria-pressed', String(editing));
    for (const button of section.querySelectorAll('.list-trash')) button.hidden = !editing;
  }
  toggle.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (section instanceof HTMLDetailsElement) section.open = true;
    setEditing(!section.hasAttribute('data-editing'));
  });
  return (enabled) => {
    toggle.hidden = !enabled;
    if (!enabled) setEditing(false);
  };
}
