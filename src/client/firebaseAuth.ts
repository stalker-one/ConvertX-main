import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

import firebaseConfig from "../../firebase-applet-config.json";

enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

interface FirestoreErrorInfo {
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

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

if (typeof window !== "undefined") {
  void testConnection();
}

function getWebroot(): string {
  return document.querySelector<HTMLMetaElement>("meta[name='webroot']")?.content ?? "";
}

function showGoogleError(message: string): void {
  const box = document.getElementById("firebase-auth-error");
  if (!box) return;
  box.textContent = message;
  box.classList.remove("hidden");
}

function hideGoogleError(): void {
  const box = document.getElementById("firebase-auth-error");
  if (!box) return;
  box.textContent = "";
  box.classList.add("hidden");
}

async function syncUserProfileToFirestore(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const profilePath = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const safeName = (user.displayName || "").trim().slice(0, 120);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.trim().slice(0, 254),
        displayName: safeName,
        emailVerified: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          email: user.email.trim().slice(0, 254),
          displayName: safeName,
          emailVerified: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, profilePath);
    } catch {
      // Non-fatal: still let server session sign-in complete.
    }
  }
}

async function handleGoogleSignIn(btn: HTMLButtonElement): Promise<void> {
  hideGoogleError();
  const originalText = btn.dataset.defaultLabel || btn.textContent || "Continue with Google";
  btn.dataset.defaultLabel = originalText;
  btn.disabled = true;
  btn.textContent = "Connecting to Google…";

  try {
    const credential = await signInWithPopup(auth, googleProvider);
    const idToken = await credential.user.getIdToken();

    await syncUserProfileToFirestore(credential.user);

    const webroot = getWebroot();
    const res = await fetch(`${webroot}/api/auth/firebase`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "ConvertX",
      },
      body: JSON.stringify({ idToken }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      redirect?: string;
    };

    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Could not complete Google Sign-In.");
    }

    window.location.assign(data.redirect || `${webroot}/`);
  } catch (err) {
    const code = (err as { code?: string })?.code || "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      // User closed popup — keep quiet.
    } else if (code === "auth/popup-blocked") {
      showGoogleError("Pop-up was blocked by your browser. Allow pop-ups for this site and try again.");
    } else {
      showGoogleError(err instanceof Error ? err.message : "Google Sign-In failed. Try again.");
    }
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

document.querySelectorAll<HTMLButtonElement>("[data-firebase-google-login]").forEach((btn) => {
  btn.addEventListener("click", () => {
    void handleGoogleSignIn(btn);
  });
});

document.querySelectorAll<HTMLAnchorElement>("[data-firebase-signout]").forEach((link) => {
  link.addEventListener("click", (e) => {
    e.preventDefault();
    const href = link.getAttribute("href") || `${getWebroot()}/logoff`;
    void signOut(auth).finally(() => {
      window.location.assign(href);
    });
  });
});
