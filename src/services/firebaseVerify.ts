import { getApp, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

import firebaseConfig from "../../firebase-applet-config.json";

const isPlaceholder =
  !firebaseConfig.projectId || firebaseConfig.projectId === "remixed-project-id";

function getAdminApp() {
  if (isPlaceholder) {
    throw new Error("Firebase is not provisioned yet.");
  }
  return getApps().length ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
}

/**
 * Verifies a Firebase ID token signature & claims without requiring IAM permissions
 * (does not invoke checkRevoked or Firestore Admin APIs).
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!idToken || typeof idToken !== "string" || idToken.length > 4096) {
    throw new Error("Missing or invalid ID token.");
  }
  const app = getAdminApp();
  const decoded = await getAuth(app).verifyIdToken(idToken);
  const email = typeof decoded.email === "string" ? decoded.email.trim().toLowerCase() : "";
  if (!email) {
    throw new Error("Google account did not return an email address.");
  }
  return {
    uid: decoded.uid,
    email,
    emailVerified: Boolean(decoded.email_verified),
    displayName: typeof decoded.name === "string" ? decoded.name.trim().slice(0, 120) : "",
  };
}
