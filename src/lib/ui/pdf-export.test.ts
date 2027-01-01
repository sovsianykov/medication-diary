import assert from "node:assert/strict";
import test from "node:test";
import { preparePdfDownload } from "./pdf-export";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

test("a mode change during data loading or rendering cancels the prepared download", async () => {
  let current = true, renders = 0;
  const loading = deferred<string>();
  const first = preparePdfDownload(() => current, () => loading.promise, async () => { renders++; return new Blob(); });
  current = false;
  loading.resolve("synthetic");
  assert.equal(await first, null);
  assert.equal(renders, 0);

  current = true;
  const rendering = deferred<Blob>();
  const second = preparePdfDownload(() => current, async () => "synthetic", () => rendering.promise);
  await Promise.resolve();
  current = false;
  rendering.resolve(new Blob());
  assert.equal(await second, null);
});
