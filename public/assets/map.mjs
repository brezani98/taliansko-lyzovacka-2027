const $ = (selector, root = document) => root.querySelector(selector);
const roomKey = 'taliansko-map-room';
const accountKey = 'taliansko-2027-account';

function nameLabel(name) {
  const label = document.createElement('span');
  label.textContent = name;
  return label;
}

function getPosition() {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, {
    enableHighAccuracy: true, maximumAge: 8000, timeout: 8500,
  }));
}

export function mapPage() {
  const buttons = [...document.querySelectorAll('[data-piste-select]')];
  const maps = [...document.querySelectorAll('[data-piste-map]')];
  function showPiste(id) {
    for (const map of maps) map.hidden = map.dataset.pisteMap !== id;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.pisteSelect === id));
  }
  function showLinkedPiste() {
    const linked = maps.find((map) => `#${map.id}` === location.hash);
    if (!linked) return false;
    showPiste(linked.dataset.pisteMap);
    requestAnimationFrame(() => {
      const top = linked.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top - $('.site-header').offsetHeight - 16);
    });
    return true;
  }
  $('[data-piste-switch]').hidden = false;
  for (const button of buttons) button.addEventListener('click', () => showPiste(button.dataset.pisteSelect));
  if (!showLinkedPiste()) showPiste(maps[0].dataset.pisteMap);
  window.addEventListener('hashchange', showLinkedPiste);
  destinationLinks();
}

export function destinationLinks() {
  const { userAgent, platform, maxTouchPoints } = navigator;
  const android = /Android/i.test(userAgent);
  const appleMobile = /iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  for (const link of document.querySelectorAll('[data-destination]')) {
    const { destination, destinationName } = link.dataset;
    if (android) link.href = `geo:${destination}?q=${encodeURIComponent(`${destination} (${destinationName})`)}`;
    else if (appleMobile) link.href = `https://maps.apple.com/directions?${new URLSearchParams({ destination, mode: 'driving' })}`;
  }
}

