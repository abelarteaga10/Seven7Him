import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const media = createRequire(import.meta.url)("./src-tauri/motor/media.cjs");

function serveMedia(server) {
  const base = fileURLToPath(new URL("./src-tauri/", import.meta.url));
  server.middlewares.use(media.mediaRoutes(base));
}

export default defineConfig({
  base: "./",
  plugins: [{
    name: "seven7him-media",
    configureServer: serveMedia,
    configurePreviewServer: serveMedia,
  }],
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: ["."] },
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    assetsInlineLimit: 15000000,
    target: "es2020",
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
