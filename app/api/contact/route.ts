import { NextResponse } from "next/server";
import { Resend } from "resend";
import { getAdminDb } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const validField = (value: unknown, length: number) =>
    typeof value === "string" && value.trim().length > 0 && value.length <= length && !/[\r\n]/.test(value);
  if (!validField(body?.firstName, 100) || !validField(body?.lastName, 100) ||
      !validField(body?.email, 254) || (body.orderNumber !== undefined && body.orderNumber !== "" && !validField(body.orderNumber, 100)) ||
      typeof body.message !== "string" || !body.message.trim() || body.message.length > 5000)
    return NextResponse.json({error: "Vérifiez les champs du formulaire (5 000 caractères maximum pour le message)."}, {status: 400});
  if (!body || !["claim", "contact"].includes(body.type) || !body.firstName || !body.lastName || !body.email || !body.message || (body.type === "claim" && !body.orderNumber)) return NextResponse.json({ error: "Champs obligatoires manquants" }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return NextResponse.json({ error: "E-mail invalide" }, { status: 400 });
  const key = process.env.RESEND_API_KEY;
  if (!key) return NextResponse.json({ error: "Service e-mail non configuré" }, { status: 503 });
  const to = body.type === "claim" ? "reclamation@lyjy.fr" : "contact-lyjy@lyjy.fr";
  const subject = body.type === "claim" ? `Réclamation commande ${body.orderNumber}` : `Contact de ${body.firstName} ${body.lastName}`;
  try {
    try { await getAdminDb().collection("contactMessages").add({ type: body.type, firstName: body.firstName, lastName: body.lastName, email: body.email, orderNumber: body.orderNumber || "", message: body.message, status: "unread", createdAt: new Date().toISOString() }); } catch (storageError) { console.error("Impossible d'enregistrer le message de contact", storageError); }
    const { error } = await new Resend(key).emails.send({ from: process.env.RESEND_FROM_EMAIL || "LYJY <onboarding@resend.dev>", to, replyTo: body.email, subject, text: `Nom : ${body.firstName} ${body.lastName}\nE-mail : ${body.email}\n${body.orderNumber ? `Commande : ${body.orderNumber}\n` : ""}\n${body.message}\n\nCordialement,\nVotre conseillère LYJY\nLYJY Atelier Bijoux · 85130 Tiffauges\ncontact-lyjy@lyjy.fr` });
    if (error) return NextResponse.json({ error: "Envoi impossible" }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: "Envoi impossible" }, { status: 502 }); }
}
