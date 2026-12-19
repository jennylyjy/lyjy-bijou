import { isEmailRequest, sendOrderEmail } from "./orderEmail";
import type Stripe from "stripe";
import { FieldValue, type DocumentData, type Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "./firebaseAdmin";

export class CheckoutError extends Error {}

function requireValue(value: unknown, message: string): asserts value {
  if (!value) throw new CheckoutError(message);
}
function roundMoney(value: unknown) {
  const cents = Math.round(Number(value) * 100);
  requireValue(Number.isSafeInteger(cents) && cents >= 0, "Montant invalide.");
  return cents;
}
function text(value: unknown, length = 200) {
  return typeof value === "string" ? value.trim().slice(0, length) : "";
}
function documentId(value: unknown) {
  requireValue(typeof value === "string" && value.length <= 256 && /^[^/]+$/.test(value) && ![".", ".."].includes(value), "Référence invalide.");
  return value;
}

interface CartLine { id: string; quantity: number; options?: Record<string, unknown> }
interface ShippingMethod { id: number; name: string; carrier?: string | {name: string}; min_weight?: string; max_weight?: string; countries?: {iso_2: string; price: number}[]; service_point_input?: string }
interface BalanceUse { id: string; cents: number }
interface StockUse { id: string; ref: string; quantity: number }
interface Reserved {
  userId: string;
  clientEmail: string;
  stock: StockUse[];
  cards: BalanceUse[];
  points: number;
  couponId: string | null;
}

export async function prepareCheckout(input: Record<string, unknown>, uid: string, email: string) {
  const db = getAdminDb();
  requireValue(Array.isArray(input.items) && input.items.length && input.items.length <= 50, "Panier invalide.");
  const cart: CartLine[] = input.items.map(line => {
    requireValue(line && Number.isSafeInteger(line.quantity) && line.quantity > 0 && line.quantity <= 99, "Quantité invalide.");
    requireValue(!line.options || (typeof line.options === "object" && JSON.stringify(line.options).length <= 4000), "Options invalides.");
    return { id: documentId(line.id), quantity: line.quantity, options: line.options || {} };
  });
  const ids = [...new Set(cart.map(line => line.id))];
  const articles = await db.getAll(...ids.map(id => db.collection("articles").doc(id)));
  const catalog = new Map(articles.map(doc => [doc.id, doc.data()]));
  const stock: StockUse[] = [];
  let grams = 0, physical = false;
  const items = cart.map(line => {
    const article = catalog.get(line.id);
    requireValue(article?.isAvailable === true, "Un article est devenu indisponible.");
    const raw = line.options || {};
    const options: Record<string, unknown> = {};
    let unit = roundMoney(article.finalPrice ?? article.price);
    let ref = "";
    if (article.isCustomGiftCard) {
      unit = roundMoney(raw.amount);
      requireValue(raw.giftCard === true && unit >= roundMoney(article.giftCardConfig?.minAmount || 10) && unit <= roundMoney(article.giftCardConfig?.maxAmount || 500), "Montant de carte cadeau invalide.");
      requireValue(raw.deliveryType === "virtual" || raw.deliveryType === "physical", "Livraison de carte cadeau invalide.");
      Object.assign(options, { giftCard: true, amount: unit / 100, deliveryType: raw.deliveryType, senderName: text(raw.senderName), recipientName: text(raw.recipientName), recipientEmail: text(raw.recipientEmail), message: text(raw.message, 500) });
      if (raw.deliveryType === "physical") {
        const address = raw.shippingAddress as Record<string, unknown> | undefined;
        requireValue(text(address?.street) && text(address?.postalCode) && text(address?.city), "Adresse du cadeau incomplète.");
        options.shippingAddress = Object.fromEntries(["street", "postalCode", "city", "complement", "country"].map(k => [k, text(address?.[k])]));
      } else requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(options.recipientEmail)), "E-mail du destinataire invalide.");
    } else {
      if (article.variants?.length) {
        const variant = article.variants.find((v: DocumentData) => v.isAvailable !== false && (raw.ref ? v.ref === raw.ref : v.label === raw.variant && (!raw.size || v.size === raw.size)));
        requireValue(variant && variant.quantity >= line.quantity, "Choisissez une variante disponible.");
        ref = variant.ref || variant.label;
        Object.assign(options, { variant: variant.label, size: variant.size || "", ref });
      }
      if (raw.formule) Object.assign(options, { formule: text(raw.formule), finition: text(raw.finition), categories: Array.isArray(raw.categories) ? raw.categories.map(c => text(c)).slice(0, 30) : [] });
    }
    stock.push({ id: line.id, ref, quantity: line.quantity });
    if (options.deliveryType !== "virtual") {
      physical = true;
      grams += Math.max(0, Number(article.weight) || 0) * line.quantity;
    }
    return { id: line.id, name: String(article.title || "Article"), quantity: line.quantity, price: unit / 100, options };
  });
  const profile = (await db.collection("users").doc(uid).get()).data();
  requireValue(profile, "Profil client introuvable.");
  let referrerUid: string | null = null;
  if (input.referralCode) {
    const code = text(input.referralCode, 64).toUpperCase();
    const matches = await db.collection("users").where("referralCode", "==", code).limit(2).get();
    const prior = await db.collection("orders").where("userId", "==", uid).limit(1).get();
    requireValue(code && matches.docs.length === 1 && matches.docs[0].id !== uid && prior.empty && !profile.firstOrderAt,
      "Parrainage invalide ou déjà utilisé. Retirez le code pour continuer.");
    referrerUid = matches.docs[0].id;
  }
  const address = profile.addressDetails || {};
  let shipping = null;
  let shippingCents = 0;
  if (physical) {
    requireValue(address.street && address.postalCode && address.city, "Complétez votre adresse de livraison dans votre compte.");
    const keys = [process.env.SENDCLOUD_PUBLIC_KEY, process.env.SENDCLOUD_SECRET_KEY];
    requireValue(keys.every(Boolean), "Tarifs de livraison momentanément indisponibles.");
    const response = await fetch("https://panel.sendcloud.sc/api/v2/shipping_methods", { headers: { Authorization: "Basic " + Buffer.from(keys.join(":")).toString("base64") }, next: { revalidate: 300 } });
    requireValue(response.ok, "Impossible de vérifier le tarif de livraison.");
    const data = await response.json();
    const methods: ShippingMethod[] = Array.isArray(data) ? data : data.shipping_methods || data.methods || [];
    const method = methods.find(m => String(m.id) === input.shippingMethodId);
    grams = Math.max(100, grams);
    requireValue(method && (!method.min_weight || grams >= Number(method.min_weight)*1000) && (!method.max_weight || grams <= Number(method.max_weight)*1000), "Choisissez un transporteur disponible.");
    const carrier = typeof method.carrier === "string" ? method.carrier : method.carrier?.name || "";
    requireValue(/mondial|colissimo|la poste|laposte/i.test(method.name + " " + carrier), "Transporteur non proposé.");
    shippingCents = roundMoney(method.countries?.find(c => c.iso_2 === "FR")?.price);
    requireValue(shippingCents > 0, "Tarif de livraison indisponible.");
    const point = input.servicePoint as Record<string, unknown> | null;
    const relay = /mondial|relais|relay|pickup|point/i.test(method.name + " " + carrier) || method.service_point_input === "required";
    requireValue(!relay || (point && Number.isSafeInteger(Number(point.id)) && Number(point.id) > 0 && text(point.name)), "Sélectionnez un point relais.");
    shipping = { methodId: method.id, methodName: method.name, weightGrams: grams, price: shippingCents / 100, servicePointId: relay ? String(point?.id) : null,
      servicePoint: relay ? Object.fromEntries(["name","city","postal_code","street","house_number"].map(k => [k,text(point?.[k])])) : null };
  }
  requireValue(items.reduce((n,i)=>n+(i.options.giftCard ? i.quantity : 0),0) <= 100, "Maximum 100 cartes cadeaux par commande.");
  const subtotal = items.reduce((sum, i) => sum + roundMoney(i.price) * i.quantity, 0);
  let discount = 0, couponId: string | null = null;
  if (input.couponCode) {
    const snap = await db.collection("coupons").where("code", "==", text(input.couponCode).toUpperCase()).limit(1).get();
    const coupon = snap.docs[0]?.data();
    requireValue(coupon && coupon.isActive !== false && (!coupon.expirationDate || new Date(coupon.expirationDate).getTime() >= Date.now()) && subtotal >= roundMoney(coupon.minimumAmount || 0), "Code promo indisponible.");
    couponId = snap.docs[0].id;
    if (coupon.discountType === "free_shipping") shippingCents = 0;
    else {
      const value = Number(coupon.discountValue);
      requireValue(Number.isFinite(value) && value >= 0 && (coupon.discountType === "fixed" || (coupon.discountType === "percent" && value <= 100)), "Code promo invalide.");
      discount = Math.min(subtotal, coupon.discountType === "fixed" ? roundMoney(value) : Math.round(subtotal * value / 100));
    }
  }
  let remaining = subtotal - discount;
  const cards: BalanceUse[] = [];
  requireValue(Array.isArray(input.giftCodes) && input.giftCodes.length <= 25, "Cartes cadeaux invalides.");
  const uniqueCodes = new Set(input.giftCodes.map(value => text(value).toUpperCase()));
  for (const code of uniqueCodes) {
    if (!remaining) break;
    const snap = await db.collection("giftCards").where("code","==",text(code).toUpperCase()).limit(1).get();
    const card = snap.docs[0]?.data();
    requireValue(card && card.isActive !== false && Number(card.remainingBalance) > 0, "Carte cadeau indisponible.");
    const cents = Math.min(remaining, roundMoney(card.remainingBalance));
    remaining -= cents;
    cards.push({ id: snap.docs[0].id, cents });
  }
  const points = input.usePoints === true ? Math.min(remaining, Math.max(0, Math.floor(Number(profile.loyaltyPoints) || 0))) : 0;
  const total = remaining - points + shippingCents + (input.giftPackaging === true ? 100 : 0);
  requireValue(total === roundMoney(input.expectedTotal), "Le montant de votre panier a changé. Vérifiez le récapitulatif avant de payer.");
  requireValue(total === 0 || total >= 50, "Le paiement en ligne doit atteindre 0,50 €. Contactez l’atelier pour finaliser cette commande.");
  requireValue(!input.giftPackaging || input.giftPackaging === true, "Emballage invalide.");
  return { userId: uid, clientEmail: email, clientName: [profile.firstName,profile.lastName].filter(Boolean).join(" ") || "Client", address, items, stock, cards, points, couponId, shipping, referrerUid,
    total: total / 100, subtotal: subtotal / 100, discountApplied: discount / 100, giftCardAmount: cards.reduce((sum,c)=>sum+c.cents,0)/100,
    giftPackaging: input.giftPackaging === true ? {enabled:true, price:1, message:text(input.giftMessage,300)} : null,
    loyaltyPointsUsed: points, loyaltyPointsEarned: Math.floor((subtotal-discount-points)/100) };
}

