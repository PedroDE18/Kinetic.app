# Constraints

Last reviewed: 2026-11-17

## Floor (always enforced, no setup required)
- No new suppression comments: `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, `biome-ignore`.
- No unimplemented stubs in production code: `throw new Error("Not implemented")`, empty `catch {}`, or unresolved `TODO` placeholders.
- No skipped or deleted tests (`.skip`, `.todo`, removed assertions) without an explicit reason in the commit message.
- No secrets in source, `data/`, logs, or snapshots (`.env.local`, `firebase-applet-config.json`, `profile.geminiApiKey`).
- Do not weaken `CONSTRAINTS.md` to make a change pass.

## Enforced with numbers

| Dimension | Rule | Checked by | Runs at |
|---|---|---|---|
| Types | Zero TypeScript errors (incl. unused locals/params) | `npm run lint` (`tsc --noEmit`) | every edit / pre-commit |
| Unit Tests | 100% passing (`node:test`), zero skipped | `npm test` | every task / pre-commit |
| Build | Zero Vite build errors | `npm run build` (`vite build`) | task end / pre-commit |
| AI Offline & Sanity | Zero-crash on adversarial inputs + macro/calorie sanity | `npx tsx --test src/services/aiFoodEstimation.test.ts src/services/aiEvaluationHarness.test.ts` | AI/service edits |
| Persistence & Migration | Non-destructive hydration & legacy key round-trip | `npx tsx --test src/context/dataPersistence.test.ts` | state/sync edits |
| Sync Payload Ceiling | Serialized Firestore state respects 800 KB rule (`<= 750,000` B client cap) | `firestore.rules` + `src/services/firebase.ts` | state/sync edits |

## Measured, not yet enforced

| Metric | Current Baseline | Direction |
|---|---|---|
| Unused TS locals/params | 109 diagnostics (pre-M1 Feature #3) | must reach 0 and stay 0 once enabled in `tsconfig.json` |
| Large source files (>1,000 lines) | `ProgressView.tsx`, `AddFoodModal.tsx`, `TrainView.tsx`, `FitnessContext.tsx` | must not grow; decompose per M1/M2 |
| Unit test count | ≥ 20 test files (`src/**/*.test.ts`) | must not fall |

## Lifecycle Gate Placement
- **Build / Edit loop (<5s):** `npm run lint` + targeted `npx tsx --test <changed>.test.ts`
- **Verify / Task end:** `npm test && npm run lint && npm run build`
- **Review:** Diff-scoped floor check + `.agents/references/definition-of-done.md` + 5-axis review (`code-review-and-quality`)

## Exceptions

| ID | Rule | Path | Reason | Owner | Expires |
|---|---|---|---|---|---|
| None. | — | — | — | — | — |
