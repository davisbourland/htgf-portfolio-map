import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const moduleRoot = join(root, "node_modules");

function resolveMaplibrePath(relativePath) {
  const candidate = join(moduleRoot, "maplibre-gl", relativePath);
  return existsSync(candidate) ? candidate : null;
}

mkdirSync(publicDir, { recursive: true });

const assets = [
  ["dist/maplibre-gl.mjs", "maplibre-gl.mjs"],
  ["dist/maplibre-gl-worker.mjs", "maplibre-gl-worker.mjs"],
  ["dist/maplibre-gl-shared.mjs", "maplibre-gl-shared.mjs"],
];

if (assets.some(([sourcePath]) => !resolveMaplibrePath(sourcePath))) {
  console.warn(
    "[copy-maplibre-worker] maplibre-gl not installed yet; skipping asset copy.",
  );
  process.exit(0);
}

for (const [sourcePath, destName] of assets) {
  copyFileSync(resolveMaplibrePath(sourcePath), join(publicDir, destName));
}

console.log("[copy-maplibre-worker] Copied MapLibre runtime files to public/");
