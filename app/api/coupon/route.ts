import { getAdminDb, requestUser } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null))?.code;
  if (typeof input !== "string" || !input.trim() || input.length > 200)
    return new Response(null, {status: 400});
  const code = input.trim().toUpperCase();
  const user = await requestUser(request);
  const result = await getAdminDb().collection("coupons").where("code", "==", code).limit(1).get();
  const doc = result.docs[0];
  if (!doc) return new Response(null, {status: 404});
  const {discountType, discountValue, minimumAmount, isActive, expirationDate, maxUses, currentUses, usedBy} = doc.data();
  const alreadyUsed = Boolean(user?.email && Array.isArray(usedBy) && usedBy.includes(user.email.toLowerCase()));
  return Response.json({id: doc.id, code, discountType, discountValue, minimumAmount, isActive, expirationDate, maxUses, currentUses, alreadyUsed});
}
