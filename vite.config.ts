import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { fileURLToPath, URL } from "node:url";

const usePolling = process.env["CHOKIDAR_USEPOLLING"] === "true";

/**
 * lucide-react's per-icon dynamic imports (the React shell's icon loader), served as they are in
 * dev: pre-bundling them makes some 1,500 chunks on every cold dev-server start.
 */
const ICON_IMPORTS = "lucide-react/dynamicIconImports";

/** Public files the service worker caches with the app's assets. */
const PRECACHED_PUBLIC = [
  "manifest.webmanifest",
  "icon.svg",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-512.png",
];

/**
 * The service worker's precache list (public/sw.js): a production build emits `sw-precache.js`
 * setting `self.CHLOROFIL_PRECACHE = { version, urls }`, the JS and CSS the app's page
 * (index.html) loads, statically or lazily, except lucide's per-icon chunks (loaded on first use,
 * some 1,500), plus the public files above. `version` is a hash of the list, so each build
 * installs a fresh cache.
 */
function precacheList(): Plugin {
  const appEntry = fileURLToPath(new URL("./index.html", import.meta.url));
  return {
    name: "chlorofil-precache",
    apply: "build",
    generateBundle(_options, bundle) {
      const chunks = new Map(
        Object.values(bundle).flatMap((file) =>
          file.type === "chunk" ? [[file.fileName, file] as const] : [],
        ),
      );
      const reached = new Set<string>();
      const visit = (fileName: string) => {
        const chunk = chunks.get(fileName);
        if (!chunk || reached.has(fileName)) return;
        if (chunk.moduleIds.every((id) => id.includes("/lucide-react/dist/esm/icons/"))) return;
        reached.add(fileName);
        for (const css of chunk.viteMetadata?.importedCss ?? []) reached.add(css);
        for (const next of [...chunk.imports, ...chunk.dynamicImports]) visit(next);
      };
      for (const chunk of chunks.values()) {
        if (chunk.isEntry && chunk.facadeModuleId === appEntry) visit(chunk.fileName);
      }
      const list = [...[...reached].sort(), ...PRECACHED_PUBLIC];
      const version = createHash("sha256").update(list.join("\n")).digest("hex").slice(0, 16);
      this.emitFile({
        type: "asset",
        fileName: "sw-precache.js",
        source: `self.CHLOROFIL_PRECACHE = ${JSON.stringify({ version, urls: list })};\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), precacheList()],
  build: { target: "es2022" },
  optimizeDeps: { exclude: [ICON_IMPORTS] },
  server: {
    host: "0.0.0.0",
    port: 9100,
    allowedHosts: ["web"],
    watch: {
      ignored: ["**/e2e/out/**", "**/tmp/**"],
      ...(usePolling ? { usePolling: true, interval: 300 } : {}),
    },
  },
});
