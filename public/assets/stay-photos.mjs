const dialog = document.querySelector('.stay-photo-dialog');
const view = dialog.querySelector('.stay-photo-view');
const image = view.querySelector('img');
const zoom = dialog.querySelector('[data-photo-zoom]');
let previousLink;

function resetZoom() {
  view.removeAttribute('data-zoomed');
  image.style.removeProperty('width');
  zoom.textContent = 'Priblížiť';
  view.scrollTo(0, 0);
}

for (const link of document.querySelectorAll('[data-stay-photo]')) {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !dialog.showModal) return;
    event.preventDefault();
    previousLink = link;
    image.alt = link.querySelector('img').alt;
    image.src = link.href;
    resetZoom();
    dialog.showModal();
  });
}

zoom.addEventListener('click', () => {
  if (view.hasAttribute('data-zoomed')) {
    resetZoom();
    return;
  }
  if (!image.complete || !image.naturalWidth) return;
  image.style.width = `${Math.round(image.getBoundingClientRect().width * 2)}px`;
  view.setAttribute('data-zoomed', '');
  zoom.textContent = 'Oddialiť';
  view.scrollTo((view.scrollWidth - view.clientWidth) / 2, (view.scrollHeight - view.clientHeight) / 2);
});

dialog.querySelector('[data-photo-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  }
});
dialog.addEventListener('close', () => previousLink?.focus());
