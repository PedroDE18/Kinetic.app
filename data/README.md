# Eunoia ML-Ready Dataset

Exported: `2026-11-24T19:46:59.465Z`
Schema Version: `1.0.0`
Tables: 20 | Total Rows: 2367 | Date Range: 2015-04-23 to 2026-11-24

## Quick Start (Python / Pandas / SQLite)

```python
import pandas as pd
import sqlite3

# Load unified daily ML feature matrix directly from CSV
daily = pd.read_csv("data/daily_summary.csv", parse_dates=["date"])

# Or query the normalized SQLite database
conn = sqlite3.connect("data/eunoia.sqlite")
fasts = pd.read_sql_query("SELECT * FROM fasting_logs", conn)
```

## Tables

- `weights.csv` (`weights`): 215 rows — date, weight_kg, waist_cm, body_fat_pct, notes
- `nutrition_logs.csv` (`nutrition_logs`): 38 rows — id, date, logged_at, meal_type, food_id, name, serving_count, serving_size, serving_unit, calories, protein_g, carbs_g, fat_g
- `workouts.csv` (`workouts`): 289 rows — id, date, start_time, end_time, name, duration_seconds, total_volume_kg, exercise_count, notes
- `workout_sets.csv` (`workout_sets`): 19 rows — workout_id, date, exercise_id, exercise_name, set_number, target_weight_kg, target_reps, actual_weight_kg, actual_reps, is_completed, rpe
- `cardio_sessions.csv` (`cardio_sessions`): 500 rows — id, date, type, name, duration_minutes, distance_km, avg_pace_min_per_km, calories_burned, avg_heart_rate_bpm, elevation_meters, notes
- `fasting_logs.csv` (`fasting_logs`): 0 rows — id, date, protocol, target_duration_minutes, started_at, ended_at, actual_duration_minutes, completed_target, status, notes
- `sleep_records.csv` (`sleep_records`): 500 rows — id, date, bed_time, wake_time, duration_minutes, quality_rating, restfulness, notes
- `hydration_logs.csv` (`hydration_logs`): 21 rows — date, water_ml
- `habits.csv` (`habits`): 6 rows — id, title, purpose, area, frequency, archived, completed_count, created_at
- `habit_completions.csv` (`habit_completions`): 25 rows — habit_id, habit_title, date
- `reflections.csv` (`reflections`): 5 rows — id, date, type, emotional_state, specific_emotion, affective_weather, affective_tags, freeform_content, created_at
- `goals.csv` (`goals`): 3 rows — id, area, title, status, target_date, metric_target, metric_current, metric_unit, progress_percentage, created_at
- `projects.csv` (`projects`): 2 rows — id, goal_id, area, title, status, priority, due_date, progress_percentage, created_at
- `tasks.csv` (`tasks`): 2 rows — id, project_id, goal_id, area, title, is_completed, completed_at, due_date, priority, created_at
- `friction_interventions.csv` (`friction_interventions`): 1 rows — id, title, category, action_type, target_behavior, mechanism, status, start_date, review_date, perceived_effectiveness
- `relationships.csv` (`relationships`): 2 rows — id, name, relationship_type, intention, desired_frequency_days, last_contact_date
- `learning_items.csv` (`learning_items`): 4 rows — id, title, author_or_source, type, status, area, current_progress, total_progress, updated_at
- `weekly_reviews.csv` (`weekly_reviews`): 0 rows — id, week_end_date, avg_calorie_intake, avg_protein_intake, avg_weight_trend_kg, weight_delta_kg, estimated_tdee, confidence_score, proposed_calorie_target, current_calorie_target, adjustment_delta, status
- `daily_biometrics.csv` (`daily_biometrics`): 14 rows — date, steps, active_energy_kcal, resting_hr_bpm, hrv_sdnn_ms
- `daily_summary.csv` (`daily_summary`): 721 rows — date, weight_kg, trend_weight_kg, waist_cm, body_fat_pct, calories_kcal, protein_g, carbs_g, fat_g, water_ml, workout_count, workout_volume_kg, workout_duration_min, cardio_count, cardio_duration_min, cardio_distance_km, cardio_calories_kcal, fasting_count, fasting_completed_count, fasted_minutes, sleep_duration_min, sleep_quality, habits_completed_count, reflections_count, steps, active_energy_kcal, resting_hr_bpm, hrv_sdnn_ms

## Privacy & Redaction

Sensitive credentials such as `profile.geminiApiKey` are stripped from `eunoia_snapshot.json` and never written to any CSV or SQLite table.
