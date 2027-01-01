import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";

async function findTests(directory, suffix) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await findTests(path, suffix));
    else if (entry.isFile() && entry.name.endsWith(suffix)) result.push(path);
  }
  return result.sort();
}

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed with status ${result.status}`);
}

const tests = await findTests("src", ".test.ts");
const scriptTests = await findTests("scripts", ".test.mjs");
if (!tests.length || !scriptTests.length) throw new Error("Expected TypeScript and script tests");
// Keep temporary output in an ignored directory while retaining dependency resolution.
const cache = resolve("node_modules/.cache");
await mkdir(cache, { recursive: true });
const directory = await mkdtemp(join(cache, "medication-tests-"));
try {
  run(process.execPath, ["node_modules/typescript/bin/tsc", "--module", "commonjs", "--moduleResolution", "node", "--target", "es2022", "--esModuleInterop", "--skipLibCheck", "--rootDir", "src", "--outDir", directory, ...tests]);
  const compiled = tests.map((path) => join(directory, relative("src", path)).replace(/\.ts$/, ".js"));
  run(process.execPath, ["--test", ...compiled, ...scriptTests]);
} finally {
  await rm(directory, { recursive: true, force: true });
}
