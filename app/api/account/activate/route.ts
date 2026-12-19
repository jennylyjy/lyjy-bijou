import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, requestUser } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  const who = await requestUser(request);
  if (!who?.email) return new Response(null,{status:401});
  const invite = (await request.json().catch(()=>null))?.invite;
  if (typeof invite !== "string" || !/^[a-f0-9-]{36}$/.test(invite)) return new Response(null,{status:400});
  const db = getAdminDb();
  const status = await db.runTransaction(async tx=>{
    const ref = db.collection("pendingCustomers").doc(invite);
    const record = (await tx.get(ref)).data();
    if (!record) return 404;
    if (record.email !== who.email?.toLowerCase()) return 403;
    tx.set(db.collection("users").doc(who.uid),{loyaltyPoints:FieldValue.increment(Number(record.loyaltyPoints)||0),createdFromCashier:true},{merge:true});
    tx.delete(ref);
    return 204;
  });
  return new Response(null,{status});
}
