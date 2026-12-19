import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

export interface CustomerProfile {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  addressDetails?: {
    street?: string;
    complement?: string;
    postalCode?: string;
    city?: string;
  };
  welcomeEmailSent?: boolean;
  referralCode?: string;
  referralUses?: number;
}

interface LegacyUser extends Omit<CustomerProfile, "uid"> {
  password?: string;
  confirmPassword?: string;
}

const normalizeProfile = (uid: string, data: Partial<LegacyUser>, email: string): CustomerProfile => ({
  uid,
  email: email.trim().toLowerCase(),
  firstName: String(data.firstName || ""),
  lastName: String(data.lastName || ""),
  ...(data.phone ? { phone: String(data.phone) } : {}),
  ...(data.welcomeEmailSent ? { welcomeEmailSent: true } : {}),
  referralCode: String(data.referralCode || `LYJY-${uid.slice(0, 6).toUpperCase()}`),
  referralUses: Number(data.referralUses) || 0,
  ...(data.addressDetails ? { addressDetails: data.addressDetails } : {}),
});

const storeSafeProfile = (profile: CustomerProfile) => {
  localStorage.setItem("lyjy_current_user", JSON.stringify(profile));
};

const readLegacyUsers = (): LegacyUser[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem("lyjy_users") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const removeMigratedLegacyUser = (email: string) => {
  const remainingUsers = readLegacyUsers().filter(user => user.email?.toLowerCase() !== email.toLowerCase());
  if (remainingUsers.length === 0) localStorage.removeItem("lyjy_users");
  else localStorage.setItem("lyjy_users", JSON.stringify(remainingUsers));
};

export async function registerCustomer(data: Omit<CustomerProfile, "uid">, password: string) {
  const credential = await createUserWithEmailAndPassword(auth, data.email.trim().toLowerCase(), password);
  const profile = normalizeProfile(credential.user.uid, { ...data, referralCode: `LYJY-${credential.user.uid.slice(0, 6).toUpperCase()}` }, credential.user.email || data.email);
  await setDoc(doc(db, "users", credential.user.uid), { ...profile, createdAt: new Date().toISOString() });
  const inviteToken = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("invite") : null;
  if (inviteToken) {
    const token = await credential.user.getIdToken();
    const response = await fetch("/api/account/activate", {method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({invite:inviteToken})});
    if (!response.ok) throw new Error("Impossible de rattacher l’invitation.");
  }
  await sendEmailVerification(credential.user).catch(() => undefined);
  localStorage.removeItem("lyjy_current_user");
  await signOut(auth);
  return profile;
}

export async function loginCustomer(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
    await credential.user.reload();
    const snapshot = await getDoc(doc(db, "users", credential.user.uid));
    const profile = normalizeProfile(credential.user.uid, snapshot.exists() ? snapshot.data() : {}, credential.user.email || normalizedEmail);
    if (!snapshot.exists()) await setDoc(doc(db, "users", credential.user.uid), profile);
    else if (!snapshot.data()?.referralCode) await setDoc(doc(db, "users", credential.user.uid), { referralCode: profile.referralCode }, { merge: true });
    if (!profile.welcomeEmailSent) {
      const delivery = await fetch("/api/welcome-email", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + await credential.user.getIdToken() }, body: JSON.stringify({ email: profile.email, firstName: profile.firstName }) }).catch(() => undefined);
      if (delivery?.ok) {
        profile.welcomeEmailSent = true;
        await setDoc(doc(db, "users", credential.user.uid), { welcomeEmailSent: true }, { merge: true });
      }
    }
    storeSafeProfile(profile);
    removeMigratedLegacyUser(normalizedEmail);
    return profile;
  } catch (firebaseError) {
    const legacyUser = readLegacyUsers().find(user => user.email?.toLowerCase() === normalizedEmail && user.password === password);
    if (!legacyUser) throw firebaseError;

    const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
    const profile = normalizeProfile(credential.user.uid, legacyUser, normalizedEmail);
    await setDoc(doc(db, "users", credential.user.uid), { ...profile, migratedAt: new Date().toISOString() });
    storeSafeProfile(profile);
    removeMigratedLegacyUser(normalizedEmail);
    return profile;
  }
}

export async function logoutCustomer() {
  await signOut(auth).catch(() => undefined);
  localStorage.removeItem("lyjy_current_user");
}
