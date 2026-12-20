import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { FinanceState } from '../types/finance';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
if (typeof window !== 'undefined') {
  void testConnection();
}

function sanitizeForFirestore<T>(value: T): T {
  if (value === undefined) {
    return null as unknown as T;
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val !== undefined) {
      result[key] = sanitizeForFirestore(val);
    }
  }
  return result as T;
}

const knownExistingFinanceDocs = new Set<string>();

function getFinanceDocPath(uid: string): string {
  return `users/${uid}/financeState/current`;
}

export async function loadFinanceStateFromFirestore(
  uid: string
): Promise<{ exists: boolean; state: Partial<FinanceState> | null }> {
  const path = getFinanceDocPath(uid);
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'financeState', 'current'));
    if (!snap.exists()) {
      knownExistingFinanceDocs.delete(uid);
      return { exists: false, state: null };
    }
    knownExistingFinanceDocs.add(uid);
    const data = snap.data() as { state?: Partial<FinanceState> };
    return { exists: true, state: data?.state ?? null };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFinanceStateToFirestore(
  uid: string,
  state: FinanceState,
  recordCount: number
): Promise<string> {
  const path = getFinanceDocPath(uid);
  const ref = doc(db, 'users', uid, 'financeState', 'current');
  const cleanState = sanitizeForFirestore(state);
  const safeVersion = Math.min(100, Math.max(1, Number(state.version) || 3));
  const safeCount = Math.min(50000, Math.max(0, Math.round(recordCount)));

  try {
    if (knownExistingFinanceDocs.has(uid)) {
      try {
        await updateDoc(ref, {
          version: safeVersion,
          recordCount: safeCount,
          state: cleanState,
          updatedAt: serverTimestamp(),
        });
        return new Date().toISOString();
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code !== 'not-found') {
          throw err;
        }
        knownExistingFinanceDocs.delete(uid);
      }
    }

    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      knownExistingFinanceDocs.add(uid);
      await updateDoc(ref, {
        version: safeVersion,
        recordCount: safeCount,
        state: cleanState,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        version: safeVersion,
        recordCount: safeCount,
        state: cleanState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownExistingFinanceDocs.add(uid);
    }
    return new Date().toISOString();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFinanceStateFromFirestore(uid: string): Promise<void> {
  const path = getFinanceDocPath(uid);
  try {
    await deleteDoc(doc(db, 'users', uid, 'financeState', 'current'));
    knownExistingFinanceDocs.delete(uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function getAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Add "${host}" to Firebase Console (${firebaseConfig.projectId}) → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in was cancelled before finishing.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in window is already open.';
    case 'auth/network-request-failed':
      return 'Network error during Google sign-in. Check your connection.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is disabled in Firebase Authentication settings.';
    case 'auth/internal-error':
      return 'Google Sign-In hit a temporary error. Please try again.';
    default:
      return code
        ? `Google Sign-In failed (${code.replace('auth/', '')}).`
        : 'Unable to sign in with Google right now.';
  }
}

export async function signInWithGoogle() {
  try {
    return await signInWithPopup(auth, googleAuthProvider);
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleAuthProvider);
      return null;
    }
    throw err;
  }
}

export async function reauthenticateWithGoogle() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No signed-in Google account found on this device.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await reauthenticateWithPopup(user, provider);
  if (cred.user.uid !== user.uid) {
    throw new Error('Please verify with the same Google account that is signed in.');
  }
  return cred;
}

export const completeGoogleRedirectSignIn = () => getRedirectResult(auth);
export const logOut = () => signOut(auth);

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
