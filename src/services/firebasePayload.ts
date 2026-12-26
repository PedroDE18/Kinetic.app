import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';

export const MAX_PAYLOAD_BYTES = 750_000;
export const GZIP_PAYLOAD_PREFIX = 'gz:';

export function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return Buffer.byteLength(str, 'utf8');
}

function truncateSafe(str: string, maxChars: number): string {
  if (str.length <= maxChars) return str;
  let end = maxChars;
  if (end > 0) {
    const code = str.charCodeAt(end - 1);
    // Avoid splitting a UTF-16 surrogate pair
    if (code >= 0xd800 && code <= 0xdbff) {
      end -= 1;
    }
  }
  return str.slice(0, end);
}

function truncateStrings(value: unknown, maxChars: number): unknown {
  if (typeof value === 'string') {
    return truncateSafe(value, maxChars);
  }
  if (Array.isArray(value)) {
    return value.map((item) => truncateStrings(item, maxChars));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = truncateStrings(v, maxChars);
    }
    return out;
  }
  return value;
}

function pruneFitnessState(
  state: Record<string, unknown>,
  caps: {
    weights: number;
    cardio: number;
    workouts: number;
    foods: number;
    sleep: number;
    stripSystemFoods?: boolean;
    reflections?: number;
  }
): Record<string, unknown> {
  const next: Record<string, unknown> = {
    ...state,
    // weights is ascending (oldest -> newest), so newest entries sit at the tail
    weights: Array.isArray(state.weights) ? state.weights.slice(-caps.weights) : state.weights,
    // cardioSessions, completedWorkouts, loggedFoods, sleepRecords are newest-first (index 0 = newest)
    cardioSessions: Array.isArray(state.cardioSessions)
      ? state.cardioSessions.slice(0, caps.cardio)
      : state.cardioSessions,
    completedWorkouts: Array.isArray(state.completedWorkouts)
      ? state.completedWorkouts.slice(0, caps.workouts)
      : state.completedWorkouts,
    loggedFoods: Array.isArray(state.loggedFoods)
      ? state.loggedFoods.slice(0, caps.foods)
      : state.loggedFoods,
    sleepRecords: Array.isArray(state.sleepRecords)
      ? state.sleepRecords.slice(0, caps.sleep)
      : state.sleepRecords,
    fastingLogs: Array.isArray(state.fastingLogs)
      ? state.fastingLogs.slice(0, caps.sleep)
      : state.fastingLogs,
  };
  if (caps.stripSystemFoods && Array.isArray(state.foodLibrary)) {
    next.foodLibrary = state.foodLibrary.filter(
      (f: any) => typeof f?.id === 'string' && !/^f-\d+$/.test(f.id)
    );
  }
  if (typeof caps.reflections === 'number' && Array.isArray(state.reflections)) {
    next.reflections = state.reflections.slice(0, caps.reflections);
  }
  return next;
}

/**
 * Serializes FitnessState for Firestore while enforcing the <= maxBytes UTF-8 byte ceiling
 * (default 750,000, safely under firestore.rules' 800,000 byte limit) and preserving newest records.
 */
