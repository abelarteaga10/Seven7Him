import { find } from "./search";
const el = (id) => document.getElementById(id);
let token = sessionStorage.token,
  last = "";
async function post(path, body = {}) {
  const res = await fetch("/" + path, {
    method: "POST",
    headers: { "X-Seven": "1" },
    body: JSON.stringify({ ...body, token }),
  });
  if (!res.ok)
    throw Error(
      res.status === 429
        ? "Espera un minuto antes de reintentar."
        : "Comprueba el PIN o vuelve a conectar.",
    );
  return res.json();
}
async function action(action, value) {
  try {
    await post("action", { action, value });
  } catch (e) {
    el("status").textContent = e.message;
  }
}
function button(text, fn) {
  let b = document.createElement("button");
  b.textContent = text;
  b.onclick = fn;
  return b;
}
function row(n, title, queue = false) {
  const box = document.createElement("div");
  box.append(
    button((typeof n === "string" ? "♫" : n) + " · " + title, () =>
      action("choose", n),
    ),
  );
  if (queue)
    box.append(
      button("↑", () => action("up", n)),
      button("×", () => action("remove", n)),
    );
  else box.append(button("+", () => action("add", n)));
  return box;
}
el("lists").onchange = (e) => action("list", +e.target.value);
el("search").oninput = (e) =>
  el("results").replaceChildren(
    ...(e.target.value
      ? find(e.target.value)
          .slice(0, 12)
          .map((s) => row(s.numero, s.titulo))
      : []),
  );
el("volume").onchange = (e) => action("volume", +e.target.value);
el("bg").onchange = (e) => action("bg", e.target.value);
document
  .querySelectorAll("[data-action]")
  .forEach((b) => (b.onclick = () => action(b.dataset.action)));
el("login").onsubmit = async (e) => {
  e.preventDefault();
  try {
    token = sessionStorage.token = (
      await post("login", { pin: el("pin").value })
    ).token;
    el("pin").value = "";
    last = "";
  } catch (e) {
    el("status").textContent = e.message;
  }
};
async function poll() {
  try {
    if (token) {
      const s = await post("state");
      render(s);
    }
  } catch (e) {
    token = "";
    el("login").hidden = false;
    el("controls").hidden = true;
    el("status").textContent = e.message;
  }
  setTimeout(poll, 550);
}
poll();
function render(s) {
  el("login").hidden = true;
  el("controls").hidden = false;
  el("status").textContent = "";
  if (JSON.stringify(s) !== last && s.bgs) {
    document.documentElement.dataset.theme =
      s.scheme === "light" ? "light" : "dark";
    el("song").textContent = s.title;
    el("line").textContent = s.line;
    el("play").textContent = s.playing ? "Pausar" : "Reproducir";
    el("hide").textContent = s.hidden ? "Mostrar letra" : "Ocultar letra";
    if (document.activeElement !== el("volume")) el("volume").value = s.volume;
    if (document.activeElement !== el("bg")) {
      el("bg").replaceChildren(
        ...s.bgs.map(([id, name]) => new Option(name, id)),
      );
      el("bg").value = s.bg;
    }
    el("queue").replaceChildren(...s.queue.map(([n, t]) => row(n, t, true)));
    last = JSON.stringify(s);
  }

  if (s.lists) {
    if (el("lists").dataset.names !== JSON.stringify(s.lists)) {
      el("lists").replaceChildren(
        ...s.lists.map((name, i) => new Option(name, i)),
      );
      el("lists").dataset.names = JSON.stringify(s.lists);
    }
    el("lists").value = s.active;
    el("halt").hidden = !s.continuous;
  }
}
