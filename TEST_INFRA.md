# Eunoia / Kinetic PWA — Opaque-Box E2E Test Infrastructure (`TEST_INFRA.md`)

## 1. Test Philosophy
This E2E test suite follows an **opaque-box, requirement-driven verification philosophy**:
1. **Requirements as Source of Truth**: Every test case derives strictly from `ORIGINAL_REQUEST.md` (R1–R5 + existing PWA parity) and `PROJECT.md` Interface Contracts and Feature Inventory.
2. **Zero Internal State Coupling**: Tests never inspect private hooks, internal component variables, or implementation-specific class internals. UI tests seed documented browser storage (`localStorage` keys `eunoia_os_v1` / `eunoia_friction_v1`) or pass public component props and assert user-visible HTML/SVG/ARIA output.
3. **Genuine End-to-End Artifacts**: Production bundle tests serve the real `dist/` directory over HTTP (`node:http`), CLI tests execute `scripts/export-data.ts` as a real subprocess, SQLite tests query `data/eunoia.sqlite` via Node 24's built-in `node:sqlite`, and domain tests execute actual TypeScript modules without mocked business logic. Network stubs (`fetch`) are permitted **only** at external third-party HTTP boundaries (OpenFoodFacts, Garmin API, Gemini API).
4. **Progressive Verification**: Unimplemented M1–M4 features are tested against their documented contracts using dynamic module loading so the full suite compiles and runs cleanly at baseline—passing for preserved features and failing genuinely for pending features until each milestone completes.

---

## 2. Environment & Runtime Tooling
Verified read-only against `package.json` and the host environment:
- **Runtime**: Node.js `v24.22.2` (native `node:test`, `node:assert`, `node:http`, `node:sqlite`, `node:child_process`, `node:fs`)
- **TypeScript Runner**: `tsx v4.23.15` (`npx tsx --test tests/e2e/*.test.ts`)
- **UI/SSR Bundling**: `react` `19.0.1` + `react-dom/server` (`renderToStaticMarkup`) + `esbuild` `^0.28.2` (for Node-compatible `import.meta.env` resolution without touching `src/`)
- **Browser Automation**: Playwright and Chromium are **not** installed (`which playwright chromium` empty); external package installation is prohibited. Opaque-box UI/delivery verification therefore combines real `dist/` HTTP serving + SSR component rendering + production bundle inspection.

---

## 3. Feature Inventory Mapped to `ORIGINAL_REQUEST.md` & `PROJECT.md` (N = 21)

| ID | Feature | `ORIGINAL_REQUEST.md` | `PROJECT.md` Item(s) | Milestone |
|---|---|---|---|---|
| **F01** | Today Hub & Quick-Log Natural Language Parser | R1 Parity | #6, #7, #21 | M1–M2 / Existing |
| **F02** | Nutrition Diary, Food Library & Recipe Builder | R1 Parity | #6, #7, #21 | M1–M2 / Existing |
| **F03** | AI Estimation, Coaching, Routine Gen & `geminiClient` | R1 Parity | #4, #21 | M1 / Existing |
| **F04** | Strength Training, Rest Clock & Barbell Plate Visibility | R1 + R3 | #8, #21 | M2 / Existing |
| **F05** | Machine-Assisted Exercises & Effective Load Math | R3 | #9 | M2 |
| **F06** | Cardio Logging, Pace/Speed Formatting & MET Calories | R1 Parity | #6, #21 | M1 / Existing |
| **F07** | Progress Analytics, Adaptive TDEE (Partial-Day Guard), 7d MA Weekly Inferred Intake & Dual-Curve 12-Week Weight Cone | R1 + R3 | #7, #15, #21, #24 | M2 / Existing |
| **F08** | Chart Rendering, Tooltip Non-Clipping & X-Axis Non-Overlap | R3 | #11, #24 | M2 |
| **F09** | Mind, Stoic Reflection, Affective Weather & Brand Hygiene | R1 + R3 | #10, #21 | M2 / Existing |
| **F10** | Systems, 7-Day Retroactive Habits, Telos Organization & Non-Resurrection | R1 + R3 | #5, #21, #24 | M1–M2 / Existing |
| **F11** | Health Sync (Apple Health Streaming XML & Garmin API) | R1 Parity | #4, #21 | M1 / Existing |
| **F12** | Local-First Persistence, Target Preservation & Sync Cap | R1 Parity | #5, #6, #21 | M1 / Existing |
| **F13** | Multi-Language Support (`en`, `pt-BR`, `fr`, `de`, `it`, `es`) | R3 | #14 | M2 |
| **F14** | Friction Feedback Triage, Roadmap Filtering & 27-Item Backlog Sync | R3 | #12, #15, #24 | M2 |
| **F15** | PWA Production Build, Asset Hygiene & GitHub Pages Routing | R1 + R3 | #2, #3, #13 | M1–M2 |
| **F16** | Intermittent Fasting Protocol Config & Eating Window | R4 | #16 | M3 |
| **F17** | Intermittent Fasting Live Timer, Actions, UI & i18n | R4 | #16, #17 | M3 |
| **F18** | ML-Ready Data Serialization, Schema & Secret Redaction | R5 | #18 | M4 |
| **F19** | Browser ML Dataset ZIP, Local Folder & RFC-4180 CSV Export | R5 | #19 | M4 |
| **F20** | Repo `data/` & SQLite Persistence CLI + Validation | R5 | #20 | M4 |
| **F21** | `addyosmani/agent-skills` Static Governance Setup | R2 | #1 | M1 |

