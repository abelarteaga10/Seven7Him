import assert from "node:assert/strict";
import { closeSync, openSync, readSync, statSync } from "node:fs";
import { basename } from "node:path";
import test from "node:test";
import { createServer, preview } from "vite";
import media from "../src-tauri/motor/media.cjs";

const originals = media.readHymns("src-tauri");
const special = [2, 88, 98, 123];

test("El título no interviene en el número del MP3", () => {
  assert.equal(media.mp3Number(" 002 - Da gloria al Senor.MP3"), 2);
  assert.equal(media.mp3Number("088 Oh, aldehuela de Belén.mp3"), 88);
  assert.equal(media.mp3Number("098RostroDivino.mp3"), 98);
  assert.equal(media.mp3Number("0123 ¡Cuánto! #2, 100%.mp3"), 123);
  for (const name of ["1234.mp3", "000.mp3", "614.mp3", "Himno 123.mp3", "123.wav"])
    assert.equal(media.mp3Number(name), null);
});

async function checkRange(url, file, start) {
  const expected = Buffer.alloc(128);
  const fd = openSync(file, "r");
  try {
    assert.equal(readSync(fd, expected, 0, expected.length, start), expected.length);
  } finally {
    closeSync(fd);
  }
  const end = start + expected.length - 1;
  const res = await fetch(url, { headers: { Range: "bytes=" + start + "-" + end } });
  assert.equal(res.status, 206, url);
  assert.equal(res.headers.get("content-type"), "audio/mpeg", url);
  assert.equal(res.headers.get("content-range"), "bytes " + start + "-" + end + "/" + statSync(file).size);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), expected, url);
}

async function checkServer(base) {
  const res = await fetch(base + "/himnos.json");
  assert.equal(res.status, 200);
  const index = await res.json();
  for (const [group, dir] of [["vocals", "audio"], ["tracks", "Instrumentales"]]) {
    assert.equal(Object.keys(index[group]).length, 613);
    for (let n = 1; n <= 613; n++) {
      const file = originals[group][n];
      assert.ok(file, dir + " " + n);
      const url = new URL(index[group][n], base).href;
      await checkRange(url, file, 0);
      if (basename(file).includes(",") || special.includes(n))
        await checkRange(base + "/src-tauri/" + dir + "/" + encodeURIComponent(basename(file)), file, 8192);
      if (special.includes(n)) await checkRange(url, file, statSync(file).size - 128);
    }
  }
  await checkRange(base + "/audio/088OhAldehuelaDeBeln.mp3", originals.vocals[88], 4096);
  assert.equal((await fetch(base + "/audio/614.mp3")).status, 404);
  assert.equal((await fetch(base + "/audio/002.mp3", { headers: { Range: "bytes=999999999-" } })).status, 416);
}

for (const mode of ["dev", "preview"]) {
  test("Vite " + mode + " sirve los 613 cantados y 613 instrumentales", async () => {
    const options = { host: "127.0.0.1", port: 0, strictPort: false };
    const server = mode === "dev"
      ? await createServer({ server: options }).then((s) => s.listen())
      : await preview({ preview: options });
    try {
      await checkServer("http://127.0.0.1:" + server.httpServer.address().port);
    } finally {
      await server.close();
    }
  });
}

if (process.env.SEVEN_TEST_MOTOR) {
  test("El motor local sirve los mismos MP3", () => checkServer("http://127.0.0.1:41734"));
}
