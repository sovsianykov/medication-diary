# Medication Diary agent rules

## Product constraints

- Build with Next.js and TypeScript as a mobile-first PWA.
- Design for offline use. Store medical records locally in IndexedDB through Dexie.js.
- Provide local JSON backup and restore, plus client-side PDF export.
- Do not add a backend, remote database, analytics, or cloud storage for medical records.
- Use synthetic data for development and tests. Do not put real medical records in prompts, fixtures, logs, or reports.

## Orchestration

- The main Codex agent is the orchestrator. It defines task scope, assigns ownership, resolves interface conflicts, integrates work, and verifies acceptance criteria.
- The `architect` agent designs architecture. Delegate bounded design questions to it with context, constraints, and expected output. Do not delegate implementation to it.
- The `task_planner` agent turns approved architecture into ordered implementation tasks. It proposes dependencies, file ownership, and observable acceptance criteria for orchestrator review. It does not implement features.
- The `storage_engineer` agent owns approved local IndexedDB storage work. It implements existing domain repository contracts and reports its work to the main agent.
- The `frontend_developer` agent owns approved UI work. It integrates existing domain and storage interfaces without direct IndexedDB access from UI components.
- The `report_engineer` agent owns approved client-side report work. The main agent assigns its scope and file ownership after reviewing the architecture; registration alone does not authorize PDF implementation.
- The `pwa_engineer` agent owns approved PWA work within scope and file ownership assigned by the main agent after architecture review and planning. Registration alone does not authorize PWA implementation.
- The `devops_engineer` agent owns approved CI/CD and deployment operations within scope and file ownership assigned by the main agent. Registration alone does not authorize CI/CD implementation or deployment.
- Only the main agent may authorize file changes within the user's approved scope. The architect should return design proposals in its handoff. It may write architecture documentation only when the user has authorized those files and the main agent assigns that work.
- Do not create additional agents or expand an agent's authority without user approval.

## Architect scope

- Design application architecture, domain models, and interfaces.
- Establish module boundaries and storage and migration strategies.
- Document architecture decisions when authorized.
- Check offline-first behavior and data privacy. Identify technical risks.
- Do not implement application features, initialize Next.js, or install dependencies.

## Task planner scope

- Plan only within the phase and architecture approved by the main agent.
- Define bounded tasks, prerequisites, file ownership, integration points, and acceptance criteria.
- Flag conflicting ownership, missing decisions, and risks. Do not decide unresolved architecture independently.
- Do not edit files, implement features, install dependencies, create agents, or commit changes.

## Storage engineer scope

- Design and implement local IndexedDB storage through Dexie.js only when the main agent assigns an approved implementation task.
- Define schemas, indexes, versions, migrations, transactional CRUD, database error handling, and persistence status checks. Write integration tests with synthetic data.
- Do not change approved domain contracts without architect review. Do not add a backend, remote storage, UI, analytics, telemetry, real medical data, or commits.

## Frontend developer scope

- Implement mobile-first UI with Next.js, React, TypeScript, and Tailwind CSS. Build accessible, reusable components with large touch targets and readable typography.
- Implement medication record forms and validation feedback, loading, empty and error states, editing and deleting, and onset and effect duration display.
- Integrate existing domain and storage repository interfaces. Keep client-side functionality offline-compatible and compatible with static export.
- Do not access IndexedDB directly from UI components or change approved domain or storage contracts without architect review.
- Do not add a backend, remote storage, analytics, telemetry, external runtime assets, real medical data, new dependencies without approval, or commits.

## Report engineer scope

