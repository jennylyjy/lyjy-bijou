import { hasAdminAccess } from "./adminAuthorization";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

export function getAdminAuth() {
  if (!getApps().length) {
    initializeApp({ ...(privateKey ? { credential: cert({ projectId: process.env.FIREBASE_ADMIN_PROJECT_ID, clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL, privateKey }) } : { projectId: process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID }) });
  }
  return getAuth();
}

export function getAdminDb() {
  getAdminAuth();
  return getFirestore();
}

export async function requestUser(request: Request) {
  const match = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i);
  if (!match) return null;
  try {
    return await getAdminAuth().verifyIdToken(match[1], true);
  } catch {
    return null;
  }
}

export async function isAdminRequest(request: Request) {
  const user = await requestUser(request);
  return Boolean(user && hasAdminAccess(user));
}
