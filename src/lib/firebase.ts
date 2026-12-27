import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

export const INTERNAL_USERNAME_DOMAIN = 'staisiliwangi.internal';

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9_-]/g, '');
}

export function usernameToAuthEmail(identifier: string): string {
  const cleaned = identifier.trim().toLowerCase();
  if (cleaned.includes('@')) return cleaned;
  const userPart = normalizeUsername(cleaned);
  return `${userPart}@${INTERNAL_USERNAME_DOMAIN}`;
}

export function isInternalUsernameEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.toLowerCase().endsWith(`@${INTERNAL_USERNAME_DOMAIN}`);
}

export function formatAccountIdentity(email?: string | null, username?: string | null): string {
  if (username && username.trim()) return `@${username.trim()}`;
  if (!email) return '-';
  if (isInternalUsernameEmail(email)) {
    return `@${email.split('@')[0]}`;
  }
  return email;
}

export async function signInWithUsernamePassword(identifier: string, password: string) {
  const email = usernameToAuthEmail(identifier);
  return signInWithEmailAndPassword(auth, email, password);
}

export async function sendPasswordResetForEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function sendCurrentEmailVerification(): Promise<void> {
  if (auth.currentUser && !auth.currentUser.emailVerified) {
    await sendEmailVerification(auth.currentUser);
  }
}

/**
 * Create a new Firebase Auth account via a secondary app instance so the
 * currently logged-in Super Admin is NOT signed out.
 */
export async function createMemberAuthAccount(
  username: string,
  password: string
): Promise<{ uid: string; authEmail: string; username: string }> {
  const cleanUsername = normalizeUsername(username);
  if (cleanUsername.length < 3) {
    throw new Error('Username minimal 3 karakter (huruf, angka, garis bawah, atau tanda hubung).');
  }
  if (password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }
  const authEmail = `${cleanUsername}@${INTERNAL_USERNAME_DOMAIN}`;
  const creatorAppName = 'stai-member-creator';
  const secondaryApp =
    getApps().find((a) => a.name === creatorAppName) ??
    initializeApp(firebaseConfig, creatorAppName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password);
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return { uid, authEmail, username: cleanUsername };
  } catch (err) {
    await signOut(secondaryAuth).catch(() => {});
    throw err;
  }
}

export const logOut = () => signOut(auth);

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
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase client is offline. Periksa konfigurasi Firebase.');
    }
  }
}
testConnection();
