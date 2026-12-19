import { NextResponse } from "next/server";
import { getAdminDb, isAdminRequest } from "@/lib/firebaseAdmin";

export async function POST(request: Request) {
  if (!await isAdminRequest(request)) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  const { orderId } = await request.json().catch(() => ({}));
  if (typeof orderId !== "string" || !orderId || orderId.includes("/")) return NextResponse.json({ error: "Commande invalide." }, { status: 400 });
  try {
    const db = getAdminDb();
    const result = await db.runTransaction(async tx => {
      const orderRef = db.collection("orders").doc(orderId);
      const order = (await tx.get(orderRef)).data();
      if (!order) throw new Error("Commande introuvable.");
      if (order.giftCardsRefundedAt) return "already";
      if (Array.isArray(order.giftCardsCreated) && order.giftCardsCreated.length > 0) {
        throw new Error("Cette commande a créé des cartes cadeaux. Vérifiez et désactivez les cartes concernées avant tout remboursement manuel.");
      }
      const draft = (await tx.get(db.collection("checkoutSessions").doc(orderId))).data();
      const cards = draft?.cards;
      if (!Array.isArray(cards) || !cards.length || cards.some(card => typeof card.id !== "string" || card.id.includes("/") || !Number.isSafeInteger(card.cents) || card.cents <= 0)) {
        throw new Error("Le détail des montants débités est indisponible pour cette commande. Vérifiez le remboursement manuellement.");
      }
      if (new Set(cards.map(card => card.id)).size !== cards.length) throw new Error("Le détail des cartes comporte un doublon. Vérifiez le remboursement manuellement.");
      const references = cards.map(card => db.collection("giftCards").doc(card.id));
      const snapshots = await Promise.all(references.map(ref => tx.get(ref)));
      if (snapshots.some(snapshot => !snapshot.exists)) throw new Error("Une carte cadeau est introuvable. Aucun remboursement n’a été enregistré.");
      for (let index = 0; index < cards.length; index++) {
        const balance = Number(snapshots[index].data()?.remainingBalance);
        if (!Number.isFinite(balance) || balance < 0) throw new Error("Solde de carte invalide. Aucun remboursement n’a été enregistré.");
        tx.update(references[index], { remainingBalance: (Math.round(balance * 100) + cards[index].cents) / 100, isActive: true });
      }
      tx.update(orderRef, { status: "cancelled", giftCardsRefundedAt: new Date().toISOString() });
      return "refunded";
    });
    return NextResponse.json({ result });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Remboursement impossible." }, { status: 409 });
  }
}
