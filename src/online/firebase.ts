import type { FirebaseApp } from "firebase/app";
import type { Firestore } from "firebase/firestore";
import type { Firestore as LiteFirestore } from "firebase/firestore/lite";

/**
 * Firebase bootstrap. Config comes from Vite env vars so keys stay out of
 * git; when they're absent the whole online feature degrades gracefully and
 * the site runs fully offline (CPU + hotseat).
 *
 * The SDK is imported dynamically so offline visitors never download it —
 * it only loads the first time someone actually uses online play.
 */

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const onlineConfigured = Boolean(config.apiKey && config.projectId);

let appPromise: Promise<FirebaseApp> | null = null;
let dbPromise: Promise<Firestore> | null = null;
let restPromise: Promise<Rest> | null = null;

async function ensureApp(): Promise<FirebaseApp> {
  if (!onlineConfigured) {
    throw new Error("Online play is not configured (missing Firebase env vars)");
  }
  if (!appPromise) {
    appPromise = import("firebase/app").then(({ initializeApp }) =>
      initializeApp({
        apiKey: config.apiKey!,
        authDomain: config.authDomain,
        projectId: config.projectId!,
        appId: config.appId,
      }),
    );
    appPromise.catch(() => (appPromise = null));
  }
  return appPromise;
}

/** Forget a failed load (e.g. a dropped connection) so the next call retries. */
function retryable<T>(promise: Promise<T>, clear: () => void): Promise<T> {
  return promise.catch((e) => {
    clear();
    throw e;
  });
}

/**
 * The realtime client, used only to listen. Long polling is forced because
 * the default streaming transport can connect and then silently deliver
 * nothing (Safari, and any browser behind a buffering proxy).
 */
export function getRealtime() {
  dbPromise ??= retryable(
    Promise.all([ensureApp(), import("firebase/firestore")]).then(
      ([app, { initializeFirestore }]) =>
        initializeFirestore(app, { experimentalForceLongPolling: true }),
    ),
    () => (dbPromise = null),
  );
  return Promise.all([dbPromise, import("firebase/firestore")]);
}

type Rest = { db: LiteFirestore; fs: typeof import("firebase/firestore/lite") };

/**
 * The REST client, used for every write and for polling. Each call is one
 * ordinary request that either lands or fails, so it keeps working when the
 * realtime channel doesn't.
 */
export function getRest(): Promise<Rest> {
  restPromise ??= retryable(
    Promise.all([ensureApp(), import("firebase/firestore/lite")]).then(([app, fs]) => ({
      db: fs.getFirestore(app),
      fs,
    })),
    () => (restPromise = null),
  );
  return restPromise;
}

let uidPromise: Promise<string> | null = null;

/**
 * Anonymous sign-in on demand; resolves to a uid that is stable per browser
 * tab. Session persistence means a reload keeps your seat in a room, while a
 * second tab is a separate player (handy for testing against yourself).
 *
 * Memoized: concurrent callers must share one sign-in, or two racing
 * signInAnonymously calls mint two users and the seat ends up owned by a uid
 * that is no longer the signed-in one.
 */
export function ensureAuth(): Promise<string> {
  if (!uidPromise) {
    uidPromise = (async () => {
      const [app, authModule] = await Promise.all([ensureApp(), import("firebase/auth")]);
      const { initializeAuth, browserSessionPersistence, signInAnonymously } = authModule;
      const auth = initializeAuth(app, { persistence: browserSessionPersistence });
      // Wait for a persisted session to be restored before deciding to sign
      // in, otherwise a reload would mint a fresh uid and lose its seat.
      await auth.authStateReady();
      if (auth.currentUser) return auth.currentUser.uid;
      const cred = await signInAnonymously(auth);
      return cred.user.uid;
    })().catch((e) => {
      uidPromise = null; // allow a retry after e.g. a network failure
      throw e;
    });
  }
  return uidPromise;
}

const NAME_KEY = "versus-display-name";

export function getDisplayName(): string {
  return localStorage.getItem(NAME_KEY) ?? "";
}

export function setDisplayName(name: string): void {
  localStorage.setItem(NAME_KEY, name.slice(0, 20));
}
