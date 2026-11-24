# Project: Eunoia / Kinetic PWA

## Architecture
Eunoia (Kinetic) is a single-user, local-first personal health, training, nutrition, and Stoic reflection Progressive Web App built as a modular monolith with React 19, TypeScript, Vite 8, and Tailwind CSS v4.

- **Presentation Layer (`src/components/`)**: 5-tab SPA (`today`, `systems`, `body`, `mind`, `progress`) + modals (`Settings`, `Profile`, `HealthSync`, `FrictionFeedback`, `WeighIn`, `Sleep`, `AddFood`, `RecipeBuilder`, `CardioLogger`, `ProgramBuilder`, `ExerciseAtlas`, `PlateCalculator`, `WorkoutSummary`, `MoodCheckIn`, `Reflection`, `Breathwork`, `Dichotomy`, `Goal`, `Project`, `Task`, `Habit`, `FrictionEngine`, `LearningItem`, `Relationship`, `WeeklyReview`, `InstallPwa`, `Auth`).
- **State & Sync Layer (`src/context/`)**:
  - `AuthContext.tsx`: Firebase email/password auth + `users/{uid}` sync.
  - `FitnessContext.tsx`: Unified local-first reactive store persisted in `localStorage` (`eunoia_os_v1` with legacy key migrations) and debounced cloud sync (`users/{uid}/fitnessData/state`), plus real-time wearable subscription (`users/{uid}/fitnessData/garmin`).
- **Services & Domain Engines (`src/services/`, `src/utils/`)**:
  - Pure deterministic engines (`engine.ts`, `profileCalculator.ts`, `recipeCalculator.ts`, `plateCalculator.ts`, `workoutSession.ts`, `parseNutrition.ts`, `fasting.ts` [R4], `mlExport.ts` [R5]).
  - Shared Gemini AI client (`geminiClient.ts` [R1]) backing `aiFoodEstimation.ts`, `narrativeCoach.ts`, `routineGenerator.ts` with offline heuristic fallbacks.
  - Apple Health streaming ZIP/XML + IndexedDB (`eunoia_health_db`), Garmin Personal API (`scripts/garmin-sync.ts`), and ML dataset export CLI (`scripts/export-data.ts` [R5]) persisting normalized ML tables + SQLite DB into `data/`.
- **Agent Governance (`AGENTS.md`, `Agents.md`, `Skills.md`, `CONSTRAINTS.md`, `.agents/skills/`)**: Static adoption of `addyosmani/agent-skills` alongside existing `firebase/agent-skills` and Eunoia operational invariants.

### Firestore Collection Note (R3)
Live Firestore (`ai-studio-vitality-10f5d45b-6622-4349-8f38-c2208ba37786` in project `gen-lang-client-0685597131`) has no `friction_reports` root collection (0 documents; `permission-denied` under user token). As of `2026-11-24`, all **27** user-submitted bug reports and feature recommendations reside in `feedback_issues` (all 27 `status: "open"`: 23 from the Nov 19 baseline + 4 new `suggestion` items submitted Nov 19–23: `zvb3u`, `i56w8`, `qubjd`, `l4wio`), locally mirrored in `eunoia_friction_v1` and `docs/friction-backlog.json`. R3 targets all 27 `feedback_issues` docs and keeps `docs/friction-backlog.json` synchronized.

---

