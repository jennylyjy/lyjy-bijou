import { isAdminRequest } from "@/lib/firebaseAdmin";
import { isEmailRequest, sendOrderEmail } from "@/lib/orderEmail";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  if (!await isAdminRequest(request)) return NextResponse.json({ error:"Accès refusé" },{status:403});
  const body: unknown = await request.json().catch(()=>null);
  if (!isEmailRequest(body)) return NextResponse.json({ error:"Données invalides" },{status:400});
  try {
    await sendOrderEmail(body);
    return NextResponse.json({success:true});
  } catch {
    return NextResponse.json({error:"Le service e-mail a refusé l’envoi."},{status:502});
  }
}
