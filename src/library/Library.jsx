import React, { memo, useState, useRef, useEffect, useMemo, useLayoutEffect } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  Heart,
  MoreHorizontal,
  List,
  LayoutGrid,
  Grid2X2,
  Grid3X3,
  Plus,
  Play,
  Video,
  Check,
  Music2,
  Search,
  X,
  Pin,
  Pencil,
  RefreshCw,
  Unlink,
  Palette,
  Shapes,
  HardDrive,
  AudioLines,
  Loader2,
  FileSearch,
  CircleAlert,
  ExternalLink,
  Trash2,
} from "lucide-react";
import {
  catalogueTree,
  compare,
  contains,
  ordering,
  timesFor,
  bytes,
  clock,
  searchBatches,
} from "./model";
import { durations, subscribe, showLocation, measureMissing, cacheInfo, clearCache } from "./previews";
import { Artwork, FolderArt, colors, symbols, styleOf } from "./Artwork";
import "./library.css";

const views = {
  large: ["Iconos grandes", Grid2X2],
  medium: ["Iconos medianos", LayoutGrid],
  small: ["Iconos pequeños", Grid3X3],
  list: ["Lista", List],
};
const modes = Object.keys(views);
const filters = { Todos: null, Videos: Play, Audios: Music2, Carpetas: Folder };
function stored(key) {
  try {
    return JSON.parse(localStorage.getItem("s7-" + key)) || {};
  } catch {
    return {};
  }
}
function save(key, value) {
  try {
    localStorage.setItem("s7-" + key, JSON.stringify(value));
  } catch {}
}
const count = (n) => n + " archivo" + (n === 1 ? "" : "s");
function Option({ icon: Icon, children, onClick, active, disabled, danger }) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={danger ? "danger" : active ? "chosen" : ""}
      onClick={onClick}
    >
      {Icon && <Icon size={17} />} {children}
      {active && <Check size={16} />}
    </button>
  );
}
function Dialog({ title, close, children }) {
  const box = useRef();
  useEffect(() => {
    const d = box.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={box}
      className="lib-dialog"
      onCancel={close}
      onClick={(e) => {
        if (e.target === box.current) close();
      }}
    >
      <section>
        <div className="strip">
          <h2>{title}</h2>
          <i />
          <button className="bare" onClick={close} title="Cerrar">
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function CachePanel() {
  const [stats, setStats] = useState(),
    [cleared, setCleared] = useState(false);
  useEffect(() => {
    cacheInfo().then(setStats);
  }, []);
  return (
    <div className="cache">
      <strong>Caché de miniaturas</strong>
      <p>
        {stats
          ? stats.count + " imágenes · " + bytes(stats.used) + " de " + bytes(stats.limit)
          : "Consultando…"}
      </p>
      <button
        disabled={!stats?.count}
        onClick={async () => {
          await clearCache();
          setStats(await cacheInfo());
          setCleared(true);
        }}
      >
        <Trash2 size={16} />
        Limpiar caché
      </button>
      {cleared && <p>Se limpiaron las vistas previas. Tus archivos se conservan.</p>}
    </div>
  );
}
function Properties({ item, section, close, update }) {
  const [name, setName] = useState(item.title);
  const [style, setStyle] = useState(styleOf(item));
  const [tab, setTab] = useState(section);
  return (
    <Dialog title="Personalizar carpeta" close={close}>
      <div className="art-preview">
        <FolderArt item={{ ...item, ...style }} />
        <strong>{name.trim() || item.name}</strong>
      </div>
      <div className="filter-tabs">
        {["Nombre", "Icono", "Color"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Nombre" ? (
        <>
          <input
            autoFocus
            aria-label="Nombre visual"
            className="filter"
            maxLength={90}
            value={name}
            placeholder={item.name}
            onChange={(e) => setName(e.target.value)}
          />
          <p>El nombre en Windows sigue siendo «{item.name}».</p>
        </>
      ) : (
        <div className="palette">
          {Object.entries(tab === "Color" ? colors : symbols).map(([label, Icon]) => (
            <button
              key={label}
              title={label}
              aria-pressed={tab === "Color" ? label === style.color : label === style.icon}
              onClick={() => setStyle({ ...style, [tab === "Color" ? "color" : "icon"]: label })}
            >
              {tab === "Color" ? <span style={{ background: Icon }} /> : <Icon size={24} />}
            </button>
          ))}
        </div>
      )}
      <div className="dialog-end">
        <button onClick={close}>Cancelar</button>
        <button
          className="gold"
          onClick={() => {
            update(item, { ...style, alias: name.trim() === item.name ? "" : name.trim() });
            close();
          }}
        >
          Guardar
        </button>
      </div>
    </Dialog>
  );
}
function Menu({ anchor, close, children }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current,
      rect = el.getBoundingClientRect();
    el.style.top = Math.max(8, Math.min(innerHeight - rect.height - 8, anchor.bottom + 5)) + "px";
    el.style.left = Math.max(8, Math.min(innerWidth - rect.width - 8, anchor.right - rect.width)) + "px";
    el.focus();
    window.addEventListener("resize", close);
    return () => window.removeEventListener("resize", close);
  }, [anchor]);
  return (
    <div
      className="menu-layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        tabIndex={-1}
        className="lib-menu"
        ref={ref}
        onClick={close}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
        }}
      >
        {children}
      </div>
    </div>
  );
}
function Duration({ id }) {
  const [d, set] = useState(durations.get(id));
  useEffect(() => {
    set(durations.get(id));
    return subscribe((changed) => {
      if (changed === id || !changed || changed === "loaded") set(durations.get(id));
    });
  }, [id]);
  return <span className="duration">{clock(d)}</span>;
}

