import { initializeApp, getApps, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() ?? '',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() ?? '',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() ?? '',
  storageBucket:
    (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() ?? '',
  messagingSenderId:
    (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() ?? '',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() ?? '',
  measurementId:
    (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined)?.trim() || undefined,
};

export const isFirebaseConfigured =
  Boolean(firebaseConfig.apiKey) &&
  Boolean(firebaseConfig.authDomain) &&
  Boolean(firebaseConfig.projectId) &&
  Boolean(firebaseConfig.appId) &&
  !firebaseConfig.apiKey.includes('your-') &&
  !firebaseConfig.projectId.includes('your-');

export const firebaseApp: FirebaseApp | null = isFirebaseConfigured
  ? getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig)
  : null;

export const auth: Auth | null = firebaseApp ? getAuth(firebaseApp) : null;
export const db: Firestore | null = firebaseApp ? getFirestore(firebaseApp) : null;

export let analytics: Analytics | null = null;
if (firebaseApp && firebaseConfig.measurementId && typeof window !== 'undefined') {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported && firebaseApp) {
        analytics = getAnalytics(firebaseApp);
      }
    })
    .catch(() => {
      // Ignore analytics failures in restricted/test environments
    });
}

export function requireAuth(): Auth {
  if (!auth) {
    throw new Error(
      'Firebase is not configured. Add your VITE_FIREBASE_* keys to .env (see README.md).'
    );
  }
  return auth;
}

export function requireDb(): Firestore {
  if (!db) {
    throw new Error(
      'Firebase Firestore is not configured. Add your VITE_FIREBASE_* keys to .env (see README.md).'
    );
  }
  return db;
}

/**
 * Creates a temporary secondary Firebase app instance so the Store Owner
 * can create new staff accounts without signing out of their own Owner session.
 */
export async function withSecondaryAuth<T>(fn: (secondaryAuth: Auth) => Promise<T>): Promise<T> {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured');
  }
  const appName = `staff-admin-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, appName);
  try {
    const secondaryAuth = getAuth(secondaryApp);
    return await fn(secondaryAuth);
  } finally {
    await deleteApp(secondaryApp);
  }
}
