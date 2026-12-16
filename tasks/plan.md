# Eunoia v3.0 Revamp — Implementation Plan

**Governance:** [GLOSSARY.md](../GLOSSARY.md) · [ADR 0001](../docs/adr/0001-eunoia-v3-architecture.md) · [CONSTRAINTS.md](../CONSTRAINTS.md)

## 1. Objective
Eliminate UI clutter and nested navigation friction by reshaping Eunoia into a focused, high-frequency daily Health & Performance + Mental Clarity PWA (**Eunoia v3.0**), while strictly preserving 100% of user data in `localStorage`, Firestore, and ML exports (Invariant 8).

## 2. Dependency Graph

```
GLOSSARY.md + ADR 0001 (Settled)
        │
        ├── T1: Navigation & App Shell (5 flat tabs: Today, Food, Train, Mind, Progress)
        │       │
        │       ├── T2: TodayView 4-Block Simplification (remove Signals, Mood banner, Tasks, move Intention)
        │       ├── T3: MindView Consolidation (Intention + Mood/Reflection + Habits w/ 7-day grid)
        │       └── T4: ProgressView Simplification (remove SystemsProgressTab, 4 flat sub-tabs, collapsible Weight details)
        │
        ├── T5: Dead UI Bundle Pruning & Eunoia Canonical Naming (retire unused views/modals, remove "Kinetic" UI copy)
        │
        ├── T6: E2E & Unit Test Alignment + Full Verification Gate (100% green unit + E2E + lint + build)
        │
        └── [Phase 2 — Scheduled Deep-Dive] T7: Progress Analytics & UX Deep-Dive (separate /grill-me + revamp)
```

## 3. Target Architecture (v3.0)

| Tab | Primary Purpose | Contents |
|---|---|---|
| **Today** | <5s daily action hub | 1. Header + Quick-Log · 2. Nutrition / Hydration / Fasting · 3. Training + Sleep + Weight · 4. Today's Habits checklist |
| **Food** | 1-tap nutrition logging | Daily Food Diary, 2-step Serving Size logger, AI/Barcode/Custom add, Recipe Builder, Intermittent Fasting (`FastingCard`) |
| **Train** | 1-tap workout logging | Active Workout Logger, Templates/Programs, Exercise Atlas, Cardio Logger |
| **Mind** | Daily mental clarity | Daily Deliberate Intention (auto-reset), Mood / Simple Daily Reflection, Habits Manager + 7-day retroactive grid |
| **Progress** | High-signal trends | 4 flat sub-tabs: `Weight` (TDEE, BW & Trend, Projection Cone + collapsible details), `Strength`, `Cardio`, `Recovery & Habits` |

## 4. Non-Destructive Retirement Boundary (Invariant 8)
- **Removed from UI bundle:** `SystemsView`, `BodyView`, `SystemsProgressTab`, `WeeklyReviewModal`, `GoalModal`, `ProjectModal`, `TaskModal`, `FrictionEngineModal`, `LearningItemModal`, `RelationshipModal`, `BreathworkModal`, `DichotomyModal`, `GrowthView` (if present).
- **Preserved untouched:** All corresponding fields in `src/types.ts`, `FitnessContext.tsx` (`normalizeFitnessState`, `localStorage: eunoia_os_v1`), `src/services/firebasePayload.ts`, `src/utils/mlExport.ts`, and `scripts/export-data.ts`.

## 5. Risks & Mitigations
1. **Sleep Modal & Wearable Sync entry points:** Removing `BodyView` must not orphan `SleepModal` or `HealthSyncModal`. Mitigation: keep `SleepModal` accessible from `Today` (Training/Sleep/Weight card) and `Progress` (`Recovery & Habits`), and `HealthSyncModal` from `Header` / `SettingsModal`.
2. **E2E Suite coupling to v2 tabs:** Existing `tests/e2e/` tests mount `SystemsView`, `BodyView`, or assert `dailyIntention` on `TodayView`. Mitigation: T6 updates E2E assertions to match v3.0 (`MindView` for `dailyIntention` & habits, flat `Food`/`Train` tabs) without weakening coverage or deleting data-preservation checks.
3. **i18n coverage across 6 languages:** Updating nav labels (`Food`, `Train`, `Mind`, `Progress`, `Today`) must update all 6 locales (`en`, `pt-BR`, `fr`, `de`, `it`, `es`) in `src/utils/i18n.ts`.

## 6. Phase 2 Backlog (Scheduled Follow-Up)
- **Progress Deep-Dive:** Dedicated `/grill-me` + redesign of `Progress` sub-tabs (`Weight`, `Strength`, `Cardio`, `Recovery & Habits`) once Phase 1 ships cleanly.