const Entry = memo(function Entry({ item, low, active, inList, favorite, showOrigin, menu, open, api }) {
  const label = item.title;
  const origin = showOrigin && item.owner;
  return (
    <article
      className={
        "entry " +
        (item.dir ? "directory" : "file") +
        (active ? " active-song" : "") +
        (!item.available ? " offline" : "")
      }
    >
      <button
        className="entry-open"
        onClick={() => open(item)}
        title={item.dir ? label : "Reproducir " + label}
        disabled={!item.available && !item.dir}
      >
        {item.dir ? (
          <FolderArt item={item} />
        ) : (
          <span className="poster">
            <Artwork item={item} low={low} />
            <span className="cover-play">
              {active ? <AudioLines /> : <Play size={18} fill="currentColor" />}
            </span>
          </span>
        )}
        <span className="details">
          <strong>{label}</strong>
          <span className="description">
            {item.dir ? (
              item.available ? (
                count(item.count)
              ) : (
                "No disponible"
              )
            ) : (
              <>
                {item.video ? <Video size={14} /> : <Music2 size={14} />}
                {item.video ? "Video" : "Audio"} · {item.format}
              </>
            )}
          </span>
          {origin && <span className="origin">{origin.title}</span>}
        </span>
        {item.dir ? (
          <ChevronRight className="chevron" size={19} />
        ) : (
          <>
            <Duration id={item.id} />
            <span className="file-size">{bytes(item.bytes)}</span>
          </>
        )}
      </button>
      {item.pinned && <Pin className="pin-badge" size={15} fill="currentColor" />}
      <div className="entry-actions">
        {!item.dir && (
          <>
            <button
              className={favorite ? "liked" : ""}
              title={favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
              onClick={() => api.current.favorite(item.id)}
            >
              <Heart />
            </button>
            <button
              title={inList ? "Quitar de la lista activa" : "Agregar a la lista activa"}
              onClick={() => api.current.queue(item.id)}
            >
              {inList ? <Check /> : <Plus />}
            </button>
          </>
        )}
        <button title={"Opciones de " + label} onClick={(e) => menu(e, item)}>
          <MoreHorizontal />
        </button>
      </div>
    </article>
  );
});

function VirtualGrid({ items, mode, root, session, scope, zoom, empty, ...props }) {
  const box = useRef(),
    [view, setView] = useState({ w: 0, h: 0, y: 0 });
  const columns =
    mode === "list"
      ? 1
      : Math.max(
          1,
          Math.floor(
            (view.w + 14) /
              (root
                ? { large: 560, medium: 392, small: 320 }[mode]
                : { large: 408, medium: 282, small: 206 }[mode]),
          ),
        );
  const gap = mode === "list" ? 5 : mode === "small" ? 10 : 16;
  const width = (view.w - gap * (columns - 1)) / columns;
  const height =
    mode === "list"
      ? 58
      : root
        ? { large: 168, medium: 134, small: 106 }[mode]
        : Math.ceil((width * 9) / 16) + (props.showOrigin ? 91 : 72);
  const pitch = height + gap;
  const rows = Math.ceil(items.length / columns);
  const first = Math.max(0, Math.floor(view.y / pitch) - 1);
  const end = Math.min(rows, Math.ceil((view.y + view.h) / pitch) + 2);
  useLayoutEffect(() => {
    const node = box.current;
    const measure = () => setView({ w: node.clientWidth, h: node.clientHeight, y: node.scrollTop });
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    const wheel = (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
        zoom(e.deltaY > 0 ? 1 : -1);
      }
    };
    const area = node.closest(".library");
    area.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      area.removeEventListener("wheel", wheel);
    };
  }, [zoom]);
  useLayoutEffect(() => {
    if (!view.w || !items.length) return;
    const node = box.current;
    node.scrollTop = session.scroll[scope] || 0;
    setView((v) => ({ ...v, y: node.scrollTop }));
  }, [scope, view.w, items.length === 0, mode]);
  return (
    <div
      className={"library-scroll " + mode + (root ? " roots" : "")}
      ref={box}
      onScroll={(e) => {
        const y = e.currentTarget.scrollTop;
        session.scroll[scope] = y;
        setView((v) => ({ ...v, y }));
      }}
    >
      {!items.length ? (
        empty
      ) : (
        <div className="virtual-space" style={{ height: rows * pitch }}>
          <div
            className="library-grid"
            style={{
              top: first * pitch,
              gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))",
              gap,
              gridAutoRows: height,
            }}
          >
            {!!view.w &&
              items
                .slice(first * columns, end * columns)
                .map((item) => (
                  <Entry
                    key={item.id}
                    item={item}
                    {...props}
                    active={props.current === item.id}
                    inList={props.queue.includes(item.id)}
                    favorite={props.favorites.includes(item.id)}
                  />
                ))}
          </div>
        </div>
      )}
    </div>
  );
}

