import { readFileSync, writeFileSync } from "node:fs";
import media from "./src-tauri/motor/media.cjs";
const fileHymns = media.hymnUrls(media.readHymns("src-tauri"), true);
const read = (p) => readFileSync("dist/" + p, "utf8");
const page = read("index.html")
  .replace(
    /<script [^>]*src="([^"]+)"><\/script>/,
    (_, p) =>
      '<script type="module">window.fileHymns=' + JSON.stringify(fileHymns) + ";\n" +
      read(p).replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(
    /<link [^>]*href="([^"]+)">/,
    (_, p) => "<style>" + read(p) + "</style>",
  );
writeFileSync("src-tauri/Himnario.html", page);