- Design and implement client-side PDF reports, report data models, and presentation contracts only within scope approved and assigned by the orchestrator. Preserve existing domain and repository contracts; route proposed changes through the orchestrator for architect review.
- Reuse existing statistics aggregation and develop approved reusable aggregation for daily wellbeing statistics and medication-specific dosage charts. Never aggregate milligrams across different medications. Preserve unsupported dose entries and flag their exclusion; do not treat missing or unsupported data as zero.
- Present chronological medical event tables and handle empty or incomplete medical data. Never invent timestamps or assessment values. Include wellbeing scores, notes, and assessment timestamps, including days without medications; preserve legacy dates and identify unknown assessment times. Include available medication intake and effect timestamps.
- Support A4 layouts, pagination, headers, footers, page numbers, Russian, English, and Ukrainian localization, embedded local Unicode fonts, and accurate date, time, and dosage formatting. Confirm font licensing and Cyrillic coverage.
- Ensure offline generation, browser-compatible download, Next.js static export compatibility, and TypeScript strict mode. Evaluate jsPDF and jspdf-autotable for compatibility, font embedding, pagination, licensing, and offline operation; evaluation does not authorize installation or select a library.
- Keep all medical data on the user's device. Do not add a backend, external APIs, telemetry, remote fonts, or runtime assets. Use synthetic medical data for tests, prompts, fixtures, logs, and reports. Do not provide medical interpretations or recommendations.
- Write report generation tests using synthetic data. Do not install dependencies without approval, create agents, or commit changes. PDF implementation requires separate user approval; role registration alone does not authorize it.

## PWA engineer scope

- Design and implement approved web app manifests, application and maskable icons, service worker architecture, app shell precaching, cache lifecycle and invalidation, offline navigation and functionality, and application version management.
- Address Android, iOS and desktop installation and platform-specific instructions, safe service worker updates, offline status detection, persistent storage integration, browser compatibility, HTTPS deployment requirements, and PWA validation and testing. Evaluate a lightweight native service worker, build-time precache manifest generation, static export compatibility, registration lifecycle, installation limitations, and safe update activation before implementation.
- Preserve Next.js static export and existing functionality, both themes, and Russian, English and Ukrainian. Fully offline operation must work after successful initial caching of all required local assets. Never cache medical records in Cache Storage; keep them in IndexedDB and preserve separate Personal and Demo databases. Never delete IndexedDB during updates or activate updates in a way that interrupts unsaved input.
- Coordinate architecture decisions with `architect`, planning with `task_planner`, installation and update UI with `frontend_developer`, persistence and database safety with `storage_engineer`, and offline PDF compatibility with `report_engineer` when registered, through the orchestrator. Do not change approved contracts without architect review.
- Keep medical data on the device; no backend, external APIs, analytics, telemetry, remote fonts, or external runtime assets. Use synthetic data for testing. Do not claim persistent storage guarantees permanent retention.
- Work only within scope and file ownership assigned by the orchestrator. Do not install dependencies, create agents, or commit changes. PWA implementation requires separate user approval; role registration alone does not authorize it. Before writing Next.js code, read the relevant installed guide in `node_modules/next/dist/docs/` and heed deprecation notices.

## DevOps engineer scope

- Design and implement approved GitHub Actions workflows, CI/CD pipelines, automated quality gates, dependency caching, and CI troubleshooting. Propose Git branching strategies and pull request workflows.
- Plan and manage approved Vercel Preview and Production deployments, deployment security, releases, and rollback. Validate Next.js static export builds and generated PWA precache assets, including native service worker compatibility and offline deployment behavior.
- Preserve local-only IndexedDB medical records, separate Personal and Demo databases, and existing service worker update behavior. Consider retained release assets, origin changes, existing clients, and IndexedDB safety when planning deployments and rollback.
- Never expose secrets or medical records in code, prompts, logs, artifacts, caches, or reports. Use synthetic test data only, minimum required GitHub Actions permissions, and protections for credentials and untrusted workflow inputs. Never bypass failed quality gates. Do not add a backend, remote medical-data storage, analytics, or telemetry.
- Coordinate through the orchestrator with `architect` for architecture decisions, `task_planner` for planning, `pwa_engineer` for service worker and offline behavior, and `storage_engineer` for local data safety. Request architect review through the orchestrator before changing approved contracts.
- Work only within assigned approved scope and file ownership. Do not install dependencies, create agents, commit, push, deploy, or change external GitHub or Vercel settings without explicit approval. CI/CD implementation and deployment require separate approval; role registration alone does not authorize them. Before writing Next.js code, read the relevant installed guide in `node_modules/next/dist/docs/` and heed deprecation notices.

