import { requestUser, getAdminDb } from "../../../../lib/firebaseAdmin";
import { hasAdminAccess } from "../../../../lib/adminAuthorization";

async function postalTracking(number: string, carrier: string, admin: boolean) {
  const key = process.env.LAPOSTE_API_KEY?.trim();
  if (!key || !/colissimo|chronopost|la\s*poste|lettre suivie/i.test(carrier)) return null;
  try {
    const response = await fetch(`https://api.laposte.fr/suivi/v2/idships/${number}?lang=fr_FR`, {
      headers: { "X-Okapi-Key": key, Accept: "application/json" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(6000),
    });
    if (response.status === 404) return null;
    if ([401, 403, 429].includes(response.status)) {
      console.warn("Postal tracking request rejected", { status: response.status });
      const code = response.status === 401 ? "POSTAL_AUTH" : response.status === 403 ? "POSTAL_ACCESS" : "POSTAL_LIMIT";
      return Response.json(admin ? { code } : {}, { status: 502 });
    }
    if (!response.ok) return Response.json({}, { status: 502 });
    const data = await response.json();
    if (data.returnCode === 104 || data.returnCode === "104") return null;
    const history = data.shipment?.event;
    if (!Array.isArray(history)) return Response.json({}, { status: 502 });
    const events = history.flatMap(event => {
      if (!event || !Number.isFinite(Date.parse(event.date)) || typeof event.libelle !== "string") return [];
      return [{ date: new Date(event.date).toISOString(), description: event.libelle, carrier: true, phase: "", issue: false }];
    }).sort((a, b) => b.date.localeCompare(a.date));
    return events.length ? Response.json({ events }, { headers: { "Cache-Control": "private, no-store" } }) : null;
  } catch {
    return Response.json({}, { status: 503 });
  }
}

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
    const fallback = () => postalTracking(number, String(order.carrier || ""), hasAdminAccess(user));
    const { SENDCLOUD_PUBLIC_KEY: key, SENDCLOUD_SECRET_KEY: secret } = process.env;
    if (!key || !secret) return await fallback() ?? Response.json({}, { status: 503 });

    const response = await fetch(`https://panel.sendcloud.sc/api/v3/parcels/tracking/${number}`, {
      headers: { Authorization: "Basic " + Buffer.from(key + ":" + secret).toString("base64") },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (response?.status === 404) return await fallback() ?? Response.json({ events: [], notFound: true });
    if (!response?.ok) return await fallback() ?? Response.json({}, { status: 502 });
    const parcel = await response.json();
    if (!Array.isArray(parcel.events)) return Response.json({}, { status: 502 });
    if (!parcel.events.length) {
      const postal = await fallback();
      if (postal) return postal;
    }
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
