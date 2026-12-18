import { invoke, isTauri, convertFileSrc } from "@tauri-apps/api/core";

// La URL se autoriza por archivo cuando se necesita. No se abre el directorio al protocolo.
const sources = new WeakMap();
export function source(file) {
  if (file.url) return Promise.resolve(file);
  if (!sources.has(file))
    sources.set(
      file,
      invoke("media_access", { id: file.id, action: "play" })
        .then(({ path, cover }) => ({
          url: convertFileSrc(path),
          cover: cover && convertFileSrc(cover),
        }))
        .catch((error) => {
          sources.delete(file);
          throw error;
        }),
    );
  return sources.get(file);
}
export function showLocation(item) {
  return isTauri()
    ? invoke("media_access", { id: item.id, action: "open" })
    : Promise.reject(Error("Abre Seven7Him para Windows para localizar archivos."));
}

const maxBytes = 96 * 1024 * 1024;
const facts = new Map(),
  listeners = new Set(),
  jobs = new Map();
export const durations = new Map();
let database,
  used = 0,
  lowPower = false,
  slow = false,
  running = null,
  timer,
  epoch = 0;
const key = (file) => file.modified + "-" + file.bytes;
const request = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
const ready = (async () => {
  if (location.hash === "#screen") return;
  const r = indexedDB.open("seven-library", 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("facts", { keyPath: "id" });
    r.result.createObjectStore("pictures");
  };
  database = await request(r);
  const entries = await request(database.transaction("facts").objectStore("facts").getAll());
  for (const row of entries) {
    facts.set(row.id, row);
    used += row.size;
    if (row.duration) durations.set(row.id, row.duration);
  }
  if (entries.length) emit("loaded");
})().catch(() => {
  database = null;
});
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = (id) => listeners.forEach((fn) => fn(id));
function discard(rows) {
  if (!rows.length) return;
  const tx = database?.transaction(["facts", "pictures"], "readwrite");
  for (const row of rows) {
    if (facts.get(row.id) !== row) continue;
    used -= row.size;
    facts.delete(row.id);
    durations.delete(row.id);
    tx?.objectStore("facts").delete(row.id);
    tx?.objectStore("pictures").delete(row.id);
  }
}
export async function prune(files) {
  await ready;
  const current = new Map(files.map((f) => [f.id, key(f)]));
  const stale = Array.from(facts.values()).filter((r) => current.get(r.id) !== r.key);
  for (let i = 0; i < stale.length; i += 100) {
    discard(stale.slice(i, i + 100));
    if (i + 100 < stale.length) await new Promise((r) => setTimeout(r, 25));
  }
}
export async function cacheInfo() {
  await ready;
  return { used, limit: maxBytes, count: Array.from(facts.values()).filter((r) => r.size).length };
}
export async function clearCache() {
  await ready;
  epoch++;
  running?.controller.abort();
  jobs.clear();
  discard([...facts.values()]);
  emit(null);
}
async function store(file, duration, picture, done) {
  const id = file.id;
  const old = facts.get(id);
  const row = { id, key: key(file), duration, done, size: picture?.size || 0, used: Date.now() };
  used += row.size - (old?.size || 0);
  facts.set(id, row);
  if (duration) durations.set(id, duration);
  if (database) {
    const tx = database.transaction(["facts", "pictures"], "readwrite");
    tx.objectStore("facts").put(row);
    if (picture) tx.objectStore("pictures").put(picture, id);
    else if (old?.size) tx.objectStore("pictures").delete(id);
    tx.onabort = () => {
      if (facts.get(id) === row) {
        used -= row.size;
        row.size = 0;
        row.done = false;
      }
    };
  }
  if (used > maxBytes) {
    const oldest = [...facts.values()].filter((f) => f.size).sort((a, b) => a.used - b.used);
    let remaining = used,
      i = 0;
    while (remaining > maxBytes * 0.88 && i < oldest.length) remaining -= oldest[i++].size;
    discard(oldest.slice(0, i));
  }
  emit(id);
}
function once(el, name, signal) {
  return new Promise((resolve, reject) => {
    const end = (event) => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", end);
      el.removeEventListener(name, end);
      el.removeEventListener("error", end);
      if (event?.type === name) resolve();
      else reject(Error("Vista previa no disponible"));
    };
    const timeout = setTimeout(end, 7000);
    signal.addEventListener("abort", end, { once: true });
    el.addEventListener(name, end);
    el.addEventListener("error", end);
    if (signal.aborted) end();
  });
}
function draw(el, w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const scale = Math.max(320 / w, 180 / h);
  g.drawImage(el, (320 - w * scale) / 2, (180 - h * scale) / 2, w * scale, h * scale);
  return canvas;
}
const webp = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.77));
function black(canvas) {
  const data = canvas.getContext("2d").getImageData(0, 0, 320, 180).data;
  let light = 0;
  for (let i = 0; i < data.length; i += 124) if (data[i] + data[i + 1] + data[i + 2] > 65) light++;
  return light < 80;
}
async function audioPicture(url, cover, signal) {
  let blob;
  if (cover) blob = await (await fetch(cover, { signal })).blob();
  else {
    // Buscar una portada ID3/FLAC/MP4 en la cabecera, con un límite de lectura.
    const response = await fetch(url, { headers: { Range: "bytes=0-524287" }, signal });
    if (response.status !== 206) {
      await response.body?.cancel();
      return;
    }
    const data = new Uint8Array(await response.arrayBuffer());
    let begin = -1;
    for (let i = 0; i < data.length - 4; i++) {
      if (
        (data[i] === 255 && data[i + 1] === 216 && data[i + 2] === 255) ||
        (data[i] === 137 && data[i + 1] === 80 && data[i + 2] === 78 && data[i + 3] === 71)
      ) {
        begin = i;
        break;
      }
    }
    if (begin < 0) return;
    blob = new Blob([data.subarray(begin)], { type: data[begin] === 255 ? "image/jpeg" : "image/png" });
  }
  const img = await createImageBitmap(blob, { resizeWidth: 320 });
  try {
    return await webp(draw(img, img.width, img.height));
  } finally {
    img.close();
  }
}
async function generate(file, signal, metadataOnly) {
  const { url, cover } = await source(file);
  if (signal.aborted) return;
  const el = document.createElement(file.video ? "video" : "audio");
  el.muted = true;
  el.crossOrigin = "anonymous";
  el.preload = "metadata";
  let duration = 0,
    picture;
  try {
    const loaded = once(el, "loadedmetadata", signal);
    el.src = url;
    await loaded;
    duration = Number.isFinite(el.duration) ? el.duration : 0;
    if (!metadataOnly && !signal.aborted) {
      if (file.video && el.videoWidth) {
        for (const position of [Math.min(12, duration * 0.2), duration * 0.53, duration * 0.75]) {
          const seek = once(el, "seeked", signal);
          el.currentTime = position;
          await seek;
          const frame = draw(el, el.videoWidth, el.videoHeight);
          if (!black(frame)) {
            picture = await webp(frame);
            break;
          }
        }
      } else if (!file.video) picture = await audioPicture(url, cover, signal);
    }
  } catch {
    /* Los formatos sin decodificador conservan su icono. */
  } finally {
    el.removeAttribute("src");
    el.load();
  }
  if (!signal.aborted && duration) await store(file, duration, picture, !metadataOnly);
}