// Reserve every balance and stock line atomically. Expiry returns exactly the reserved amounts.
export async function changeReservation(tx: Transaction, order: Reserved, reserve: boolean) {
  const db = getAdminDb();
  const direction = reserve ? -1 : 1;
  const writes: (() => void)[] = [];
  for (const id of new Set(order.stock.map(s=>s.id))) {
    const ref = db.collection("articles").doc(id);
    const article = (await tx.get(ref)).data();
    requireValue(article && (!reserve || article.isAvailable), "Stock indisponible.");
    const lines = order.stock.filter(line=>line.id===id);
    const quantity = Number(article.quantity) + direction * lines.reduce((s,l)=>s+l.quantity,0);
    requireValue(Number.isSafeInteger(quantity) && quantity >= 0, "Stock insuffisant.");
    const variants: DocumentData[] = (article.variants || []).map((v: DocumentData) => ({...v}));
    for (const line of lines.filter(l=>l.ref)) {
      const v = variants.find(v=>(v.ref || v.label)===line.ref);
      requireValue(v && (!reserve || v.isAvailable !== false), "Variante indisponible.");
      v.quantity = Number(v.quantity) + direction * line.quantity;
      requireValue(v.quantity >= 0, "Stock de la variante insuffisant.");
      v.isAvailable = v.quantity > 0;
    }
    writes.push(()=>tx.update(ref,{quantity, isAvailable: quantity > 0, ...(variants.length ? {variants} : {})}));
  }
  requireValue(new Set(order.cards.map(card => card.id)).size === order.cards.length, "Carte cadeau en double.");
  for (const card of order.cards) {
    const ref = db.collection("giftCards").doc(card.id);
    const data = (await tx.get(ref)).data();
    requireValue(data && (!reserve || data.isActive !== false), "Carte cadeau indisponible.");
    const balance = roundMoney(data.remainingBalance) + direction * card.cents;
    requireValue(balance >= 0, "Solde de carte cadeau insuffisant.");
    writes.push(()=>tx.update(ref,{remainingBalance:balance/100,isActive:balance>0}));
  }
  if (order.points) {
    const ref = db.collection("users").doc(order.userId);
    const profile = await tx.get(ref);
    const balance = Number(profile.data()?.loyaltyPoints) || 0;
    requireValue(!reserve || balance >= order.points, "Solde de points insuffisant.");
    if (reserve || profile.exists) writes.push(()=>tx.update(ref,{loyaltyPoints:FieldValue.increment(direction*order.points)}));
  }
  if (order.couponId) {
    const ref = db.collection("coupons").doc(order.couponId);
    const coupon = (await tx.get(ref)).data();
    requireValue(coupon && (!reserve || (coupon.isActive !== false && (!coupon.expirationDate || new Date(coupon.expirationDate).getTime() >= Date.now()) && !coupon.usedBy?.includes(order.clientEmail) && (!coupon.maxUses || Number(coupon.currentUses || 0)<coupon.maxUses))), "Ce code promo est expiré, épuisé ou déjà utilisé.");
    writes.push(()=>tx.update(ref,{currentUses:FieldValue.increment(-direction),usedBy:reserve?FieldValue.arrayUnion(order.clientEmail):FieldValue.arrayRemove(order.clientEmail)}));
  }
  writes.forEach(apply=>apply());
}

