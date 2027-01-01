import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getLocalDateString } from '../../../src/utils/engine';
import { initialProfile, mockExercises, mockFoodLibrary, mockTemplates, defaultWeeklySchedule } from '../../../src/utils/mockData';
import { DEFAULT_CALISTHENICS_STATE } from '../../../src/utils/trainingPlan2027';
import type { FitnessState } from '../../../src/context/FitnessContext';
import type { FrictionReport } from '../../../src/types';

export const PROJECT_ROOT = path.resolve(import.meta.dirname, '../../..');
export const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
export const STORAGE_KEY = 'eunoia_os_v1';
export const FRICTION_STORAGE_KEY = 'eunoia_friction_v1';

const SSR_CACHE_ROOT = path.join(PROJECT_ROOT, 'tests/e2e', `.ssr-cache-${process.pid}`);

export function cleanupProcessSsrCache(): void {
  try {
    if (fs.existsSync(SSR_CACHE_ROOT)) {
      fs.rmSync(SSR_CACHE_ROOT, { recursive: true, force: true });
    }
  } catch {
    // Best-effort cleanup on process exit
  }
}

process.on('exit', cleanupProcessSsrCache);

export async function importModule<T = Record<string, any>>(relPath: string): Promise<T> {
  const absPath = path.resolve(PROJECT_ROOT, relPath);
  assert.ok(fs.existsSync(absPath), `Required module does not exist yet: ${relPath}`);
  return (await import(pathToFileURL(absPath).href)) as T;
}

export async function importWithViteEnv(relPaths: string[]): Promise<Record<string, any>> {
  const resolved = relPaths.map((p) => {
    const abs = path.resolve(PROJECT_ROOT, p);
    assert.ok(fs.existsSync(abs), `Required module does not exist yet: ${p}`);
    return abs;
  });

  const hash = crypto.createHash('sha1').update(resolved.join('|')).digest('hex').slice(0, 12);
  const outdir = path.join(SSR_CACHE_ROOT, hash);
  fs.mkdirSync(outdir, { recursive: true });

  const buildResult = esbuild.buildSync({
    entryPoints: resolved,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    outdir,
    outbase: path.join(PROJECT_ROOT, 'src'),
    outExtension: { '.js': '.mjs' },
    splitting: true,
    define: {
      'import.meta.env': JSON.stringify({ VITE_GEMINI_API_KEY: '' }),
    },
    logLevel: 'silent',
  });

  assert.strictEqual(
    buildResult.errors.length,
    0,
    `esbuild SSR bundle failed: ${buildResult.errors.map((e) => e.text).join('; ')}`
  );

  const loaded: Record<string, any> = {};
  for (let i = 0; i < relPaths.length; i++) {
    const relFromSrc = path.relative(path.join(PROJECT_ROOT, 'src'), resolved[i]);
    const outFile = path.join(outdir, relFromSrc).replace(/\.(tsx?|jsx?)$/, '.mjs');
    loaded[relPaths[i]] = await import(pathToFileURL(outFile).href);
  }
  return loaded;
}

export function createMemoryLocalStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

export async function withStorageState<T>(
  seedState: Partial<FitnessState> | null,
  fn: (storage: Storage) => Promise<T> | T,
  options: { frictionReports?: FrictionReport[]; extraStorage?: Record<string, string> } = {}
): Promise<T> {
  const initial: Record<string, string> = { ...(options.extraStorage || {}) };
  if (seedState !== null) {
    initial[STORAGE_KEY] = JSON.stringify(makeMinimalFitnessState(seedState));
  }
  if (options.frictionReports) {
    initial[FRICTION_STORAGE_KEY] = JSON.stringify(options.frictionReports);
  }

  const prev = (globalThis as any).localStorage;
  const mem = createMemoryLocalStorage(initial);
  Object.defineProperty(globalThis, 'localStorage', {
    value: mem,
    configurable: true,
    writable: true,
  });

  try {
    return await fn(mem);
  } finally {
    if (prev === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        value: prev,
        configurable: true,
        writable: true,
      });
    }
  }
}

export async function withNavigatorLanguage<T>(
  language: string,
  fn: () => Promise<T> | T
): Promise<T> {
  const prevDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { language, languages: [language], userAgent: 'Eunoia-E2E-Test/1.0' },
    configurable: true,
  });
  try {
    return await fn();
  } finally {
    if (prevDesc) {
      Object.defineProperty(globalThis, 'navigator', prevDesc);
    }
  }
}

