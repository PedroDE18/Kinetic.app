# Eunoia v3.0 — Domain Glossary

Canonical ubiquitous language for Eunoia v3.0. All UI copy, code symbols, specs, and tests should prefer the canonical term and avoid the listed aliases.

---

**Eunoia**:
The single-user, local-first personal health, performance, and mental clarity PWA.
_Avoid_: Kinetic, Kinetic PWA, Life OS

**Today**:
The home operational hub showing only the 4 non-redundant daily action blocks: Header + Quick-Log, Nutrition/Hydration/Fasting, Training/Sleep/Weight, and Today's Habits checklist.
_Avoid_: Dashboard, Flourishing Signals, Home Feed

**Food**:
Top-level nutrition workspace containing the Daily Food Diary, 2-step Serving Size logger, Recipe Builder, and Intermittent Fasting tracker (`FastingCard`).
_Avoid_: Body > Nutrition, Diet Tab

**Train**:
Top-level physical training workspace containing the Strength Workout Logger, Programs/Templates, Exercise Atlas, and Cardio Logger.
_Avoid_: Body > Training, Gym Tab

**Mind**:
Top-level mental clarity workspace containing Daily Deliberate Intention (auto-reset daily), Mood / Simple Reflection, and the Habits Manager (with 7-day retroactive logging).
_Avoid_: Systems, Telos, Stoic Suite, Growth

**Progress**:
Top-level analytics workspace organized into 4 sub-tabs: Weight (Adaptive TDEE, BW & Trend, Projection Cone), Strength, Cardio, and Recovery & Habits (Sleep/Biometrics + Habit Consistency).
_Avoid_: Physical/Systems Split, Reports

**Daily Deliberate Intention**:
A single-line daily focus statement displayed and edited inside **Mind** that resets automatically each calendar day via `dailyIntentionDate`.
_Avoid_: Permanent Mantra, Today Intention

**Active Habit**:
A recurring daily discipline checked off on **Today** and managed (including 7-day retroactive logging) in **Mind**.
_Avoid_: Discipline Task, Telos Habit, Friction Habit

**Retired UI Domain**:
A v2 Life-OS or secondary feature removed from the v3.0 UI bundle (`Projects`, `Tasks`, `Goals`, `Relationships`, `Learning`, `Friction Engine`, `Breathwork`, `Dichotomy`, `Weekly Review`) whose underlying arrays remain preserved non-destructively in `localStorage`, Firestore sync, and ML exports.
_Avoid_: Deleted Data, Deprecated Storage
