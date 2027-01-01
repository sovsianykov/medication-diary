# CI and delivery

## Branches and pull requests

Create a `feat/` or `fix/` branch from current `main`. Make a pull request targeting `main`, complete the pull request template, review the changes and CI results, and resolve review comments before merging. Use only synthetic records in tests, logs, screenshots and previews. The CI job runs for pull requests to `main` and pushes to `main`; newer runs for the same pull request or branch cancel older runs. Action dependencies are pinned to commits and should be reviewed and updated periodically.

## Local and CI quality gates

Use Node `24.24.0` as specified in `.nvmrc` and pnpm `12.29.0` as specified by `packageManager`. Run:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build --webpack
test -s out/index.html && test -s out/sw.js && test -s out/manifest.webmanifest
node scripts/verify-pwa-export.mjs
```

The test command discovers TypeScript tests under `src`, compiles them to a temporary directory, runs them together with all `.test.mjs` files under `scripts`, and removes the temporary directory. The build performs the static export, creates the precache from the output, and checks its contents and hashes. The final commands independently inspect key output and rerun verification. No medical records or secrets should enter caches or logs. Browser end-to-end testing is not configured.

## GitHub and Vercel setup

After authorization, connect the repository using the native Vercel Git integration. Set `main` as the production branch, enable feature-branch Preview deployments, use Node 24 in Vercel project settings, and set `ENABLE_EXPERIMENTAL_COREPACK=1` for Preview and Production to enable Vercel Corepack package-manager selection. Verify Corepack is available in the selected Node 24 build environment and the build uses pnpm `12.29.0` from `package.json`; treat a failure to do so as a deployment blocker. `vercel.json` configures frozen installation, the webpack production build, `out`, and root-path cache headers. This configuration is for a root deployment only. Next.js build telemetry is disabled in CI and Vercel configuration; leave Vercel analytics integrations disabled. Project settings must not override these commands or output unexpectedly. If deploying beneath a base path, set `NEXT_PUBLIC_BASE_PATH` before building and adapt and verify the host header routes for that path; the supplied Vercel headers target the origin root.

In GitHub, protect `main`: require pull requests and review, require the `Quality gates` status check to pass on the current revision, and restrict direct pushes and force pushes. Confirm available protection options for the repository. CI does not itself enforce branch protection. Vercel Git deployments can run independently of GitHub Actions: configure available Vercel production protection or promotion controls, and do not release until the required check passes. Preview deployments have separate origins and separate browser storage from production.

## Release and rollback

Review a Preview deployment with synthetic data and follow the manual offline, installation and two-tab update checks in [PWA deployment](pwa-deployment.md). Confirm `sw.js` has the documented no-store and JavaScript headers, HTML and manifest revalidate, the complete static export is available atomically, and previous release assets needed by open clients remain accessible. These properties must be verified on the actual Vercel project; a successful CI build does not prove them. After checks and approval, merge to `main` and verify the production deployment and headers on the stable production origin. Do not publish real records in CI or previews.

For rollback, choose a previously verified Vercel deployment or revert the change through a reviewed pull request, as appropriate. Verify that old and current clients can still retrieve their release assets, worker updates remain safe, and the same production origin is retained. The worker waits for controlled tabs to close and retains older caches; do not clear site data as a routine rollback step because this can remove IndexedDB records. An origin change isolates existing browser data; the current JSON backup contains medications only and does not back up wellbeing assessments. Deployment and rollback require separate authorization.
