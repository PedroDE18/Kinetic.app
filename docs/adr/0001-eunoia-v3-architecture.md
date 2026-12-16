# ADR 0001: Eunoia v3.0 Scope Pruning, Flat 5-Tab Navigation & Non-Destructive Retirement

- **Status:** Accepted
- **Date:** 2026-12-16
- **Deciders:** Pedro (Product Owner)

## Context
Eunoia v2 accumulated ~18 domains, 27 modals, nested sub-tabs (`Body → Food/Train/Recovery`, `Progress → Physical/Systems`), and a 9-section `TodayView` (868 lines). Real usage data in `data/*.csv` confirmed that daily engagement is concentrated in Physical Health & Performance (500 cardio, 500 sleep, 289 workouts, 215 weigh-ins, 38 meals, 21 hydration days, 14 biometrics) plus lightweight Habits (25 completions) and Reflections (13), while Projects, Tasks, Goals, Relationships, Learning, Friction Engine, Weekly Reviews, Breathwork, and Dichotomy had 0–4 records (mostly starter defaults) and created heavy UI clutter.

## Decision
1. **Product Identity:** Refocus **Eunoia** (retiring the legacy "Kinetic" brand name in UI/docs) as a Health & Performance Core + minimal Mental Clarity PWA.
2. **Flat 5-Tab Navigation:** Replace `Mind · Systems · Today · Body · Progress` with 5 flat, 1-tap tabs: **`Today · Food · Train · Mind · Progress`** (eliminating the `Systems` tab and the `Body` wrapper).
3. **Today Hub Budget (4 Blocks):** Strip `TodayView` down to 4 non-redundant blocks: (a) Compact Header + Quick-Log, (b) Nutrition / Hydration / Fasting, (c) Training + Sleep + Weight, (d) Today's Habits Checklist. Remove the redundant 2×2 `Flourishing Signals` grid, standalone Mood banner, Priority Tasks, and move `Daily Deliberate Intention` to `Mind`.
4. **Focused Mind Tab:** Consolidate `Daily Deliberate Intention`, `Mood / Simple Reflection`, and `Habits Manager` (with 7-day retroactive check-off) into `Mind`.
5. **Focused Progress Tab + Scheduled Deep-Dive:** Remove `SystemsProgressTab`; expose 4 flat sub-tabs (`Weight`, `Strength`, `Cardio`, `Recovery & Habits`); collapse secondary Weight cards (`Calorie Intake Trajectory`, `Weekly Inferred Intake`) behind expandable details; schedule a dedicated Phase 2 Progress Deep-Dive.
6. **Non-Destructive UI Retirement (Invariant 8):** Remove retired views/modals (`SystemsView`, `BodyView`, `SystemsProgressTab`, `WeeklyReviewModal`, `GoalModal`, `ProjectModal`, `TaskModal`, `FrictionEngineModal`, `LearningItemModal`, `RelationshipModal`, `BreathworkModal`, `DichotomyModal`) from the production UI bundle while preserving 100% of their TypeScript fields, `localStorage` hydration, Firestore payload sync, and `mlExport.ts` / `data/` schemas intact.

## Consequences
- **Positive:** 1-tap access to `Food` and `Train`; ~40% smaller UI surface and bundle; zero redundant cards on `Today`; faster daily logging loop.
- **Trade-offs:** Users cannot create/edit Goals, Projects, Tasks, Relationships, Learning items, Friction interventions, Breathwork, Dichotomy, or Weekly Reviews in the v3.0 UI. Existing records remain safely persisted and exportable via `SettingsModal` / `scripts/export-data.ts`.
- **Testing Impact:** Unit tests for persistence, sync, nutrition, fasting, training, and ML export remain unchanged; E2E tests referencing retired UI routes (`SystemsView`, `BodyView`, `WeeklyReviewModal`) will be updated in a dedicated task to validate the v3.0 navigation and data-preservation contract.
