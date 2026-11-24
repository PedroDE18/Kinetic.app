// Firebase Configuration loader
// Prioritizes environment variables (VITE_FIREBASE_*).
// No secrets are hardcoded in source; provide values via .env.local or build env.

let matchedConfig: { default?: Record<string, string> } | Record<string, string> | undefined;
try {
  const globConfigs = import.meta.glob<{ default?: Record<string, string> }>(
    '../../firebase-applet-config.json',
    { eager: true }
  );
  matchedConfig = globConfigs['../../firebase-applet-config.json'];
} catch {
  matchedConfig = undefined;
}

let nodeConfig: Record<string, string> = {};
if (!matchedConfig && typeof window === 'undefined') {
  try {
    const fsMod = 'node:fs';
    const pathMod = 'node:path';
    const { existsSync, readFileSync } = await import(/* @vite-ignore */ fsMod);
    const { resolve } = await import(/* @vite-ignore */ pathMod);
    const proc = (globalThis as { process?: { cwd?: () => string } }).process;
    const cwd = proc?.cwd?.();
    if (cwd) {
      const configPath = resolve(cwd, 'firebase-applet-config.json');
      if (existsSync(configPath)) {
        nodeConfig = JSON.parse(readFileSync(configPath, 'utf-8')) as Record<string, string>;
      }
    }
  } catch {
    nodeConfig = {};
  }
}

const fallbackConfig: Record<string, string> =
  (matchedConfig && (matchedConfig.default || (matchedConfig as Record<string, string>))) ||
  nodeConfig;
const env = (import.meta.env || {}) as Record<string, string | undefined>;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || fallbackConfig.apiKey || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || fallbackConfig.projectId || '',
  appId: env.VITE_FIREBASE_APP_ID || fallbackConfig.appId || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || fallbackConfig.authDomain || '',
  firestoreDatabaseId: env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || fallbackConfig.firestoreDatabaseId || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || fallbackConfig.storageBucket || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || fallbackConfig.messagingSenderId || '',
};