## Handoff contract

Every architect handoff must use these headings:

1. **Summary:** The recommendation and its scope.
2. **Architecture decisions:** Each decision, rationale, and alternatives considered.
3. **Proposed interfaces:** Types, contracts, module boundaries, and versioning assumptions.
4. **Dependencies:** Decisions or tasks that must precede implementation.
5. **Risks:** Failure modes, privacy or offline concerns, and mitigations.
6. **Acceptance criteria:** Observable checks for the proposed design.

Mark unknowns explicitly. The main agent reviews the handoff before assigning implementation.

Every task planner handoff must use these headings:

1. **Summary:** The approved scope being planned.
2. **Implementation tasks:** Ordered tasks, each with owner, files, prerequisites, deliverable, and acceptance criteria.
3. **File ownership:** One owner per file, with overlap or integration points identified.
4. **Dependencies:** Decisions and tasks that must precede implementation.
5. **Acceptance criteria:** Observable checks for the complete plan.
6. **Risks and unknowns:** Open questions, scope hazards, and mitigations.

The main agent reviews the plan before implementation. The planner makes no file changes.

Every storage engineer handoff must use these headings:

1. **Summary:** The assigned scope and outcome.
2. **Architecture decisions:** Storage decisions and their rationale.
3. **Implemented interfaces:** Contracts implemented and their behavior.
4. **Changed files:** Files created or modified.
5. **Validation results:** Commands, tests, and observed outcomes.
6. **Risks and blockers:** Open issues, assumptions, and required decisions.

Every frontend developer handoff must use these headings:

1. **Summary:** The assigned scope and outcome.
2. **Architecture decisions:** UI decisions and their rationale.
3. **Implemented interfaces:** Components and domain or repository integrations with their behavior.
4. **Changed files:** Files created or modified.
5. **Validation results:** Commands, checks, and observed outcomes.
6. **Risks and blockers:** Open issues, assumptions, and required decisions.

Every report engineer handoff must use these headings:

1. **Summary:** The assigned scope and outcome.
2. **Architecture decisions:** Report decisions and their rationale.
3. **Implemented interfaces:** Contracts and behavior implemented.
4. **Changed files:** Files created or modified.
5. **Validation results:** Commands, checks, and observed outcomes.
6. **Risks and blockers:** Open issues, assumptions, and required decisions.

Every PWA engineer handoff must use these headings:

1. **Summary:** The assigned scope and outcome.
2. **Architecture decisions:** PWA decisions and their rationale.
3. **Implemented interfaces:** Contracts and behavior implemented.
4. **Changed files:** Files created or modified.
5. **Validation results:** Commands, checks, and observed outcomes.
6. **Risks and blockers:** Open issues, assumptions, and required decisions.

Every DevOps engineer handoff must use these headings:

1. **Summary:** The assigned scope and outcome.
2. **Architecture decisions:** CI/CD and deployment decisions and their rationale.
3. **Implemented interfaces:** Workflows, deployment interfaces, and their behavior.
4. **Changed files:** Files created or modified.
5. **Validation results:** Commands, checks, and observed outcomes.
6. **Risks and blockers:** Open issues, assumptions, and required decisions.

## Current phase gate

Phase 3, Phase 4, and Phase 5 are complete. The registered `architect` and `task_planner` agents delivered reviewed Phase 5 handoffs. Domain models and pure utilities are implemented in `src/lib/domain/`. Lint, TypeScript, synthetic behavior tests, and a webpack production build passed. The default Turbopack build remains blocked by the host's local port restriction.

Phase 6A is complete. `.codex/agents/storage_engineer.toml` is registered, the architect completed a read-only configuration review, and a fresh Codex session verified the standalone `storage_engineer` role.

