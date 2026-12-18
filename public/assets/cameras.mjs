const refreshInterval = 5 * 60 * 1000;
const cameraDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' });
const cameraHour = new Intl.DateTimeFormat('sk-SK', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' });
const displayDate = new Intl.DateTimeFormat('sk-SK', { timeZone: 'UTC', day: 'numeric', month: 'numeric' });
// Local hours published in the Monte Lussari photo archive.
const tourispoHours = [23, 21, 19, 17, 15, 13, 11, 9, 8, 7, 5, 3, 1];

function priorDate(date, offset) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - offset);
  return day.toISOString().slice(0, 10);
}

async function panomaxFrames(id, date) {
  const response = await fetch(`https://api.panomax.com/1.0/cams/${id}/images/day/${date}`, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) return [];
  const { storage, images } = await response.json();
  if (!Number.isInteger(storage) || !Array.isArray(images)) return [];
  return images.filter(({ time, available }) => available && /^\d{2}:\d{2}:\d{2}$/.test(time)).map(({ time }) => ({
    date, time: time.slice(0, 5), panorama: true,
    src: `https://panodata${storage}.panomax.com/cams/${id}/${date.replaceAll('-', '/')}/${time.replaceAll(':', '-')}_reduced.jpg`,
  })).sort((a, b) => b.time.localeCompare(a.time));
}

function tourispoFrames(id, today, hour) {
  return [today, priorDate(today, 1), priorDate(today, 2)].flatMap((date) =>
    tourispoHours.filter((slot) => date !== today || slot <= hour).map((slot) => {
      const time = String(slot).padStart(2, '0');
      return {
        date, time: `${time}:00`, currentSlot: date === today && slot === hour,
        src: `https://archive.tourispo.com/${id}/${date.replaceAll('-', '/')}/${time}/archived_l.jpg`,
      };
    }));
}

async function loadPhoto(src) {
  const photo = new Image();
  photo.src = src;
  let timeout;
  try {
    await Promise.race([
      photo.decode(),
      new Promise((_, reject) => { timeout = setTimeout(reject, 6500); }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export function cameraTimeline(card) {
  const image = card.querySelector('img');
  const loading = card.querySelector('[data-camera-loading]');
  const error = card.querySelector('[data-camera-error]');
  const timeline = card.querySelector('[data-camera-timeline]');
  const status = card.querySelector('[data-camera-status]');
  const counter = card.querySelector('[data-camera-index]');
  const controls = card.querySelector('[data-camera-controls]');
  const range = card.querySelector('[data-camera-range]');
  const previous = card.querySelector('[data-camera-previous]');
  const next = card.querySelector('[data-camera-next]');
  const liveSource = image.src;
  const { provider, id } = JSON.parse(card.dataset.cameraArchive);
  const limit = Number(card.dataset.cameraLimit);
  let frames = [];
  let index = 0;
  let lastAttempt = 0;
  let refreshing = false;
  timeline.hidden = false;

  function showImage(available) {
    loading.hidden = true;
    image.hidden = !available;
    error.hidden = available;
  }
  image.addEventListener('load', () => showImage(true));
  image.addEventListener('error', () => showImage(false));
  if (image.complete) showImage(image.naturalWidth > 0);
  else loading.hidden = false;

  function select(position) {
    index = position;
    const frame = frames[index];
    if (!frame) return;
    const newest = index === frames.length - 1;
    const date = frame.date === cameraDate.format() ? 'Dnes' : displayDate.format(new Date(`${frame.date}T12:00:00Z`));
    const prefix = newest ? 'Najnovšia · ' : provider === 'tourispo' ? 'Archív · ' : '';
    const liveLabel = frames.length > 1 ? 'Aktuálna snímka' : 'Aktuálna snímka · Archív je dočasne nedostupný.';
    const label = frame.live ? liveLabel : `${prefix}${date} ${frame.time}`;
    image.classList.toggle('camera-panorama', Boolean(frame.panorama));
    if (image.src !== frame.imageSrc) {
      error.hidden = true;
      loading.hidden = false;
      image.src = frame.imageSrc;
    }
    if (status.textContent !== label) status.textContent = label;
    counter.textContent = `${index + 1} / ${frames.length}`;
    range.max = String(frames.length - 1);
    range.value = String(index);
    range.setAttribute('aria-valuetext', label);
    previous.disabled = index === 0;
    next.disabled = newest;
    controls.hidden = frames.length < 2;
  }

  async function availableFrames(candidates, known, count) {
    const available = [];
    for (let offset = 0; offset < candidates.length && available.length < count; ) {
      const batch = candidates.slice(offset, offset + count - available.length);
      offset += batch.length;
      const loaded = await Promise.all(batch.map(async (frame) => {
        if (known.has(frame.src)) return known.get(frame.src);
        const url = new URL(frame.src);
        if (frame.currentSlot) url.searchParams.set('refresh', String(Math.floor(lastAttempt / refreshInterval)));
        return await loadPhoto(url.href) ? { ...frame, imageSrc: url.href } : null;
      }));
      available.push(...loaded.filter(Boolean));
    }
    return available;
  }

  async function loadArchive(now) {
    const today = cameraDate.format(now);
    const known = new Map(frames.map((frame) => [frame.src, frame]));
    if (provider === 'tourispo') {
      const candidates = tourispoFrames(id, today, Number(cameraHour.format(now)));
      const live = { date: today, live: true, src: liveSource, currentSlot: true };
      known.delete(liveSource);
      return availableFrames([live, ...candidates.slice(0, limit + 4)], known, limit);
    }
    const current = await panomaxFrames(id, today);
    if (current.length < limit) {
      current.push(...await panomaxFrames(id, priorDate(today, 1)).catch(() => []));
    }
    return availableFrames(current.slice(0, limit + 4), known, limit);
  }

  async function refresh() {
    if (document.hidden || card.hidden || refreshing || Date.now() - lastAttempt < 60000) return;
    lastAttempt = Date.now();
    refreshing = true;
    try {
      const newest = await loadArchive(new Date(lastAttempt)).catch(() => []);
      if (newest.length) {
        const selected = index < frames.length - 1 ? frames[index].src : '';
        frames = newest.reverse();
        const position = selected ? Math.max(0, frames.findIndex(({ src }) => src === selected)) : frames.length - 1;
        select(position);
      } else if (!frames.length) {
        status.textContent = 'Archív je dočasne nedostupný.';
        const url = new URL(liveSource);
        url.searchParams.set('refresh', String(Math.floor(lastAttempt / refreshInterval)));
        if (await loadPhoto(url.href)) image.src = url.href;
      }
    } finally {
      refreshing = false;
    }
  }

  range.addEventListener('input', () => select(Number(range.value)));
  previous.addEventListener('click', () => select(index - 1));
  next.addEventListener('click', () => select(index + 1));
  refresh();
  setInterval(refresh, refreshInterval);
  document.addEventListener('visibilitychange', refresh);
  return refresh;
}
