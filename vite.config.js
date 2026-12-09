import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  // Only VITE_* vars are loaded here; they are already public by definition and
  // are never inlined into anything but this build config.
  const env = loadEnv(mode, process.cwd(), "VITE_");

  // Dev-only proxy target. Falls back to the local backend when VITE_API_URL is
  // unset, so nothing depends on a hardcoded URL shipped in the config.
  const apiTarget = (env.VITE_API_URL || "").trim() || "http://localhost:3000";

  return {
    plugins: [react(), tailwindcss()],
    // GitHub Pages serves the site from /portfolio/, Vercel serves it from the
    // domain root. Without this the Vercel build emits /portfolio/assets/*,
    // which 404s and leaves a blank page.
    base: process.env.VERCEL ? "/" : "/portfolio/",
    server: {
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, "index.html"),
        },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
      },
    },
  };
});