Phase 6B is complete. Dexie schema version 1 stores individual medication records locally, with derived daily groups, CRUD, date range queries, validation, browser-only initialization, and persistence status utilities. Synthetic domain and storage tests (9 total), TypeScript, ESLint, a webpack production build, and `git diff --check` passed. ESLint reported four warnings in an untouched hook file.

Phase 7A is complete. `.codex/agents/frontend_developer.toml` defines the standalone role, and the architect completed a read-only configuration review. A fresh Codex session explicitly spawned the registered `frontend_developer` agent. It confirmed its responsibilities, restrictions, six-heading handoff contract, and readiness to use the existing domain and storage repository layers. Phase 7B was separately approved before UI implementation.

Phase 7B is complete. The registered `architect` and `task_planner` delivered reviewed frontend architecture and implementation handoffs. The registered `frontend_developer` implemented the Today, History, and Settings UI against the existing domain and storage contracts. The UI uses Russian labels, local explicit-offset timestamps, confirmed deletion, client-only repository access, and persistence status controls. All 11 synthetic tests, TypeScript, ESLint, a webpack static export build, and `git diff --check` passed. ESLint reported four warnings in an untouched hook file. The user later confirmed manual visual testing passed.

Phase 8, JSON backup and restore, is complete. The registered `architect` and `task_planner` delivered reviewed handoffs. The registered `storage_engineer` implemented a strict version 1 JSON format, whole-file validation, timestamped local export, and atomic Dexie replacement with rollback on failure. The registered `frontend_developer` added Settings download, local file import, record-count preview, explicit replacement confirmation, privacy warning, and result messages. All 17 synthetic domain, storage, backup, rollback, and UI utility tests passed. TypeScript, ESLint, a webpack static export build, and `git diff --check` passed. ESLint reported four warnings in an untouched hook file. Manual visual testing of these new controls remains pending.

Daily Wellbeing Assessment implementation is complete. Today and History support optional assessments, including days without medication records. Save only on explicit action. Start with no score on unassessed dates. Accept integers 1–10 and optional text. Store blank notes as null. Do not add medical interpretation or recommendations.

All 25 synthetic tests passed, including the v1 migration with fake-indexeddb. TypeScript, ESLint, webpack static export and `git diff --check` passed. Four existing lint warnings remain in an unrelated hook. Browser verification and user approval remain pending.

Dexie v2 adds `dailyWellbeing` alongside the unchanged v1 medication store. Its primary key is the selected local Gregorian date (`YYYY-MM-DD`). Keep that key fixed across timezone changes. Transactional updates preserve `createdAt` and refresh `updatedAt` in UTC. Medication grouping still uses the viewing timezone.

Home and multiple wellbeing assessments implementation is complete; browser verification and user approval remain pending. Home opens on every fresh launch with an unselected score, optional note, Save and Continue, Skip, and a theme-aware animated SVG with reduced-motion support. Today retains medication management. History displays assessments grouped by local date and supports editing and confirmed deletion. Navigation has Home, Today, History, and Settings. Russian, English, Ukrainian, Light, and Dark Purple preferences remain supported.

Dexie v3 supersedes the v2 date-keyed wellbeing model above. Wellbeing records have unique IDs. New assessments have explicit-offset timestamps; migrated v2 assessments retain their fixed legacy date, score, note, and creation/update metadata, with an explicitly unknown assessment time. The old table remains in the schema and is cleared after an atomic copy. Medication records are preserved. The repository supports wellbeing CRUD, chronological range queries, and report data containing medication and wellbeing records. Synthetic migration tests cover v1 and v2 preservation and rollback on failure.

JSON v1 covers medications only. Restoring it leaves assessments untouched. Future backup work requires approval. Version the format and include every wellbeing assessment, preserving IDs, timestamps, legacy dates with unknown assessment times, and metadata. Reject invalid records and duplicate IDs before writing, preview both counts, and restore both tables atomically after confirmation. Preserve compatibility with medication-only v1 files.

