import Stripe from "stripe";
import { notifyCheckout, settleCheckout } from "@/lib/checkout";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!secret || !key) return new Response(null,{status:503});
  const stripe = new Stripe(key);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(),request.headers.get("stripe-signature") || "",secret);
  } catch { return new Response(null,{status:400}); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded" || event.type === "checkout.session.expired") {
    const order = await settleCheckout(event.data.object);
    if (order) await notifyCheckout(event.data.object.id);
  }
  return new Response(null,{status:200});
}
