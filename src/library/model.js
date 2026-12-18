const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
export const fold = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export const clock = (value) =>
  Number.isFinite(value) && value > 0
    ? Math.floor(value / 60) + ":" + String(Math.floor(value % 60)).padStart(2, "0")
    : "—";
export function bytes(size) {
  const i = Math.max(0, Math.min(3, Math.floor(Math.log2(size || 1) / 10)));
  return (
    (size / 1024 ** i).toLocaleString("es-PE", { maximumFractionDigits: i ? 1 : 0 }) +
    " " +
    ["B", "KB", "MB", "GB"][i]
  );
}

export function catalogueTree(data, styles = {}) {
  const dirs = new Map(),
    items = [],
    roots = [];
  for (const entry of data.folders) {
    const style = styles[entry.id] || {};
    dirs.set(entry.path, {
      ...entry,
      dir: true,
      ...style,
      title: style.alias || entry.name,
      children: [],
      count: 0,
      bytes: 0,
    });
  }
  for (const dir of dirs.values()) {
    dir.owner = dirs.get(dir.parent);
    if (dir.owner) dir.owner.children.push(dir);
    else roots.push(dir);
  }
  // Separar visualmente las carpetas vecinas sin guardar opciones inventadas.
  for (const siblings of [roots, ...Array.from(dirs.values(), (d) => d.children)]) {
    siblings.forEach((item, i) => {
      item.tint = i;
    });
  }
  for (const file of data.media) {
    const owner = dirs.get(file.parent);
    if (!owner) continue;
    const item = {
      ...file,
      owner,
      title: file.name.replace(/\.[^.]+$/, "").replaceAll("_", " "),
      format: file.name.split(".").pop().toUpperCase(),
    };
    items.push(item);
    owner.children.push(item);
    for (let parent = owner; parent; parent = parent.owner) {
      parent.count++;
      parent.bytes += file.bytes || 0;
    }
  }
  const visible = (d) => d.owner || d.linked || d.count || d.children.length || d.name !== "Biblioteca";
  const all = [...Array.from(dirs.values()).filter(visible), ...items];
  for (const item of all) item.search = fold(item.title + " " + (item.alias ? item.name : ""));
  return { all, roots: roots.filter(visible), dirs };
}
export function contains(folder, item) {
  if (!folder) return true;
  for (let p = item.owner; p; p = p.owner) if (p === folder) return true;
  return false;
}
// Para ordenar carpetas se suman las duraciones conocidas de sus descendientes.
export function timesFor(items, times) {
  const lengths = new Map(times);
  for (const item of items) {
    const value = times.get(item.id);
    if (item.dir || !value) continue;
    for (let parent = item.owner; parent; parent = parent.owner)
      lengths.set(parent.id, (lengths.get(parent.id) || 0) + value);
  }
  return lengths;
}
export const ordering = {
  az: "Nombre de A a Z",
  za: "Nombre de Z a A",
  recent: "Modificación más reciente",
  old: "Modificación más antigua",
  added: "Últimos incorporados",
  short: "Duración menor primero",
  long: "Duración mayor primero",
  small: "Tamaño menor primero",
  big: "Tamaño mayor primero",
  type: "Tipo de archivo",
};
export function compare(order, durations = new Map()) {
  return (a, b) => {
    const group = Number(!!b.dir) - Number(!!a.dir) || Number(!!b.pinned) - Number(!!a.pinned);
    if (group) return group;
    const alpha = collator.compare(a.title, b.title);
    switch (order) {
      case "za":
        return -alpha;
      case "recent":
        return b.modified - a.modified || alpha;
      case "old":
        return a.modified - b.modified || alpha;
      case "added":
        return b.added - a.added || alpha;
      case "short":
      case "long": {
        const x = durations.get(a.id),
          y = durations.get(b.id);
        if (!x || !y) return Number(!!y) - Number(!!x) || alpha;
        return (order === "short" ? x - y : y - x) || alpha;
      }
      case "big":
        return b.bytes - a.bytes || alpha;
      case "small":
        return a.bytes - b.bytes || alpha;
      case "type":
        return collator.compare(a.format || "", b.format || "") || alpha;
      default:
        return alpha;
    }
  };
}
// Distancia de edición sobre el prefijo. Solo se aplica si la coincidencia literal falló.
function near(word, token) {
  const limit = token.length > 7 ? 2 : 1;
  if (token.length < 4 || word.length < token.length - limit) return false;
  const row = Array.from({ length: token.length + 1 }, (_, i) => i);
  for (let i = 1; i <= Math.min(word.length, token.length + limit); i++) {
    let prev = row[0],
      best = i;
    row[0] = i;
    for (let j = 1; j <= token.length; j++) {
      const old = row[j];
      row[j] = Math.min(old + 1, row[j - 1] + 1, prev + Number(word[i - 1] !== token[j - 1]));
      best = Math.min(best, row[j]);
      prev = old;
    }
    if (best > limit) return false;
    if (row[token.length] <= limit) return true;
  }
  return false;
}
export function searchScore(text, query, tokens) {
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  if (text.includes(query)) return 2;
  let score = 3,
    last = -1;
  for (const token of tokens) {
    const index = text.indexOf(token);
    if (index >= 0) {
      if (index < last) score++;
      last = index;
    } else if (text.split(" ").some((word) => near(word, token))) score += 4;
    else return Infinity;
  }
  return score;
}
export function searchBatches(pool, raw, compare, send) {
  const query = fold(raw),
    tokens = query.split(" "),
    matches = [];
  let offset = 0,
    timer;
  function batch() {
    const end = Math.min(offset + 400, pool.length);
    for (; offset < end; offset++) {
      const item = pool[offset],
        score = searchScore(item.search, query, tokens);
      if (Number.isFinite(score)) matches.push({ score, item });
    }
    const more = offset < pool.length;
    if (!more || offset === 400 || offset % 4000 === 0) {
      matches.sort((a, b) => a.score - b.score || compare(a.item, b.item));
      send(
        matches.map((x) => x.item),
        more,
      );
    }
    if (more) timer = setTimeout(batch, 0);
  }
  timer = setTimeout(batch, 150);
  return () => clearTimeout(timer);
}
