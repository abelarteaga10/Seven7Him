import { build } from "esbuild";
import fs from "node:fs";
const result = await build({
  entryPoints: ["src/mobile.js"],
  bundle: true,
  minify: true,
  write: false,
});
fs.writeFileSync(
  "src-tauri/motor/mobile.html",
  fs
    .readFileSync("mobile.template", "utf8")
    .replace("/*APP*/", () =>
      result.outputFiles[0].text.replaceAll("</script", "<\\/script"),
    ),
);
