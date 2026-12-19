import { NextResponse } from "next/server";
import { getAdminAuth, isAdminRequest } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  try {
    if (!await isAdminRequest(request)) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    const { uid } = await request.json();
    if (!uid || typeof uid !== "string") return NextResponse.json({ error: "UID invalide" }, { status: 400 });
    const auth = getAdminAuth();
    if ((await auth.getUser(uid)).customClaims?.admin === true)
      return NextResponse.json({ error: "Compte administrateur protégé." }, { status: 403 });
    await auth.deleteUser(uid);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Suppression impossible" }, { status: 500 });
  }
}
