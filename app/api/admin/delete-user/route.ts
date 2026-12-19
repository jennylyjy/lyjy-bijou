import { NextResponse } from "next/server";
import { getAdminAuth, isAdminRequest } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  try {
    if (!await isAdminRequest(request)) return NextResponse.json({ error: "Accès refusé" }, { status: 403 });
    const { uid } = await request.json();
    if (!uid || typeof uid !== "string") return NextResponse.json({ error: "UID invalide" }, { status: 400 });
    await getAdminAuth().deleteUser(uid);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Suppression impossible" }, { status: 500 });
  }
}