## Feature Inventory
Every feature from the Survey phase (existing app features, R1 ponytail cleanup, R2 agent-skills, R3 `feedback_issues` items including the Nov 24 delta, R4 Intermittent Fasting, R5 ML-ready export, and E2E testing) is assigned to a milestone below.

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | `addyosmani/agent-skills` static setup (R2) | Copy 25 `SKILL.md` workflows & 7 `references/` checklists into `.agents/skills/` / `.agents/references/` (no external install scripts, no contributor-only root `AGENTS.md`/`CLAUDE.md`); update `.gitignore` to ignore `.agents/teamwork/` only; add `AGENTS.md` + `CONSTRAINTS.md` bridging `Agents.md`/`Skills.md`. | M1 | Survey 3 (R2) |
| 2 | Package & asset hygiene (R1) | Add `"test"` script (`npx tsx --test ...`); remove unused `express`, `@types/express`, `autoprefixer`, dead `"clean"` script, duplicate `public/manifest.json`, unreferenced 724 KB `public/assets/aistudio/image_64311092.png`. | M1 | Survey 1 (R1) |
| 3 | Dead CSS & unused TS symbol cleanup (R1) | Remove 125-line dead legacy `.bg-zinc-9xx`/`.text-teal-*` CSS bridge (`src/index.css:325-449`) and verified-unused CSS helpers; resolve all 109 `noUnusedLocals`/`noUnusedParameters` diagnostics across 43 files and enable those compiler flags in `tsconfig.json`; prune dead exports/handlers (`testFirebaseConnection`, `getHealthStorageStats`, `stopNotificationScheduler`, `hasMeaningfulContent`, `convertCmToInches`/`InchesToCm`, unused `types.ts` exports, dead component state/props). | M1 | Survey 1 (R1) |
| 4 | Shared `geminiClient.ts` & Apple Health dedup (R1) | Extract 3× duplicated Gemini client + 4-model fallback into `src/services/geminiClient.ts`; deduplicate `appleHealthWorker.ts` to reuse `runDirectStreaming`. | M1 | Survey 1 (R1) |
| 5 | `FitnessContext` & Sync Core Hardening (R1) | Extract `normalizeFitnessState` (3× dup) and `makeListCrud` (9× CRUD boilerplate); fix starter-default resurrection when user clears all items; debounce `localStorage.setItem` (with `beforeunload` flush); remove redundant `.length` deps in `App.tsx` hydration effect; align `firebase.ts` truncation threshold (`<= 750_000` bytes) with `firestore.rules` 800 KB cap; fix `audioHaptics.ts` `AudioContext` leak. | M1 | Survey 1, 2 (R1) |
| 6 | Latent UI/Engine bug fixes (R1) | Fix `SettingsModal` dropping `fiberGrams`/`sodiumMg`/`cyclingPlan` on save; fix `CardioLoggerModal` UTC date (`getLocalDateString`) & minutes-vs-seconds `formatPace` + `:60` rounding bug in `engine.ts`; wire `parseNutrition.ts` (Invariant 5) where needed. | M1 | Survey 1 (R1) |
| 7 | Bloated component decomposition & UI dedup (R1) | Split `ProgressView.tsx` (1,545L), `AddFoodModal.tsx` (1,588L), and `TrainView.tsx` (1,538L) into cohesive `< 500L` subcomponents; extract shared `LIFE_AREAS`, `MacroSummaryGrid`, `getActivityIcon`, `TodayView` reuse of `getWeekDates` and `TrendChart`, `CardioSessionRow`, `normalizeSearchText`; avoid duplicate `calculateAdaptiveTDEE` calls; document explicit Before/After Ponytail Audit. | M2 | Survey 1 (R1) |
| 8 | R3 Bug: Barbell plate visualizer on machines | Hide barbell plate calculator trigger on machine/non-free-weight exercises (`issue-1794913471255-rl7c4`, dup `s6e1s`). | M2 | Survey 2 (R3) |
| 9 | R3 Feature: Machine-assisted exercises | Support machine-assisted exercises (`bodyWeight - assistanceWeight` effective load) in exercise metadata, workout logger, volume, and 1RM math (`issue-1794913299091-r9e7n`, dup `1p52q`). | M2 | Survey 2 (R3) |
| 10 | R3 Bug: Remove proprietary brand references | Remove patented/proprietary product names (`MacroFactor`, `How We Feel`, `MyFitnessPal`, `Stoic.`, etc.) across UI/services/comments/`docs/friction-backlog.json` while keeping open-access food databases (`issue-1794882119038-dmn5x`). | M2 | Survey 2 (R3) |
| 11 | R3 Bugs: Graph hover clipping & x-axis overlap | Prevent tooltip clipping in `TrendChart`/`WeightProjectionConeChart`/cards (`issue-1794509343390-4mo47`) and fix x-axis label overlap on cardio & other progression graphs (`issue-1794509298546-tzd9b`). | M2 | Survey 2 (R3) |
| 12 | R3 Bug: Move resolved items to Roadmap | Filter resolved recommendations out of `My Recommendations` into `Roadmap` in `FrictionFeedbackModal.tsx` (`issue-1794353329472-1uncw`). | M2 | Survey 2 (R3) |
| 13 | R3 Bug: GitHub Pages blank page | Diagnose GitHub Pages deployment/blank page (`issue-1793279752469-yi26d`), add/fix GitHub Pages workflow/SPA asset config so GitHub Pages renders cleanly (keeping Node SSR compatibility in `config.ts`). | M2 | Survey 2 (R3) |
| 14 | R3 Feature: Multi-language support | Extend `src/utils/i18n.ts`, `TodayView.tsx` locale formatting, and `SettingsModal` language selector beyond `en` & `pt-BR` to support French (`fr`), German (`de`), Italian (`it`), and Spanish (`es`) (`issue-1793279653327-uyju5`). | M2 | Survey 2 (R3) |
| 15 | R3 Firestore `feedback_issues` audit & status sync | Verify all 13 previously-implemented Nov 10 / Oct 29 issues (`Save data`, `dark mode`, `Audio rest timer`, etc.), fix any remaining gaps (`TrainView.tsx` card surface & `flex-wrap`, `BodyView.tsx` sleep cap/case, `audioHaptics` iOS unlock, stray colors), update all **27** resolved `feedback_issues` docs in Firestore to `status: "resolved"`, and sync `docs/friction-backlog.json`. | M2 | Survey 2, Nov 24 Delta (R3) |
| 16 | R4: Fasting data model, pure logic & sync | Add `FastingConfig`, `ActiveFastSession`, `FastingLogRecord` to `src/types.ts` & `FitnessState`; implement reload-proof timestamp-derived math (`elapsedMs`, `remainingMs`, `overtimeMs`, eating window state, history stats) in `src/utils/fasting.ts`; wire actions & non-destructive migration + Firebase sync/pruning into `FitnessContext.tsx`, `firebase.ts`, `App.tsx`. | M3 | Survey 1, 3 (R4) |
| 17 | R4: Intermittent Fasting UI & i18n | Build fasting tracker UI in `FoodView.tsx` (16:8, 18:6, 14:10, 12:12, 20:4, custom protocols & eating windows, start/end/edit-start/cancel/delete actions, live `HH:MM:SS` timer with `visibilitychange` sync, logged fast history) + status indicator/quick jump in `TodayView.tsx` + translations across all supported languages (`i18n.ts`). | M3 | Survey 1, 3 (R4) |
| 18 | R5: Shared ML-ready serializer & schema | Create `src/utils/mlExport.ts` generating normalized RFC-4180 CSVs across ALL domains (weights, nutrition, workouts, workout_sets, cardio, fasting_logs, sleep, hydration, habits, habit_completions, reflections, goals, projects, tasks, friction_interventions, relationships, learning, reviews, daily_biometrics), unified `daily_summary.csv` ML feature matrix, `schema.json`, `README.md`, and secret-redacted `eunoia_snapshot.json` (stripping `profile.geminiApiKey`). | M4 | Survey 1, 2, 3 (R5) |
| 19 | R5: Browser local export & `SettingsModal` UI | Upgrade `exportCsv` to RFC-4180 + `Blob` (including `cardio` & `fasting`); add "Export ML Dataset (.zip)" via `fflate` (merging IndexedDB `dailyMetrics`) and "Save to Local Folder" via File System Access API (`showDirectoryPicker`) in `SettingsModal.tsx`. | M4 | Survey 1, 3 (R5) |
| 20 | R5: Repo `data/` & SQLite persistence + validation | Create `scripts/export-data.ts` (`npm run export:data`) supporting `--from-json` and live Firestore (`state` + `garmin`), generating CSVs + `data/eunoia.sqlite` (`node:sqlite`) + `schema.json` + `README.md` + redacted `eunoia_snapshot.json` in `data/` (committed to GitHub) and `--local-dir`; include `--validate` verifying RFC-4180 parseability, schema alignment, completeness, SQLite integrity, and zero secret leaks. | M4 | Survey 2, 3 (R5) |
| 21 | Existing app feature parity preservation | Preserve all existing features across Today, Body/Nutrition/Training/Recovery, Mind/Stoic/Growth, Systems/Telos/Habits/Friction, Progress/TDEE/Projection/WeeklyReview, HealthSync (Apple Health/Garmin/Shortcut), Feedback, Auth/Firebase sync, PWA notifications, and Themes. | M1–M5 | Survey 1 (R1) |
| 22 | Independent Opaque-Box E2E Test Suite (Tiers 1–4) | Build requirement-driven E2E test harness & Tiers 1–4 test cases covering every inventoried feature, boundary cases, cross-feature interactions, and real-world workflows; publish `TEST_READY.md` (and expand for Nov 24 Firestore delta). | E2E | Project Pattern |
| 23 | Final E2E Pass & Tier 5 Adversarial Hardening | Pass 100% of E2E Tiers 1–4, verify full Before/After audit & parity, then run Tier 5 white-box adversarial coverage hardening loop until zero gaps remain. | M5 | Project Pattern |
| 24 | R3 Nov 24 Suggestions: Retroactive Habits, Partial-Day TDEE Guard, 7d MA Weekly Inferred Intake, Dual-Curve 12-Week Projection | Implement the 4 new `feedback_issues` suggestions submitted Nov 19–23: (a) `zvb3u`: 7-day retroactive habit logging in `SystemsView.tsx`; (b) `i56w8`: exclude likely incomplete/forgotten low-calorie days (`< 1000` kcal or `< 50%` complete-day median) from dragging down `calculateAdaptiveTDEE` in `engine.ts`; (c) `qubjd`: `calculateWeeklyInferredIntake` using 7-day MA weight evolution in `engine.ts` + Progress UI card; (d) `l4wio`: dual-curve 12-week projection showing mean inputted calories trajectory alongside target calories in `WeightProjectionCard.tsx` + `WeightProjectionConeChart.tsx`. | M2 | Nov 24 Firestore Delta (R3) |

