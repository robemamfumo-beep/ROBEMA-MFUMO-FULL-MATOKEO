import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  setPersistence,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

if (typeof window !== 'undefined') {
  void setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback to Firebase default persistence if storage is restricted
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isTransientFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  if (code === 'unavailable' || code === 'failed-precondition') {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    return (
      code === 'unavailable' ||
      msg.includes('offline') ||
      msg.includes('could not reach cloud firestore')
    );
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes('client is offline') ||
    msg.includes('[code=unavailable]')
  );
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      !isTransientFirestoreOfflineError(error) &&
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  const runProbe = () => {
    void testConnection();
  };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    window.addEventListener('online', runProbe, { once: true });
  } else {
    runProbe();
  }
}

export async function signInWithGoogleForCloudSync(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

let activePhoneRecaptcha: RecaptchaVerifier | null = null;

export function clearPhoneRecaptchaVerifier(): void {
  if (activePhoneRecaptcha) {
    try {
      activePhoneRecaptcha.clear();
    } catch {
      // ignore cleanup error
    }
    activePhoneRecaptcha = null;
  }
}

export async function sendPhoneLoginOtp(
  e164Phone: string,
  containerId: string
): Promise<ConfirmationResult> {
  clearPhoneRecaptchaVerifier();
  const verifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
  activePhoneRecaptcha = verifier;
  try {
    return await signInWithPhoneNumber(auth, e164Phone, verifier);
  } catch (err) {
    clearPhoneRecaptchaVerifier();
    throw err;
  }
}

export async function signOutFirebaseCloud(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged };
export type { ConfirmationResult as FirebaseConfirmationResult, User as FirebaseUser };
