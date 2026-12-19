const dialog = document.querySelector('.stay-photo-dialog');
const image = dialog.querySelector('img');
let previousLink;

for (const link of document.querySelectorAll('[data-stay-photo]')) {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !dialog.showModal) return;
    event.preventDefault();
    previousLink = link;
    image.alt = link.querySelector('img').alt;
    image.src = link.href;
    dialog.showModal();
  });
}

dialog.querySelector('[data-photo-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) {
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  }
});
dialog.addEventListener('close', () => previousLink?.focus());