---

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|--------------|--------|
| M1 | Agent Skills & Core Simplification | Items 1–6 (R2 `addyosmani/agent-skills` static setup, `.gitignore`, `AGENTS.md`, `CONSTRAINTS.md`; R1 unused deps/assets/CSS/109 compiler diagnostics, `geminiClient.ts`, `appleHealthWorker` dedup, `FitnessContext` normalization/CRUD/debounce/default-resurrection fix, `firebase.ts`/`firebasePayload.ts` 750KB UTF-8 guard, `AudioContext` leak, `SettingsModal`/`CardioLoggerModal`/`engine` fixes) | none | DONE |
| M2 | View Simplification & Friction Resolution | Items 7–15 & 24 (R1 decompose `ProgressView`, `AddFoodModal`, `TrainView` + UI dedup + Before/After Ponytail Audit; R3 fix all 27 `feedback_issues` incl. plate visualizer, machine-assisted load, brand removal, chart clipping & x-axis overlap, roadmap filtering, GitHub Pages + `config.ts` SSR fallback, `fr`/`de`/`it`/`es` i18n, verify prior 13 items, 4 Nov 24 suggestions `zvb3u`/`i56w8`/`qubjd`/`l4wio`, update all 27 Firestore `status: "resolved"` & `docs/friction-backlog.json`; plus escalated E2E baseline bugs: `quickLogParser.ts` `km|k` regex alternation & `TodayView.tsx` `!h.archived` habit filter) | M1 | DONE |
| M3 | Intermittent Fasting Tracker | Items 16–17 (R4 types, `src/utils/fasting.ts` reload-proof timer/window/history logic, `FitnessContext` actions & Firebase sync, `FoodView` fasting card + `TodayView` indicator + full i18n + unit tests) | M2 | DONE |
| M4 | ML-Ready Data Persistence (Local & GitHub) | Items 18–20 (R5 shared `src/utils/mlExport.ts` normalized CSVs + `daily_summary.csv` + `schema.json` + secret redaction, `SettingsModal` ZIP + File System Access API local folder export + fixed RFC-4180 CSVs, `scripts/export-data.ts` + `data/eunoia.sqlite` + `data/` population from single-user Firestore + `--validate` + unit tests) | M3 | DONE |
| M5 | Final Milestone: E2E Pass & Tier 5 Hardening | Items 21 & 23 (Phase 1: wait for `TEST_READY.md`, pass 100% of E2E Tiers 1–4 sequentially; Phase 2: Tier 5 white-box adversarial coverage hardening; verify full R1–R5 acceptance criteria & clean git state) | M4 (and `TEST_READY.md`) | DONE |
| E2E | E2E Testing Track | Item 22 (Opaque-box test infra + Tiers 1–4 test suite covering all product features incl. Item 24; published `TEST_READY.md` — 254 tests, 189 pass / 65 pre-M3-M4 fail) | none | DONE |

