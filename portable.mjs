import { readFileSync, writeFileSync } from "node:fs";
const read = (p) => readFileSync("dist/" + p, "utf8");
const page = read("index.html")
  .replace(
    /<script [^>]*src="([^"]+)"><\/script>/,
    (_, p) =>
      '<script type="module">' +
      read(p).replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(
    /<link [^>]*href="([^"]+)">/,
    (_, p) => "<style>" + read(p) + "</style>",
  );
writeFileSync("src-tauri/Himnario.html", page);
