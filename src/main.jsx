import React, {
  useState as state,
  useEffect as effect,
  useRef as ref,
} from "react";
import { createRoot } from "react-dom/client";
import { invoke, isTauri, convertFileSrc } from "@tauri-apps/api/core";
import {
  Search,
  Heart,
  Music2,
  ListMusic,
  Plus,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Monitor,
  ImagePlus,
  X,
  Eye,
  EyeOff,
  Maximize,
  House,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Trash2,
  ArrowUp,
  ArrowDown,
  Volume2,
  Check,
  BookOpen,
  Video,
} from "lucide-react";
import songs from "./catalog.json";
import title from "./letra.webp";
import notes from "./fondohimnario.webp";
import logo from "./logo.png";
import { Header, MiniPlayer } from "./Shell";
import { Library, CachePanel } from "./library/Library";
import { readIndex, useCatalogue } from "./library/useCatalogue";
import { source, previewPolicy } from "./library/previews";
import aurora from "./Aurora.webm";
import sunset from "./Ocaso.webm";
import "./style.css";
import QRCode from "qrcode";
import { find, themes, category } from "./search";
const local = "http://127.0.0.1:41734";
async function service(endpoint, body = {}) {
  const result = await fetch(local + "/" + endpoint, {
    method: "POST",
    headers: { "X-Seven": "1" },
    body: JSON.stringify(body),
  });
  if (!result.ok) throw Error("Servicio local no disponible");
  return result.json();
}
const desktop = isTauri(),
  bus = new BroadcastChannel("s7-stage-v3"),
  pad = (n) => String(n).padStart(3, "0"),
  time = (t) =>
    Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"),
  norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
async function desktopIndex(op = "scan", dir = null) {
  const index = await readIndex("media_index", { op, dir });
  for (const n of Object.keys(index.tracks))
    index.tracks[n] = convertFileSrc(index.tracks[n]);
  return index;
}
async function hymnIndex() {
  if (desktop) {
    const index = await readIndex("hymn_index");
    for (const files of [index.vocals, index.tracks])
      for (const n of Object.keys(files)) files[n] = convertFileSrc(files[n]);
    return index;
  }
  if (location.protocol === "file:" && window.fileHymns)
    return window.fileHymns;
  const result = await fetch("./himnos.json", { cache: "no-store" });
  if (!result.ok) throw Error("No se pudo leer el índice de himnos");
  return result.json();
}
function mediaId(item) {
  return item.id || item.url.split("/").pop();
}
const previews = import.meta.glob("./previews/*.webp", {
  eager: true,
  import: "default",
});
const presets = [
  ...[
    "01_Cumbres_de_paz",
    "02_Aguas_de_reposo",
    "03_Jardin_de_luz",
    "04_Mar_al_atardecer",
    "05_Auroras_del_norte",
  ].map((id) => ({
    id,
    name: id.slice(3).replaceAll("_", " "),
    video: true,
    bundled: true,
    poster: previews["./previews/" + id + ".webp"],
    url: (import.meta.env.DEV ? "/src-tauri" : ".") + "/fondos/" + id + ".mp4",
  })),
  { id: "notes", name: "Pentagrama", url: notes },
  { id: "aurora", name: "Aurora · 10 s", url: aurora, video: true },
  { id: "sunset", name: "Ocaso · 15 s", url: sunset, video: true },
  { id: "black", name: "Negro" },
];
function saved(key, def) {
  const [v, set] = state(() => {
    try {
      return JSON.parse(localStorage.getItem("s7-" + key)) ?? def;
    } catch {
      return def;
    }
  });
  effect(() => {
    try {
      localStorage.setItem("s7-" + key, JSON.stringify(v));
    } catch {}
  }, [v]);
  return [v, set];
}
function library(op, value) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("seven-gallery", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("media", { keyPath: "id" });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("media", "readwrite"),
        s = tx.objectStore("media"),
        r = op === "getAll" ? s.getAll() : s[op](value);
      tx.oncomplete = () => {
        db.close();
        resolve(r.result);
      };
      tx.onabort = () => reject(tx.error);
    };
  });
}
function Button({ icon: I, tip, children, ...props }) {
  return (
    <button title={tip} aria-label={tip} {...props}>
      <I size={18} />
      {children}
    </button>
  );
}
let cambiando = false;
async function ampliar(elemento, salir = false) {
  if (cambiando) return;
  cambiando = true;
  try {
    if (desktop) {
      const activa = await invoke("ampliar", { salir });
      document.body.classList.toggle("ampliado", activa);
    } else if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (elemento && !salir) {
      await elemento.requestFullscreen();
    }
  } catch (error) {
    console.error("Pantalla completa", error);
  } finally {
    cambiando = false;
  }
}

