const paths = {
  mountain: '<path d="m2 19 6-9 3 4 4-8 7 13H2Z"/><path d="m12.5 11 2.5 2 2-1"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 5h3m4 0h3"/>',
  house: '<path d="m2 11 10-8 10 8M5 10v10h14V10m-9 10v-6h4v6"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  navigation: '<path d="m21 3-7 18-3-8-8-3 18-7Z"/>',
  food: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18m13 0V3c-3 1-5 4-5 7v3h5"/>',
  cloud: '<path d="M5 18a4 4 0 1 1 1-7.9 6 6 0 0 1 11.6 1A3.5 3.5 0 1 1 18 18H5Z"/>',
  camera: '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="m16 10 5-3v10l-5-3"/>',
  checklist: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  profile: '<circle cx="12" cy="8" r="3.5"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  more: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  external: '<path d="M6 18 18 6M8 6h10v10"/>',
  moon: '<path d="M20.7 14.2A8.7 8.7 0 0 1 9.8 3.3 8.9 8.9 0 1 0 20.7 14.2Z"/>',
  sun: '<circle cx="12" cy="12" r="3.7"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M8.5 4l3.5 2 3.5-2M8.5 20l3.5-2 3.5 2"/><path class="snow-off-slash" d="m4 4 16 16"/>',
  car: '<path d="m5 8 2-4h10l2 4m-15 9v3m16-3v3M5 13h2m10 0h2"/><rect x="3" y="8" width="18" height="9" rx="3"/>',
  bed: '<path d="M3 20V5m18 15v-7a3 3 0 0 0-3-3h-7v7M3 17h18M3 10h5a3 3 0 0 1 3 3"/><path d="M3 10V8"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1"/><path d="m4 17 5-4 3 2 4-5 5 5"/>',
};

export const icon = (name, attributes = '') =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${attributes ? ` ${attributes}` : ''}>${paths[name]}</svg>`;
