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
- Only the main agent may authorize file changes within the user's approved scope. The architect should return design proposals in its handoff. It may write architecture documentation only when the user has authorized those files and the main agent assigns that work.
- Do not create additional agents or expand an agent's authority without user approval.

## Architect scope

- Design application architecture, domain models, and interfaces.
- Establish module boundaries and storage and migration strategies.
- Document architecture decisions when authorized.
- Check offline-first behavior and data privacy. Identify technical risks.
- Do not implement application features, initialize Next.js, or install dependencies.

## Handoff contract

Every architect handoff must use these headings:

1. **Summary:** The recommendation and its scope.
2. **Architecture decisions:** Each decision, rationale, and alternatives considered.
3. **Proposed interfaces:** Types, contracts, module boundaries, and versioning assumptions.
4. **Dependencies:** Decisions or tasks that must precede implementation.
5. **Risks:** Failure modes, privacy or offline concerns, and mitigations.
6. **Acceptance criteria:** Observable checks for the proposed design.

Mark unknowns explicitly. The main agent reviews the handoff before assigning implementation.

## Current phase gate

Phase 3 permits only project bootstrap: Next.js, TypeScript, App Router, Tailwind CSS, ESLint, `src/`, pnpm, `@/*`, and static export. Preserve existing files. Do not implement business logic, install feature dependencies, create additional agents, or commit changes. Run lint, TypeScript, and production build checks. Wait for user approval before the next phase.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
