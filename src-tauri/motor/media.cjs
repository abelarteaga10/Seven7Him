const fs = require("node:fs");
const path = require("node:path");

const mime = {
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".m4v": "video/mp4",
  ".flac":"audio/flac",
  ".opus":"audio/ogg",
  ".aac":"audio/aac",
};

function mp3Number(name) {
  const match = /^\s*(\d+).*\.mp3$/i.exec(name);
  const n = match && Number(match[1]);
  return n >= 1 && n <= 613 ? n : null;
}

function numberedFiles(dir) {
  const files = {};
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const n = mp3Number(entry.name);
    if (!n) continue;
    if (files[n]) throw Error("Himno duplicado en " + dir + ": " + path.basename(files[n]) + " / " + entry.name);
    files[n] = path.join(dir, entry.name);
  }
  return files;
}

function readHymns(base) {
  return {
    vocals: numberedFiles(path.join(base, "audio")),
    tracks: numberedFiles(path.join(base, "Instrumentales")),
  };
}

function hymnUrls(index, fileMode = false) {
  function urls(files, dir) {
    return Object.fromEntries(Object.entries(files).map(([n, file]) => {
      const name = fileMode ? encodeURIComponent(path.basename(file)) : n.padStart(3, "0") + ".mp3";
      return [n, "./" + dir + "/" + name];
    }));
  }
  return { vocals: urls(index.vocals, "audio"), tracks: urls(index.tracks, "Instrumentales") };
}

function stream(req, res, file) {
  const stat = file && fs.statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    res.writeHead(404);
    return res.end();
  }
  const size = stat.size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
  const start = range ? +range[1] : 0,
    end = range && range[2] ? Math.min(size - 1, +range[2]) : size - 1;
  if (start > end) {
    res.writeHead(416, { "Content-Range": "bytes */" + size });
    return res.end();
  }
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Type", mime[path.extname(file).toLowerCase()]);
  if (range) res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
  res.writeHead(range ? 206 : 200, { "Content-Length": end - start + 1 });
  if (req.method === "HEAD") return res.end();
  const input = fs.createReadStream(file, { start, end });
  res.on("close", () => input.destroy());
  input.on("error", () => res.destroy());
  input.pipe(res);
}

// Las URL públicas solo necesitan el número. También entendemos enlaces
// antiguos y nombres con comas codificadas antes de que Vite sirva index.html.
function mediaRoutes(base) {
  let index;
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const url = req.url.split("?")[0].replace(/^\/src-tauri\//, "/");
    if (url === "/himnos.json") {
      index = readHymns(base);
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(JSON.stringify(hymnUrls(index)));
    }
    const match = /^\/(audio|Instrumentales|fondos)\/([^/]+)$/i.exec(url);
    if (!match) return next();
    let name;
    try {
      name = decodeURIComponent(match[2]);
    } catch {
      res.writeHead(400);
      return res.end();
    }
    const dir = match[1].toLowerCase();
    if (dir === "fondos") {
      const file = /^[\w-]+\.mp4$/i.test(name) && path.join(base, "fondos", name);
      return stream(req, res, file);
    }
    const n = mp3Number(name);
    const key = dir === "audio" ? "vocals" : "tracks";
    if (!index || (n && !fs.existsSync(index[key][n] || ""))) index = readHymns(base);
    return stream(req, res, index[key][n]);
  };
}

module.exports = { mime, stream, mp3Number, numberedFiles, readHymns, hymnUrls, mediaRoutes };
