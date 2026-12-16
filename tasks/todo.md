# Eunoia v3.0 — Task Breakdown

See [plan.md](./plan.md), [GLOSSARY.md](../GLOSSARY.md), and [ADR 0001](../docs/adr/0001-eunoia-v3-architecture.md).

---

## Task 1: Flat 5-Tab Navigation & App Shell Routing

**Description:** Replace the v2 navigation (`Mind · Systems · Today · Body · Progress`) with the v3.0 flat 5-tab bar (`Today · Food · Train · Mind · Progress`), update all 6 locales in `i18n.ts`, and wire `App.tsx` to render `FoodView` and `TrainView` directly without the `BodyView` wrapper or `SystemsView` / `WeeklyReviewModal` routes.

**Acceptance criteria:**
- [ ] `TabType` in `Navigation.tsx` is `'today' | 'food' | 'train' | 'mind' | 'progress'` with `Today` as default tab.
- [ ] `App.tsx` renders `FoodView` and `TrainView` directly as top-level tabs and removes `SystemsView`, `BodyView`, and `WeeklyReviewModal` mounts.
- [ ] All 6 locales in `src/utils/i18n.ts` provide labels for all 5 v3.0 tabs.

**Verification:**
- [ ] `npm run lint` exits 0
- [ ] `npm run build` exits 0
- [ ] Manual check: switching across all 5 bottom-bar tabs works in 1 tap with no broken modal triggers

**Dependencies:** None

**Files likely touched:**
- `src/components/Navigation.tsx`
- `src/App.tsx`
- `src/utils/i18n.ts`

**Estimated scope:** Medium (3 files)

---

## Task 2: TodayView 4-Block Simplification

**Description:** Streamline `TodayView.tsx` from 9 stacked sections down to 4 crisp, non-redundant operational blocks: (1) Compact Header + `QuickLogBar`, (2) Nutrition / Hydration / Fasting card, (3) Training + Sleep + Weight strip (with direct `SleepModal` and `WeighInModal` triggers), and (4) Today's Habits checklist. Remove the `Flourishing Signals` 2×2 grid, standalone Mood banner, Priority Tasks list, and Daily Intention card (moving Intention to `MindView`).

**Acceptance criteria:**
- [ ] `TodayView.tsx` renders exactly the 4 agreed blocks with zero duplicate summary cards.
- [ ] `TodayView.tsx` has direct triggers for `+ Food`, `+250ml` water, active/scheduled workout, `SleepModal`, `WeighInModal`, and 1-tap habit completion.
- [ ] `TodayView.tsx` line count drops significantly (< 450 lines) with zero unused imports/props.

**Verification:**
- [ ] `npm run lint` exits 0
- [ ] `npm test` exits 0
- [ ] Manual check: `Today` screen fits cleanly with minimal scrolling on mobile and desktop viewports

**Dependencies:** Task 1

**Files likely touched:**
- `src/components/today/TodayView.tsx`
- `src/App.tsx` (prop cleanup)

**Estimated scope:** Medium (2 files)

---

## Task 3: MindView Consolidation (Intention + Mood/Reflection + Habits)

**Description:** Rebuild `MindView.tsx` into a clean 3-section daily mental clarity workspace: (1) `Daily Deliberate Intention` (moved from `TodayView`, auto-resetting each calendar day via `dailyIntentionDate`), (2) `Mood / Simple Daily Reflection` (1 quick check-in + reflection journal), and (3) `Habits Manager` with the 7-day retroactive check-off grid (migrated from `SystemsView`) and `HabitModal` trigger. Remove Breathwork, Dichotomy, Learning, and Relationships UI from `MindView`.

**Acceptance criteria:**
- [ ] `MindView.tsx` renders Daily Deliberate Intention with daily auto-reset (`dailyIntentionDate`).
- [ ] `MindView.tsx` renders quick Mood check-in + simple Reflection list/modal without Breathwork or Dichotomy triggers.
- [ ] `MindView.tsx` renders active Habits with 7-day retroactive toggle grid and `+ Habit` creation/editing via `HabitModal`.

**Verification:**
- [ ] `npm run lint` exits 0
- [ ] `npm test` exits 0
- [ ] Manual check: creating a habit, toggling a retroactive day, setting an intention, and logging a reflection all persist across reload

**Dependencies:** Task 1, Task 2

**Files likely touched:**
- `src/components/mind/MindView.tsx`
- `src/components/systems/HabitModal.tsx` (reused as-is or co-located)

**Estimated scope:** Medium (2–3 files)

---

## Checkpoint 1: After Tasks 1–3
- [ ] `npm test && npm run lint && npm run build` passes with 0 errors
- [ ] All 5 top-level tabs (`Today`, `Food`, `Train`, `Mind`, `Progress`) render cleanly
- [ ] Review navigation and `Today` + `Mind` UX before proceeding to `Progress` and pruning

---

## Task 4: ProgressView Simplification (4 Flat Sub-Tabs & Collapsible Weight Details)

**Description:** Remove the `Physical / Systems` top-level split (`SystemsProgressTab`) from `ProgressView.tsx` and expose 4 flat sub-tabs: `Weight`, `Strength`, `Cardio`, and `Recovery & Habits` (combining `BiometricsProgressSection` + Sleep with Habit Consistency). Inside `Weight`, collapse `Calorie Intake Trajectory` and `Weekly Inferred Intake` behind an expandable details toggle so the primary view highlights Adaptive TDEE, Body Weight & Trend, and Weight Projection Cone cleanly.

