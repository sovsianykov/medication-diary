import { spawnSync } from "node:child_process";
import { generatePrecache } from "./generate-precache.mjs";
import { verifyPwaExport } from "./verify-pwa-export.mjs";

const next = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", ...process.argv.slice(2)], { stdio: "inherit" });
if (next.error) throw next.error;
if (next.status !== 0) process.exit(next.status ?? 1);
await generatePrecache();
await verifyPwaExport();
