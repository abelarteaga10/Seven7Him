import assert from "node:assert/strict";
import test from "node:test";
import {
  catalogueTree,
  contains,
  timesFor,
  compare,
  ordering,
  fold,
  searchScore,
  searchBatches,
} from "../src/library/model.js";

const folders = [
  { id: "a", name: "Conquistadores", path: "A", parent: "", linked: true },
  { id: "b", name: "Camporí, Cañón", path: "B", parent: "A" },
  { id: "c", name: "Karaokes", path: "C", parent: "B" },
  { id: "d", name: "Música", path: "D", parent: "", linked: true },
];
const media = [
  { id: "1", name: "Rumbo_a_aquel_hogar.MP4", parent: "C", video: true, bytes: 500 },
  { id: "2", name: "Jesús.mp3", parent: "D", video: false, bytes: 20 },
];
test("Subcarpetas, nombres visuales, origen, archivos y duración acumulados", () => {
  const tree = catalogueTree({ folders, media }, { b: { alias: "Club" } });
  const [a, d] = tree.roots;
  assert.equal(a.children[0].title, "Club");
  assert.equal(a.children[0].name, folders[1].name);
  const song = a.children[0].children[0].children[0];
  assert.equal(song.title, "Rumbo a aquel hogar");
  assert.equal(song.format, "MP4");
  assert.equal(song.owner.title, "Karaokes");
  assert.ok(contains(a, song));
  assert.equal(contains(d, song), false);
  assert.equal(a.count, 1);
  assert.equal(a.bytes, 500);
  const durations = timesFor(
    tree.all,
    new Map([
      ["1", 255],
      ["2", 50],
    ]),
  );
  assert.equal(durations.get("a"), 255);
  assert.equal(tree.roots.sort(compare("short", durations))[0], d);
  assert.equal(catalogueTree({ folders: [], media: [] }).roots.length, 0);
});
test("Diez criterios de orden, español natural, carpetas y fijados primero", () => {
  assert.equal(Object.keys(ordering).length, 10);
  const pool = [10, 1, 100, 3, 2].map((n) => ({
    id: n,
    title: "Himno " + n,
    added: n,
    modified: n,
    bytes: n,
    format: n === 2 ? "AAC" : "WAV",
  }));
  const sort = (key) =>
    pool
      .slice()
      .sort(compare(key, new Map(pool.map((f) => [f.id, f.id]))))
      .map((x) => x.id);
  for (const key of ["az", "old", "small", "short"]) assert.deepEqual(sort(key), [1, 2, 3, 10, 100]);
  for (const key of ["za", "recent", "big", "added", "long"])
    assert.deepEqual(sort(key), [100, 10, 3, 2, 1]);
  assert.equal(sort("type")[0], 2);
  assert.ok(compare("az")({ title: "Z", dir: true }, { title: "A" }) < 0);
  assert.ok(compare("az")({ title: "Z", dir: true, pinned: true }, { title: "A", dir: true }) < 0);
});
test("Tildes, palabras omitidas, prefijos y errores en la búsqueda", () => {
  function score(title, q) {
    return searchScore(fold(title), fold(q), fold(q).split(" "));
  }
  assert.equal(score("Jesús", "JESUS"), 0);
  assert.ok(score("Rumbo a aquel hogar", "rumbo aquel") < Infinity);
  assert.ok(score("Conquistadores", "conkistadores") < Infinity);
  assert.ok(score("Conquistadores", "conqui") < score("Conquistadores", "conkistadores"));
  assert.equal(score("Noche", "rumbo aquel"), Infinity);
});
test("10.000 registros, resultados progresivos y cancelación", async () => {
  const rows = Array.from({ length: 10000 }, (_, i) => ({
    id: String(i),
    name: "Jesús Himno " + (i + 1) + ".mp3",
    parent: "C",
    bytes: 20,
  }));
  const start = performance.now();
  const tree = catalogueTree({ folders, media: rows });
  const ready = performance.now();
  let aborted = false;
  const cancel = searchBatches(tree.all, "himno", compare("az"), () => {
    aborted = true;
  });
  cancel();
  const sizes = [],
    times = [];
  await new Promise((resolve) =>
    searchBatches(tree.all, "jesus", compare("az"), (items, more) => {
      sizes.push(items.length);
      times.push(Math.round(performance.now() - ready));
      if (!more) resolve();
    }),
  );
  assert.equal(sizes.at(-1), 10000);
  assert.ok(sizes.length > 1 && sizes[0] < 10000);
  assert.equal(aborted, false);
  console.log(
    "Árbol ms",
    Math.round(ready - start),
    "Búsqueda con espera de 150 ms",
    times,
    "Resultados",
    sizes,
  );
});
