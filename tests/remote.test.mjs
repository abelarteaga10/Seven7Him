import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { once } from "node:events";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverPath = fileURLToPath(new URL("../src-tauri/motor/server.cjs", import.meta.url));
const motorRequire = createRequire(serverPath);
const address = "192.168.1.30";
test("Motor local y teléfono en bucle local, PIN, estado, comandos y desconexión", async () => {
  // Ejecutar el motor en su propio contexto. Ambos sockets de prueba permanecen
  // en 127.0.0.1 con puertos efímeros y no interfieren con el programa abierto.
  const servers = [];
  const deps = {
    "node:os": { networkInterfaces: () => ({ test: [{ address, internal: false, family: "IPv4" }] }) },
    "node:http": {
      createServer(handle) {
        const srv = http.createServer(handle);
        servers.push(srv);
        srv.listen = (_port, _ip, ok) => http.Server.prototype.listen.call(srv, 0, "127.0.0.1", ok);
        return srv;
      },
    },
  };
  vm.runInNewContext(readFileSync(serverPath, "utf8"), {
    __dirname: path.dirname(serverPath),
    require: (name) => deps[name] || motorRequire(name),
    setInterval: () => {},
    console,
  });
  const call = (target, route, data, code = 200) =>
    new Promise((resolve, reject) => {
      const host = target ? address + ":" + servers[1].address().port : "127.0.0.1:41734";
      const req = http.request(
        {
          host: "127.0.0.1",
          port: servers[target].address().port,
          method: "POST",
          path: "/" + route,
          headers: { host, origin: "http://" + host, "X-Seven": "1" },
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (part) => (body += part));
          res.on("end", () => {
            try {
              assert.equal(res.statusCode, code, route);
              resolve(JSON.parse(body));
            } catch (e) {
              reject(e);
            }
          });
        },
      );
      req.once("error", reject);
      req.end(JSON.stringify(data));
    });
  try {
    await once(servers[0], "listening");
    const { url, pin } = await call(0, "start", { ip: address });
    assert.equal(url, "http://" + address + ":" + servers[1].address().port);
    assert.match(pin, /^\d{6}$/);
    await call(1, "login", { pin: "" }, 403);
    const { token } = await call(1, "login", { pin });
    assert.ok(token);
    const state = {
      playing: true,
      title: "Jesús",
      line: "Estrofa",
      volume: 0.4,
      bg: "notes",
      scheme: "dark",
    };
    assert.equal((await call(0, "sync", state)).count, 1);
    assert.deepEqual(await call(1, "state", { token }), state);
    await call(1, "action", { token, action: "toggle" });
    const { commands } = await call(0, "sync", state);
    assert.equal(commands[0].action, "toggle");
    assert.equal((await call(0, "sync", state)).commands.length, 0);
    await call(0, "stop", {});
    assert.equal(servers[1].listening, false);
  } finally {
    for (const srv of servers) {
      srv.close();
      srv.closeAllConnections();
    }
  }
});
