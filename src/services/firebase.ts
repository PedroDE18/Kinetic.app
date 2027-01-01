import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  onSnapshot,
} from 'firebase/firestore';
import { firebaseConfig } from './config';
import {
  decodeFitnessStateFromFirestore,
  encodeFitnessStateForFirestore,
  prepareFitnessStatePayload,
} from './firebasePayload';
import type { GarminNormalizedSyncPayload } from './garminSync';

export const FIRESTORE_PAYLOAD_MAX_BYTES = 750_000;
export { prepareFitnessStatePayload };

const hasValidFirebaseConfig = Boolean(
  firebaseConfig.apiKey && firebaseConfig.apiKey.trim() && firebaseConfig.projectId && firebaseConfig.projectId.trim()
);

let app: FirebaseApp | null = null;
let initializedAuth: Auth | null = null;
let initializedDb: Firestore | null = null;

if (hasValidFirebaseConfig) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    initializedAuth = getAuth(app);
    initializedDb = firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app);
  } catch (err) {
    console.warn('Firebase initialization skipped (running in local-first offline mode):', err);
    app = null;
    initializedAuth = null;
    initializedDb = null;
  }
} else {
  console.warn('Firebase config not provided; running Eunoia in local-first offline mode.');
}

export const isFirebaseConfigured = Boolean(app && initializedAuth && initializedDb);

// Target provisioned Firebase Authentication (null when running local-only without Firebase config)
export const auth: Auth | null = initializedAuth;

// Target provisioned Firestore Database (null when running local-only without Firebase config)
export const db: Firestore | null = initializedDb;

export interface UserDocument {
  uid: string;
  email: string;
  displayName?: string;
  createdAt: string;
  lastLoginAt: string;
}

/**
 * Ensure user document exists and records the latest login timestamp
 */
export async function syncUserProfile(user: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}): Promise<void> {
  if (!user.uid || !db) return;
  const userRef = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(userRef);
    const now = new Date().toISOString();
    if (!snap.exists()) {
      const newDoc: UserDocument = {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || '',
        createdAt: now,
        lastLoginAt: now,
      };
      await setDoc(userRef, newDoc);
    } else {
      const existing = snap.data() as UserDocument;
      await setDoc(userRef, {
        ...existing,
        lastLoginAt: now,
        displayName: user.displayName || existing.displayName || '',
      });
    }
  } catch (err) {
    console.error('Failed to sync user profile:', err);
  }
}

/**
 * Save user's complete fitness data state to Firestore under their user ID
 */
export async function saveUserFitnessState(userId: string, state: any): Promise<boolean> {
  if (!userId || !db) return false;
  try {
    const payloadJson = encodeFitnessStateForFirestore(state, FIRESTORE_PAYLOAD_MAX_BYTES);

    const stateRef = doc(db, 'users', userId, 'fitnessData', 'state');
    await setDoc(stateRef, {
      userId,
      updatedAt: new Date().toISOString(),
      payloadJson,
      version: 1,
    });
    return true;
  } catch (err) {
    console.error('Failed to save user fitness state to Firestore:', err);
    throw err;
  }
}

/**
 * Load user's saved fitness data state from Firestore
 */
export async function loadUserFitnessState(userId: string): Promise<any | null> {
  if (!userId || !db) return null;
  try {
    const stateRef = doc(db, 'users', userId, 'fitnessData', 'state');
    const snap = await getDoc(stateRef);
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    if (data && data.payloadJson) {
      return decodeFitnessStateFromFirestore(data.payloadJson);
    }
    return null;
  } catch (err) {
    console.error('Failed to load user fitness state from Firestore:', err);
    return null;
  }
}

/**
 * Subscribe to real-time updates of `users/{userId}/fitnessData/state` so changes
 * (ending a fast, finishing a workout, deleting a routine) propagate across phone and laptop.
 */