export function makeMinimalFitnessState(overrides: Partial<FitnessState> = {}): FitnessState {
  const today = getLocalDateString();
  const base: FitnessState = {
    profile: {
      ...initialProfile,
      name: 'Marcus Aurelius',
      unitSystem: 'metric',
      goal: 'recomp',
      targetRateKgPerWeek: -0.25,
      heightCm: 180,
      weightKg: 80,
      targetWeightKg: 76,
      age: 30,
      sex: 'male',
      activityLevel: 'moderate',
      theme: 'dark',
      language: 'en',
      startDate: today,
      onboardingCompleted: true,
      targets: {
        calories: 2400,
        proteinGrams: 180,
        carbsGrams: 240,
        fatGrams: 75,
        waterMl: 3000,
      },
    },
    weights: [{ date: today, weightKg: 80 }],
    loggedFoods: [],
    foodLibrary: mockFoodLibrary.slice(0, 15),
    exercises: mockExercises,
    templates: mockTemplates,
    completedWorkouts: [],
    cardioSessions: [],
    activeWorkout: null,
    reviews: [],
    waterMlToday: 0,
    hydrationLogs: {},
    weeklySchedule: defaultWeeklySchedule,
    goals: [],
    projects: [],
    tasks: [],
    habits: [],
    frictionInterventions: [],
    sleepRecords: [],
    reflections: [],
    relationships: [],
    learningItems: [],
    fastingConfig: { protocol: '16:8', fastingHours: 16, eatingHours: 8 },
    activeFast: null,
    fastingLogs: [],
    medications: [],
    correlationInsights: [],
    calisthenicsChallenge: DEFAULT_CALISTHENICS_STATE,
    syncMeta: {},
  };

  return {
    ...base,
    ...overrides,
    profile: {
      ...base.profile,
      ...(overrides.profile || {}),
      targets: {
        ...base.profile.targets,
        ...(overrides.profile?.targets || {}),
      },
    },
  };
}

export async function renderWithFitnessState(
  entryPaths: string[],
  buildElement: (mods: Record<string, any>) => React.ReactElement,
  seedState: Partial<FitnessState> | null = {},
  options: { frictionReports?: FrictionReport[]; extraStorage?: Record<string, string>; includeAuth?: boolean } = {}
): Promise<string> {
  const allEntries = Array.from(
    new Set([
      'src/context/FitnessContext.tsx',
      ...(options.includeAuth ? ['src/context/AuthContext.tsx'] : []),
      ...entryPaths,
    ])
  );
  const mods = await importWithViteEnv(allEntries);
  const { FitnessProvider } = mods['src/context/FitnessContext.tsx'];
  const AuthProvider = options.includeAuth ? mods['src/context/AuthContext.tsx'].AuthProvider : null;

  return withStorageState(
    seedState,
    () => {
      const child = buildElement(mods);
      const wrapped = React.createElement(FitnessProvider, null, child);
      const tree = AuthProvider ? React.createElement(AuthProvider, null, wrapped) : wrapped;
      return renderToStaticMarkup(tree);
    },
    options
  );
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export async function startDistHttpServer(baseSubpath = ''): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  assert.ok(fs.existsSync(DIST_DIR), 'dist/ directory must exist (run npm run build)');
  const normalizedPrefix = baseSubpath ? `/${baseSubpath.replace(/^\/|\/$/g, '')}` : '';

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let pathname = decodeURIComponent(reqUrl.pathname);

    if (normalizedPrefix && pathname.startsWith(normalizedPrefix)) {
      pathname = pathname.slice(normalizedPrefix.length) || '/';
    }

    const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const candidate = path.resolve(DIST_DIR, relPath);

    if (!candidate.startsWith(DIST_DIR)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    let fileToServe = candidate;
    if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
      const html404 = path.join(DIST_DIR, '404.html');
      if (normalizedPrefix && fs.existsSync(html404)) {
        fileToServe = html404;
      } else {
        fileToServe = path.join(DIST_DIR, 'index.html');
      }
    }

    const ext = path.extname(fileToServe).toLowerCase();
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    res.statusCode = 200;
    fs.createReadStream(fileToServe).pipe(res);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  assert.ok(addr && typeof addr === 'object', 'HTTP server must bind to an ephemeral port');

  return {
    baseUrl: `http://127.0.0.1:${addr.port}${normalizedPrefix}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export async function httpGet(url: string): Promise<{ status: number; contentType: string; body: string }> {
  const res = await fetch(url);
  const body = await res.text();
  return {
    status: res.status,
    contentType: res.headers.get('content-type') || '',
    body,
  };
}

/**
 * Strict RFC-4180 CSV parser supporting quoted fields, doubled quotes (""),
 * embedded commas, and CRLF / LF newlines.
 */
export function parseRfc4180Csv(input: string): { headers: string[]; rows: string[][] } {
  const text = input.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  assert.strictEqual(inQuotes, false, 'CSV contains unclosed quoted field');
  const nonEmpty = records.filter((r) => !(r.length === 1 && r[0] === ''));
  const headers = nonEmpty[0] || [];
  const rows = nonEmpty.slice(1);
  return { headers, rows };
}

export const PROPRIETARY_BRAND_PATTERNS: RegExp[] = [
  /macro\s*-?\s*factor/i,
  /how\s+we\s+feel/i,
  /my\s*fitness\s*pal/i,
];

export function assertNoProprietaryBrands(text: string, contextLabel: string): void {
  for (const pattern of PROPRIETARY_BRAND_PATTERNS) {
    const match = text.match(pattern);
    assert.strictEqual(
      match,
      null,
      `Proprietary brand reference "${match?.[0]}" found in ${contextLabel}`
    );
  }
}
