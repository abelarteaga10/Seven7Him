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
const {
  mime,
  stream,
  mediaRoutes,
  readHymns,
  hymnUrls,
} = require("./media.cjs");
const serveMedia = mediaRoutes(base);
let paths = new Map(),
  session = null,
  commands = [],
  state = {},
  last = Date.now(),
  counter = 0;
const { folders, edit } = require("./folders.cjs");
async function scan() {
  const media = [],
    directories = [],
    fresh = new Map(),
    seen = new Set();
  const dirs = folders();
  const hash = (file) => crypto.createHash("sha256").update(file).digest("hex");
  async function walk(folder, parent = "", linked = false) {
    const normalized = folder.toLowerCase();
    if (seen.has(normalized)) return;
    seen.add(normalized);
    const info = {
      path: folder,
      id: hash(folder),
      name: path.basename(folder) || folder,
      parent,
      linked,
      available: false,
    };
    directories.push(info);
    let entries;
    try {
      const stat = await fs.promises.stat(folder);
      entries = await fs.promises.readdir(folder, { withFileTypes: true });
      Object.assign(info, {
        available: true,
        modified: stat.mtimeMs,
        added: stat.birthtimeMs,
      });
    } catch {
      return;
    }
    for (const entry of entries) {
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        await walk(file, folder);
        continue;
      }
      const type = mime[path.extname(file).toLowerCase()];
      if (!entry.isFile() || !type) continue;
      const stat = await fs.promises.stat(file).catch(() => null);
      if (!stat) continue;
      const id = hash(file);
      fresh.set(id, file);
      media.push({
        id,
        parent: folder,
        name: entry.name,
        url: local + "/file/" + id,
        video: type.startsWith("video"),
        available: true,
        bytes: stat.size,
        modified: stat.mtimeMs,
        added: stat.birthtimeMs,
      });
    }
  }
  for (const dir of dirs) await walk(dir, "", true);
  await walk(path.join(base, "Biblioteca"));
  const config = path.join(base, "carpetas.txt");
  if (fs.existsSync(config))
    for (const dir of fs
      .readFileSync(config, "utf8")
      .split(/\r?\n/)
      .map((x) => x.trim()))
      if (path.isAbsolute(dir) && !dir.startsWith("\\\\")) await walk(dir);
  paths = fresh;
  return {
    tracks: hymnUrls(readHymns(base)).tracks,
    media,
    dirs,
    folders: directories,
  };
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
      if (req.method === "GET" || req.method === "HEAD") {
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
          return serveMedia(req, res, () => send({}, 404));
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
          return send(await scan());
        }
        if (url === "/scan") return send(await scan());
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