function Stage({ v, screen = false, visible = true }) {
  const [url, set] = state({}),
    box = ref(),
    text = ref();
  const bg = presets.find((x) => x.id === v.bg.id) || v.bg;
  const nativeVideo = desktop && bg.bundled;
  const [failure, setFailure] = state("");
  effect(() => {
    let cancelled = false;
    let objectUrl;
    setFailure("");
    function load(blob) {
      if (cancelled) return;
      objectUrl = URL.createObjectURL(blob);
      set({ id: bg.id, src: objectUrl });
    }
    if (bg.file) load(bg.file);
    else if (nativeVideo) {
      invoke("landscape", { id: bg.id })
        .then((path) => {
          if (!cancelled) set({ id: bg.id, src: convertFileSrc(path) });
        })
        .catch((error) => {
          if (!cancelled) setFailure(String(error));
        });
    }
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bg.id, nativeVideo]);
  const src =
    bg.file || nativeVideo ? (url.id === bg.id ? url.src : "") : bg.url;
  // El fondo de la vista del operador no necesita decodificar fotogramas
  // mientras se navega. La presentación y la pista activa son independientes.
  const backdrop = ref();
  effect(() => {
    const el = backdrop.current;
    if (!el) return;
    if (visible) el.play().catch(() => {});
    else el.pause();
    return () => el.pause();
  }, [src, visible]);
  React.useLayoutEffect(() => {
    const root = box.current,
      node = text.current;
    if (!node) return;
    function fit() {
      let size =
        Math.min(root.clientWidth * 0.054, root.clientHeight * 0.1) * v.size;
      node.style.fontSize = size + "px";
      while (
        size > 7 &&
        (node.scrollHeight > root.clientHeight * 0.61 ||
          node.scrollWidth > root.clientWidth * 0.75)
      )
        node.style.fontSize = (size -= 0.5) + "px";
    }
    let ro = new ResizeObserver(fit);
    ro.observe(root);
    fit();
    return () => ro.disconnect();
  }, [v.lines, v.num, v.size, v.hidden, v.font]);
  function full() {
    ampliar(box.current);
  }
  return (
    <div
      className={"stage " + (screen ? "screen" : "")}
      ref={box}
      onDoubleClick={full}
    >
      {bg.video && (!src || failure) && (
        <img className="back" src={bg.poster || notes} />
      )}
      {failure && !screen && (
        <span style={{ position: "absolute", bottom: 10, left: 12, zIndex: 2 }}>
          Fondo {bg.name} · {failure}
        </span>
      )}
      {src &&
        !failure &&
        (bg.video ? (
          <video
            ref={backdrop}
            key={src}
            src={src}
            poster={bg.poster}
            muted
            loop
            playsInline
            onError={() => setFailure("No se pudo reproducir el video")}
          />
        ) : (
          <img className="back" src={src} />
        ))}
      <div className="shade" style={{ opacity: v.dark }} />
      {!v.hidden && (
        <>
          {v.tag && <div className="tag">{v.tag}</div>}
          {!v.num ? (
            <img className="cover" src={title} />
          ) : (
            <div
              ref={text}
              className={v.lines ? "lyrics" : "intro"}
              style={{ fontFamily: v.font, color: v.color }}
            >
              {v.lines || (
                <>
                  <span>
                    Himno<strong>{pad(v.num)}</strong>
                  </span>
                  <b>{v.name}</b>
                </>
              )}
            </div>
          )}
          <img className="seal" src={logo} />
        </>
      )}
    </div>
  );
}
const initial = {
  bg: { id: "notes" },
  dark: 0.25,
  size: 1,
  font: "Segoe UI, Arial, sans-serif",
  color: "#ffffff",
};
function Screen() {
  const [frame, setFrame] = state({ view: initial, media: null });
  const player = ref();
  effect(() => {
    function receive({ data }) {
      if (data?.type === "projection") setFrame(data);
    }
    function refresh() {
      bus.postMessage({ ready: true });
    }
    function escape(e) {
      if (e.key === "Escape" && desktop) ampliar(null, true);
    }
    bus.addEventListener("message", receive);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("keydown", escape);
    refresh();
    return () => {
      bus.removeEventListener("message", receive);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  const { media, view, position, paused } = frame;
  React.useLayoutEffect(() => {
    const el = player.current;
    if (!media || !el) return;
    function sync() {
      if (Math.abs(el.currentTime - position) > (paused ? 0.05 : 0.4))
        el.currentTime = position;
      if (paused) el.pause();
      else if (el.paused) el.play().catch(() => {});
    }
    if (el.readyState >= 1) sync();
    else el.addEventListener("loadedmetadata", sync);
    return () => el.removeEventListener("loadedmetadata", sync);
  }, [frame]);
  return media ? (
    <video
      key={media.url}
      className="cinema"
      muted
      playsInline
      ref={player}
      src={media.url}
      onDoubleClick={() => ampliar(player.current)}
    />
  ) : (
    <Stage v={view} screen />
  );
}
function App() {
  const [scheme, setScheme] = state(
    () => document.documentElement.dataset.theme || "dark",
  );
  const [low, setLow] = saved("lowPower", false);
  const [page, setPage] = state("home");
  const [adding, setAdding] = state(null);
  const explorer = ref({ scroll: {}, states: {} }),
    api = ref({}),
    selection = ref(0);
  function toggleTheme() {
    const next = scheme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setScheme(next);
    try {
      localStorage.setItem("s7-theme", next);
    } catch {}
  }
  React.useLayoutEffect(() => {
    document.documentElement.dataset.power = low ? "low" : "normal";
  }, [low]);
  function navigate(to) {
    Q("");
    P("");
    setTheme("");
    setPage(to);
  }
  const [num, N] = state(0),
    [panel, P] = state(""),
    [q, Q] = state(""),
    [playing, R] = state(false),
    [sec, T] = state(0),
    [manual, M] = state(null),
    [hidden, H] = state(false),
    [hymns, setHymns] = state(null),
    [err, E] = state(""),
    [files, F] = state([]),
    [legacy] = saved("queue", []),
    [fav, A] = saved("fav", []),
    [opts, O] = saved("style2", initial),
    [bgid, B] = saved("background", "notes"),
    [delays, G] = saved("delay", {}),
    [continuous, C] = state(false);
  const [lists, setLists] = saved("lists4", [
    { name: "Mi lista", items: legacy },
  ]);
  const [chosen, setChosen] = saved("selected4", 0),
    [draft, setDraft] = state("");
  const active = lists[chosen] ? chosen : 0,
    queue = lists[active].items;
  function L(update) {
    setLists((all) =>
      all.map((l, i) =>
        i !== active
          ? l
          : {
              ...l,
              items: typeof update === "function" ? update(l.items) : update,
            },
      ),
    );
  }
  function changeList(i) {
    if (Number.isInteger(i) && lists[i]) {
      C(false);
      setChosen(i);
      setDraft("");
    }
  }
  function saveList(rename) {
    const name = draft.trim();
    if (!name || lists.some((l) => l.name === name))
      return E("Escribe un nombre nuevo");
    if (rename)
      setLists(lists.map((l, i) => (i === active ? { ...l, name } : l)));
    else {
      C(false);
      setChosen(lists.length);
      setLists([...lists, { name, items: [] }]);
    }
    setDraft("");
  }
  const [busy, setBusy] = state(false);
  const { data, indexing, edit } = useCatalogue(service, E, low, playing);
  const media = data.media;
  React.useLayoutEffect(() => {
    previewPolicy(low, playing);
  }, [low, playing]);
  const [mode, setMode] = state(false);
  function audioMode() {
    setMode(instrument);
    open("Modo de audio");
  }

  const [duration, setDuration] = state(0),
    resume = ref(null);
  const [remote, setRemote] = state(null),
    [ips, setIps] = state([]),
    [ip, setIp] = state(""),
    [count, setCount] = state(0);
  const [linkedTracks, setLinkedTracks] = state({}),
    [instrumentalDir, setInstrumentalDir] = state(null),
    [external, setExternal] = state(null),
    [instrument, setInstrument] = saved("instrument", false),
    [shuffle, setShuffle] = saved("shuffle", true),
    [volume, setVolume] = state(1);
  const [theme, setTheme] = state(""),
    [themesBySong, changeTheme] = saved("themes", {}),
    [online, setOnline] = state(false);

  const tracks = React.useMemo(
    () => ({ ...hymns?.tracks, ...linkedTracks }),
    [hymns, linkedTracks],
  );
  const byMedia = React.useMemo(
    () => new Map(media.map((x) => [mediaId(x), x])),
    [media],
  );
  const cleanName = (file) =>
    file?.name.replace(/\.[^.]+$/, "").replaceAll("_", " ");
  const describe = (n) =>
    typeof n === "string"
      ? {
          numero: n,
          titulo: cleanName(byMedia.get(n)) || "Archivo sin vincular",
        }
      : songs[n - 1];
  const currentId = external ? mediaId(external) : num;
  const allBackgrounds = [...presets, ...files];
  const mediaPlayer = ref(),
    actions = ref(),
    syncState = ref(),
    lastBackground = ref(bgid);
  function randomize() {
    const choices = allBackgrounds.filter(
      (f) =>
        f.id !== "black" && f.id !== lastBackground.current && f.id !== bgid,
    );
    const id = choices[Math.floor(Math.random() * choices.length)]?.id;
    if (id) {
      lastBackground.current = id;
      B(id);
    }
  }
  function switchVersion() {
    if (s && tracks[num]) {
      resume.current = {
        time: a.current.currentTime,
        playing: !a.current.paused,
      };
      setDuration(0);
    }
    setInstrument(!instrument);
  }
  function stopMedia() {
    mediaPlayer.current?.pause();
    setExternal(null);
  }
  async function scan(data) {
    if (desktop) {
      const index = data || (await desktopIndex());
      setLinkedTracks(index.tracks);
      setInstrumentalDir(index.instrumentalDir || null);
    }
    await refreshNetwork();
  }
  async function refreshHymns() {
    try {
      setHymns(await hymnIndex());
    } catch (error) {
      E("Himnos · " + String(error));
    }
  }
  async function refreshMedia() {
    await refreshHymns();
    await scan();
  }
  async function refreshNetwork() {
    const addresses = await service("ips").catch(() => null);
    setOnline(!!addresses);
    if (!addresses) return;
    setIps(addresses);
    setIp((old) => (addresses.includes(old) ? old : addresses[0] || ""));
  }
  effect(() => {
    let ended = false,
      timeout;
    const disconnect = () => {
      fetch(local + "/stop", {
        method: "POST",
        headers: { "X-Seven": "1" },
        body: "{}",
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener("pagehide", disconnect);
    async function start() {
      try {
        await scan();
      } catch (error) {
        if (desktop) {
          E("Biblioteca · " + String(error));
          refreshNetwork();
          return;
        }
        if (!ended && location.protocol !== "file:")
          timeout = setTimeout(start, 3500);
      }
    }
    start();
    const retryNetwork = setTimeout(refreshNetwork, 2500);
    return () => {
      clearTimeout(retryNetwork);
      ended = true;
      clearTimeout(timeout);
      window.removeEventListener("pagehide", disconnect);
    };
  }, []);
  effect(() => {
    a.current.volume = volume;
    if (mediaPlayer.current) {
      const el = mediaPlayer.current;
      if (volume > 0) {
        el.volume = volume;
        el.muted = false;
      } else el.muted = true;
    }
  }, [volume, external]);
  async function connect() {
    try {
      if (remote) {
        await service("stop");
        setRemote(null);
        return;
      }
      const info = await service("start", { ip });
      setRemote({
        ...info,
        qr: await QRCode.toDataURL(info.url, { width: 225, margin: 2 }),
      });
    } catch {
      E("Revisa la conexión wifi y abre el programa con Abrir.cmd.");
    }
  }
  const a = ref(),
    pending = ref(false),
    pop = ref(),
    s = songs[num - 1],
    slides = s?.diapositivas || [],
    delay = delays[num] || 0,
    now = sec * 1000 + delay;
  const current =
      manual ?? slides.findIndex((t) => now >= t.inicio_ms && now < t.fin_ms),
    part = slides[current],
    index = queue.indexOf(currentId),
    next = index >= 0 ? queue[index + 1] : undefined,
    prev = queue[index - 1];
  const bg = files.find((x) => x.id === bgid) || {
    id: presets.some((x) => x.id === bgid) ? bgid : "notes",
  };
  const v = {
    ...opts,
    // Sin pista, proyectar la bienvenida sin volver a cargar el último video.
    bg: currentId ? bg : initial.bg,
    num,
    name: s?.titulo,
    tag: part ? (part.tipo === "coro" ? "Coro:" : part.estrofa) : "",
    lines: part?.lineas.join("\n"),
    hidden,
  };
  const nativeTrack = instrument && tracks[num];
  const src = nativeTrack || hymns?.vocals[num];
  const audioLabel = (nativeTrack ? "instrumental " : "cantado ") + pad(num);
  effect(() => {
    refreshHymns();
    library("getAll")
      .then(F)
      .catch(() => {});
  }, []);
  // Cada envío determina por completo qué se muestra en la otra ventana.
  const sendProjection = ref();
  React.useLayoutEffect(() => {
    const el = mediaPlayer.current;
    const video = external?.video && el ? external : null;
    function publish() {
      if (sendProjection.current !== publish || mediaPlayer.current !== el)
        return;
      bus.postMessage({
        type: "projection",
        view: video ? null : v,
        media: video,
        position: video ? el.currentTime : 0,
        paused: !video || el.paused || el.ended,
      });
    }
    sendProjection.current = publish;
    function respond({ data }) {
      if (data?.ready) publish();
    }
    bus.addEventListener("message", respond);
    const events = ["play", "pause", "seeked", "ended", "loadedmetadata"];
    if (video) for (const name of events) el.addEventListener(name, publish);
    const timer = video ? setInterval(publish, 350) : null;
    publish();
    return () => {
      sendProjection.current = null;
      clearInterval(timer);
      bus.removeEventListener("message", respond);
      if (video)
        for (const name of events) el.removeEventListener(name, publish);
    };
  }, [external, num, current, hidden, bgid, files, opts]);
  function play() {
    a.current.play().catch((e) => {
      if (e.name !== "AbortError")
        E("No se pudo iniciar el himno " + audioLabel + ".");
    });
  }
  function stopPlayback() {
    // También cancela la apertura asíncrona de la siguiente pista de la lista.
    ++selection.current;
    pending.current = false;
    resume.current = null;
    for (const el of [a.current, mediaPlayer.current]) {
      if (!el) continue;
      el.pause();
      el.removeAttribute("src");
      el.load();
    }
    C(false);
    R(false);
    T(0);
    setDuration(0);
    M(null);
    H(false);
    N(0);
    setExternal(null);
    if (panel === "Letra") P("");
    if (page === "player") setPage(external ? "library" : "home");
    if (document.body.classList.contains("ampliado")) ampliar(null, true);
  }
  function finishTrack(event) {
    const el = event.currentTarget;
    if (el !== player.current || !el.ended) return;
    if (continuous && next) select(next, true, true, true);
    else stopPlayback();
  }
  function unavailable(message) {
    // Si el siguiente archivo falta, no dejar proyectada la pista terminada.
    if (player.current?.ended) stopPlayback();
    else C(false);
    E(message);
  }
  function select(n, auto = false, listPlay = false, stay = false) {
    const token = ++selection.current;
    if (typeof n === "string") {
      const file = byMedia.get(n);
      if (!file?.available) {
        unavailable(
          file
            ? "Unidad desconectada. Vuelve a conectar la carpeta."
            : "Vuelve a vincular la carpeta de este archivo.",
        );
        return;
      }
      source(file)
        .then(({ url }) => {
          if (selection.current !== token) return;
          C(listPlay);
          if (!stay) navigate("player");
          E("");
          if (external?.url === url && mediaPlayer.current) {
            mediaPlayer.current.currentTime = 0;
            mediaPlayer.current
              .play()
              .catch(() => E("Pulsa reproducir en la laptop"));
            return;
          }
          pending.current = false;
          resume.current = null;
          a.current.pause();
          mediaPlayer.current?.pause();
          R(false);
          T(0);
          N(0);
          M(null);
          H(false);
          setDuration(0);
          setExternal({ ...file, url, name: cleanName(file) });
        })
        .catch(() => {
          if (selection.current === token) {
            unavailable("Archivo no disponible. Actualiza la carpeta.");
          }
        });
      return;
    }
    if (!stay && n) setPage("player");
    C(listPlay);
    resume.current = null;
    setDuration(0);
    stopMedia();
    if (n && shuffle) randomize();
    setTheme("");

    if (!stay) {
      P("");
      Q("");
    }
    M(null);
    H(false);
    E("");
    pending.current = auto;
    if (!n) R(false);
    if (num === n) {
      a.current.currentTime = 0;
      if (auto && src) {
        pending.current = false;
        play();
      }
      return;
    }
    a.current.pause();
    T(0);
    N(n);
  }
  effect(() => {
    if (pending.current && src) {
      pending.current = false;
      play();
    } else if (s && hymns && !src) {
      E("Falta el MP3 del himno " + audioLabel + ".");
    }
  }, [src, num, hymns]);
  function project() {
    if (desktop)
      invoke("project", { action: "open" })
        .then(() => sendProjection.current?.())
        .catch((e) => E(String(e)));
    else {
      pop.current = window.open(
        location.href.split("#")[0] + "#screen",
        "sevenStage",
        "width=1040,height=585",
      );
      if (!pop.current) E("Permite las ventanas emergentes para proyectar.");
    }
    sendProjection.current?.();
  }
  function move(d) {
    M(Math.min(slides.length - 1, Math.max(-1, current + d)));
  }
  effect(() => {
    window.onkeydown = (e) => {
      if (e.key === "Escape") {
        if (desktop && document.body.classList.contains("ampliado"))
          ampliar(null, true);
        P("");
        Q("");
        return;
      }
      if (
        !s ||
        page !== "player" ||
        e.target.matches("input,select,button") ||
        panel
      )
        return;
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
      if (e.key === " ") {
        e.preventDefault();
        playing ? a.current.pause() : play();
      }
      if (e.key === "a") M(null);
    };
  });
  function open(p) {
    setTheme("");
    if (p === "Multimedia") {
      navigate("library");
      return;
    }
    P(panel === p ? "" : p);
    Q("");
  }
  const toggle = (arr, n) =>
    arr.includes(n) ? arr.filter((i) => i !== n) : [...arr, n];
  api.current = {
    edit,
    error: E,
    play: (id) => select(id, true, false, true),
    favorite: (id) => A((old) => toggle(old, id)),
    queue: (id) => L((old) => toggle(old, id)),
    addTo: (id) => {
      setAdding(id);
      open("Añadir a una lista");
    },
  };
  function reorder(i, d) {
    const list = [...queue];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    L(list);
  }
  async function upload(e) {
    let input = e.target,
      items = [...input.files];
    input.value = "";
    let last;
    for (const file of items) {
      const f = {
        file: file.slice(0, file.size, file.type),
        id: crypto.randomUUID(),
        name: file.name,
        video: file.type.startsWith("video"),
      };
      try {
        await new Promise((ok, fail) => {
          let el = document.createElement(f.video ? "video" : "img"),
            u = URL.createObjectURL(file);
          el.muted = true;
          el[f.video ? "onloadeddata" : "onload"] = () => {
            el.removeAttribute("src");
            if (f.video) el.load();
            URL.revokeObjectURL(u);
            ok();
          };
          el.onerror = () => {
            URL.revokeObjectURL(u);
            fail();
          };
          el.src = u;
        });
      } catch {
        E("Formato incompatible: " + file.name);
        continue;
      }
      F((old) => [...old, f]);
      last = f.id;
      try {
        await library("put", f);
      } catch {
        E("Fondo disponible solo en esta sesión.");
      }
    }
    if (last) B(last);
  }

  function settings(key, val) {
    O({ ...opts, [key]: val });
  }
  syncState.current = React.useMemo(
    () => ({
      scheme,
      title:
        external?.name || (s ? pad(num) + " · " + s.titulo : "Elige un himno"),
      playing,
      hidden,
      volume,
      bg: bgid,
      bgs: allBackgrounds.map((f) => [f.id, f.name]),
      lists: lists.map((l) => l.name),
      active,
      continuous,
      queue: queue.map((n) => [n, describe(n).titulo]),
      line: external ? "" : v.lines || "",
    }),
    [
      scheme,
      external,
      num,
      playing,
      hidden,
      volume,
      bgid,
      files,
      lists,
      active,
      continuous,
      queue,
      media,
      v.lines,
    ],
  );
  actions.current = ({ action, value }) => {
    const player = mediaPlayer.current || a.current;
    const valid =
      (Number.isInteger(value) && !!songs[value - 1]) ||
      (typeof value === "string" &&
        queue.includes(value) &&
        byMedia.has(value));
    switch (action) {
      case "choose":
        if (valid) select(value, true);
        break;
      case "toggle":
        if (external || s)
          player.paused
            ? player
                .play()
                .catch(() =>
                  E("Pulsa reproducir en la laptop para activar el audio."),
                )
            : player.pause();
        else if (queue.length) select(queue[0], true);
        break;
      case "volume":
        if (typeof value === "number")
          setVolume(Math.max(0, Math.min(1, value)));
        break;
      case "back":
        if (s) move(-1);
        break;
      case "forward":
        if (s) move(1);
        break;
      case "auto":
        M(null);
        break;
      case "hide":
        H(!hidden);
        break;
      case "bg":
        if (allBackgrounds.some((b) => b.id === value)) B(value);
        break;
      case "add":
        if (valid)
          L((list) => (list.includes(value) ? list : [...list, value]));
        break;
      case "remove":
        L((list) => list.filter((n) => n !== value));
        break;
      case "up":
        if (queue.indexOf(value) > 0) reorder(queue.indexOf(value), -1);
        break;
      case "list":
        changeList(value);
        break;
      case "halt":
        C(false);
        break;
      case "first":
        if (queue.length) select(queue[0], true, true);
        break;
      case "next":
        if (next) select(next, true, continuous);
        break;
    }
  };
  effect(() => {
    if (!online) return;
    let closed = false,
      timer;
    async function poll() {
      try {
        const ans = await service("sync", remote ? syncState.current : {});
        if (!closed) {
          setCount(ans.count);
          for (const command of ans.commands) actions.current(command);
        }
      } catch {
        if (!closed) {
          setRemote(null);
          setOnline(false);
          if (remote) E("Control Wi-Fi desconectado.");
        }
      }
      if (!closed) timer = setTimeout(poll, remote ? 220 : 6000);
    }
    poll();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [online, !!remote]);

  const query = norm(q.trim());
  const results = React.useMemo(() => {
    let pool =
      panel === "Favoritos"
        ? fav.map(describe)
        : panel === "Mi lista"
          ? queue.map(describe)
          : panel === "Catálogo" || query
            ? songs
            : [];
    if (query) {
      const ids = new Set(pool.map((s) => s.numero));
      const matches = pool.filter(
        (x) => typeof x.numero === "string" && norm(x.titulo).includes(query),
      );
      pool = [...find(query).filter((x) => ids.has(x.numero)), ...matches];
    }
    return theme
      ? pool.filter(
          (x) => (themesBySong[x.numero] || category(x.numero)) === theme,
        )
      : pool;
  }, [query, panel, theme, queue, fav, themesBySong, media]);
  const search = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (results.length) select(results[0].numero, true);
      }}
    >
      <Search />
      <input
        type="search"
        placeholder="Busca por número o título"
        value={q}
        onChange={(e) => Q(e.target.value)}
        autoFocus
      />
      <Button
        icon={ArrowRight}
        tip="Reproducir resultado"
        disabled={!results.length}
      />
    </form>
  );
  function rows(list) {
    return list.map((x, i) => {
      let n = x.numero;
      return (
        <div className={"row " + (currentId === n ? "on" : "")} key={n}>
          <button className="pick" onClick={() => select(n, true)}>
            <b>{typeof n === "string" ? "♫" : pad(n)}</b>
            <span>{x.titulo}</span>
            <Play size={15} />
          </button>
          {panel === "Mi lista" && !query && (
            <>
              <Button
                icon={ArrowUp}
                tip="Subir"
                disabled={!i}
                onClick={() => reorder(i, -1)}
              />
              <Button
                icon={ArrowDown}
                tip="Bajar"
                disabled={i === queue.length - 1}
                onClick={() => reorder(i, 1)}
              />
            </>
          )}
          {
            <Button
              icon={Heart}
              className={fav.includes(n) ? "liked" : ""}
              tip="Favorito"
              onClick={() => A(toggle(fav, n))}
            />
          }
          <Button
            icon={queue.includes(n) ? (panel === "Mi lista" ? X : Check) : Plus}
            tip={queue.includes(n) ? "Quitar de la lista" : "Añadir a la lista"}
            onClick={() => L(toggle(queue, n))}
          />
        </div>
      );
    });
  }
  const mini = !!(external || s) && page !== "player";
  const player = external ? mediaPlayer : a;
  return (
    <div className={"shell" + (mini ? " with-mini" : "")}>
      <Header
        {...{ page, panel, open, navigate, scheme, toggleTheme, project }}
      />
      <audio
        ref={a}
        src={src}
        onLoadedMetadata={(e) => {
          const el = e.target;
          if (Number.isFinite(el.duration)) setDuration(el.duration);
          if (resume.current) {
            el.currentTime = Math.min(resume.current.time, el.duration);
            if (resume.current.playing) play();
            resume.current = null;
          }
        }}
        onPlay={() => R(true)}
        onPause={() => {
          if (!mediaPlayer.current) R(false);
        }}
        onTimeUpdate={(e) => T(e.target.currentTime)}
        onEnded={finishTrack}
        onError={() => {
          if (src) E("No se pudo cargar el himno " + audioLabel + ".");
        }}
      />
      {page === "library" && (
        <Library
          data={data}
          session={explorer.current}
          api={api}
          low={low}
          playing={playing}
          current={currentId}
          queue={queue}
          favorites={fav}
          busy={indexing}
        />
      )}
      {page === "home" && (
        <main className="home">
          <img src={title} alt="Himnario Adventista" className="cover" />
          <div className="finder">
            {!panel && search}
            {query && !panel && (
              <div className="results">
                {results.length
                  ? rows(results.slice(0, 40))
                  : "Sin coincidencias"}
              </div>
            )}
          </div>
          <nav>
            <Button icon={Music2} onClick={() => navigate("library")}>
              Biblioteca
            </Button>
            <Button icon={BookOpen} onClick={() => open("Catálogo")}>
              Catálogo
            </Button>
            <Button icon={Heart} onClick={() => open("Favoritos")}>
              Favoritos
            </Button>
            <Button icon={ListMusic} onClick={() => open("Mi lista")}>
              Mis listas ({queue.length})
            </Button>
          </nav>
        </main>
      )}
      {external ? (
        <main className="external" hidden={page !== "player"}>
          <div className="strip">
            <h2>{external.name}</h2>
            <Button
              icon={Heart}
              className={fav.includes(currentId) ? "liked" : ""}
              tip="Favorito"
              onClick={() => api.current.favorite(currentId)}
            />
            <button onClick={() => L(toggle(queue, currentId))}>
              {queue.includes(currentId)
                ? "Quitar de la lista"
                : "+ Añadir a la lista"}
            </button>
            <i />
            <Button icon={X} tip="Detener y cerrar" onClick={stopPlayback} />
          </div>
          <video
            key={external.url}
            src={external.url}
            onVolumeChange={(e) =>
              setVolume(e.currentTarget.muted ? 0 : e.currentTarget.volume)
            }
            onEnded={finishTrack}
            controls
            autoPlay
            ref={mediaPlayer}
            onPlay={() => R(true)}
            onPause={() => R(false)}
            onError={() => E("Formato incompatible o archivo movido")}
          />
          <div className="strip">
            <Button
              tip="Anterior"
              icon={SkipBack}
              disabled={!prev}
              onClick={() => select(prev, true, continuous)}
            />
            <button onClick={() => navigate("library")}>
              Volver a la biblioteca
            </button>
            <Button
              tip="Siguiente"
              icon={SkipForward}
              disabled={!next}
              onClick={() => select(next, true, continuous)}
            />
          </div>
        </main>
      ) : !s ? null : (
        <main className="player" hidden={page !== "player"}>
          <div className="strip">
            <b>{pad(num)}</b>
            <h2>{s.titulo}</h2>
            <button onClick={audioMode}>
              {nativeTrack ? "Instrumental" : "Cantado"} ▾
            </button>
            <Button
              icon={Heart}
              className={fav.includes(num) ? "liked" : ""}
              tip="Favorito"
              onClick={() => A(toggle(fav, num))}
            />
            <Button
              icon={queue.includes(num) ? Check : Plus}
              onClick={() => L(toggle(queue, num))}
            >
              {queue.includes(num) ? "En mi lista" : "Añadir"}
            </Button>
            <i />
            <Button
              icon={hidden ? EyeOff : Eye}
              tip="Alternar letra"
              onClick={() => H(!hidden)}
            />
            <Button
              icon={Maximize}
              tip="Ampliar"
              onClick={() => ampliar(document.querySelector(".stage"))}
            />
            <Button icon={X} tip="Detener y cerrar" onClick={stopPlayback} />
          </div>
          <Stage v={v} visible={page === "player"} />
          <footer>
            <div className="progress">
              {time(sec)}
              <input
                type="range"
                aria-label="Posición"
                min="0"
                step=".05"
                max={duration || s.duracion_ms / 1000}
                value={sec}
                onChange={(e) => {
                  a.current.currentTime = +e.target.value;
                  M(null);
                }}
              />
              {time(duration || s.duracion_ms / 1000)}
            </div>
            <div className="controls">
              <Button
                icon={ChevronLeft}
                tip="Letra anterior"
                onClick={() => move(-1)}
              />
              <button onClick={() => M(null)}>
                {manual === null ? "Automático" : "Retomar"}
              </button>
              <Button
                icon={ChevronRight}
                tip="Letra siguiente"
                onClick={() => move(1)}
              />
              <div className="transport">
                <Button
                  icon={SkipBack}
                  tip="Anterior"
                  onClick={() =>
                    prev
                      ? select(prev, true, continuous)
                      : (a.current.currentTime = 0)
                  }
                />
                <Button
                  icon={playing ? Pause : Play}
                  tip={playing ? "Pausar" : "Reproducir"}
                  className="gold play"
                  onClick={() => (playing ? a.current.pause() : play())}
                />
                <Button
                  icon={SkipForward}
                  tip="Siguiente"
                  disabled={!next}
                  onClick={() => select(next, true, continuous)}
                />
              </div>
              <i />
              <Volume2 size={17} />
              <input
                aria-label="Volumen"
                type="range"
                value={volume}
                min="0"
                max="1"
                step=".01"
                onChange={(e) => setVolume(+e.target.value)}
              />
              <Button icon={BookOpen} onClick={() => open("Letra")}>
                Letra
              </Button>
            </div>
          </footer>
        </main>
      )}
      {mini && (
        <MiniPlayer
          track={external}
          title={external?.name || pad(num) + " · " + s.titulo}
          player={player}
          playing={playing}
          volume={volume}
          setVolume={setVolume}
          low={low}
          onSeek={() => M(null)}
          show={() => navigate("player")}
          stop={stopPlayback}
          toggle={() => actions.current({ action: "toggle" })}
          prev={prev && (() => select(prev, true, continuous, true))}
          next={next && (() => select(next, true, continuous, true))}
        />
      )}
      {panel && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) open("");
          }}
        >
          <aside>
            <div className="strip">
              <h2>{panel === "Mi lista" ? "Mis listas" : panel}</h2>
              <i />
              <Button icon={X} tip="Cerrar" onClick={() => open("")} />
            </div>
            {panel === "Añadir a una lista" ? (
              lists.map((l, i) => (
                <button
                  key={i}
                  disabled={l.items.includes(adding)}
                  onClick={() => {
                    setLists(
                      lists.map((x, j) =>
                        j === i ? { ...x, items: [...x.items, adding] } : x,
                      ),
                    );
                    P("");
                  }}
                >
                  {l.name} {l.items.includes(adding) ? "✓" : "+"}
                </button>
              ))
            ) : panel === "Herramientas" ? (
              <>
                <label className="power-option">
                  <input
                    type="checkbox"
                    checked={low}
                    onChange={() => setLow(!low)}
                  />
                  Modo de bajo consumo
                </label>
                <p>
                  Prioriza la vista de lista y pausa la creación de miniaturas.
                  Conserva la calidad de reproducción y proyección.
                </p>
                <button onClick={() => open("Fondos")}>Fondos</button>
                <button onClick={() => open("Caché")}>
                  Almacenamiento de miniaturas
                </button>
                <button onClick={() => open("Celular")}>
                  Control desde el celular {remote ? "· activo" : ""}
                </button>
                <button onClick={() => open("Multimedia")}>
                  Biblioteca multimedia
                </button>
                <button onClick={() => open("Catálogo")}>
                  Temas y catálogo
                </button>
                <button onClick={() => open("Favoritos")}>Favoritos</button>
                <button onClick={() => open("Personalizar")}>
                  Personalizar letra
                </button>
                <button onClick={audioMode}>
                  Modo de audio · {instrument ? "Instrumental" : "Cantado"}
                </button>
              </>
            ) : panel === "Modo de audio" ? (
              <>
                <p>
                  Elige la versión que se usará en este himno y en los
                  siguientes.
                </p>
                <select
                  aria-label="Versión"
                  value={mode ? "i" : "c"}
                  onChange={(e) => setMode(e.target.value === "i")}
                >
                  <option value="c">Cantado</option>
                  <option value="i">Instrumental</option>
                </select>
                <p>
                  {Object.keys(tracks).length} pistas instrumentales
                  disponibles. Si falta una pista se usará la versión cantada.
                </p>
                {instrumentalDir && (
                  <p>Carpeta de instrumentales · {instrumentalDir}</p>
                )}
                {desktop && (
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const dir = await invoke("pick_folder");
                        if (dir) {
                          if (instrument && s && a.current) {
                            resume.current = {
                              time: a.current.currentTime,
                              playing: !a.current.paused,
                            };
                          }
                          const index = await desktopIndex(
                            "instrumentals",
                            dir,
                          );
                          if (
                            (index.tracks[num] || hymns?.tracks[num]) ===
                            tracks[num]
                          )
                            resume.current = null;
                          await scan(index);
                          if (!Object.keys(index.tracks).length)
                            E(
                              "No se encontraron pistas numeradas del 001 al 613.",
                            );
                        }
                      } catch (error) {
                        resume.current = null;
                        E("Instrumentales · " + String(error));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Vincular carpeta de instrumentales
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() =>
                    refreshMedia().catch((error) => E(String(error)))
                  }
                >
                  Actualizar pistas
                </button>
                {mode && s && !tracks[num] && (
                  <strong>
                    El himno {pad(num)} solo está disponible en versión cantada.
                  </strong>
                )}
                <button
                  className="gold"
                  disabled={mode === instrument}
                  onClick={() => {
                    switchVersion();
                    open("");
                  }}
                >
                  Confirmar cambio
                </button>
                <button onClick={() => open("")}>Cancelar</button>
              </>
            ) : panel === "Celular" ? (
              <>
                <strong>Wi-Fi local</strong>
                <p>
                  Conecta ambos equipos a la misma red wifi. Escanea el QR y
                  escribe el PIN.
                </p>
                {!remote && (
                  <select value={ip} onChange={(e) => setIp(e.target.value)}>
                    {ips.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                )}
                {remote && (
                  <>
                    <img className="qr" src={remote.qr} />
                    <strong className="pin">PIN {remote.pin}</strong>
                    <center>
                      {remote.url} · {count} conexiones
                    </center>
                  </>
                )}
                {!online ? (
                  <p>Control local sin conexión. Pulsa Actualizar redes.</p>
                ) : !ip ? (
                  <p>Conecta la laptop a una red local.</p>
                ) : null}
                <button
                  className="gold"
                  disabled={!ip && !remote}
                  onClick={connect}
                >
                  {remote ? "Desconectar todos" : "Activar control"}
                </button>
                {!remote && (
                  <button onClick={() => refreshNetwork()}>
                    Actualizar redes
                  </button>
                )}
              </>
            ) : panel === "Caché" ? (
              <CachePanel />
            ) : panel === "Fondos" ? (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={shuffle}
                    onChange={() => setShuffle(!shuffle)}
                  />{" "}
                  Fondo aleatorio al cambiar de himno
                </label>
                <button onClick={randomize}>Elegir otro al azar</button>
                <label className="upload">
                  <ImagePlus /> Añadir imágenes o videos
                  <input
                    hidden
                    multiple
                    type="file"
                    accept="image/*,video/*"
                    onChange={upload}
                  />
                </label>
                <p>
                  Los videos se repiten sin sonido. Puedes cambiarlos mientras
                  canta la congregación.
                </p>
                <div className="tiles">
                  {[...presets, ...files].map((f) => (
                    <Tile
                      f={f}
                      key={f.id}
                      chosen={bgid === f.id}
                      pick={() => B(f.id)}
                      remove={() => {
                        if (bgid === f.id) B("notes");
                        F(files.filter((x) => x !== f));
                        library("delete", f.id).catch(() =>
                          E("No se pudo eliminar el fondo guardado."),
                        );
                      }}
                    />
                  ))}
                </div>
              </>
            ) : panel === "Personalizar" ? (
              <div className="prefs">
                {s && (
                  <label>
                    Tema
                    <select
                      value={themesBySong[num] || category(num)}
                      onChange={(e) =>
                        changeTheme({ ...themesBySong, [num]: e.target.value })
                      }
                    >
                      {themes.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Fuente
                  <select
                    value={opts.font}
                    onChange={(e) => settings("font", e.target.value)}
                  >
                    <option value={initial.font}>Moderna</option>
                    <option value="Georgia, serif">Clásica</option>
                    <option value="Verdana, sans-serif">Verdana</option>
                  </select>
                </label>
                <label>
                  Color de letra
                  <input
                    type="color"
                    value={opts.color}
                    onChange={(e) => settings("color", e.target.value)}
                  />
                </label>
                <label>
                  Tamaño · {Math.round(opts.size * 100)} %
                  <input
                    type="range"
                    min=".55"
                    max="1.3"
                    step=".05"
                    value={opts.size}
                    onChange={(e) => settings("size", +e.target.value)}
                  />
                </label>
                <label>
                  Oscurecer fondo
                  <input
                    type="range"
                    min="0"
                    max=".85"
                    step=".05"
                    value={opts.dark}
                    onChange={(e) => settings("dark", +e.target.value)}
                  />
                </label>
                {s && (
                  <label>
                    Adelanto de letra · {delay / 1000} s
                    <input
                      type="range"
                      min="-10000"
                      max="10000"
                      step="250"
                      value={delay}
                      onChange={(e) => G({ ...delays, [num]: +e.target.value })}
                    />
                  </label>
                )}
                <button
                  onClick={() => {
                    O(initial);
                    G({ ...delays, [num]: 0 });
                  }}
                >
                  Restablecer
                </button>
              </div>
            ) : panel === "Letra" ? (
              slides.map((t, j) => (
                <button
                  key={j}
                  className={"verse " + (current === j ? "on" : "")}
                  onClick={() => {
                    M(null);
                    a.current.currentTime = (t.inicio_ms - delay + 40) / 1000;
                  }}
                >
                  <b>
                    {t.tipo === "coro" ? "Coro" : t.estrofa} ·{" "}
                    {time(t.inicio_ms / 1000)}
                  </b>
                  {t.lineas.join(" ")}
                </button>
              ))
            ) : (
              <>
                {panel === "Mi lista" && (
                  <>
                    <select
                      aria-label="Lista activa"
                      value={active}
                      onChange={(e) => changeList(+e.target.value)}
                    >
                      {lists.map((l, i) => (
                        <option key={i} value={i}>
                          {l.name} · {l.items.length}
                        </option>
                      ))}
                    </select>
                    <input
                      className="filter"
                      placeholder="Nombre de lista"
                      maxLength={50}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                    <div className="strip">
                      <button
                        disabled={!draft.trim()}
                        onClick={() => saveList(false)}
                      >
                        Crear lista
                      </button>
                      <button
                        disabled={!draft.trim()}
                        onClick={() => saveList(true)}
                      >
                        Renombrar
                      </button>
                      {lists.length > 1 && (
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                "¿Eliminar la lista " +
                                  lists[active].name +
                                  "?",
                              )
                            ) {
                              changeList(0);
                              setLists(lists.filter((_, i) => i !== active));
                            }
                          }}
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                    {continuous ? (
                      <button onClick={() => C(false)}>
                        Detener avance automático
                      </button>
                    ) : (
                      <p>
                        Los himnos sueltos terminan sin avanzar. Pulsa
                        Reproducir lista para iniciar la secuencia.
                      </p>
                    )}
                    <button onClick={() => open("Catálogo")}>
                      + Añadir himnos
                    </button>
                    <button onClick={() => open("Multimedia")}>
                      + Añadir multimedia
                    </button>
                    {!!queue.length && (
                      <button
                        className="gold"
                        onClick={() => select(queue[0], true, true)}
                      >
                        Reproducir lista
                      </button>
                    )}
                  </>
                )}
                {panel === "Catálogo" && (
                  <select
                    aria-label="Tema"
                    value={theme}
                    onChange={(e) => setTheme(e.target.value)}
                  >
                    <option value="">Todos los temas</option>
                    {themes.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                )}
                {panel !== "Mi lista" && search}
                <div>
                  {results.length ? (
                    rows(results)
                  ) : (
                    <p>
                      {panel === "Favoritos"
                        ? "Marca el corazón de tus himnos preferidos."
                        : panel === "Mi lista"
                          ? "Añade himnos con el botón + del catálogo."
                          : query
                            ? "Sin resultados"
                            : "Escribe un número o título."}
                    </p>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
      {err && (
        <button className="error" onClick={() => E("")}>
          {err} ×
        </button>
      )}
    </div>
  );
}
function Tile({ f, chosen, pick, remove }) {
  const [url, set] = state(f.url);
  effect(() => {
    if (f.file) {
      let u = URL.createObjectURL(f.file);
      set(u);
      return () => URL.revokeObjectURL(u);
    }
  }, []);
  return (
    <div>
      <button className={"tile " + (chosen ? "on" : "")} onClick={pick}>
        {f.poster ? (
          <img src={f.poster} alt={f.name} />
        ) : url ? (
          f.video ? (
            <div className="movie">
              <Video size={30} />
            </div>
          ) : (
            <img src={url} />
          )
        ) : (
          <div />
        )}
        <span>
          {f.video && <Video size={13} />} {f.name}
        </span>
      </button>
      {f.file && <Button icon={Trash2} tip="Eliminar fondo" onClick={remove} />}
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  location.hash === "#screen" ? <Screen /> : <App />,
);