export const Library = memo(function Library({
  data,
  session,
  api,
  low,
  playing,
  current,
  queue,
  favorites,
  busy,
}) {
  const [styles, setStyles] = useState(() => stored("folderStyles"));
  const [prefs, setPrefs] = useState(() => stored("explorer"));
  const tree = useMemo(() => catalogueTree(data, styles), [data, styles]);
  const [location, locate] = useState(session.path || "");
  const folder = tree.dirs.get(location);
  const id = folder?.id || "home";
  const [popup, setPopup] = useState(null),
    [modal, setModal] = useState(null),
    [path, setPath] = useState("");
  const [, refresh] = useState(0),
    [tick, rerank] = useState(0);
  const { filter = "Todos", query = "" } = session.states[id] || {};
  const view = prefs[id]?.view || prefs.defaultView || "medium";
  const mode = low ? "list" : view;
  const order = prefs[id]?.order || "az";
  const [ViewName, ViewIcon] = views[mode];
  const scope = id + "|" + filter + "|" + query;
  const change = (patch) => {
    const next = { ...prefs, [id]: { ...prefs[id], ...patch } };
    if (patch.view) next.defaultView = patch.view;
    setPrefs(next);
    save("explorer", next);
  };
  useEffect(() => {
    if (!prefs[id]?.view) change({ view });
  }, [id]);
  const zoom = React.useCallback(
    (d) => {
      if (!low) change({ view: modes[Math.max(0, Math.min(3, modes.indexOf(view) + d))] });
    },
    [view, prefs, id, low],
  );
  const adjust = (patch) => {
    session.states[id] = { ...session.states[id], ...patch };
    refresh((x) => x + 1);
  };
  function style(item, patch) {
    const value = { ...styles, [item.id]: { ...styles[item.id], ...patch } };
    setStyles(value);
    save("folderStyles", value);
  }
  const go = (item) => {
    session.path = item?.path || "";
    locate(session.path);
  };
  const open = (item) => {
    if (item.dir) go(item);
    else api.current.play(item.id);
  };
  const menu = (e, target) => setPopup({ target, anchor: e.currentTarget.getBoundingClientRect() });
  const close = () => setModal(null);
  useEffect(() => {
    if (!folder && location && !busy && data.folders.length) go(null);
  }, [data, location, busy]);
  const crumbs = [];
  for (let d = folder; d; d = d.owner) crumbs.unshift(d);
  const sortingTime = order === "short" || order === "long";
  const compareItems = useMemo(
    () => compare(order, sortingTime ? timesFor(tree.all, durations) : durations),
    [tree, order, tick],
  );
  const pool = useMemo(() => {
    const input = query ? tree.all.filter((x) => contains(folder, x)) : folder?.children || tree.roots;
    return input.filter(
      (x) =>
        filter === "Todos" ||
        (filter === "Carpetas" ? x.dir : !x.dir && x.video === (filter === "Videos")),
    );
  }, [tree, folder, !!query, filter]);
  useEffect(() => {
    if (!sortingTime) return;
    let timer;
    const unsubscribe = subscribe(() => {
      timer ||= setTimeout(() => {
        timer = null;
        rerank((x) => x + 1);
      }, 850);
    });
    const cancel =
      low || playing ? () => {} : measureMissing(tree.all.filter((x) => !x.dir && contains(folder, x)));
    return () => {
      clearTimeout(timer);
      unsubscribe();
      cancel();
    };
  }, [tree, folder, low, playing, sortingTime]);
  const [results, setResults] = useState(null);
  useEffect(() => {
    if (!query) {
      setResults(null);
      return;
    }
    return searchBatches(pool, query, compareItems, (rows, more) => setResults({ scope, rows, more }));
  }, [pool, scope, compareItems]);
  const sorted = useMemo(
    () => (query ? [] : pool.slice().sort(compareItems)),
    [pool, compareItems, !!query],
  );
  const searching = query && (results?.scope !== scope || results.more);
  const items = query ? (results?.scope === scope ? results.rows : []) : sorted;
  const add = () => api.current.edit("pick");
  const search = (
    <div className="lib-search">
      <Search size={19} />
      <input
        type="text"
        aria-label="Buscar en biblioteca"
        placeholder={folder ? "Buscar en " + folder.title : "Buscar carpetas, canciones o videos"}
        value={query}
        onChange={(e) => adjust({ query: e.target.value })}
      />
      {query && (
        <button className="bare" title="Limpiar búsqueda" onClick={() => adjust({ query: "" })}>
          <X size={16} />
        </button>
      )}
    </div>
  );
  const selectors = (
    <div className="view-tools">
      {busy && (
        <span className="indexing" role="status">
          <Loader2 size={16} /> Actualizando
        </span>
      )}
      <button
        className="bare"
        onClick={(e) => menu(e, "order")}
        title={"Ordenar por · " + ordering[order]}
      >
        <ArrowUpDown size={17} />
        <span>Ordenar por</span>
      </button>
      <button className="bare" onClick={(e) => menu(e, "mode")} title={"Vista · " + ViewName}>
        <ViewIcon size={18} />
        <span>Vista</span>
      </button>
      <button className="bare" title="Opciones de biblioteca" onClick={(e) => menu(e, "tools")}>
        <MoreHorizontal size={19} />
      </button>
    </div>
  );
  const item = popup?.target;
  const showLocationOf = (item) => showLocation(item).catch((e) => api.current.error(String(e)));
  return (
    <main className="library">
      {!folder ? (
        <>
          <h1>Biblioteca multimedia</h1>
          <div className="search-line">
            {search}
            <button className="gold add-folder" onClick={add} disabled={busy}>
              <Plus size={19} />
              Agregar carpeta
            </button>
          </div>
          <div className="shelf">
            <h2>{query ? "Resultados" : "Mis carpetas"}</h2>
            {selectors}
          </div>
        </>
      ) : (
        <>
          <div className="crumbs">
            <button title="Regresar" onClick={() => go(folder.owner)}>
              <ArrowLeft size={18} />
            </button>
            <button onClick={() => go(null)}>Biblioteca</button>
            {crumbs.map((d) => (
              <React.Fragment key={d.id}>
                <ChevronRight size={14} />
                <button title={d.title} onClick={() => go(d)}>
                  {d.title}
                </button>
              </React.Fragment>
            ))}
          </div>
          <div className="folder-line">
            <FolderArt item={folder} />
            <h1 title={folder.title}>{folder.title}</h1>
            <span>{count(folder.count)}</span>
            <button className="bare" title="Opciones de carpeta" onClick={(e) => menu(e, folder)}>
              <MoreHorizontal size={18} />
            </button>
            {search}
          </div>
          <div className="shelf">
            <div className="filter-tabs">
              {Object.entries(filters).map(([label, Icon]) => (
                <button
                  key={label}
                  aria-pressed={filter === label}
                  onClick={() => adjust({ filter: label })}
                >
                  {Icon && <Icon size={16} />}
                  {label}
                </button>
              ))}
            </div>
            {selectors}
          </div>
          {!folder.available && (
            <div className="unavailable">
              <CircleAlert size={17} /> Carpeta no disponible. Vuelve a conectar la unidad.
              {crumbs[0].linked && (
                <button onClick={() => api.current.edit("locate", null, crumbs[0].path)}>
                  Localizar carpeta
                </button>
              )}
            </div>
          )}
        </>
      )}
      <VirtualGrid
        key={scope}
        {...{ items, mode, session, scope, zoom, low, current, queue, favorites, menu, api, open }}
        root={!folder && !query}
        showOrigin={!!query}
        empty={
          <div className="empty">
            {searching || busy ? (
              <Loader2 size={36} />
            ) : query ? (
              <FileSearch size={40} />
            ) : (
              <FolderPlus size={42} />
            )}
            <h2>
              {searching
                ? "Buscando…"
                : busy
                  ? "Actualizando biblioteca…"
                  : query
                    ? "Sin coincidencias"
                    : folder
                      ? "No hay elementos en esta vista"
                      : "Vincula tu primera carpeta"}
            </h2>
            {!query && !folder && !busy && (
              <>
                <p>Accede a tus canciones y videos desde su ubicación original.</p>
                <button className="gold" onClick={add}>
                  <FolderPlus size={18} /> Agregar carpeta
                </button>
                <button className="bare" onClick={() => setModal({ type: "path" })}>
                  Vincular por ruta
                </button>
              </>
            )}
          </div>
        }
      />
      {popup && (
        <Menu anchor={popup.anchor} close={() => setPopup(null)}>
          {item === "mode" ? (
            Object.entries(views).map(([v, [label, Icon]]) => (
              <Option
                key={v}
                icon={Icon}
                active={mode === v}
                disabled={low}
                onClick={() => change({ view: v })}
              >
                {label}
              </Option>
            ))
          ) : item === "order" ? (
            Object.entries(ordering).map(([key, label]) => (
              <Option key={key} active={order === key} onClick={() => change({ order: key })}>
                {label}
              </Option>
            ))
          ) : item === "tools" ? (
            <>
              <Option icon={FolderPlus} onClick={add}>
                Agregar carpeta
              </Option>
              <Option icon={FolderSearch} onClick={() => setModal({ type: "path" })}>
                Vincular por ruta
              </Option>
              <Option icon={RefreshCw} onClick={() => api.current.edit("refresh")}>
                Actualizar biblioteca
              </Option>
              <Option icon={HardDrive} onClick={() => setModal({ type: "cache" })}>
                Caché de miniaturas
              </Option>
            </>
          ) : item.dir ? (
            <>
              <Option icon={FolderOpen} onClick={() => go(item)}>
                Abrir carpeta
              </Option>
              {[
                ["Nombre", "Cambiar nombre visual", Pencil],
                ["Icono", "Cambiar icono", Shapes],
                ["Color", "Cambiar color", Palette],
              ].map(([tab, label, Icon]) => (
                <Option key={tab} icon={Icon} onClick={() => setModal({ type: "style", item, tab })}>
                  {label}
                </Option>
              ))}
              <Option icon={Pin} onClick={() => style(item, { pinned: !item.pinned })}>
                {item.pinned ? "Desfijar" : "Fijar al inicio"}
              </Option>
              <Option icon={RefreshCw} onClick={() => api.current.edit("refresh", item.path)}>
                Actualizar contenido
              </Option>
              <Option
                icon={ExternalLink}
                disabled={!item.available}
                onClick={() => showLocationOf(item)}
              >
                Abrir ubicación en Windows
              </Option>
              {query && item.owner && (
                <Option icon={FolderSearch} onClick={() => go(item.owner)}>
                  Ver carpeta de origen
                </Option>
              )}
              {item.linked && !item.available && (
                <Option icon={FolderSearch} onClick={() => api.current.edit("locate", null, item.path)}>
                  Localizar carpeta
                </Option>
              )}
              {item.linked && (
                <Option danger icon={Unlink} onClick={() => setModal({ type: "unlink", item })}>
                  Desvincular carpeta
                </Option>
              )}
            </>
          ) : (
            <>
              <Option icon={Play} disabled={!item.available} onClick={() => open(item)}>
                Reproducir
              </Option>
              <Option icon={Heart} onClick={() => api.current.favorite(item.id)}>
                {favorites.includes(item.id) ? "Quitar de favoritos" : "Agregar a favoritos"}
              </Option>
              <Option icon={List} onClick={() => api.current.addTo(item.id)}>
                Añadir a una lista…
              </Option>
              <Option
                icon={FolderSearch}
                onClick={() => {
                  go(item.owner);
                  session.states[item.owner.id] = {};
                  refresh((x) => x + 1);
                }}
              >
                Ver carpeta de origen
              </Option>
              <Option
                icon={ExternalLink}
                disabled={!item.available}
                onClick={() => showLocationOf(item)}
              >
                Abrir ubicación en Windows
              </Option>
            </>
          )}
          {item === "mode" && low && <p>El modo de bajo consumo usa la lista compacta.</p>}
        </Menu>
      )}
      {modal?.type === "path" && (
        <Dialog title="Vincular por ruta" close={close}>
          <input
            className="filter"
            value={path}
            placeholder="D:\Música"
            aria-label="Ruta local"
            onChange={(e) => setPath(e.target.value)}
          />
          <button
            className="gold"
            disabled={!path.trim()}
            onClick={() => {
              api.current.edit("add", path.trim().replace(/^"|"$/g, ""));
              close();
              setPath("");
            }}
          >
            Vincular
          </button>
        </Dialog>
      )}
      {modal?.type === "cache" && (
        <Dialog title="Almacenamiento" close={close}>
          <CachePanel />
        </Dialog>
      )}
      {modal?.type === "style" && (
        <Properties item={modal.item} section={modal.tab} close={close} update={style} />
      )}
      {modal?.type === "unlink" && (
        <Dialog title="Desvincular carpeta" close={close}>
          <p>
            «{modal.item.title}» dejará de aparecer en tu biblioteca. Sus archivos se conservarán en
            Windows.
          </p>
          <div className="dialog-end">
            <button onClick={close}>Cancelar</button>
            <button
              className="gold"
              onClick={() => {
                api.current.edit("remove", modal.item.path);
                close();
              }}
            >
              Desvincular
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
});
