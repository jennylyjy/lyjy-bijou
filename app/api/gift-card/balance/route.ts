import { NextResponse } from "next/server";
import { getAdminDb, requestUser } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  if (!await requestUser(request)) return NextResponse.json({error:"Connectez-vous pour utiliser une carte cadeau."},{status:401});
  const code = (await request.json().catch(()=>null))?.code;
  if (typeof code !== "string" || !code.trim() || code.length > 100) return NextResponse.json({error:"Code invalide."},{status:400});
  const snap = await getAdminDb().collection("giftCards").where("code","==",code.trim().toUpperCase()).limit(1).get();
  const data = snap.docs[0]?.data();
  if (!data || data.isActive === false || !(data.remainingBalance > 0)) return NextResponse.json({error:"Carte cadeau indisponible."},{status:404});
  return NextResponse.json({id:snap.docs[0].id,code:data.code,remainingBalance:data.remainingBalance},{headers:{"Cache-Control":"no-store"}});
}