export function groupMap(root, { api, token, hasBackend, message }) {
  const mapNode = $('[data-map-canvas]', root);
  const mapStatus = $('[data-tile-status]', root);
  const status = $('[data-map-message]', root);
  const form = $('[data-map-join]', root);
  const controls = $('[data-map-controls]', root);
  const toggle = $('[data-location-toggle]', root);
  const people = $('[data-positions]', root);
  const places = JSON.parse(root.dataset.places);
  const views = [...root.querySelectorAll('[data-view]')];
  const modes = [...root.querySelectorAll('[data-map-mode]')];
  const panels = [...root.querySelectorAll('[data-map-mode-panel]')];
  let mode = 'mapy';
  let pointsShown = () => {};
  function setMode(value) {
    if (mode === value) return;
    mode = value;
    modes.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mapMode === mode)));
    panels.forEach((panel) => { panel.hidden = panel.dataset.mapModePanel !== mode; });
    if (mode === 'points') pointsShown();
  }
  modes.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.mapMode)));
  $('[data-show-group-map]', root).addEventListener('click', () => {
    setMode('points');
    $('#mapa-okolia', root).scrollIntoView({ block: 'start' });
  });
  const L = window.L;
  if (!L) {
    mapStatus.hidden = false;
    mapNode.hidden = true;
    views.forEach((button) => { button.disabled = true; });
    return;
  }

  const map = L.map(mapNode, { scrollWheelZoom: false, fadeAnimation: false, maxZoom: 18, minZoom: 7 });
  map.zoomControl.getContainer().querySelector('.leaflet-control-zoom-in').setAttribute('aria-label', 'Priblížiť mapu');
  map.zoomControl.getContainer().querySelector('.leaflet-control-zoom-out').setAttribute('aria-label', 'Vzdialiť mapu');
  const mapyApi = $('meta[name="trip-api"]').content;
  const osmCopyright = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const osm = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: osmCopyright });
  const mapyLayer = (style) => L.tileLayer(`${mapyApi}/api/map-tiles/${style}/256/{z}/{x}/{y}`, {
      crossOrigin: true,
      attribution: '<a href="https://mapy.com/"><img alt="Mapy.com" src="https://api.mapy.com/img/api/logo.svg"></a> <a href="https://api.mapy.com/copyright">© Seznam.cz a.s. a další</a>',
    });
  let baseMap = mapyApi ? mapyLayer('winter') : osm();
  const styleControls = $('[data-map-style-controls]', root);
  const mapyStatus = $('[data-mapy-status]', root);
  const mapyLink = $('[data-mapy-link]', root);
  if (mapyApi) styleControls.hidden = false;
  function monitorTiles() {
    const layer = baseMap;
    let tilesLoaded = false;
    layer.on('tileload', () => {
      if (layer !== baseMap) return;
      tilesLoaded = true;
      mapStatus.hidden = true;
      if (layer !== osmLayer && mapyApi) {
        mapyStatus.hidden = true;
        map.attributionControl.getContainer().classList.add('mapy-attribution');
      } else map.attributionControl.getContainer().classList.remove('mapy-attribution');
    });
    layer.on('load', () => {
      if (layer !== baseMap || tilesLoaded) return;
      if (mapyApi && layer !== osmLayer) {
        mapyStatus.hidden = false;
        layer.remove();
        osmLayer = baseMap = osm();
        monitorTiles();
      } else mapStatus.hidden = false;
    });
    layer.addTo(map);
  }
  let osmLayer = mapyApi ? null : baseMap;
  for (const button of styleControls.querySelectorAll('[data-map-style]')) {
    button.addEventListener('click', () => {
      if (!mapyApi) return;
      styleControls.querySelectorAll('[data-map-style]').forEach((item) =>
        item.setAttribute('aria-pressed', String(item === button)));
      baseMap.remove();
      baseMap = mapyLayer(button.dataset.mapStyle);
      monitorTiles();
    });
  }
  function showPistes() {
    fetch(new URL('./strediska.geojson', import.meta.url)).then((response) => {
      if (!response.ok) throw new Error('Dáta zjazdoviek nedostupné.');
      return response.json();
    }).then((data) => {
      const style = getComputedStyle(root);
      const severity = { easy: '--piste-easy', intermediate: '--piste-mid', advanced: '--piste-hard', expert: '--piste-hard' };
      L.geoJSON(data, {
        attribution: 'Trate: <a href="https://www.openskidata.org/#license">OpenSkiData / OpenSkiMap.org, © OpenStreetMap (ODbL), Skimap.org, Who’s On First, © Mapterhorn</a>', interactive: false,
        style({ properties }) {
          const color = properties.lift ? '--piste-lift' : severity[properties.level] ?? '--piste-unknown';
          return { color: style.getPropertyValue(color).trim(), weight: properties.lift ? 2 : 3, dashArray: properties.lift ? '5 5' : undefined };
        },
      }).addTo(map);
      $('[data-map-legend]', root).hidden = false;
    }).catch(() => { /* Official winter maps remain available through the links. */ });
  }
  monitorTiles();
  showPistes();

  const bounds = L.latLngBounds(places.map(({ coordinates }) => coordinates));
  const showArea = () => map.fitBounds(bounds, { padding: [32, 38] });
  pointsShown = () => { map.invalidateSize(); showArea(); };
  const markers = new Map(places.map(({ id, name, coordinates, place }) => {
    const kind = id === 'stay' || id === 'apreski' ? ` ${id}-pin` : '';
    const popup = nameLabel(name);
    if (id === 'apreski') popup.append(document.createElement('br'), document.createTextNode(place));
    const marker = L.marker(coordinates, {
      icon: L.divIcon({ className: `map-pin${kind}`, iconSize: [25, 30], iconAnchor: [12, 28] }),
      title: name,
      alt: name,
      zIndexOffset: id === 'apreski' ? -30 : 0,
    }).bindTooltip(nameLabel(id === 'stay' ? 'Ubytovanie' : name), {
      permanent: id !== 'apreski', direction: 'top', offset: [0, -27], className: 'map-pin-label',
    }).bindPopup(popup, { offset: [0, -24] }).addTo(map);
    return [id, marker];
  }));
  if (mode === 'points') showArea();
  else map.setView([46.446, 13.50], 11);
  function showPlace(id) {
    setMode('points');
    views.forEach((view) => view.setAttribute('aria-pressed', String(view.dataset.view === id)));
    const marker = markers.get(id);
    const point = places.find((place) => place.id === id);
    const [lat, lon] = point?.coordinates ?? [46.446, 13.50];
    mapyLink.href = 'https://mapy.com/fnc/v1/showmap?' + new URLSearchParams({
      mapset: 'winter', center: `${lon},${lat}`, zoom: point ? '14' : '11', marker: String(Boolean(point)),
    });
    if (!marker) {
      map.closePopup();
      showArea();
      return;
    }
    map.setView(marker.getLatLng(), id === 'apreski' ? 17 : 14, { animate: false });
    marker.openPopup();
  }
  function showLinkedPlace() {
    if (location.hash === '#apreski') showPlace('apreski');
  }
  for (const button of views) button.addEventListener('click', () => showPlace(button.dataset.view));
  window.addEventListener('hashchange', showLinkedPlace);
  showLinkedPlace();
  const liveMarkers = L.layerGroup().addTo(map);

  let code = '';
  let activeShare = '';
  let published = false;
  let sendTimer;
  let readTimer;
  let pendingWrite = Promise.resolve();
  let groupVersion = 0;
  const request = (options = {}, room = code) => api('/locations', { ...options, headers: { 'X-Trip-Map-Code': room } });

  function render({ me, positions }) {
    liveMarkers.clearLayers();
    people.replaceChildren();
    for (const { id, name, latitude, longitude, accuracy } of positions) {
      const title = id === me ? `${name} (ty)` : name;
      const coordinates = [latitude, longitude];
      const marker = L.circleMarker(coordinates, { radius: 8, className: 'person-dot' })
        .bindTooltip(nameLabel(title), { direction: 'top', offset: [0, -7] }).addTo(liveMarkers);
      const person = document.createElement('li');
      const center = document.createElement('button');
      center.type = 'button';
      center.className = 'plain-button';
      center.textContent = title;
      const precision = document.createElement('span');
      precision.textContent = `±${accuracy} m`;
      center.addEventListener('click', () => { map.setView(coordinates, 15); marker.openTooltip(); });
      person.append(center, precision);
      people.append(person);
    }
    if (!positions.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Zatiaľ nikto nezdieľa polohu.';
      people.append(empty);
    }
  }

  async function refresh() {
    if (!code || document.hidden) return;
    const version = groupVersion;
    try {
      const data = await request();
      if (version === groupVersion && !document.hidden) render(data);
    } catch (error) {
      if (version !== groupVersion) return;
      liveMarkers.clearLayers();
      people.replaceChildren();
      if (error.status === 401 || error.status === 403) await leave();
      message(status, error.message, true);
    } finally {
      if (version === groupVersion && !document.hidden) readTimer = setTimeout(refresh, 12000);
    }
  }

  async function stop() {
    clearTimeout(sendTimer);
    if (!activeShare) return;
    const share = activeShare;
    const room = code;
    const wasPending = pendingWrite;
    activeShare = '';
    published = false;
    toggle.textContent = 'Zdieľať moju polohu';
    toggle.disabled = true;
    message(status, 'Zdieľanie je vypnuté.');
    await wasPending.catch(() => {});
    try { await request({ method: 'DELETE', body: { share }, keepalive: true }, room); }
    catch { /* The marker also expires automatically without an update. */ }
    finally { toggle.disabled = false; }
  }

  async function pulse(share) {
    try {
      const { coords } = await getPosition();
      if (activeShare !== share || document.hidden) return;
      pendingWrite = request({ method: published ? 'PUT' : 'POST', body: {
        share, latitude: coords.latitude, longitude: coords.longitude, accuracy: Math.ceil(coords.accuracy),
      } });
      await pendingWrite;
      if (activeShare !== share) return;
      if (!published) {
        published = true;
        message(status, 'Poloha sa zdieľa.');
        clearTimeout(readTimer);
        refresh();
      }
      sendTimer = setTimeout(() => pulse(share), 13000);
    } catch (error) {
      if (activeShare !== share) return;
      await stop();
      const detail = error.code === 1 ? 'Prehliadač nedovolil prístup k polohe.'
        : error.code ? 'Polohu sa nepodarilo zistiť. Skús to znova na mieste s lepším signálom.' : error.message;
      message(status, detail, true);
    }
  }

  async function leave() {
    groupVersion += 1;
    clearTimeout(readTimer);
    await stop();
    code = '';
    try { sessionStorage.removeItem(roomKey); } catch { /* Storage is optional. */ }
    controls.hidden = true;
    form.hidden = false;
    liveMarkers.clearLayers();
    people.replaceChildren();
  }

  async function join(room) {
    const data = await request({}, room);
    code = room;
    groupVersion += 1;
    try { sessionStorage.setItem(roomKey, code); } catch { /* The current tab can still use the map. */ }
    form.reset();
    form.hidden = true;
    controls.hidden = false;
    message(status, 'Mapa skupiny je otvorená.');
    render(data);
    setMode('points');
    if (!document.hidden) readTimer = setTimeout(refresh, 12000);
  }

  if (!hasBackend) { message(status, 'Živé polohy ešte nemajú pripojené úložisko.'); return; }
  if (!token) { $('[data-map-sign-in]', root).hidden = false; return; }
  form.hidden = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('button', form);
    button.disabled = true;
    try { await join(form.elements.code.value.trim()); }
    catch (error) { message(status, error.message, true); }
    finally { button.disabled = false; }
  });
  $('[data-map-leave]', root).addEventListener('click', async () => { await leave(); message(status, 'Mapa skupiny je zavretá.'); });
  toggle.addEventListener('click', async () => {
    if (activeShare) { await stop(); clearTimeout(readTimer); refresh(); return; }
    if (!navigator.geolocation || !window.isSecureContext) {
      message(status, 'Tento prehliadač nemá prístup k zisťovaniu polohy.', true);
      return;
    }
    activeShare = crypto.randomUUID();
    toggle.textContent = 'Zastaviť zdieľanie';
    message(status, 'Zisťujem polohu. Potvrď prístup v prehliadači.');
    pulse(activeShare);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(readTimer);
      stop();
    } else refresh();
  });
  window.addEventListener('pagehide', stop);
  window.addEventListener('storage', (event) => { if (event.key === accountKey && event.newValue !== token) leave(); });
  try {
    const remembered = sessionStorage.getItem(roomKey);
    if (remembered) join(remembered).catch(() => sessionStorage.removeItem(roomKey));
  } catch { /* Storage is optional. */ }
}
