const refreshInterval = 5 * 60 * 1000;
const cameraDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' });
const cameraHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' });
const displayDate = new Intl.DateTimeFormat('sk-SK', { timeZone: 'UTC', day: 'numeric', month: 'numeric' });
const tourispoHours = [23, 21, 19, 17, 15, 13, 11, 9, 8, 7, 5, 3, 1];
const archiveDays = 30;

export function priorDate(date, offset) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - offset);
  return day.toISOString().slice(0, 10);
}

async function panomaxFrames(id, date) {
  const response = await fetch(`https://api.panomax.com/1.0/cams/${id}/images/day/${date}`, { signal: AbortSignal.timeout(6000) });
  if (response.status === 404) return [];
  if (!response.ok) throw new Error('Archív je dočasne nedostupný.');
  const { storage, images } = await response.json();
  if (!Number.isInteger(storage) || !Array.isArray(images)) return [];
  return images.filter(({ time, available }) => available && /^\d{2}:\d{2}:\d{2}$/.test(time)).map(({ time }) => ({
    date, time: time.slice(0, 5), panorama: true,
    src: `https://panodata${storage}.panomax.com/cams/${id}/${date.replaceAll('-', '/')}/${time.replaceAll(':', '-')}_reduced.jpg`,
  })).sort((a, b) => b.time.localeCompare(a.time));
}

function tourispoFrames(id, date, currentHour) {
  return tourispoHours.filter((hour) => hour <= currentHour).map((hour) => {
    const time = String(hour).padStart(2, '0');
    return { date, time: `${time}:00`, src: `https://archive.tourispo.com/${id}/${date.replaceAll('-', '/')}/${time}/archived_l.jpg` };
  });
}

async function loadPhoto(src) {
  const photo = new Image();
  photo.src = src;
  let timeout;
  try {
    await Promise.race([photo.decode(), new Promise((_, reject) => { timeout = setTimeout(reject, 6500); })]);
    return true;
  } catch { return false; }
  finally { clearTimeout(timeout); }
}

// Read the archive a day at a time. Missing images are skipped.
export function archiveReader({ provider, id, liveSource, now, photoLoader = loadPhoto, dayLoader = panomaxFrames }) {
  const today = cameraDate.format(now);
  let day = 0;
  let queue = provider === 'tourispo' ? [{ date: today, live: true, src: liveSource }] : [];
  async function take(count, excluded = new Set()) {
    const result = [];
    while (result.length < count) {
      if (!queue.length) {
        if (day >= archiveDays) break;
        const date = priorDate(today, day);
        const frames = provider === 'tourispo'
          ? tourispoFrames(id, date, day === 0 ? Number(cameraHour.format(now)) : 23)
          : await dayLoader(id, date);
        queue = frames;
        day++;
        if (!queue.length) continue;
      }
      const batch = queue.splice(0, Math.min(4, count - result.length));
      const loaded = await Promise.all(batch.map(async (frame) => {
        if (excluded.has(frame.src)) return null;
        const url = new URL(frame.src);
        if (frame.live) url.searchParams.set('refresh', String(Math.floor(now.getTime() / refreshInterval)));
        return await photoLoader(url.href) ? { ...frame, imageSrc: url.href } : null;
      }));
      result.push(...loaded.filter(Boolean));
    }
    return result;
  }
  return { take };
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
  const archive = JSON.parse(card.dataset.cameraArchive);
  const limit = Number(card.dataset.cameraLimit);
  let frames = [];
  let index = 0;
  let reader;
  let busy = false;
  let exhausted = false;
  let lastAttempt = 0;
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
    const frame = frames[position];
    if (!frame) return;
    index = position;
    const newest = index === frames.length - 1;
    const date = frame.date === cameraDate.format(new Date()) ? 'Dnes' : displayDate.format(new Date(`${frame.date}T12:00:00Z`));
    const label = frame.live ? 'Aktuálna snímka' : `${newest ? 'Najnovšia · ' : 'Archív · '}${date} ${frame.time}`;
    image.classList.toggle('camera-panorama', Boolean(frame.panorama));
    if (image.src !== frame.imageSrc) {
      error.hidden = true;
      loading.hidden = false;
      image.src = frame.imageSrc;
    }
    status.textContent = label;
    counter.textContent = `${index + 1} / ${frames.length}`;
    range.max = String(frames.length - 1);
    range.value = String(index);
    range.setAttribute('aria-valuetext', label);
    previous.disabled = busy || (index === 0 && exhausted);
    next.disabled = busy || newest;
    controls.hidden = false;
  }

  async function refresh() {
    if (document.hidden || card.hidden || busy || (frames.length && index < frames.length - 1) || Date.now() - lastAttempt < 60000) return;
    lastAttempt = Date.now();
    busy = true;
    try {
      const fresh = archiveReader({ ...archive, liveSource, now: new Date(lastAttempt) });
      const recent = await fresh.take(limit);
      if (!recent.length) throw new Error('Archív je dočasne nedostupný.');
      const seen = new Set(recent.map(({ src }) => src));
      const older = frames.filter(({ src }) => !seen.has(src));
      frames = [...older, ...recent.reverse()];
      reader = fresh;
      exhausted = false;
      busy = false;
      select(frames.length - 1);
    } catch {
      if (!frames.length) status.textContent = 'Archív je dočasne nedostupný.';
    } finally { busy = false; }
  }

  async function olderFrame() {
    if (busy) return;
    if (index > 0) { select(index - 1); return; }
    if (!reader || exhausted) return;
    busy = true;
    previous.disabled = next.disabled = true;
    status.textContent = 'Načítavam záber…';
    try {
      const older = await reader.take(1, new Set(frames.map(({ src }) => src)));
      if (older.length) frames.unshift(older[0]);
      else exhausted = true;
      busy = false;
      select(0);
      if (exhausted) status.textContent += ' · Začiatok archívu';
    } catch {
      busy = false;
      select(index);
      status.textContent = 'Staršiu snímku sa nepodarilo načítať. Skús znova.';
    }
  }

  range.addEventListener('input', () => { if (!busy) select(Number(range.value)); });
  previous.addEventListener('click', olderFrame);
  next.addEventListener('click', () => { if (!busy) select(index + 1); });
  refresh();
  setInterval(refresh, refreshInterval);
  document.addEventListener('visibilitychange', refresh);
  return refresh;
}
