import {
  BodyMeasurementRecord,
  CardioSession,
  CompletedWorkout,
  LabPanel,
  SleepRecord,
  WeightRecord,
} from '../../types';
import { DailyAggregatedMetrics } from './types';

const DB_NAME = 'eunoia_health_db';
const DB_VERSION = 2;

let dbInstance: IDBDatabase | null = null;

/**
 * Initializes and returns the IndexedDB instance for high-volume historical health metrics.
 */
export async function getHealthDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return null; // Fallback in Node or restricted environments
  }
  if (dbInstance) return dbInstance;

  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains('dailyMetrics')) {
        db.createObjectStore('dailyMetrics', { keyPath: 'date' });
      }
      if (!db.objectStoreNames.contains('cardio')) {
        const store = db.createObjectStore('cardio', { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('workouts')) {
        const store = db.createObjectStore('workouts', { keyPath: 'id' });
        store.createIndex('startTime', 'startTime', { unique: false });
      }
      if (!db.objectStoreNames.contains('weights')) {
        db.createObjectStore('weights', { keyPath: 'date' });
      }
      if (!db.objectStoreNames.contains('sleep')) {
        const store = db.createObjectStore('sleep', { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('metadata')) {
        db.createObjectStore('metadata', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('labPanels')) {
        const store = db.createObjectStore('labPanels', { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('bodyMeasurements')) {
        const store = db.createObjectStore('bodyMeasurements', { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
      }
    };

    request.onsuccess = (e) => {
      dbInstance = (e.target as IDBOpenDBRequest).result;
      resolve(dbInstance);
    };

    request.onerror = (e) => {
      console.warn('Could not open IndexedDB for health data:', e);
      resolve(null);
    };
  });
}

/**
 * Persists an array of daily aggregated health metrics (Steps, Energy, HR, HRV) into IndexedDB.
 */
export async function saveDailyMetricsBatch(metrics: DailyAggregatedMetrics[]): Promise<void> {
  const db = await getHealthDb();
  if (!db || metrics.length === 0) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('dailyMetrics', 'readwrite');
    const store = tx.objectStore('dailyMetrics');

    for (const m of metrics) {
      const req = store.get(m.date);
      req.onsuccess = () => {
        const existing = (req.result as DailyAggregatedMetrics | undefined) || {};
        const merged: DailyAggregatedMetrics = { ...existing, date: m.date };
        for (const [k, v] of Object.entries(m)) {
          if (v !== undefined && v !== null) {
            (merged as any)[k] = v;
          }
        }
        store.put(merged);
      };
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('eunoia:health-metrics-updated'));
  }
}

/**
 * Retrieves daily metrics sorted chronologically for trend and progress rendering.
 */
export async function getDailyMetricsHistory(daysLimit: number = 365): Promise<DailyAggregatedMetrics[]> {
  const db = await getHealthDb();
  if (!db) return [];

  return new Promise((resolve) => {
    const tx = db.transaction('dailyMetrics', 'readonly');
    const store = tx.objectStore('dailyMetrics');
    const request = store.getAll();

    request.onsuccess = () => {
      const all: DailyAggregatedMetrics[] = request.result || [];
      all.sort((a, b) => a.date.localeCompare(b.date));
      resolve(daysLimit > 0 ? all.slice(-daysLimit) : all);
    };

    request.onerror = () => {
      resolve([]);
    };
  });
}

/**
 * Persists workouts batch into IndexedDB.
 */
export async function saveWorkoutsBatch(workouts: CompletedWorkout[]): Promise<void> {
  const db = await getHealthDb();
  if (!db || workouts.length === 0) return;

  return new Promise((resolve, reject) => {
    const tx = db.transaction('workouts', 'readwrite');
    const store = tx.objectStore('workouts');
    for (const w of workouts) {
      store.put(w);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Persists cardio sessions batch into IndexedDB.
 */
export async function saveCardioBatch(cardio: CardioSession[]): Promise<void> {
  const db = await getHealthDb();
  if (!db || cardio.length === 0) return;

  return new Promise((resolve, reject) => {
    const tx = db.transaction('cardio', 'readwrite');
    const store = tx.objectStore('cardio');
    for (const c of cardio) {
      store.put(c);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Persists weights batch into IndexedDB.
 */
export async function saveWeightsBatch(weights: WeightRecord[]): Promise<void> {
  const db = await getHealthDb();
  if (!db || weights.length === 0) return;

  return new Promise((resolve, reject) => {
    const tx = db.transaction('weights', 'readwrite');
    const store = tx.objectStore('weights');
    for (const w of weights) {
      store.put(w);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Persists sleep records batch into IndexedDB.
 */
export async function saveSleepBatch(sleep: SleepRecord[]): Promise<void> {
  const db = await getHealthDb();
  if (!db || sleep.length === 0) return;

  return new Promise((resolve, reject) => {
    const tx = db.transaction('sleep', 'readwrite');
    const store = tx.objectStore('sleep');
    for (const s of sleep) {
      store.put(s);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Persists clinical lab panels into IndexedDB (kept outside Firestore's 800 KB state document).
 */
export async function saveLabPanelsBatch(panels: LabPanel[]): Promise<void> {
  const db = await getHealthDb();
  if (!db || panels.length === 0) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('labPanels', 'readwrite');
    const store = tx.objectStore('labPanels');
    for (const panel of panels) {
      store.put(panel);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('eunoia:lab-panels-updated'));
  }
}

export async function getLabPanels(): Promise<LabPanel[]> {
  const db = await getHealthDb();
  if (!db || !db.objectStoreNames.contains('labPanels')) return [];

  return new Promise((resolve) => {
    const tx = db.transaction('labPanels', 'readonly');
    const store = tx.objectStore('labPanels');
    const req = store.getAll();
    req.onsuccess = () => {
      const all: LabPanel[] = req.result || [];
      all.sort((a, b) => a.date.localeCompare(b.date));
      resolve(all);
    };
    req.onerror = () => resolve([]);
  });
}

export async function deleteLabPanel(id: string): Promise<void> {
  const db = await getHealthDb();
  if (!db || !db.objectStoreNames.contains('labPanels')) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('labPanels', 'readwrite');
    tx.objectStore('labPanels').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('eunoia:lab-panels-updated'));
  }
}

export async function saveBodyMeasurementsBatch(records: BodyMeasurementRecord[]): Promise<void> {
  const db = await getHealthDb();
  if (!db || records.length === 0) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('bodyMeasurements', 'readwrite');
    const store = tx.objectStore('bodyMeasurements');
    for (const r of records) {
      store.put(r);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('eunoia:lab-panels-updated'));
  }
}

export async function getBodyMeasurements(): Promise<BodyMeasurementRecord[]> {
  const db = await getHealthDb();
  if (!db || !db.objectStoreNames.contains('bodyMeasurements')) return [];

  return new Promise((resolve) => {
    const tx = db.transaction('bodyMeasurements', 'readonly');
    const store = tx.objectStore('bodyMeasurements');
    const req = store.getAll();
    req.onsuccess = () => {
      const all: BodyMeasurementRecord[] = req.result || [];
      all.sort((a, b) => a.date.localeCompare(b.date));
      resolve(all);
    };
    req.onerror = () => resolve([]);
  });
}
