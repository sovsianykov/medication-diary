import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isApplicationAsset } from "./generate-precache.mjs";

// The report embeds the local font as base64 in a JavaScript chunk. Checking
// these bytes and library entry points in precached chunks catches an offline
// build that accidentally omits its report renderer or uses a remote font.
export async function verifyReportAssets(root, paths, fontBytes) {
  let font = false, pdf = false, tables = false;
  const encodedFont = fontBytes.toString("base64");
  for (const path of paths) {
    if (!path.startsWith("_next/static/") || !path.endsWith(".js")) continue;
    const source = await readFile(resolve(root, path), "utf8");
    font ||= source.includes(encodedFont);
    pdf ||= source.includes("addFileToVFS");
    tables ||= source.includes("lastAutoTable");
  }
  if (!font || !pdf || !tables) throw new Error(`Missing precached PDF assets: ${[!font && "local font", !pdf && "jsPDF", !tables && "jspdf-autotable"].filter(Boolean).join(", ")}`);
}

export async function verifyPwaExport({ directory = "out", basePath = process.env.NEXT_PUBLIC_BASE_PATH || "" } = {}) {
  const root = resolve(directory);
  const worker = await readFile(resolve(root, "sw.js"), "utf8");
  const match = /^const CONFIG = (\{[^\n]*\});/m.exec(worker);
  if (!match) throw new Error("Generated worker configuration missing");
  const config = JSON.parse(match[1]);
  if (config.basePath !== basePath) throw new Error("Worker base path does not match build configuration");
  const listed = new Set();
  for (const asset of config.assets) {
    if (!asset.url.startsWith(`${basePath}/`)) throw new Error(`Asset outside base path: ${asset.url}`);
    const path = asset.url.slice(basePath.length + 1);
    if (!isApplicationAsset(path)) throw new Error(`Unapproved cached asset: ${asset.url}`);
    const bytes = await readFile(resolve(root, path));
    if (createHash("sha256").update(bytes).digest("hex") !== asset.hash) throw new Error(`Asset checksum mismatch: ${asset.url}`);
    listed.add(asset.url);
  }
  async function checkCoverage(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) await checkCoverage(path);
      else if (entry.isFile()) {
        const name = relative(root, path).split(sep).join("/");
        if (isApplicationAsset(name) && !listed.has(`${basePath}/${name}`)) throw new Error(`Exported application asset is not cached: ${name}`);
      }
    }
  }
  await checkCoverage(root);
  const fontBytes = await readFile(new URL("../src/lib/report/fonts/NotoSans-Regular.ttf", import.meta.url));
  await verifyReportAssets(root, [...listed].map((url) => url.slice(basePath.length + 1)), fontBytes);
  const html = await readFile(resolve(root, "index.html"), "utf8");
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (!ref.startsWith("/")) continue;
    const path = new URL(ref, "https://example.test").pathname;
    if (!listed.has(path)) throw new Error(`HTML references an uncached asset: ${path}`);
  }
  const manifest = JSON.parse(await readFile(resolve(root, "manifest.webmanifest"), "utf8"));
  if (manifest.scope !== `${basePath}/` || manifest.start_url !== `${basePath}/`) throw new Error("Manifest scope or start URL does not match build configuration");
  for (const icon of manifest.icons || []) if (!listed.has(icon.src)) throw new Error(`Manifest icon is not cached: ${icon.src}`);
  console.log(`Verified ${listed.size} exported PWA assets under ${basePath || "/"}`);
  return config;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await verifyPwaExport();