export async function settleCheckout(session: Stripe.Checkout.Session) {
  const db = getAdminDb();
  const draft = db.collection("checkoutSessions").doc(session.id);
  return db.runTransaction(async tx => {
    const data = (await tx.get(draft)).data();
    if (!data) return null;
    const ref = db.collection("orders").doc(session.id);
    if (data.state === "paid") return (await tx.get(ref)).data() || null;
    if (data.state !== "reserved") return null;
    if (session.status === "expired") {
      await changeReservation(tx,data as Reserved,false);
      tx.update(draft,{state:"expired"});
      return null;
    }
    if (session.status !== "complete" || !["paid","no_payment_required"].includes(session.payment_status)) return null;
    requireValue(session.currency === "eur" && session.amount_total === roundMoney(data.total) && session.client_reference_id === data.userId, "Montant ou référence de paiement incohérent.");
    const customer = await tx.get(db.collection("users").doc(data.userId));
    const now = new Date();
    const details = { ...data };
    if (customer.exists && !customer.data()?.firstOrderAt) {
      const sponsor = data.referrerUid ? await tx.get(db.collection("users").doc(data.referrerUid)) : null;
      if (sponsor?.exists) tx.update(sponsor.ref, {referralUses: FieldValue.increment(1)});
      else delete details.referrerUid;
      tx.update(customer.ref, {firstOrderAt: now.toISOString()});
    } else delete details.referrerUid;
    for (const key of ["state","stock","cards","points","couponId"]) delete details[key];
    const order = { ...details, id: "CMD-" + ref.id.slice(-12).toUpperCase(), createdAt:now.toISOString(),date:now.toLocaleDateString("fr-FR"),status:"preparing" };
    const deliveries = ref.collection("notifications");
    tx.create(deliveries.doc("confirmation"), { payload:{ type:"ORDER_CONFIRMATION", email:data.clientEmail, orderDetails:order } });
    const issuedCards: { code: string; amount: number; recipientName: string; deliveryType: string }[] = [];
    tx.update(draft,{state:"paid"});
    if (customer.exists && data.loyaltyPointsEarned) tx.update(db.collection("users").doc(data.userId),{loyaltyPoints:FieldValue.increment(data.loyaltyPointsEarned)});
    for (const item of data.items) {
      tx.create(db.collection("stockMovements").doc(),{articleId:item.id,articleTitle:item.name,type:"sale",quantity:-item.quantity,reason:"Vente internet",orderSessionId:session.id,reference:item.options.ref || "",createdAt:now.toISOString()});
      if (item.options.giftCard) for(let copy=0;copy<item.quantity;copy++) {
        const gift = db.collection("giftCards").doc();
        const code = "GIFT-"+gift.id.toUpperCase();
        if (item.options.deliveryType === "virtual") tx.create(deliveries.doc(gift.id),{payload:{type:"GIFT_CARD_DELIVERY",email:item.options.recipientEmail,giftCard:{...item.options,code}}});
        issuedCards.push({code,amount:item.price,recipientName:item.options.recipientName,deliveryType:item.options.deliveryType});
        tx.create(gift,{...item.options,code,orderId:order.id,initialAmount:item.price,remainingBalance:item.price,isActive:true,createdAt:now.toISOString()});
      }
    }
    tx.create(ref,{...order,giftCardsCreated:issuedCards});
    return order;
  });
}

export async function notifyCheckout(sessionId: string) {
  const queue = getAdminDb().collection("orders").doc(sessionId).collection("notifications");
  const pending = await queue.get();
  for (const message of pending.docs) {
    const payload: unknown = message.get("payload");
    if (!isEmailRequest(payload)) throw new Error("Notification de commande invalide.");
    await sendOrderEmail(payload, sessionId + "-" + message.id);
    await message.ref.delete();
  }
}