// Una sola tarea activa. Una tarjeta desmontada se retira de la cola.
function schedule() {
  if (timer || running || !jobs.size || (lowPower && slow)) return;
  timer = setTimeout(
    async () => {
      timer = null;
      if ((lowPower && slow) || running) return;
      const job = jobs.values().next().value;
      if (!job) return;
      jobs.delete(job.file.id);
      running = job;
      try {
        await generate(job.file, job.controller.signal, lowPower);
        if (!job.controller.signal.aborted && facts.get(job.file.id)?.done)
          for (const callback of job.clients) callback();
      } catch {
        /* Un medio desconectado no impide cargar otras tarjetas. */
      } finally {
        running = null;
        schedule();
      }
    },
    slow ? 500 : lowPower ? 210 : 32,
  );
}
export function previewPolicy(low, playing) {
  lowPower = low;
  slow = playing;
  if (low && !running?.measuring) running?.controller.abort();
  clearTimeout(timer);
  timer = null;
  schedule();
}
export function loadPicture(file, receive, low = false) {
  let closed = false,
    job;
  const revision = epoch;
  async function read() {
    await ready;
    if (closed || revision !== epoch || !file.available) return;
    const row = facts.get(file.id);
    if (row?.key === key(file) && row.done) {
      if (row.size && database) {
        if (Date.now() - row.used > 60000) {
          row.used = Date.now();
          database.transaction("facts", "readwrite").objectStore("facts").put(row);
        }
        const blob = await request(
          database.transaction("pictures").objectStore("pictures").get(file.id),
        );
        if (!closed && revision === epoch && blob) receive(blob);
      }
      return;
    }
    if (low && row?.key === key(file) && row.duration) return;
    job =
      !running?.measuring && running?.file.id === file.id && !running.controller.signal.aborted
        ? running
        : jobs.get(file.id);
    if (!job) {
      job = { file, controller: new AbortController(), clients: new Set() };
      jobs.set(file.id, job);
    }
    job.clients.add(onReady);
    schedule();
  }
  const onReady = () => read().catch(() => {});
  onReady();
  return () => {
    closed = true;
    if (!job) return;
    job.clients.delete(onReady);
    if (!job.clients.size) {
      if (jobs.get(file.id) === job) jobs.delete(file.id);
      job.controller.abort();
    }
  };
}
export function measureMissing(files) {
  const controller = new AbortController();
  const signal = controller.signal;
  const wait = (ms) =>
    new Promise((resolve) => {
      function end() {
        clearTimeout(timer);
        signal.removeEventListener("abort", end);
        resolve();
      }
      const timer = setTimeout(end, ms);
      signal.addEventListener("abort", end, { once: true });
    });
  (async () => {
    await ready;
    for (const file of files) {
      if (signal.aborted) break;
      if (file.dir || !file.available || facts.has(file.id)) continue;
      while ((running || jobs.size || slow || lowPower) && !signal.aborted) await wait(400);
      if (signal.aborted) break;
      if (facts.has(file.id)) continue;
      running = { file, controller, clients: new Set(), measuring: true };
      try {
        await generate(file, signal, true);
      } catch {
        /* Se puede volver a intentar al actualizar. */
      } finally {
        running = null;
        schedule();
      }
      if (!signal.aborted) await wait(45);
    }
  })();
  return () => controller.abort();
}
