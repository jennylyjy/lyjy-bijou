import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, requestUser } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  const user = await requestUser(request);
  if (!user) return new Response(null, {status: 401});
  const {articleId, rating, text, photoUrl} = await request.json().catch(() => null) ?? {};
  if (typeof articleId !== "string" || !/^[^/]{1,256}$/.test(articleId) ||
      !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      typeof text !== "string" || !text.trim() || text.length > 3000 ||
      (photoUrl != null && (typeof photoUrl !== "string" || photoUrl.length > 950000 ||
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(photoUrl))))
    return new Response(null, {status: 400});
  const db = getAdminDb();
  const article = await db.collection("articles").doc(articleId).get();
  if (!article.data()?.isAvailable) return new Response(null, {status: 404});
  const orders = db.collection("orders");
  const queries = [orders.where("userId", "==", user.uid)];
  if (user.email_verified && user.email) queries.push(orders.where("clientEmail", "==", user.email.toLowerCase()));
  const results = await Promise.all(queries.map(q => q.select("items","status").get()));
  const verifiedPurchase = results.some(result => result.docs.some(doc => {
    const {items, status} = doc.data();
    return ["preparing","shipped","delivered","paid"].includes(status) &&
      Array.isArray(items) && items.some(item => item?.id === articleId && !item.options?.manualGift);
  }));
  const profile = await db.collection("users").doc(user.uid).get();
  const name = profile.data()?.firstName;
  await db.collection("reviews").add({
    articleId, rating, text: text.trim(), photoUrl: photoUrl ?? null,
    userId: user.uid, userName: typeof name === "string" && name.trim() ? name.trim().slice(0,60) : "Client",
    verifiedPurchase, createdAt: FieldValue.serverTimestamp(),
  });
  return new Response(null, {status: 201});
}
