const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  crypto = require("node:crypto");
const base = path.dirname(__dirname),
  local = "http://127.0.0.1:41734";
const secret = () => crypto.randomBytes(24).toString("hex");
const origins = new Set([
  local,
  "http://localhost:5173",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
]);
const mime = {
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".m4v": "video/mp4",
};
let paths = new Map(),
  session = null,
  commands = [],
  state = {},
  last = Date.now(),
  counter = 0;
const { folders, edit } = require("./folders.cjs");
function scan() {
  let tracks = {},
    media = [],
    fresh = new Map();
  function walk(root, folder, inst) {
    if (!fs.existsSync(folder)) return;
    let entries;
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(root, file, inst);
        continue;
      }
      const type = mime[path.extname(file).toLowerCase()];
      if (!entry.isFile() || !type) continue;
      const id = crypto.createHash("sha256").update(file).digest("hex");
      const url = local + "/file/" + id;
      if (fresh.has(id)) continue;
      fresh.set(id, file);
      if (inst) {
        const match = path.parse(entry.name).name.match(/[0-9]+/);
        if (match && +match[0] >= 1 && +match[0] <= 613 && type.startsWith("audio")) tracks[+match[0]] = url;
      } else
        media.push({
          name: path.relative(root, file),
          url,
          video: type.startsWith("video"),
        });
    }
  }
  for (const name of ["Instrumentales", "Biblioteca"]) {
    const root = path.join(base, name);
    walk(root, root, name === "Instrumentales");
  }
  const config = path.join(base, "carpetas.txt");
  if (fs.existsSync(config))
    for (const dir of fs
      .readFileSync(config, "utf8")
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter((x) => path.isAbsolute(x) && !x.startsWith("\\\\")))
      walk(dir, dir, false);
  const dirs = folders();
  for (const dir of dirs) walk(path.dirname(dir), dir, false);
  paths = fresh;
  return { tracks, media, dirs };
}
function stream(req, res, file) {
  if (!file || !fs.existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  const size = fs.statSync(file).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
  const start = range ? +range[1] : 0,
    end = range && range[2] ? Math.min(size - 1, +range[2]) : size - 1;
  if (start > end) {
    res.writeHead(416);
    return res.end();
  }
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Type", mime[path.extname(file).toLowerCase()]);
  if (range) res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  res.writeHead(range ? 206 : 200, { "Content-Length": end - start + 1 });
  const input = fs.createReadStream(file, { start, end });
  res.on("close", () => input.destroy());
  input.on("error", () => res.destroy());
  input.pipe(res);
}
const addresses = () =>
  Object.values(os.networkInterfaces())
    .flat()
    .filter(
      (i) =>
        i.family === "IPv4" &&
        !i.internal &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
    )
    .map((i) => i.address);
function stop() {
  session?.server.close();
  session?.server.closeAllConnections();
  session = null;
  commands = [];
}
function handle(phone) {
  return async (req, res) => {
    const send = (data, code = 200) => {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    try {
      const host = req.headers.host,
        origin = req.headers.origin,
        url = req.url;
      if (
        phone
          ? !session ||
            host !== session.host ||
            (origin && origin !== "http://" + host)
          : host !== "127.0.0.1:41734"
      )
        return send({}, 403);
      if (!phone && origin && origins.has(origin))
        res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Cache-Control", "no-store");
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Headers", "content-type,x-seven");
        res.end();
        return;
      }
      if (req.method === "GET") {
        if (phone && url === "/") {
          res.setHeader("Content-Type", "text/html;charset=utf-8");
          return res.end(fs.readFileSync(path.join(__dirname, "mobile.html")));
        }
        if (!phone) {
          if (url === "/") {
            res.setHeader("Content-Type", "text/html;charset=utf-8");
            return res.end(fs.readFileSync(path.join(base, "Himnario.html")));
          }
          if (url.startsWith("/file/"))
            return stream(req, res, paths.get(url.slice(6)));
          if (/^\/(audio|fondos)\/[^/]+\.(mp3|mp4)$/i.test(url)) {
            const name = decodeURIComponent(url.split("/")[2]);
            if (!/[\\/:]/.test(name))
              return stream(req, res, path.join(base, url.split("/")[1], name));
          }
        }
        return send({}, 404);
      }
      if (
        req.method !== "POST" ||
        req.headers["x-seven"] !== "1" ||
        (!phone && !origins.has(origin))
      )
        return send({}, 403);
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 1000000) return send({}, 413);
      }
      const data = JSON.parse(raw);
      if (!phone) {
        last = Date.now();
        if (url === "/folder") {
          await edit(data);
          return send(scan());
        }
        if (url === "/scan") return send(scan());
        if (url === "/ips") return send(addresses());
        if (url === "/stop") {
          stop();
          return send({});
        }
        if (url === "/start" && addresses().includes(data.ip)) {
          stop();
          const server = http.createServer(handle(true));
          await new Promise((ok, fail) =>
            server.once("error", fail).listen(0, data.ip, ok),
          );
          session = {
            server,
            host: data.ip + ":" + server.address().port,
            pin: String(crypto.randomInt(100000, 1000000)),
            tokens: new Set(),
            fails: [],
          };
          return send({ url: "http://" + session.host, pin: session.pin });
        }
        if (url === "/sync") {
          state = data;
          return send({
            commands: commands.splice(0),
            count: session?.tokens.size || 0,
          });
        }
      } else {
        if (url === "/login") {
          session.fails = session.fails.filter((t) => Date.now() - t < 60000);
          if (session.fails.length >= 6) return send({}, 429);
          if (session.pin !== data.pin) {
            session.fails.push(Date.now());
            return send({}, 403);
          }
          const token = secret();
          session.tokens.add(token);
          return send({ token });
        }
        if (!session || !session.tokens.has(data.token)) return send({}, 403);
        if (url === "/state") return send(state);
        if (
          url === "/action" &&
          commands.length < 40 &&
          typeof data.action === "string" &&
          JSON.stringify(data).length < 500
        ) {
          commands.push({
            action: data.action,
            value: data.value,
            id: ++counter,
          });
          return send({});
        }
      }
      send({}, 400);
    } catch {
      send({}, 500);
    }
  };
}
const app = http.createServer(handle(false));
app.on("error", (e) => {
  console.error(e.message);
  process.exit(1);
});
app.listen(41734, "127.0.0.1", () => console.log(local));
setInterval(() => {
  if (Date.now() - last > 60000) {
    stop();
    process.exit();
  }
}, 5000);
