# ADR 0002: Spin Out Deep-Dives (Labs, Correlations & Evidence) to Local Python `eunoia-lab/`

- **Status:** Accepted
- **Date:** 2026-12-27
- **Deciders:** Pedro (Product Owner)

## Context
Eunoia's daily mobile PWA carried discrete clinical lab entry (`LabBiomarkersSection.tsx`, 701 lines), a 3-layer missingness-aware ML/statistical engine (`src/utils/correlations.ts`, 1,322 lines; `src/utils/labMetrics.ts`, 397 lines; `scripts/analyze-correlations.ts`, 83 lines), and a Vite-only `/api/legacy-import` endpoint. Those workflows are desktop-first, multi-source (future Garmin & Google Calendar time expenditure), and benefit from a local Python analytics stack paired with a curated peer-reviewed evidence/recommendation layer.

## Decision
1. **Standalone Local Python Engine (`eunoia-lab/`, gitignored):** Extract Labs, derived clinical ratios, the `eunoia-insights-v2` 3-layer correlation engine, a canonical SQLite schema (`health_hub.sqlite`), curated Evidence Cards (`evidence-card-v1` + PubMed E-utilities + Consensus MCP handoff), and a self-contained offline HTML dashboard (`dist/report.html`) into `eunoia-lab/` inside the workspace, excluded via `.gitignore`.
2. **Keep `.xlsx` Legacy Importer in Eunoia:** Retain `src/utils/legacyImport.ts` (and its unit test) in the PWA so spreadsheet weight/cardio/habit imports continue working in `SettingsModal`.
3. **Non-Destructive Retention (Invariant 8):** Preserve the `correlationInsights` type/field in `src/types.ts`, tolerant hydration in `FitnessContext.tsx`, and the `labPanels` IndexedDB object store (`DB_VERSION = 2`) in `src/services/appleHealth/healthStorage.ts`. Add an **Export Labs JSON (eunoia-lab)** action in `SettingsModal` so browser-only lab panels can be dumped cleanly at any time.
4. **Defer Live Multi-Source Ingest:** Garmin personal API and Google Calendar `.ics` ingestors are intentionally deferred to a subsequent slice (`calendar_events` and source-tagged `daily_metrics` tables are already in place).
5. **Strict Evidence Provenance:** Recommendations evaluate triggers deterministically offline against locally curated Evidence Cards requiring DOI or PMID, explicit units (unit mismatches block evaluation), caveats, and "Discuss with clinician" framing — zero autonomous prescribing and zero fabricated citations.

## Consequences
- **Positive:** Smaller, cleaner Eunoia PWA (`Recovery Core` + `Mind & Habits` only in `BiometricsProgressSection`); zero `/api/legacy-import` dev middleware; Python analytics parity verified bit-for-bit against the former TypeScript engine (`731` rows, `16` lab panels, `54 × 49` matrix, identical 2 insights).
- **Trade-offs:** Labs and pattern analysis now run locally via CLI inside `eunoia-lab/` rather than inside the browser PWA. Because `eunoia-lab/` is gitignored, back up `eunoia-lab/` separately alongside `data/local/`.
- **Testing Impact:** Moving `correlations.test.ts` and `labMetrics.test.ts` reduces Eunoia's unit test file count from 30 → 28 (still well above `CONSTRAINTS.md`'s `≥ 20` floor); `eunoia-lab/` carries its own Python `unittest` suite (18/18 passing).
