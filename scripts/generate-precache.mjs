import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fixedAssets = new Set(["favicon.ico", "favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "manifest.webmanifest"]);
export function isApplicationAsset(file) {
  if (fixedAssets.has(file)) return true;
  if (file.startsWith("_next/static/")) return /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|svg|ico|webp|avif)$/.test(file);
  return /^(?:index|404|_not-found)\.html$/.test(file) || /^(?:(?:_not-found)\/)?(?:index|_not-found|__next\.[A-Za-z0-9_.-]+)\.txt$/.test(file);
}
async function files(dir, root = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) result.push(...await files(path, root));
    else if (entry.isFile()) result.push(relative(root, path).split(sep).join("/"));
  }
  return result;
}
export async function generatePrecache({ directory = "out", basePath = process.env.NEXT_PUBLIC_BASE_PATH || "" } = {}) {
  if (basePath && !/^\/(?:[A-Za-z0-9_-]+)(?:\/[A-Za-z0-9_-]+)*$/.test(basePath)) throw new Error("Invalid NEXT_PUBLIC_BASE_PATH");
  const root = resolve(directory);
  const paths = (await files(root)).filter(isApplicationAsset).sort();
  for (const required of ["index.html", ...fixedAssets]) if (!paths.includes(required)) throw new Error(`Missing application asset: ${required}`);
  const assets = await Promise.all(paths.map(async (path) => ({ url: `${basePath}/${path}`, hash: hash(await readFile(resolve(root, path))) })));
  const workerTemplate = await readFile(new URL("./service-worker.template.js", import.meta.url), "utf8");
  const version = hash(JSON.stringify({ basePath, assets, workerTemplate })).slice(0, 20);
  const config = { version, basePath, assets, cacheName: `medication-diary-pwa-${hash(basePath).slice(0, 12)}-${version}` };
  await writeFile(resolve(root, "sw.js"), workerTemplate.replace("/* PWA_CONFIG */", `const CONFIG = ${JSON.stringify(config)};`));
  console.log(`Generated PWA ${version} with ${assets.length} application assets`);
  return config;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await generatePrecache();
