import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let tokenIssuedAt: number | null = null;
let inFlightRefresh: Promise<string> | null = null;

export const TOKEN_WARNING_AGE_MS = 50 * 60 * 1000;
export const TOKEN_EXPECTED_TTL_MS = 58 * 60 * 1000;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        tokenIssuedAt = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      tokenIssuedAt = null;
      onAuthFailure?.();
    }
  });
};

function createCodedError(message: string, code: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function formatFirebaseAuthError(err: unknown): Error & { code?: string } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '(domain tidak diketahui)';
    return createCodedError(
      `Domain "${hostname}" belum didaftarkan di Firebase Authentication (auth/unauthorized-domain).\n` +
        `Solusi: Buka Firebase Console → Project "${firebaseConfig.projectId}" → Authentication → Settings → Authorized domains, lalu klik "Add domain" dan masukkan "${hostname}" (tanpa https:// dan tanpa wildcard *).`,
      code || 'auth/unauthorized-domain'
    );
  }

  if (code === 'auth/popup-blocked') {
    return createCodedError(
      'Popup login diblokir oleh browser. Izinkan popup untuk situs ini lalu coba masuk kembali.',
      code
    );
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return createCodedError(
      'Jendela login Google ditutup sebelum proses selesai. Silakan coba lagi.',
      code
    );
  }

  if (code === 'auth/operation-not-allowed') {
    return createCodedError(
      'Provider Google Sign-In belum diaktifkan di Firebase Console → Authentication → Sign-in method.',
      code
    );
  }

  if (code === 'auth/network-request-failed') {
    return createCodedError(
      'Koneksi ke layanan autentikasi Google gagal. Periksa jaringan internet atau pemblokir iklan/popup.',
      code
    );
  }

  const out = err instanceof Error ? err : new Error(rawMessage || 'Gagal masuk dengan Google.');
  if (code) (out as Error & { code?: string }).code = code;
  return out;
}

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal memperoleh token akses Google Workspace.');
    }
    cachedAccessToken = credential.accessToken;
    tokenIssuedAt = Date.now();
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    throw formatFirebaseAuthError(err);
  } finally {
    isSigningIn = false;
  }
};

export const refreshGoogleToken = async (): Promise<string> => {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    try {
      isSigningIn = true;
      const currentUser = auth.currentUser;
      const refreshProvider = new GoogleAuthProvider();
      WORKSPACE_SCOPES.forEach((scope) => refreshProvider.addScope(scope));
      if (currentUser?.email) {
        refreshProvider.setCustomParameters({ login_hint: currentUser.email });
      } else {
        refreshProvider.setCustomParameters({ prompt: 'select_account' });
      }

      const result = currentUser
        ? await reauthenticateWithPopup(currentUser, refreshProvider).catch(async (err) => {
            const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
            if (code === 'auth/user-mismatch') {
              return signInWithPopup(auth, refreshProvider);
            }
            throw err;
          })
        : await signInWithPopup(auth, refreshProvider);

      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Gagal memperbarui token akses Google Workspace.');
      }
      cachedAccessToken = credential.accessToken;
      tokenIssuedAt = Date.now();
      return cachedAccessToken;
    } catch (err) {
      throw formatFirebaseAuthError(err);
    } finally {
      isSigningIn = false;
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
  tokenIssuedAt = null;
};

export const getTokenAgeMs = (): number => {
  if (!tokenIssuedAt || !cachedAccessToken) return 0;
  return Math.max(0, Date.now() - tokenIssuedAt);
};

export const isTokenNearExpiry = (): boolean => {
  return Boolean(cachedAccessToken && tokenIssuedAt && getTokenAgeMs() >= TOKEN_WARNING_AGE_MS);
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  tokenIssuedAt = null;
  await auth.signOut();
};
