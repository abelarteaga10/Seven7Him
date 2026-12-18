import { useCallback, useEffect, useRef, useState } from "react";
import { Channel, invoke, isTauri } from "@tauri-apps/api/core";
import { prune } from "./previews";

// La respuesta del comando y los mensajes pueden llegar en distinto orden.
// No publicar datos parciales ni depender de una única respuesta grande.
export function readIndex(command, args = {}) {
  return new Promise((resolve, reject) => {
    const parts = [];
    const output = new Channel((chunk) => {
      if (chunk) parts.push(chunk);
      else {
        try {
          resolve(parts.length ? JSON.parse(parts.join("")) : null);
        } catch (e) {
          reject(e);
        }
      }
    });
    invoke(command, { ...args, output }).catch(reject);
  });
}

export function useCatalogue(service, error, low, playing) {
  const [data, setData] = useState({ folders: [], media: [] });
  const [indexing, setBusy] = useState(false);
  const pending = useRef(0),
    tail = useRef(Promise.resolve()),
    conserve = useRef(false);
  conserve.current = low || playing;
  const edit = useCallback(
    async (op, dir = null, old = null) => {
      if (pending.current && (op === "poll" || op === "quiet")) return;
      const wait = op !== "poll" && op !== "quiet";
      pending.current++;
      let timer;
      try {
        const native = isTauri();
        if (native && (op === "pick" || op === "locate")) {
          dir = await invoke("pick_folder");
          if (!dir) return;
          if (op === "pick") op = "add";
        }
        // El selector puede quedar abierto o cancelarse mientras llega el índice.
        // Aplicar las respuestas en el mismo orden que las operaciones de disco.
        timer = wait && setTimeout(() => setBusy(true), 180);
        const result = tail.current.then(() =>
          native
            ? readIndex("catalogue", { op, dir, old })
            : ["add", "remove", "pick", "locate"].includes(op)
              ? service("folder", { op, dir, old })
              : service("scan"),
        );
        tail.current = result.catch(() => {});
        const next = await result;
        if (next) {
          if (!next.folders)
            throw Error("Cierra la edición anterior del motor local y vuelve a abrir Seven7Him.");
          setData(next);
          if (op !== "cached" || next.media.length) prune(next.media).catch(() => {});
        }
      } catch (e) {
        if (isTauri() || !["cached", "poll", "quiet"].includes(op)) error("Biblioteca · " + String(e));
      } finally {
        clearTimeout(timer);
        if (!--pending.current) setBusy(false);
      }
    },
    [service, error],
  );
  useEffect(() => {
    let closed = false,
      timer;
    const repeat = async () => {
      if (closed) return;
      await edit(conserve.current ? "quiet" : "poll");
      if (!closed) timer = setTimeout(repeat, isTauri() ? (conserve.current ? 12000 : 4000) : 45000);
    };
    (async () => {
      await edit("cached");
      if (!closed && isTauri()) await edit("verify");
      if (!closed) timer = setTimeout(repeat, 4000);
    })();
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [edit]);
  return { data, indexing, edit };
}
