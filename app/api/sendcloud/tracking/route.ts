import { requestUser, getAdminDb } from "../../../../lib/firebaseAdmin";
import { hasAdminAccess } from "../../../../lib/adminAuthorization";

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (!user) return Response.json({}, { status: 401 });
  const body = await request.json().catch(() => null);
  const id = body?.orderId;
  if (typeof id !== "string" || !id || id.length > 200 || /[/]/.test(id) || id === "." || id === "..") {
    return Response.json({}, { status: 400 });
  }

  try {
    const order = (await getAdminDb().collection("orders").doc(id).get()).data();
    const ownsOrder = order && (order.userId === user.uid ||
      (user.email_verified && user.email && order.clientEmail === user.email));
    if (!order || (!ownsOrder && !hasAdminAccess(user))) {
      return Response.json({}, { status: 404 });
    }

    const number = String(order.trackingNumber || "").replace(/\s/g, "");
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(number)) return Response.json({}, { status: 422 });
    const { SENDCLOUD_PUBLIC_KEY: key, SENDCLOUD_SECRET_KEY: secret } = process.env;
    if (!key || !secret) return Response.json({}, { status: 503 });

    const response = await fetch(`https://panel.sendcloud.sc/api/v3/parcels/tracking/${number}?exclude_informative_events=true`, {
      headers: { Authorization: "Basic " + Buffer.from(key + ":" + secret).toString("base64") },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return Response.json({ events: [] });
    if (!response.ok) return Response.json({}, { status: 502 });
    const parcel = await response.json();
    if (!Array.isArray(parcel.events)) return Response.json({}, { status: 502 });
    const events = parcel.events.map((event: Record<string, string>) => ({
      date: event.event_at,
      phase: event.phase,
      description: event.description,
      issue: event.status_type === "warning" || event.status_type === "error",
      carrier: event.event_type === "carrier",
    }));
    return Response.json({ events, expected: parcel.details?.expected_delivery_date }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json({}, { status: 503 });
  }
}