---

## Interface Contracts

### `src/services/geminiClient.ts` ↔ AI Services (`aiFoodEstimation.ts`, `narrativeCoach.ts`, `routineGenerator.ts`)
- `generateGeminiJson<T>(opts: { apiKey?: string; contents: unknown; systemInstruction?: string; responseSchema?: unknown }): Promise<T | null>`
- Centralizes `apiKeyOverride || import.meta.env.VITE_GEMINI_API_KEY` and 4-model fallback (`gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-2.5-pro`, `gemini-1.5-flash-latest`) with `API_KEY_INVALID` short-circuit.

### `src/types.ts` & `src/utils/fasting.ts` ↔ `FitnessContext.tsx` & Fasting UI
- `FastingProtocolId = '12:12' | '14:10' | '16:8' | '18:6' | '20:4' | 'custom'`
- `FastingConfig`: `{ protocol: FastingProtocolId; fastingHours: number; eatingHours: number; preferredStartTime?: string }`
- `ActiveFastSession`: `{ id: string; protocol: FastingProtocolId; targetDurationMinutes: number; eatingWindowMinutes: number; startedAt: string; notes?: string }`
- `FastingLogRecord`: `{ id: string; protocol: FastingProtocolId; targetDurationMinutes: number; startedAt: string; endedAt: string; actualDurationMinutes: number; completedTarget: boolean; status: 'completed' | 'ended_early'; notes?: string }`
- Pure math (`computeFastMetrics(activeFast, nowMs)`, `computeEatingWindow(config, fastingLogs, nowMs)`) derives all timer values from `startedAt` and `Date.now()`.

