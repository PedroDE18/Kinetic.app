# AGENTS.md — Eunoia / Kinetic PWA

Read CONSTRAINTS.md before writing code. Do not weaken it to make a change pass.

## 1. Identity & Architecture
- **Product:** Eunoia (Kinetic) — single-user, local-first personal health, training, nutrition, and Stoic reflection PWA.
- **Stack:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Firebase 13 (optional Auth & Firestore sync).
- **Architecture:** Modular monolith (`src/components/`, `src/context/`, `src/services/`, `src/utils/`). Do not split into microservices unless a trigger in `Agents.md` §4.2 is met.

## 2. Governance & Contract Pointers
- `CONSTRAINTS.md` — Mechanical quality floor, enforced checks, ratchets, and exceptions.
- `Agents.md` — 3-tier agentic hierarchy (Tier 1 HLD, Tier 2 LLD, Tier 3 Implementer), SQL vs NoSQL matrix, debugging playbook.
- `Skills.md` — Eunoia domain SOPs (`SKILL-01` through `SKILL-12`).
- `.agents/skills/` — 38 portable workflow skills (25 `addyosmani/agent-skills` + 13 `firebase/agent-skills`).
- `.agents/references/` — 7 shared checklists, anchored by `.agents/references/definition-of-done.md`.
- **Workspace hygiene:** `.agents/teamwork/` is ephemeral gitignored orchestration metadata — NEVER place source code, tests, data, `AGENTS.md`, or `GEMINI.md` inside `.agents/teamwork/`.

## 3. Eight Inviolable Operational Invariants (`Agents.md` §6)
1. **Zero Cost Guarantee ($0 Forever):** Never introduce paid APIs or subscriptions. Use Gemini free tier (`gemini-2.5-flash` via `@google/genai`) with deterministic offline fallbacks and Firebase Spark free tier.
2. **Local-First Supremacy:** Full offline functionality with zero mandatory sign-up; primary L1 state lives in `localStorage: eunoia_os_v1`.
3. **Firebase Boundary & Secret Protection:** Preserve `firebase.json`, `firestore.rules` (<= 800 KB payload cap, owner-only `request.auth.uid == userId`), `src/services/firebase.ts`, and `src/context/AuthContext.tsx`. NEVER commit `.env.local`, `firebase-applet-config.json`, or `profile.geminiApiKey`.
4. **Human-in-the-Loop AI:** AI outputs (food estimation, routines, quick-log, narrative coaching) must populate editable preview UI and never silently commit to user state.
5. **Resilient Numerical & Locale Parsing:** Parse comma/dot decimals via `src/utils/parseNutrition.ts`; clamp against `NaN`, `Infinity`, negative, and absurd physiological values.
6. **Zero Regression Policy:** Every change must pass `npm test && npm run lint && npm run build`.
7. **Atomic Commits & Explicit Staging:** Keep commits single-concern with semantic prefixes (`feat(...)`, `fix(...)`, `refactor(...)`, `docs(...)`, `test(...)`, `chore(...)`); stage explicitly (`git add <files>`); separate refactoring commits from feature/bugfix commits.
8. **User Data Permanence & Non-Destructive Migrations:** Never wipe or degrade existing `localStorage`/Firestore records; use `mergeLibraries` and automatic legacy key migration (`kinetic_fitness_app_v3` → `eunoia_os_v1`).

## 4. Workflow Routing (`addyosmani/agent-skills` ↔ `Skills.md`)

| Phase / Task | `.agents/skills/` Workflow | `Agents.md` / `Skills.md` Bridge |
|---|---|---|
| **Clarify & Specify** | `spec-driven-development`, `constraint-driven-development`, `interview-me` | Tier 1 HLD, `SKILL-01`–`SKILL-04` |
| **Plan & Design** | `planning-and-task-breakdown`, `api-and-interface-design` | Tier 2 LLD, `SKILL-05`–`SKILL-09` |
| **Implement & Test** | `incremental-implementation`, `test-driven-development` (`node:test` + `tsx`), `frontend-ui-engineering` | Tier 3 Implementer, `SKILL-10`, `SKILL-11` |
| **Debug** | `debugging-and-error-recovery` (Stop-the-Line + 5-step triage), `browser-testing-with-devtools` | `Agents.md` §8 Debugging Playbook |
| **Simplify & Review** | `code-simplification` (Chesterton's Fence, Rule of 500), `code-review-and-quality` (5-axis review), `security-and-hardening`, `performance-optimization` | `.agents/references/security-checklist.md`, `performance-checklist.md`, `accessibility-checklist.md` |
| **Ship** | `git-workflow-and-versioning`, `documentation-and-adrs`, `deprecation-and-migration`, `shipping-and-launch` | `SKILL-12`, `.agents/references/definition-of-done.md` |

## 5. Verification Commands (`node:test` + `tsx`, NOT Vitest/Jest)
- **Unit Tests:** `npm test` (runs `tsx --test $(find src -name '*.test.ts' | sort)`)
- **Typecheck / Lint:** `npm run lint` (`tsc --noEmit`)
- **Production Build:** `npm run build` (`vite build`)
- **Full Gate:** `npm test && npm run lint && npm run build`