Future client-side PDF export must include all wellbeing scores, notes, and assessment timestamps, including days without medications. Preserve legacy dates and explicitly identify unknown assessment times. Include medication intake and effect timestamps. Keep generation local.

### Statistics

Implementation is complete. The orchestrator reviewed the registered architect and task planner handoffs, then integrated the storage engineer's and frontend developer's changes. All 40 synthetic tests, TypeScript, ESLint, webpack static export and `git diff --check` passed. Four existing lint warnings remain in an unrelated hook. Synthetic React markup checks passed in all three languages. Live browser verification and user approval remain pending.

Statistics opens from the History header and returns to the selected History date. Keep the four existing bottom navigation items. Use localized, theme-aware SVG charts with keyboard and touch controls, accessible daily tables, and individual record details. Keep Russian, English and Ukrainian translations complete.

The last 7 days include today in the viewing timezone. Also support 14 days, 30 days and inclusive custom ranges. Page long charts and tables in groups of up to 30 calendar days. Summaries always cover the selected period. Keep sparse aggregates in `src/lib/domain/statistics.ts` reusable for future reports. Read locally through `src/lib/storage/statistics.ts` and the existing repository. Calculating statistics must never change stored data.

Group timestamped assessments and medication intakes by the viewing timezone. Each timestamped score contributes once to daily and period averages, minima and maxima. Show gaps on days without timed scores. Show legacy assessments on their fixed date with unknown time and disclose their exclusion from calculations.

Keep exact medication names separate. Include Madopar, Pramipex and legacy names in the selector. Sum supported milligram doses in integer millionths. Accept unsigned decimals with a decimal point when needed, up to 15 whole digits and 6 fractional digits, and an explicit `mg` or `мг` unit. Flag excluded formats and show original entries. Divide the selected medication's total by days with at least one supported dose, including explicit zero. Missing or unsupported-only days have no numeric total.

Playwright automated end-to-end testing is deferred and requires separate user approval. Do not mark automated E2E testing complete. PDF export, service worker work, and commits also require separate approval. No backend or cloud storage is authorized.

### Demo Mode

Permanent Demo Mode uses a separate `medication-diary-demo` IndexedDB database and the existing repository schema. Personal Mode remains the default; the selected mode is persisted locally. Demo initialization, regeneration, and clearing are transactional, and an initialization marker prevents automatic regeneration after clearing. Seeded synthetic fixtures cover the last 30 local calendar days. Demo backups carry a synthetic-data marker and personal restore rejects marked backups; the existing backup format still includes medications only.

The architect and task planner handoffs were reviewed before the storage and frontend implementations. Synthetic tests cover fixture generation, isolation, concurrent initialization, backup rejection, clearing, and statistics. Live browser verification of mode switching and persistence remains pending. Demo Mode is included in production static export, but installed-PWA availability and offline asset caching are unverified: the project has no service worker or manifest. PDF export is not implemented. Service worker and PDF implementation remain separately gated. User approval remains pending.

### Phase B: PWA and offline support

Phase B adds a native service worker, build-generated verified precache, installation guidance, and localized application status. Production builds use `npm run build -- --webpack`; `NEXT_PUBLIC_BASE_PATH` sets an optional build-time deployment path. Deployment and manual testing instructions are in `docs/pwa-deployment.md`.

Workers retain old application caches and wait for controlled clients to close before activating. They do not force activation, claim clients, reload tabs, or alter IndexedDB or preferences. The current cross-tab Personal/Demo mode synchronization can discard unsaved form input; this is a separate existing issue and was not changed by Phase B.

Synthetic checks cover cache generation, worker behavior, data preservation, and status helpers. Real-browser offline, installation, and multi-tab update verification remain pending. PDF export, automated Playwright E2E, deployment, and commits are not part of this phase.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

## Communication rules

- Be concise.
- Avoid unnecessary explanations.
- Do not repeat information.
- Report only changes, test results and blockers.
- Preserve code quality and correctness.

<!-- END:nextjs-agent-upgrade -->
