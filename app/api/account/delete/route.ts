import { sendAccountDeletedEmail } from "@/lib/accountDeletedEmail";
import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb, requestUser } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  try {
    const decoded = await requestUser(request);
    if (!decoded?.email || !decoded.auth_time || Date.now()/1000 - decoded.auth_time > 300)
      return NextResponse.json({ error: "Reconnectez-vous avant de supprimer votre compte." }, { status: 401 });
    if (decoded.admin === true) return NextResponse.json({ error: "Compte administrateur protégé." }, { status: 403 });
    const adminAuth = getAdminAuth();
    const body = await request.json().catch(() => null);
    if (!body) return NextResponse.json({ error: "Demande invalide." }, { status: 400 });
    if (typeof body.email !== "string" || body.email.trim().toLowerCase() !== String(decoded.email || "").toLowerCase()) {
      return NextResponse.json({ error: "Le compte connecté ne correspond pas à l’adresse demandée" }, { status: 403 });
    }
    await getAdminDb().collection("users").doc(decoded.uid).delete();
    await adminAuth.deleteUser(decoded.uid);
    await sendAccountDeletedEmail(body.email).catch(() => console.error("Confirmation de suppression non envoyée."));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Suppression impossible" }, { status: 500 });
  }
}