export function prepareFitnessStatePayload(state: any, maxBytes: number = MAX_PAYLOAD_BYTES): string {
  const byteLimit =
    typeof maxBytes === 'number' && Number.isFinite(maxBytes) && maxBytes >= 2
      ? Math.floor(maxBytes)
      : MAX_PAYLOAD_BYTES;
  const safeState: Record<string, unknown> =
    state && typeof state === 'object' && !Array.isArray(state) ? state : {};

  let payloadJson = JSON.stringify(safeState) ?? '{}';
  if (utf8ByteLength(payloadJson) <= byteLimit) {
    return payloadJson;
  }

  const passes = [
    { weights: 1200, cardio: 400, workouts: 250, foods: 600, sleep: 400 },
    { weights: 600, cardio: 200, workouts: 120, foods: 300, sleep: 200 },
    { weights: 300, cardio: 100, workouts: 60, foods: 150, sleep: 100, stripSystemFoods: true, reflections: 200 },
    { weights: 100, cardio: 30, workouts: 20, foods: 50, sleep: 30, stripSystemFoods: true, reflections: 50 },
  ];

  for (const caps of passes) {
    payloadJson = JSON.stringify(pruneFitnessState(safeState, caps));
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  // Tier 2: Strip unmodified default exercises (restored via mergeLibraries) and iteratively halve largest array
  const working: Record<string, unknown> = pruneFitnessState(safeState, passes[passes.length - 1]);
  if (Array.isArray(working.exercises)) {
    working.exercises = working.exercises.filter(
      (e: any) => !(typeof e?.id === 'string' && /^ex-\d+$/.test(e.id) && !e?.personalRecord)
    );
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  while (true) {
    let largestKey: string | null = null;
    let largestBytes = 0;
    for (const [key, val] of Object.entries(working)) {
      if (Array.isArray(val) && val.length > 1) {
        const size = utf8ByteLength(JSON.stringify(val));
        if (size > largestBytes) {
          largestBytes = size;
          largestKey = key;
        }
      }
    }
    if (!largestKey) break;
    const arr = working[largestKey] as unknown[];
    const nextLen = Math.floor(arr.length / 2);
    working[largestKey] = largestKey === 'weights' ? arr.slice(-nextLen) : arr.slice(0, nextLen);
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  // Tier 3: Surrogate-safe string truncation on non-profile fields
  for (const maxChars of [2048, 512, 128]) {
    for (const key of Object.keys(working)) {
      if (key !== 'profile') {
        working[key] = truncateStrings(working[key], maxChars);
      }
    }
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  // Tier 4: Emergency clearance & hard-cap backstop
  if (working.hydrationLogs && typeof working.hydrationLogs === 'object') {
    working.hydrationLogs = {};
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }
  if (working.activeWorkout != null) {
    working.activeWorkout = null;
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }
  if (working.activeFast != null) {
    working.activeFast = null;
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  while (true) {
    let largestArrKey: string | null = null;
    let largestBytes = 0;
    for (const [key, val] of Object.entries(working)) {
      if (Array.isArray(val) && val.length > 0) {
        const size = utf8ByteLength(JSON.stringify(val));
        if (size > largestBytes) {
          largestBytes = size;
          largestArrKey = key;
        }
      }
    }
    if (!largestArrKey) break;
    working[largestArrKey] = [];
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  while (true) {
    let largestKey: string | null = null;
    let largestBytes = 0;
    for (const [key, val] of Object.entries(working)) {
      if (key === 'profile') continue;
      const serialized = JSON.stringify(val);
      if (serialized === undefined) continue;
      const size = utf8ByteLength(serialized);
      if (size > largestBytes) {
        largestBytes = size;
        largestKey = key;
      }
    }
    if (!largestKey) break;
    delete working[largestKey];
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  if (working.profile && typeof working.profile === 'object') {
    for (const maxChars of [256, 64, 16]) {
      working.profile = truncateStrings(working.profile, maxChars);
      payloadJson = JSON.stringify(working);
      if (utf8ByteLength(payloadJson) <= byteLimit) {
        return payloadJson;
      }
    }
    const p = working.profile as Record<string, unknown>;
    const shell: Record<string, unknown> = {};
    for (const k of ['name', 'unitSystem', 'goal', 'targetRateKgPerWeek', 'heightCm', 'theme', 'startDate', 'targets']) {
      if (p[k] !== undefined) shell[k] = p[k];
    }
    working.profile = shell;
    payloadJson = JSON.stringify(working);
    if (utf8ByteLength(payloadJson) <= byteLimit) {
      return payloadJson;
    }
  }

  return '{}';
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Encodes FitnessState for Firestore using fflate gzip + base64 ("gz:...") when it reduces
 * byte size and keeps full lossless history safely below the 800 KB firestore.rules ceiling.
 * Falls back to prepareFitnessStatePayload pruning only if even compressed payload exceeds maxBytes.
 */
export function encodeFitnessStateForFirestore(
  state: any,
  maxBytes: number = MAX_PAYLOAD_BYTES
): string {
  const safeState: Record<string, unknown> =
    state && typeof state === 'object' && !Array.isArray(state) ? state : {};
  const rawJson = JSON.stringify(safeState) ?? '{}';
  try {
    const compressed = GZIP_PAYLOAD_PREFIX + bytesToBase64(gzipSync(strToU8(rawJson)));
    if (utf8ByteLength(compressed) <= maxBytes && compressed.length < rawJson.length) {
      return compressed;
    }
    if (utf8ByteLength(rawJson) <= maxBytes) {
      return rawJson;
    }
    // Raw exceeds limit and full compressed still exceeds limit: prune first, then compress
    const pruned = prepareFitnessStatePayload(safeState, maxBytes * 4);
    const prunedCompressed = GZIP_PAYLOAD_PREFIX + bytesToBase64(gzipSync(strToU8(pruned)));
    if (utf8ByteLength(prunedCompressed) <= maxBytes) {
      return prunedCompressed;
    }
  } catch {
    // Fall through to plain JSON pruning
  }
  return prepareFitnessStatePayload(safeState, maxBytes);
}

/**
 * Decodes Firestore payloadJson seamlessly supporting both gzip-compressed ("gz:...")
 * and legacy plain JSON payloads.
 */
export function decodeFitnessStateFromFirestore(payloadJson: string): any {
  if (typeof payloadJson !== 'string' || !payloadJson.length) return null;
  if (payloadJson.startsWith(GZIP_PAYLOAD_PREFIX)) {
    const rawBytes = base64ToBytes(payloadJson.slice(GZIP_PAYLOAD_PREFIX.length));
    const jsonStr = strFromU8(gunzipSync(rawBytes));
    return JSON.parse(jsonStr);
  }
  return JSON.parse(payloadJson);
}
