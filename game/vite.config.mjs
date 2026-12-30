import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Version the browser URL alongside the worker's R2 namespace.
const assetMount = "/cdn/crew-v1";

function routeRuntimeAssetsThroughEdge() {
  return {
    name: "human-override-r2-runtime-assets",
    enforce: "pre",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        // The preload URL must match the runtime URL to reuse the download.
        return html.replace(/(<link rel="preload" as="image" href=")\.?\/assets\/overload\//g, `$1${assetMount}/assets/overload/`);
      },
    },
    transform(code, id) {
      const normalized = id.replaceAll("\\", "/");
      if (!normalized.includes("/src/") || !code.includes("assets/overload/")) return null;
      const routed = code.replace(/(["'`])(?:\.\/|\/)assets\/overload\//g, `$1${assetMount}/assets/overload/`);
      return routed === code ? null : { code: routed, map: null };
    },
  };
}

// Mirror the worker's read-through asset route for local production previews.
function previewRuntimeAssets() {
  return {
    name: "overload-local-preview",
    configurePreviewServer(server) {
      server.middlewares.use((request, _response, next) => {
        if (request.url?.startsWith(`${assetMount}/assets/overload/`)) request.url = request.url.slice(assetMount.length);
        else if (request.url?.startsWith("/cdn/assets/overload/")) request.url = request.url.slice(4);
        next();
      });
    },
  };
}

function manualChunks(id) {
  const normalized = id.replaceAll("\\", "/");
  if (normalized.includes("/node_modules/phaser/")) return "phaser-vendor";
  if (normalized.includes("/node_modules/three/")) return "three-vendor";
  if (normalized.includes("/node_modules/react/")
    || normalized.includes("/node_modules/react-dom/")
    || normalized.includes("/node_modules/scheduler/")) return "react-vendor";
  if (normalized.includes("/src/game/assets/manifest.ts")) return "overload-assets";
  if (normalized.includes("/src/phaser/view/")) return "overload-view";
  if (normalized.includes("/src/phaser/")) return "overload-runtime";
  if (normalized.includes("/src/swarm/")) return "overload-simulation";
  return undefined;
}

export default defineConfig(({ command }) => ({
  base: "./",
  build: {
    outDir: "dist/client",
    chunkSizeWarningLimit: 1700,
    rollupOptions: {
      // Keep shared code out of the dynamically imported Phaser runtime.
      output: { manualChunks, onlyExplicitManualChunks: true },
    },
  },
  optimizeDeps: {
    include: ["react", "react-dom/client"],
  },
  server: {
    host: "0.0.0.0",
    allowedHosts: ["terminal.local"],
    warmup: {
      clientFiles: ["./src/main.jsx"],
    },
  },
  plugins: [
    previewRuntimeAssets(),
    ...(command === "build" ? [routeRuntimeAssetsThroughEdge()] : []),
    react(),
  ],
}));
