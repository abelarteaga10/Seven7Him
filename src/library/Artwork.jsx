import React, { useEffect, useState } from "react";
import {
  Folder,
  Music2,
  Music4,
  Video,
  BookOpen,
  Globe2,
  Heart,
  Sun,
  Mountain,
  Mic2,
  Users,
  Church,
  Star,
  Headphones,
} from "lucide-react";
import { loadPicture, subscribe } from "./previews";

export const colors = {
  Miel: "#e4a339",
  Mar: "#20a399",
  Ciruela: "#a26fc6",
  Cielo: "#378bda",
  Coral: "#de6077",
  Ámbar: "#df7337",
  Oliva: "#779951",
  Pizarra: "#738399",
};
export const symbols = {
  Carpeta: Folder,
  Música: Music2,
  Canto: Mic2,
  Libro: BookOpen,
  Mundo: Globe2,
  Video,
  Corazón: Heart,
  Sol: Sun,
  Montaña: Mountain,
  Grupo: Users,
  Iglesia: Church,
  Estrella: Star,
  Audios: Headphones,
};
export function styleOf(item) {
  let icon = "Música";
  if (/escuela|estudio|lecci|biblia/i.test(item.title)) icon = "Libro";
  else if (/conquist|campor|aventur/i.test(item.title)) icon = "Montaña";
  else if (/j[oó]venes|juvenil|grupo/i.test(item.title)) icon = "Grupo";
  else if (/iglesia|culto/i.test(item.title)) icon = "Iglesia";
  else if (/karaoke|especial|coro/i.test(item.title)) icon = "Canto";
  else if (item.children.some((x) => x.video)) icon = "Video";
  else if (item.count) icon = "Audios";
  const names = Object.keys(colors);
  return { color: item.color || names[item.tint % names.length], icon: item.icon || icon };
}
export function FolderArt({ item }) {
  const style = styleOf(item),
    Icon = symbols[style.icon] || Folder;
  return (
    <span className="folder-art" style={{ "--tint": colors[style.color] }} aria-hidden="true">
      <svg viewBox="0 0 116 94" fill="none">
        <path
          d="M3 48V13Q3 3 14 3H43Q49 3 53 8L60 16H102Q113 16 113 27V48Z"
          fill="var(--tint)"
          stroke="currentColor"
        />
        <rect x="9" y="21" width="97" height="50" rx="7" fill="#fffbec" />
        <path
          d="M2 36Q2 25 14 25H102Q114 25 114 36L111 81Q110 91 100 91H16Q6 91 5 81Z"
          fill="var(--tint)"
          stroke="currentColor"
        />
        <path
          d="M2 36Q2 25 14 25H102Q114 25 114 36L111 81Q110 91 100 91H16Q6 91 5 81Z"
          fill="url(#folder-light)"
        />
      </svg>
      <Icon className="folder-mark" strokeWidth={1.85} />
    </span>
  );
}
export function Artwork({ item, low = false }) {
  const [picture, setPicture] = useState();

  useEffect(() => {
    let url;
    setPicture(null);
    const cancel = loadPicture(
      item,
      (blob) => {
        url = URL.createObjectURL(blob);
        setPicture(url);
      },
      low,
    );
    const clear = () => {
      cancel();
      if (url) URL.revokeObjectURL(url);
      url = null;
    };
    const unsub = subscribe((id) => {
      if (id === null) {
        clear();
        setPicture(null);
      }
    });
    return () => {
      unsub();
      clear();
    };
  }, [item.id, item.modified, item.bytes, item.available, low]);
  return picture ? (
    <img src={picture} alt="" decoding="async" />
  ) : (
    <span className="placeholder">{item.video ? <Video /> : <Music4 />}</span>
  );
}