**Acceptance criteria:**
- [ ] `ProgressView.tsx` has no `SystemsProgressTab` or `WeeklyReview` banner.
- [ ] 4 flat sub-tabs (`Weight`, `Strength`, `Cardio`, `Recovery & Habits`) render cleanly.
- [ ] `Calorie Intake Trajectory` and `Weekly Inferred Intake` are collapsed by default under a clear expandable section in `Weight`.
- [ ] `Recovery & Habits` displays Sleep/Biometrics + Habit consistency stats.

**Verification:**
- [ ] `npm run lint` exits 0
- [ ] `npm test` exits 0
- [ ] Manual check: all 4 `Progress` sub-tabs render without chart clipping or overflow

**Dependencies:** Task 1

**Files likely touched:**
- `src/components/progress/ProgressView.tsx`
- `src/components/progress/PhysicalProgressTab.tsx`
- `src/components/progress/BiometricsProgressSection.tsx`

**Estimated scope:** Medium (3 files)

---

## Task 5: Retire Discontinued UI Components & Canonical "Eunoia" Naming

**Description:** Remove unreferenced retired UI components/modals (`SystemsView`, `BodyView`, `SystemsProgressTab`, `WeeklyReviewModal`, `GoalModal`, `ProjectModal`, `TaskModal`, `FrictionEngineModal`, `LearningItemModal`, `RelationshipModal`, `BreathworkModal`, `DichotomyModal`, `GrowthView`) from the codebase while preserving 100% of data types, `FitnessContext` storage/migration, Firestore sync, and `mlExport.ts`. Replace remaining user-facing "Kinetic" strings with canonical **Eunoia**.

**Acceptance criteria:**
- [ ] Zero dead/unreferenced retired UI modal or view files remain in `src/components/`.
- [ ] `src/types.ts`, `FitnessContext.tsx`, `firebasePayload.ts`, `mlExport.ts`, and `scripts/export-data.ts` remain 100% non-destructive (existing user records preserved).
- [ ] Zero user-facing "Kinetic" strings remain in `index.html`, `Header.tsx`, and UI components.

**Verification:**
- [ ] `npm run lint` exits 0 (with `noUnusedLocals` / `noUnusedParameters`)
- [ ] `npm test` exits 0 (including `dataPersistence.test.ts` and `mlExport.test.ts`)
- [ ] `npm run build` exits 0 with reduced bundle size

**Dependencies:** Task 2, Task 3, Task 4

**Files likely touched:**
- `src/components/systems/` (prune retired modals/view, keep `HabitModal.tsx`)
- `src/components/body/BodyView.tsx` (remove)
- `src/components/mind/{BreathworkModal,DichotomyModal}.tsx` (remove)
- `src/components/growth/` (remove)
- `src/components/progress/{SystemsProgressTab,WeeklyReviewModal}.tsx` (remove)
- `index.html`, `src/components/Header.tsx`

**Estimated scope:** Medium (deletions + 2 small edits)

---

## Task 6: Align E2E Test Suite & Final v3.0 Verification Gate

**Description:** Update E2E tests in `tests/e2e/` that mounted retired v2 views (`SystemsView`, `BodyView`, `WeeklyReviewModal`) or asserted `dailyIntention` on `TodayView` so they validate the v3.0 navigation, `Today`, `Food`, `Train`, `Mind`, and `Progress` flows while keeping all persistence, sync, nutrition, fasting, training, and ML export assertions intact.

**Acceptance criteria:**
- [ ] All E2E tiers (`tests/e2e/*.test.ts`) pass with 0 failures and 0 skipped tests.
- [ ] Full gate (`npm test && npm run lint && npm run build`) passes with 0 errors.
- [ ] Changes are committed cleanly and pushed to `origin/main`.

**Verification:**
- [ ] `npm test && npm run lint && npm run build` exits 0
- [ ] `npx tsx --test tests/e2e/*.test.ts` exits 0

**Dependencies:** Task 5

**Files likely touched:**
- `tests/e2e/tier1-feature-coverage.test.ts`
- `tests/e2e/tier2-boundaries.test.ts`
- `tests/e2e/tier3-combinations.test.ts`
- `tests/e2e/tier4-scenarios.test.ts`

**Estimated scope:** Medium (4 test files)

---

## Checkpoint 2: v3.0 Phase 1 Complete
- [ ] 100% unit tests + E2E tests + lint + production build green
- [ ] Deployed to GitHub Pages (`origin/main`)
- [ ] Ready to schedule **Phase 2: Progress Deep-Dive**

---

## Task 7 [Phase 2 — Scheduled]: Progress Sub-Tab Deep-Dive Redesign

**Description:** Conduct a focused `/grill-me` and redesign pass specifically for the `Progress` tab (`Weight`, `Strength`, `Cardio`, `Recovery & Habits`) to improve visual hierarchy, actionable insights, and chart ergonomics.

**Acceptance criteria:**
- [ ] Defined via dedicated Phase 2 `/grill-me` session after Phase 1 ships.

**Dependencies:** Checkpoint 2
