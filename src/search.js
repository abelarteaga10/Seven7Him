import Fuse from "fuse.js";
import songs from "./catalog.json";
export const clean = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const rules = {
  Sábado: "sabado|dia de reposo|santo dia",
  Navidad: "belen|navidad|pesebre|noche de paz",
  "Segunda venida": "vendra|viene ya|segunda venida|regresara|pronto vuelve",
  "Santa Cena": "santa cena|comunion|pan y vino|pan de vida",
  Bautismo: "bautismo|bautiz|jordan",
  "Familia e infancia": "hogar|familia|madre|ninos|matrimonio|pequenitos",
  Juventud: "joven|juventud|conquistador",
  "Misión y servicio":
    "mision|servir|obrero|predica|evangel|mensajero|sembrar|trabajar",
  Oración: "oracion|orad|orar|ruego|plegaria|escucha mi",
  Despedida: "desped|al partir|al separarnos|hasta vernos|al salir",
  "Adoración y alabanza": "gloria|alab|ador|cantad|hosanna|loor|aleluya",
  Gratitud: "gracias|gratitud|agrade|bendiciones",
  Consagración: "consagr|entrega|rindo|seguir|mi vida doy|todo a cristo",
  "Esperanza y consuelo":
    "paz|esperanza|consuelo|afliccion|refugio|cielo|descanso",
  "Salvación y gracia": "cruz|sangre|perdon|salva|gracia|redencion",
  "Fe y confianza": "confia|fe|seguro|firme|seguridad",
  "Amor cristiano": "amor|ama|bondad|caridad",
  "Vida cristiana": "camino|vida|andar|guia",
};
export const themes = Object.keys(rules);
const patterns = Object.values(rules).map(
  (r) => new RegExp("\\b(" + r + ")", "g"),
);
const docs = songs.map((s) => {
  const title = clean(s.titulo),
    lyrics = clean(s.diapositivas.map((t) => t.lineas.join(" ")).join(" "));
  const scores = patterns.map(
    (p) =>
      (title.match(p) || []).length * 7 +
      Math.min(5, (lyrics.match(p) || []).length),
  );
  const top = Math.max(...scores);
  return {
    numero: s.numero,
    title,
    lyrics,
    theme: top ? themes[scores.indexOf(top)] : "Vida cristiana",
  };
});
export const category = (n) => docs[n - 1].theme;
const fuse = new Fuse(docs, {
  keys: [
    { name: "title", weight: 0.75 },
    { name: "lyrics", weight: 0.25 },
  ],
  threshold: 0.35,
  ignoreLocation: true,
  ignoreFieldNorm: true,
});
export function find(text) {
  const q = clean(text);
  if (!q) return songs;
  if (/^\d+$/.test(q))
    return songs
      .filter(
        (s) =>
          String(s.numero).startsWith(q) ||
          String(s.numero).padStart(3, "0").startsWith(q),
      )
      .sort((a, b) => Number(b.numero === +q) - Number(a.numero === +q));
  const exact = docs
    .filter((d) => d.title.includes(q) || d.lyrics.includes(q))
    .sort((a, b) => Number(b.title.includes(q)) - Number(a.title.includes(q)));
  const hits =
    q.length < 3 ? [] : fuse.search(q, { limit: 50 }).map((r) => r.item);
  return [...new Set([...exact, ...hits])].map((d) => songs[d.numero - 1]);
}