---

## 4. Test Architecture (`tests/e2e/`)

```
tests/e2e/
├── helpers/
│   └── e2eHarness.ts            # Isolated localStorage, SSR renderer, dist HTTP server, RFC-4180 parser, dynamic loader
├── tier1-feature-coverage.test.ts  # 110 happy-path equivalence-class tests (>= 5 per feature × 21 + Item #24 delta)
├── tier2-boundaries.test.ts        # 109 boundary, invalid-input, timezone, overflow & redaction tests (>= 5 per feature × 21 + Item #24 delta)
├── tier3-combinations.test.ts      # 23 cross-feature pairwise interaction tests
└── tier4-scenarios.test.ts         # 12 multi-step real-world end-to-end user scenarios
```

### Harness Isolation & Guarantees
- Each test creates a fresh in-memory `localStorage` map or temporary filesystem directory (`fs.mkdtempSync`) and cleans up resources (`server.close()`, `rmSync`) in `try/finally` or `after()` hooks.
- SSR rendering of React views uses `tests/e2e/.ssr-cache` (removed automatically after the suite completes).
- `npm run lint` (`tsc --noEmit`) covers `tests/e2e/*.ts` cleanly via `importModule()` dynamic loading for modules scheduled in M1–M4.

---

## 5. Coverage Thresholds

| Tier | Required Minimum (N = 21) | Target Count | Verification Focus |
|---|---|---|---|
| **Tier 1 — Feature Coverage** | `>= 5 × N = 105` | **110** | Happy-path equivalence classes across all 21 features + Item #24 Nov 24 suggestions |
| **Tier 2 — Boundary & Corner Cases** | `>= 5 × N = 105` | **109** | Empty/NaN/negative/partial-day inputs, 7d heatmap bounds, TZ rollover, secret leaks, clipping |
| **Tier 3 — Cross-Feature Combinations** | `>= N = 21` | **23** | Pairwise interactions (IF+Nutrition, IF+ML, Machine+1RM+ML, Dual-Curve Chart+Y-Scale, i18n+IF, etc.) |
| **Tier 4 — Real-World Scenarios** | `>= max(5, ceil(N/2)) = 11` | **12** | Multi-step athlete day, fasting lifecycle, ML export + SQLite, GitHub Pages, 27-item R3 audit |
| **Total** | `>= 242` | **254** | Full R1–R5 + Item #24 + parity opaque-box E2E coverage |

### Tier 4 Real-World Scenarios Summary
1. **S01**: Full daily athlete workflow (quick-log water/weight/food -> workout -> sleep -> habit -> reflection).
2. **S02**: Complete Intermittent Fasting lifecycle (configure 16:8 -> start -> reload persistence -> complete -> eating window -> history).
3. **S03**: Custom fasting protocol + retroactive start + edit/early-end + cancellation & delete recovery.
4. **S04**: Machine-assisted strength session -> effective load volume/1RM -> barbell vs machine plate visibility -> ML `workout_sets.csv`.
5. **S05**: End-to-end ML-ready dataset pipeline (`FitnessState` + `dailyMetrics` + `geminiApiKey` -> `mlExport` -> `scripts/export-data.ts` -> `node:sqlite` + `--validate`).
6. **S06**: Committed repository `data/` completeness, schema parity, SQLite integrity, and zero secret leaks.
7. **S07**: Multi-language athlete journey (`en`, `pt-BR`, `fr`, `de`, `it`, `es`) across Today, Food/Fasting, Settings, and locale fallback.
8. **S08**: Production Vite build (`dist/`) served over HTTP for GitHub Pages subpath safety, PWA manifest/SW, and zero proprietary brands.
9. **S09**: Wearable sync convergence (Apple Health XML + Garmin Personal API -> deduplicated `FitnessState` -> ML `daily_summary.csv`).
10. **S10**: Thermodynamic nutrition coaching cycle (weigh-ins + food logs -> Adaptive TDEE -> 7d MA weekly inferred intake -> dual-curve 12-week projection cone -> Weekly Review -> macro cycling targets).
11. **S11**: Friction triage & R3 governance loop (`docs/friction-backlog.json` 27 resolved items incl. `zvb3u`/`i56w8`/`qubjd`/`l4wio` + `FrictionFeedbackModal` + `firestore.rules` + `AGENTS.md`/`CONSTRAINTS.md`/`.agents/skills/`).
12. **S12**: Local-first data ownership & resilience cycle (JSON backup/restore + non-resurrection of deleted starter items + RFC-4180 CSV with commas/quotes/newlines).

---

## 6. Execution Command
```bash
npx tsx --test tests/e2e/*.test.ts
```
