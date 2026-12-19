import Stripe from "stripe";
import { NextResponse } from "next/server";
import { getAdminDb, requestUser } from "@/lib/firebaseAdmin";
import { changeReservation, CheckoutError, prepareCheckout } from "@/lib/checkout";

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (!user?.email) return NextResponse.json({error:"Reconnectez-vous pour payer."},{status:401});
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret || !process.env.STRIPE_WEBHOOK_SECRET) return NextResponse.json({error:"Paiement momentanément indisponible."},{status:503});
  try {
    const input = await request.json().catch(()=>null);
    if (!input || typeof input !== "object") throw new CheckoutError("Panier invalide.");
    const requestId = input.requestId;
    if (typeof requestId === "string" && /^[a-f0-9-]{36}$/.test(requestId)) {
      const id = `free_${user.uid}_${requestId}`;
      const existing = (await getAdminDb().collection("checkoutSessions").doc(id).get()).data();
      if (existing) {
        if (existing.userId !== user.uid || existing.total !== 0) throw new CheckoutError("Commande invalide.");
        const { settleCheckout, notifyCheckout } = await import("@/lib/checkout");
        const completed = await settleCheckout({ id, status: "complete", payment_status: "no_payment_required", currency: "eur", amount_total: 0, client_reference_id: user.uid } as Stripe.Checkout.Session);
        if (!completed) throw new Error("Commande non finalisée.");
        await notifyCheckout(id).catch(error => console.error("Notification de commande en attente", error));
        return NextResponse.json({ id, url: `/order-success?session_id=${encodeURIComponent(id)}` });
      }
    }
    const order = await prepareCheckout(input,user.uid,user.email.toLowerCase());
    if (order.total === 0) {
      if (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/.test(requestId)) throw new CheckoutError("Veuillez actualiser le panier et réessayer.");
      const id = `free_${user.uid}_${requestId}`;
      const db = getAdminDb();
      const ref = db.collection("checkoutSessions").doc(id);
      await db.runTransaction(async tx => {
        const existing = await tx.get(ref);
        if (existing.exists) return;
        await changeReservation(tx, order, true);
        tx.create(ref, { ...order, state: "reserved" });
      });
      const { settleCheckout, notifyCheckout } = await import("@/lib/checkout");
      const completed = await settleCheckout({ id, status: "complete", payment_status: "no_payment_required", currency: "eur", amount_total: 0, client_reference_id: user.uid } as Stripe.Checkout.Session);
      if (!completed) throw new Error("Commande non finalisée.");
      await notifyCheckout(id).catch(error => console.error("Notification de commande en attente", error));
      return NextResponse.json({ id, url: `/order-success?session_id=${encodeURIComponent(id)}` });
    }
    const stripe = new Stripe(secret);
    const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    const session = await stripe.checkout.sessions.create({
      mode:"payment", payment_method_types:["card"], client_reference_id:user.uid, customer_email:user.email,
      expires_at: Math.floor(Date.now()/1000)+ 35*60,
      line_items:[{quantity:1,price_data:{currency:"eur",product_data:{name:"Commande LYJY Atelier"},unit_amount:Math.round(order.total*100)}}],
      success_url:origin+"/order-success?session_id={CHECKOUT_SESSION_ID}",cancel_url:origin+"/panier"
    });
    try {
      const db = getAdminDb();
      await db.runTransaction(async tx=>{
        await changeReservation(tx,order,true);
        tx.create(db.collection("checkoutSessions").doc(session.id),{...order,state:"reserved"});
      });
    } catch (error) {
      await stripe.checkout.sessions.expire(session.id).catch(()=>undefined);
      throw error;
    }
    return NextResponse.json({url:session.url, id:session.id});
  } catch (error) {
    return NextResponse.json({error:error instanceof CheckoutError ? error.message : "Impossible de préparer le paiement."},{status:error instanceof CheckoutError ? 409 : 502});
  }
}
