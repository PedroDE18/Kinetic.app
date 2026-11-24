# Before / After Ponytail Refactoring Audit (M1 + M2)

**Scope:** Requirement **R1** — Codebase simplification and ponytail refactoring across Milestones M1 (Core & Services) and M2 (UI Views & Deduplication), preserving 100% feature parity.  
**Verification Gate:** `npm test` (136/136 passing), `npm run lint` (`tsc --noEmit` with `noUnusedLocals` & `noUnusedParameters`, 0 errors), `npm run build` (`vite build`, 0 errors).

---

## 1. Component Line-Count Decomposition (`wc -l`)

| Target Monolith | Before (LOC) | After (LOC) | Extracted Co-Located Subcomponents (< 500L each) |
|---|---|---|---|
| `src/components/progress/ProgressView.tsx` | **1,545** *(1,619 w/ M2 R3)* | **209** | `PhysicalProgressTab.tsx` (**467**), `SystemsProgressTab.tsx` (**354**), `BiometricsProgressSection.tsx` (**315**), `CardioProgressSection.tsx` (**221**) |
| `src/components/food/AddFoodModal.tsx` | **1,588** | **165** | `FoodLibraryTab.tsx` (**498**), `BarcodeScannerTab.tsx` (**340**), `AiMealDescribeTab.tsx` (**330**), `CustomFoodTab.tsx` (**253**), `MacroSummaryGrid.tsx` (**59**) |
| `src/components/train/TrainView.tsx` | **1,493** *(1,539 w/ M2 R3)* | **450** | `ActiveWorkoutLogger.tsx` (**432**), `ActiveWorkoutExerciseCard.tsx` (**267**), `TrainingHistoryModals.tsx` (**126**), `ExerciseSwapModal.tsx` (**102**), `CardioSessionRow.tsx` (**94**) |
| `src/components/today/TodayView.tsx` | **834** | **813** | Removed inline `weekDays` date loop & private `SparklineChart` in favor of shared helpers |
| **UI components > 1,000 lines** | **3** | **0** | Every decomposed UI module is strictly `< 500` lines |

---

## 2. Redundancies & Inefficiencies Removed (M1 + M2)

### M1 — Core, Sync & Hygiene Deduplications
1. **3× Gemini Client & Model-Fallback Duplication → `src/services/geminiClient.ts` (74L):** Centralized API key resolution, `GoogleGenAI` initialization, and 4-model fallback (`gemini-2.5-flash` → `gemini-2.0-flash` → `gemini-2.5-pro` → `gemini-1.5-flash-latest`) across `aiFoodEstimation.ts`, `narrativeCoach.ts`, and `routineGenerator.ts`.
2. **Apple Health Worker Duplication:** Deduplicated `appleHealthWorker.ts` to delegate directly to `runDirectStreaming`.
3. **`FitnessContext` Normalization & CRUD Boilerplate:** Extracted shared `normalizeFitnessState` (eliminating 3× duplication) and `makeListCrud` (eliminating 9× repetitive list CRUD handlers); fixed starter-default resurrection when arrays are intentionally empty; debounced `localStorage.setItem` with `beforeunload` flush; aligned Firestore truncation (`<= 750,000` UTF-8 bytes in `firebasePayload.ts`) with `firestore.rules` 800 KB limit.
4. **Dead Assets, Dependencies & CSS Removal:** Removed unused `express`, `@types/express`, `autoprefixer`, dead `"clean"` script, duplicate `public/manifest.json`, unreferenced 724 KB `public/assets/aistudio/image_64311092.png`, and 125-line legacy `.bg-zinc-9xx`/`.text-teal-*` CSS bridge in `src/index.css`.
5. **109 Unused TS Diagnostics & Resource Leaks:** Resolved all 109 `noUnusedLocals`/`noUnusedParameters` diagnostics across 43 files, enabled both flags in `tsconfig.json`, and fixed `AudioContext` leak + iOS gesture unlock in `src/utils/audioHaptics.ts`.

### M2 — 8 UI Deduplications
| # | Duplication / Inefficiency | Before | After (Ponytail Minimal Fix) |
|---|---|---|---|
| 1 | `LIFE_AREAS` array | Exported in `HabitModal.tsx` & copied verbatim in `TaskModal.tsx` | Single `LIFE_AREAS` export in `src/types.ts`; all 6 consumers (`HabitModal`, `TaskModal`, `SystemsView`, `GoalModal`, `ProjectModal`, `LearningItemModal`) import it directly. |
| 2 | 4-cell macro summary grid | Duplicated 4× across `AddFoodModal.tsx` (2×), `RecipeBuilderModal.tsx`, `FoodView.tsx` | Single `src/components/food/MacroSummaryGrid.tsx` (59L) reused at all 4 call sites. |
| 3 | `getActivityIcon` cardio emoji map | 22-line `switch` in `TrainView.tsx` duplicating `ACTIVITIES` in `CardioLoggerModal.tsx` | Exported `getActivityIcon` from `CardioLoggerModal.tsx` derived from `ACTIVITIES`; reused in `CardioSessionRow.tsx`. |
| 4 | `TodayView` inline `weekDays` loop | 19-line Monday-offset calendar loop in `TodayView.tsx` | Reuses `getWeekDates()` from `src/utils/engine.ts`. |
| 5 | `SparklineChart` & chart wrappers | Private `SparklineChart` in `TodayView.tsx` + trivial `VolumeProgressionChart` & `DualWeightChart` in `ProgressView.tsx` | Added `compact?: boolean` to `src/components/common/TrendChart.tsx`; `TodayView.tsx` uses `<TrendChart compact />` and `PhysicalProgressTab.tsx` renders `<TrendChart />` directly. |
| 6 | Duplicate `calculateAdaptiveTDEE` | Executed twice on Progress render (`ProgressView.tsx` + `WeightProjectionCard.tsx`) | `WeightProjectionCard.tsx` accepts optional `estimatedTdee`, `avgDailyIntake`, `loggedDaysCount` props (with local fallback when rendered standalone). |
| 7 | `normalizeStr` / `normalizeSearchText` | Private `normalizeStr` in `AddFoodModal.tsx` duplicating `normalizeSearchText` in `aiFoodEstimation.ts` | Exported `normalizeSearchText` from `src/services/aiFoodEstimation.ts` and imported in `FoodLibraryTab.tsx`. |
| 8 | Cardio session row markup | Duplicated 60-line row in `TrainView.tsx` recent list and `CardioHistoryModal` | Single `src/components/train/CardioSessionRow.tsx` (94L) with `variant?: 'list' \| 'card'`. |

---

## 3. Ponytail Discipline Check

- **Zero speculative abstractions:** No generic form builders, event buses, or single-use wrappers were added; every extracted file maps 1:1 to a concrete tab, modal, or duplicated UI block.
- **Zero dead code or suppressions:** `noUnusedLocals` and `noUnusedParameters` pass at `0` diagnostics with zero `@ts-ignore`, `@ts-nocheck`, or `eslint-disable` comments.
- **Feature parity preserved:** All M1 fixes, M2 R3 fixes (plate calculator gating, machine-assisted effective load, brand removal, chart tooltip/x-axis fixes, roadmap filtering, GitHub Pages SSR config, 6-language i18n, Prior-13 UI polish), and all 4 Nov 24 Firestore suggestions (`zvb3u`, `i56w8`, `qubjd`, `l4wio`) remain intact inside the decomposed subcomponents.
