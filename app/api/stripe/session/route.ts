import Stripe from "stripe";
import { NextResponse } from "next/server";
import { getAdminDb, requestUser } from "@/lib/firebaseAdmin";
import { notifyCheckout, settleCheckout } from "@/lib/checkout";

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (!user) return NextResponse.json({error:"Reconnectez-vous pour consulter la commande."},{status:401});
  const id = (await request.json().catch(()=>null))?.id;
  if (typeof id !== "string" || !/^(?:cs_[A-Za-z0-9_]{8,240}|free_[A-Za-z0-9_-]+_[a-f0-9-]{36})$/.test(id)) return NextResponse.json({error:"Session invalide."},{status:400});
  try {
    const draft = (await getAdminDb().collection("checkoutSessions").doc(id).get()).data();
    if (!draft || draft.userId !== user.uid) return NextResponse.json({error:"Commande introuvable. Pour un paiement antérieur, contactez l’atelier."},{status:404});
    const session = id.startsWith("free_")
      ? { id, status: "complete", payment_status: "no_payment_required", currency: "eur", amount_total: 0, client_reference_id: user.uid } as Stripe.Checkout.Session
      : await new Stripe(process.env.STRIPE_SECRET_KEY!).checkout.sessions.retrieve(id);
    const order = await settleCheckout(session);
    if (order && id.startsWith("free_")) await notifyCheckout(id).catch(error => console.error("Notification de commande en attente", error));
    return NextResponse.json({order});
  } catch {
    return NextResponse.json({error:"Vérification indisponible. Consultez votre compte avant de recommencer."},{status:502});
  }
}
