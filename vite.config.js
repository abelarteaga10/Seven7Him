import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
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
