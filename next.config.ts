import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
if (basePath && !/^\/(?:[A-Za-z0-9_-]+)(?:\/[A-Za-z0-9_-]+)*$/.test(basePath)) {
  throw new Error("NEXT_PUBLIC_BASE_PATH must be empty or a slash-prefixed path without a trailing slash");
}

async function deterministicBuildId(): Promise<string> {
  const hash = createHash("sha256");
  const add = (name: string, value: Buffer | string) => {
    const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
    hash.update(`${name.length}:${name}:${bytes.length}:`);
    hash.update(bytes);
  };
  async function visit(path: string): Promise<void> {
    for (const entry of (await readdir(path, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, "en"))) {
      const name = join(path, entry.name);
      if (entry.isDirectory()) await visit(name);
      else if (entry.isFile()) add(name, await readFile(name));
    }
  }
  for (const path of ["src", "public"]) await visit(path);
  for (const path of ["next.config.ts", "package.json", "pnpm-lock.yaml", "tsconfig.json", "postcss.config.mjs"]) {
    try { add(path, await readFile(path)); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const publicEnvironment = Object.fromEntries(Object.entries(process.env)
    .filter(([name]) => name.startsWith("NEXT_PUBLIC_"))
    .sort(([a], [b]) => a.localeCompare(b, "en")));
  add("publicEnvironment", JSON.stringify(publicEnvironment));
  add("runtime", `${process.version}:${process.platform}:${process.arch}`);
  return hash.digest("hex").slice(0, 20);
}

const nextConfig: NextConfig = {
  generateBuildId: deterministicBuildId,
  basePath,
  /* config options here */
  output: "export",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