export function subscribeToUserFitnessState(
  userId: string,
  onRemoteState: (state: any, meta: { updatedAt: string; payloadLength: number }) => void
): () => void {
  if (!userId || !db) return () => {};
  const stateRef = doc(db, 'users', userId, 'fitnessData', 'state');
  return onSnapshot(
    stateRef,
    (snap) => {
      if (!snap.exists()) return;
      // Skip local pending writes to avoid echoing our own mutations back as remote updates
      if (snap.metadata?.hasPendingWrites) return;
      const data = snap.data();
      if (!data || typeof data.payloadJson !== 'string') return;
      const decoded = decodeFitnessStateFromFirestore(data.payloadJson);
      if (decoded) {
        onRemoteState(decoded, {
          updatedAt: String(data.updatedAt || ''),
          payloadLength: data.payloadJson.length,
        });
      }
    },
    (err) => {
      console.warn('Firestore fitness state subscription error:', err);
    }
  );
}

export interface GarminCloudSyncDoc {
  updatedAt: string;
  payload: GarminNormalizedSyncPayload;
}

/**
 * Subscribe to the user's dedicated Garmin sync document (`users/{userId}/fitnessData/garmin`)
 * so automated background updates merge into Eunoia in real time without clobbering `state`.
 */
export function subscribeToGarminSync(
  userId: string,
  onSync: (docData: GarminCloudSyncDoc) => void
): () => void {
  if (!userId || !db) return () => {};
  const garminRef = doc(db, 'users', userId, 'fitnessData', 'garmin');
  return onSnapshot(
    garminRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (!data || typeof data.payloadJson !== 'string') return;
      try {
        const payload = JSON.parse(data.payloadJson) as GarminNormalizedSyncPayload;
        onSync({
          updatedAt: String(data.updatedAt || payload.syncedAt || ''),
          payload,
        });
      } catch (err) {
        console.warn('Failed parsing Garmin sync payload from Firestore:', err);
      }
    },
    (err) => {
      console.warn('Garmin Firestore subscription error:', err);
    }
  );
}

export interface FeedbackIssue {
  id: string;
  type: 'bug' | 'fix' | 'suggestion' | 'feature';
  title?: string;
  description: string;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
  deviceInfo?: string;
  appVersion: string;
}

/**
 * Submit a bug, fix, or improvement note to the developer database in Firestore
 */
export async function submitFeedbackIssue(
  data: {
    type: 'bug' | 'fix' | 'suggestion' | 'feature';
    title?: string;
    description: string;
    severity?: 'low' | 'medium' | 'high';
  }
): Promise<FeedbackIssue> {
  const issueId = `issue-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'Unknown';

  const cleanIssue: Record<string, any> = {
    id: issueId,
    type: data.type,
    description: data.description.trim(),
    severity: data.severity || 'medium',
    status: 'open',
    createdAt: new Date().toISOString(),
    deviceInfo: userAgent.slice(0, 200),
    appVersion: '3.1.0',
  };
  if (data.title?.trim()) {
    cleanIssue.title = data.title.trim();
  }

  if (!db) {
    throw new Error('Cloud feedback service is unavailable in offline/unconfigured mode.');
  }

  try {
    const issueRef = doc(db, 'feedback_issues', issueId);
    await setDoc(issueRef, cleanIssue);
    return cleanIssue as FeedbackIssue;
  } catch (err) {
    console.error('Failed to write issue to Firestore:', err);
    throw err;
  }
}

/**
 * Fetch recorded bugs and suggestions from Firestore
 */
export async function fetchFeedbackIssues(): Promise<FeedbackIssue[]> {
  if (!db) return [];
  try {
    const colRef = collection(db, 'feedback_issues');
    const q = query(colRef, orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);

    const issues: FeedbackIssue[] = [];
    snap.forEach((d) => {
      issues.push(d.data() as FeedbackIssue);
    });
    return issues;
  } catch (err) {
    console.error('Failed to fetch issues from Firestore:', err);
    return [];
  }
}