### `src/types.ts` ↔ Machine-Assisted Exercises (R3)
- `ExerciseDefinition` supports `isBodyweightAssisted?: boolean` (or `equipment: 'machine'` + `assistanceMode?: 'bodyweight_minus_load'`).
- Effective load calculation: `effectiveLoadKg = Math.max(0, userBodyWeightKg - machineAssistanceKg)` used in volume and 1RM calculations, with UI indicator showing `BW - Assistance = Effective`.

### `src/utils/mlExport.ts` ↔ Browser Export (`SettingsModal.tsx`) & Node CLI (`scripts/export-data.ts`)
- `buildMlExportBundle(state: FitnessState, options?: { dailyMetrics?: DailyAggregatedMetrics[]; exportedAt?: string }): MlExportBundle`
  - Returns `{ files: Record<string, string>, schema: MlSchemaManifest, sanitizedSnapshot: SanitizedFitnessState, summary: { tables: number; totalRows: number; dateRange: [string, string] | null } }`.
  - Guarantees `profile.geminiApiKey` is stripped from all outputs.
- `validateMlExportBundle(bundle: MlExportBundle): { valid: boolean; errors: string[] }`
  - Verifies RFC-4180 round-trip parseability, header parity with `schema.json`, row count parity, absence of `NaN`/`Infinity`/`undefined` literals, and zero secret leaks.

---

## Code Layout
- `.agents/skills/` — Installed `firebase/agent-skills` + `addyosmani/agent-skills` (`SKILL.md` directories, tracked in git)
- `.agents/references/` — `addyosmani/agent-skills` checklists (tracked in git)
- `.agents/teamwork/` — Ephemeral orchestration workspace (gitignored)
- `AGENTS.md`, `Agents.md`, `Skills.md`, `CONSTRAINTS.md` — Repo agent governance & mechanical quality floor
- `src/components/{today,food,train,body,mind,growth,systems,progress,settings,profile,sync,feedback,recovery,weighin,auth,pwa,common}/`
- `src/context/{AuthContext,FitnessContext}.tsx`
- `src/services/{config,firebase,geminiClient,aiFoodEstimation,barcodeService,narrativeCoach,quickLogParser,routineGenerator,notificationService,healthSync,garminSync}.ts`
- `src/services/appleHealth/` — Streaming ZIP/XML + IndexedDB
- `src/utils/{engine,fasting,mlExport,profileCalculator,recipeCalculator,plateCalculator,parseNutrition,workoutSession,audioHaptics,i18n,eunoiaDefaults,mockData,useBodyScrollLock}.ts`
- `scripts/{garmin-sync,export-data,agent-beta-tester}.ts`
- `data/` — Committed ML-ready dataset (`daily_summary.csv`, normalized domain CSVs, `eunoia.sqlite`, `schema.json`, `eunoia_snapshot.json` [redacted], `README.md`)
- `tests/e2e/` (or E2E Track designated path) — Opaque-box 4-tier E2E test suite
