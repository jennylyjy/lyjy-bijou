"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { useThemeStore } from "@/store/useThemeStore";
import { useCartStore } from "@/store/useCartStore";
import { db } from "@/lib/firebase";
import { auth } from "@/lib/firebase";

interface CouponData {
  id: string;
  code: string;
  discountType: "percent" | "fixed" | "free_shipping";
  discountValue: number;
  minimumAmount?: number | string;
  isActive?: boolean;
  expirationDate?: string | null;
  maxUses?: number | null;
  currentUses?: number;
  usedBy?: string[];
}

interface GiftCardData {
  id: string;
  code: string;
  remainingBalance: number;
  initialAmount?: number;
  isActive?: boolean;
}

interface StoredAddress {
  street?: string;
  complement?: string;
  postalCode?: string;
  city?: string;
  country?: string;
}

interface StoredUser {
  email?: string;
  firstName?: string;
  lastName?: string;
  addressDetails?: StoredAddress;
}

interface ShippingMethod { id: number; name: string; carrier?: { name?: string } | string; min_weight?: string; max_weight?: string; countries?: Array<{ iso_2: string; price: number }> }
interface ServicePoint { id: number; name: string; street: string; house_number?: string; postal_code: string; city: string; carrier?: string; }

const getErrorMessage = (
  error: unknown,
): string => {
  return error instanceof Error
    ? error.message
    : "Erreur inconnue";
};

const getStoredUser = (): StoredUser | null => {
  const value = localStorage.getItem(
    "lyjy_current_user",
  );

  if (!value) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(value);

    if (
      typeof parsed !== "object"
      || parsed === null
    ) {
      return null;
    }

    return parsed as StoredUser;
  } catch {
    return null;
  }
};

const CartPage = () => {
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [shippingMethodId, setShippingMethodId] = useState("");

  const [loyaltyPoints, setLoyaltyPoints] = useState(0);
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [giftPackaging, setGiftPackaging] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [postalCode, setPostalCode] = useState("");
  const [servicePoints, setServicePoints] = useState<ServicePoint[]>([]);
  const [selectedServicePoint, setSelectedServicePoint] = useState("");
  const [searchingPoints, setSearchingPoints] = useState(false);
  const searchServicePoints = async () => {
    if (!/^\d{5}$/.test(postalCode)) return;
    setSearchingPoints(true);
    setSelectedServicePoint("");
    setServicePoints([]);
    try { const response = await fetch(`/api/sendcloud/service-points?postal_code=${postalCode}&country=FR`); const data = await response.json(); setServicePoints(Array.isArray(data) ? data : []); }
    catch { setServicePoints([]); setErrorMessage("Recherche de relais indisponible. Réessayez."); }
    finally { setSearchingPoints(false); }
  };
  const {
    isDayMode,
    toggleDayMode,
  } = useThemeStore();

  const router = useRouter();

  const items = useCartStore(
    state => state.items,
  );
  const [referralCode, setReferralCode] = useState<{ code: string; uid: string } | null>(null);
  const hasShippableItems = items.some(item => !(item.options?.giftCard && item.options.deliveryType === "virtual"));

  useEffect(() => {
    const savedReferral = localStorage.getItem("lyjy_referral_code");
    if (savedReferral && !auth.currentUser) {
      getDocs(query(collection(db, "users"), where("referralCode", "==", savedReferral))).then(snapshot => {
        if (!snapshot.empty) setReferralCode({ code: savedReferral, uid: snapshot.docs[0].id });
      }).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const loadLoyaltyPoints = async () => {
      if (!auth.currentUser) return setLoyaltyPoints(0);
      const snapshot = await getDoc(doc(db, "users", auth.currentUser.uid));
      setLoyaltyPoints(Math.max(0, Number(snapshot.data()?.loyaltyPoints) || 0));
    };
    loadLoyaltyPoints().catch(() => setLoyaltyPoints(0));
  }, []);

  const totalWeight = useMemo(() => Math.max(100, items.reduce((sum, item) => sum + (Number((item as typeof item & { weight?: number }).weight) || 0) * item.quantity, 0)), [items]);
  const simplifiedShippingMethods = useMemo(() => {
    const selected = new Map<string, ShippingMethod>();
    shippingMethods.forEach(method => {
      if (method.min_weight && totalWeight < Number(method.min_weight) * 1000) return;
      if (method.max_weight && totalWeight > Number(method.max_weight) * 1000) return;
      const frenchPrice = method.countries?.find(country => country.iso_2 === "FR")?.price;
      if (frenchPrice == null || frenchPrice <= 0) return;
      const carrierName = typeof method.carrier === "string" ? method.carrier : method.carrier?.name || "";
      const label = `${method.name} ${carrierName}`.toLowerCase();
      const isRelay = /relay|relais|pickup|point/.test(label);
      const key = /mondial/.test(label) ? "mondial" : /colissimo|la poste|laposte/.test(label) ? (isRelay ? "colissimo-relay" : "colissimo-home") : "";
      if (key && !selected.has(key)) selected.set(key, method);
    });
    return [...selected.entries()].map(([key, method]) => ({ ...method, displayName: key === "mondial" ? "Mondial Relay — Point relais" : key === "colissimo-relay" ? "Colissimo — Point relais" : "Colissimo — Livraison à domicile" }));
  }, [shippingMethods, totalWeight]);
  const selectedShippingMethod = simplifiedShippingMethods.find(method => String(method.id) === shippingMethodId) || simplifiedShippingMethods[0];
  const needsServicePoint = hasShippableItems && Boolean(selectedShippingMethod && (/relais|relay|pickup|point/i.test(selectedShippingMethod.displayName) || (selectedShippingMethod as ShippingMethod & { service_point_input?: string }).service_point_input === "required"));
  useEffect(() => {
    if (!hasShippableItems) return;
    fetch("/api/sendcloud/shipping-methods").then(response => response.ok ? response.json() : []).then(data => setShippingMethods(Array.isArray(data) ? data : data.shipping_methods || data.methods || [])).catch(() => setShippingMethods([]));
  }, [hasShippableItems]);
  const shippingPrice = hasShippableItems ? Number(selectedShippingMethod?.countries?.find(c => c.iso_2 === "FR")?.price) || 0 : 0;

  const removeItem = useCartStore(
    state => state.removeItem,
  );
  const updateQuantity = useCartStore(state => state.updateQuantity);


  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    isProcessing,
    setIsProcessing,
  ] = useState(false);

  const [
    inputCouponCode,
    setInputCouponCode,
  ] = useState("");

  const [
    appliedCoupon,
    setAppliedCoupon,
  ] = useState<CouponData | null>(null);

  const [
    inputGiftCode,
    setInputGiftCode,
  ] = useState("");

  const [
    appliedGiftCards,
    setAppliedGiftCards,
  ] = useState<GiftCardData[]>([]);

  const [referralCodeInput, setReferralCodeInput] = useState("");

  const subtotal = items.reduce(
    (
      sum,
      item,
    ) => (
      sum
      + item.price * item.quantity
    ),
    0,
  );

  const handleApplyReferralCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (auth.currentUser) return setErrorMessage("Un compte déjà existant ne peut pas utiliser un code de parrainage.");
    const normalized = referralCodeInput.trim().toUpperCase();
    if (!normalized) return;
    const snapshot = await getDocs(query(collection(db, "users"), where("referralCode", "==", normalized)));
    if (snapshot.empty) return setErrorMessage("Ce code de parrainage n'existe pas.");
    setReferralCode({ code: normalized, uid: snapshot.docs[0].id });
    localStorage.setItem("lyjy_referral_code", normalized);
    setReferralCodeInput("");
    setSuccessMessage("Code de parrainage enregistré pour votre première commande.");
  };

  const handleApplyCoupon = async (
    event: React.FormEvent,
  ): Promise<void> => {
    event.preventDefault();

    setErrorMessage("");

    if (!inputCouponCode.trim()) {
      return;
    }

    try {
      const normalizedCode =
        inputCouponCode
          .toUpperCase()
          .trim();

      const couponQuery = query(
        collection(
          db,
          "coupons",
        ),
        where(
          "code",
          "==",
          normalizedCode,
        ),
      );

      const snapshot =
        await getDocs(
          couponQuery,
        );

      if (snapshot.empty) {
        setErrorMessage(
          "Ce code promo n'existe pas.",
        );

        return;
      }

      const couponDocument =
        snapshot.docs[0];

      const data =
        couponDocument.data();

      const discountType: CouponData["discountType"] =
        data.discountType === "fixed" || data.discountType === "free_shipping"
          ? data.discountType
          : "percent";

      const couponData: CouponData = {
        id:
          couponDocument.id,

        code:
          String(
            data.code
            ?? normalizedCode,
          ),

        discountType,

        discountValue:
          Number(
            data.discountValue,
          ) || 0,

        minimumAmount:
          typeof data.minimumAmount
            === "number"
            || typeof data.minimumAmount
              === "string"
            ? data.minimumAmount
            : 0,

        isActive:
          data.isActive !== false,

        expirationDate:
          typeof data.expirationDate
            === "string"
            ? data.expirationDate
            : null,

        maxUses:
          typeof data.maxUses
            === "number"
            ? data.maxUses
            : null,

        currentUses:
          typeof data.currentUses
            === "number"
            ? data.currentUses
            : 0,

        usedBy:
          Array.isArray(
            data.usedBy,
          )
            ? data.usedBy.filter(
                (
                  value,
                ): value is string => (
                  typeof value
                  === "string"
                ),
              )
            : [],
      };

      if (!couponData.isActive) {
        setErrorMessage(
          "Ce code promo n'est plus actif.",
        );

        return;
      }

      if (
        couponData.expirationDate
        && new Date(
          couponData.expirationDate,
        ) < new Date()
      ) {
        setErrorMessage(
          "Ce code promo a expiré.",
        );

        return;
      }

      if (
        couponData.maxUses
        && (
          couponData.currentUses
          ?? 0
        ) >= couponData.maxUses
      ) {
        setErrorMessage(
          "Ce code promo a atteint son nombre maximum d'utilisations.",
        );

        return;
      }

      const minimumAmount =
        Number(
          couponData.minimumAmount,
        ) || 0;

      if (
        subtotal
        < minimumAmount
      ) {
        setErrorMessage(
          `Ce code est valable à partir de ${minimumAmount.toFixed(2)} € d'achat.`,
        );

        return;
      }

      const currentUser =
        getStoredUser();

      const userEmail =
        currentUser?.email
        ?? "test@lyjy.fr";

      if (
        couponData.usedBy
        ?.includes(
          userEmail,
        )
      ) {
        setErrorMessage(
          "Vous avez déjà utilisé ce code promo.",
        );

        return;
      }

      setAppliedCoupon(
        couponData,
      );

      setInputCouponCode("");

      setSuccessMessage(
        "Code promo appliqué avec succès !",
      );

      window.setTimeout(
        () => {
          setSuccessMessage("");
        },
        3000,
      );
    } catch (
      error: unknown
    ) {
      setErrorMessage(
        `Erreur lors de l'application du code : ${getErrorMessage(error)}`,
      );
    }
  };

  const handleApplyGiftCard = async (
    event: React.FormEvent,
  ): Promise<void> => {
    event.preventDefault();

    setErrorMessage("");

    if (!inputGiftCode.trim()) {
      return;
    }

    const codeToSearch =
      inputGiftCode
        .toUpperCase()
        .trim();

    if (
      appliedGiftCards.some(
        giftCard =>
          giftCard.code
          === codeToSearch,
      )
    ) {
      setErrorMessage(
        "Cette carte cadeau est déjà appliquée dans votre panier.",
      );

      return;
    }

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) { setErrorMessage("Connectez-vous pour utiliser une carte cadeau."); return; }
      const response = await fetch("/api/gift-card/balance", {method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({code:codeToSearch})});
      const giftCardData = await response.json();
      if (!response.ok) { setErrorMessage(giftCardData.error || "Carte cadeau indisponible."); return; }

      if (
        giftCardData.isActive === false
        || giftCardData.remainingBalance <= 0
      ) {
        setErrorMessage(
          "Cette carte cadeau est épuisée ou inactive.",
        );

        return;
      }

      setAppliedGiftCards(
        previousGiftCards => [
          ...previousGiftCards,
          giftCardData,
        ],
      );

      setInputGiftCode("");

      setSuccessMessage(
        "Carte cadeau ajoutée !",
      );

      window.setTimeout(
        () => {
          setSuccessMessage("");
        },
        3000,
      );
    } catch (
      error: unknown
    ) {
      setErrorMessage(
        `Erreur carte cadeau : ${getErrorMessage(error)}`,
      );
    }
  };

  const removeAppliedCoupon = (): void => {
    setAppliedCoupon(null);
  };

  const removeAppliedGiftCard = (
    id: string,
  ): void => {
    setAppliedGiftCards(
      previousGiftCards =>
        previousGiftCards.filter(
          giftCard =>
            giftCard.id !== id,
        ),
    );
  };

  const couponMeetsMinimum =
    appliedCoupon
      ? (
          subtotal
          >= (
            Number(
              appliedCoupon.minimumAmount,
            )
            || 0
          )
        )
      : false;

  let discountAmount = 0;

  if (
    appliedCoupon
    && couponMeetsMinimum
  ) {
    if (appliedCoupon.discountType === "free_shipping") {
      discountAmount = 0;
    } else if (
      appliedCoupon.discountType
      === "percent"
    ) {
      discountAmount =
        (
          subtotal
          * appliedCoupon.discountValue
        ) / 100;
    } else {
      discountAmount =
        appliedCoupon.discountValue;
    }
  }

  discountAmount =
    Math.min(
      Math.max(
        discountAmount,
        0,
      ),
      subtotal,
    );

  const subtotalAfterPromo =
    Math.max(
      0,
      subtotal
      - discountAmount,
    );

  const totalGiftBalance =
    appliedGiftCards.reduce(
      (
        sum,
        giftCard,
      ) => (
        sum
        + giftCard.remainingBalance
      ),
      0,
    );

  const giftCardAmountUsed =
    Math.min(
      subtotalAfterPromo,
      totalGiftBalance,
    );

  const finalTotal =
    Math.max(
      0,
      subtotalAfterPromo
      - totalGiftBalance,
    ) + (hasShippableItems && !(appliedCoupon?.discountType === "free_shipping" && couponMeetsMinimum) ? shippingPrice : 0) + (giftPackaging ? 1 : 0);
  const loyaltyDiscountPoints = useLoyaltyPoints && auth.currentUser
    ? Math.min(loyaltyPoints, Math.round((subtotalAfterPromo - giftCardAmountUsed) * 100))
    : 0;
  const loyaltyDiscountAmount = loyaltyDiscountPoints / 100;
  const totalWithLoyalty = Math.max(0, finalTotal - loyaltyDiscountAmount);
  // Les points récompensent les articles achetés, hors frais de livraison et emballage.
  const loyaltyPointsEarned = Math.floor(Math.max(0, subtotalAfterPromo - loyaltyDiscountAmount));
  const surpriseGiftEligible = subtotalAfterPromo >= 200;

  const handleCheckout =
    async (): Promise<void> => {
      if (
        items.length === 0
        || isProcessing
      ) {
        return;
      }
      if (!acceptedTerms) { setErrorMessage("Veuillez accepter les CGV-CGU."); return; }
      if (!getStoredUser()) { router.push("/connexion?returnTo=/panier"); return; }
      setIsProcessing(true);
      setErrorMessage("");
      try {
        await auth.authStateReady();
        const token = await auth.currentUser?.getIdToken();
        if (!token) { setIsProcessing(false); router.push("/connexion?returnTo=/panier"); return; }
        const cartFingerprint = JSON.stringify({items, totalWithLoyalty, shippingMethodId, selectedServicePoint, giftPackaging, giftMessage, appliedCoupon, appliedGiftCards, useLoyaltyPoints});
        let savedRequest: { fingerprint?: string; id?: string } | null = null;
        try { savedRequest = JSON.parse(sessionStorage.getItem("lyjy_checkout_request") || "null"); } catch { sessionStorage.removeItem("lyjy_checkout_request"); }
        const requestId = savedRequest?.fingerprint === cartFingerprint && typeof savedRequest.id === "string" ? savedRequest.id : crypto.randomUUID();
        sessionStorage.setItem("lyjy_checkout_request", JSON.stringify({id: requestId, fingerprint: cartFingerprint}));
        const stripeResponse = await fetch("/api/stripe/checkout", {
          method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer "+token },
          body: JSON.stringify({ items:items.map(({id,quantity,options})=>({id:String(id),quantity,options})), expectedTotal:totalWithLoyalty,
            giftCodes:appliedGiftCards.map(card=>card.code),couponCode:appliedCoupon?.code,usePoints:useLoyaltyPoints,
            shippingMethodId: selectedShippingMethod ? String(selectedShippingMethod.id) : "",servicePoint:servicePoints.find(point=>String(point.id)===selectedServicePoint),
            giftPackaging,giftMessage,requestId })
        });
        const stripeSession = await stripeResponse.json();
        if (!stripeResponse.ok || !stripeSession.url) throw new Error(stripeSession.error || "Paiement Stripe indisponible");
        localStorage.setItem("lyjy_checkout_"+stripeSession.id, JSON.stringify(items));
        window.location.assign(stripeSession.url);
      } catch (error) {
        setErrorMessage(getErrorMessage(error));
        setIsProcessing(false);
      }
    };

  return (
    <main
      className={`min-h-screen flex flex-col font-sans px-6 py-6 md:px-16 ${
        isDayMode
          ? "bg-background text-stone-900"
          : "bg-background text-foreground"
      }`}
    >
      <header className="flex items-center justify-between border-b border-line pb-6 mb-10">
        <Link
          href="/boutique"
          className="text-xs uppercase tracking-widest text-muted hover:text-accent"
        >
          ← Boutique
        </Link>

        <h1 className="text-lg font-serif tracking-[0.2em] text-accent">
          Votre Panier
        </h1>

        <button
          type="button"
          onClick={
            toggleDayMode
          }
          className="text-xs tracking-widest uppercase text-muted"
        >
          {isDayMode
            ? "Nuit"
            : "Jour"}
        </button>
      </header>

      {successMessage && (
        <div className="bg-green-500/15 border border-green-500/30 text-green-400 text-xs p-4 mb-6">
          {successMessage}
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-500/15 border border-red-500/30 text-red-400 text-xs p-4 mb-6">
          {errorMessage}
        </div>
      )}

      <div className="max-w-6xl mx-auto w-full grid grid-cols-1 md:grid-cols-3 gap-10">
        <div className="md:col-span-2 space-y-6">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <ShoppingBag className="w-12 h-12 mx-auto text-stone-600" />

              <p className="text-xs tracking-widest uppercase text-muted">
                Votre panier est vide.
              </p>

              <Link
                href="/boutique"
                className="inline-block border border-[#C4A77D] text-accent px-6 py-3 text-xs uppercase"
              >
                Explorer
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-stone-800">
              {items.map(
                (
                  item,
                  index,
                ) => (
                  <div
                    key={`${item.id}-${index}`}
                    className="py-4 flex justify-between items-start text-xs"
                  >
                    <div className="space-y-1">
                      <h3 className="font-serif text-sm text-accent">
                        {item.name}
                      </h3>

                      <p className="text-muted">
                        Quantité : {item.quantity}
                      </p>

                      {item.options && (
                        <div className="mt-2 text-[11px] space-y-0.5 border-l-2 border-[#C4A77D] pl-2 py-0.5 text-muted">
                          {item.options.variant && (
                            <p>
                              <span className="text-muted uppercase">
                                Couleur / lettre :
                              </span>{" "}
                              {item.options.variant}
                            </p>
                          )}
                          {item.options.formule && (
                            <p>
                              <span className="text-muted uppercase">
                                Formule :
                              </span>{" "}

                              {item.options.formule}
                            </p>
                          )}

                          {item.options.finition && (
                            <p>
                              <span className="text-muted uppercase">
                                Finition :
                              </span>{" "}

                              {item.options.finition}
                            </p>
                          )}

                          {item.options.categories
                            && item.options.categories.length > 0 && (
                            <p>
                              <span className="text-muted uppercase">
                                Choix :
                              </span>{" "}

                              {item.options.categories.join(
                                ", ",
                              )}
                            </p>
                          )}

                          {item.options.giftCard && (
                            <>
                              <p>
                                <span className="text-muted uppercase">
                                  Format :
                                </span>{" "}

                                {item.options.deliveryType
                                  === "physical"
                                  ? "Carte physique par courrier"
                                  : "Carte virtuelle par e-mail"}
                              </p>

                              <p>
                                <span className="text-muted uppercase">
                                  Montant :
                                </span>{" "}

                                {item.options.amount} €
                              </p>

                              <p>
                                <span className="text-muted uppercase">
                                  Pour :
                                </span>{" "}

                                {item.options.recipientName}

                                {item.options.recipientEmail
                                  ? ` (${item.options.recipientEmail})`
                                  : ""}
                              </p>

                              <p>
                                <span className="text-muted uppercase">
                                  De :
                                </span>{" "}

                                {item.options.senderName}
                              </p>

                              {item.options.message && (
                                <p>
                                  <span className="text-muted uppercase">
                                    Message :
                                  </span>{" "}

                                  {item.options.message}
                                </p>
                              )}

                              {item.options.deliveryType
                                === "physical"
                                && item.options.shippingAddress && (
                                <p>
                                  <span className="text-muted uppercase">
                                    Expédition :
                                  </span>{" "}

                                  {item.options.shippingAddress.street}

                                  {item.options.shippingAddress.complement
                                    ? `, ${item.options.shippingAddress.complement}`
                                    : ""}

                                  ,{" "}

                                  {item.options.shippingAddress.postalCode}{" "}

                                  {item.options.shippingAddress.city}

                                  {item.options.shippingAddress.country
                                    ? `, ${item.options.shippingAddress.country}`
                                    : ""}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-6">
                      <div className="flex items-center border border-line"><button type="button" onClick={() => item.quantity > 1 ? updateQuantity(item.id, item.quantity - 1, item.options) : removeItem(item.id, item.options)} className="px-2 text-accent">−</button><span className="px-2">{item.quantity}</span><button type="button" onClick={() => updateQuantity(item.id, item.quantity + 1, item.options)} className="px-2 text-accent">+</button></div>
                      <span>
                        {(
                          item.price
                          * item.quantity
                        ).toFixed(2)} €
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          removeItem(
                            item.id,
                            item.options,
                          )
                        }
                        className="text-muted hover:text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ),
              )}
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="space-y-6">
            <div className="p-6 border border-line space-y-4 text-xs">
              <h3 className="font-serif text-accent uppercase">
                Avantages
              </h3>

              {!appliedCoupon ? (
                <form
                  onSubmit={
                    handleApplyCoupon
                  }
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    placeholder="Code Promo"
                    value={
                      inputCouponCode
                    }
                    onChange={
                      event =>
                        setInputCouponCode(
                          event.target.value,
                        )
                    }
                    className="w-full p-2 border border-line bg-transparent uppercase"
                  />

                  <button
                    type="submit"
                    className="bg-[#C4A77D] text-black px-4 uppercase font-medium"
                  >
                    OK
                  </button>
                </form>
              ) : (
                <div
                  className={`flex justify-between items-center p-2 border ${
                    couponMeetsMinimum
                      ? "bg-[#C4A77D]/10 border-[#C4A77D]/30"
                      : "bg-red-500/10 border-red-500/30"
                  }`}
                >
                  <span
                    className={
                      couponMeetsMinimum
                        ? "text-[#C4A77D] font-mono"
                        : "text-red-400"
                    }
                  >
                    PROMO : {appliedCoupon.code}

                    {!couponMeetsMinimum
                      && ` — minimum ${(Number(appliedCoupon.minimumAmount) || 0).toFixed(2)} €`}
                  </span>

                  <button
                    type="button"
                    onClick={
                      removeAppliedCoupon
                    }
                    className="text-muted hover:text-red-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {!auth.currentUser && !referralCode && (
                <form onSubmit={handleApplyReferralCode} className="flex gap-2 pt-2">
                  <input type="text" placeholder="Code de parrainage (nouveau client)" value={referralCodeInput} onChange={event => setReferralCodeInput(event.target.value)} className="w-full p-2 border border-line bg-transparent uppercase" />
                  <button type="submit" className="border border-[#C4A77D] text-accent px-4 uppercase font-medium">OK</button>
                </form>
              )}
              {referralCode && <p className="border border-green-500/30 bg-green-500/10 p-2 text-green-400">Parrainage enregistré : {referralCode.code}</p>}

              <form
                onSubmit={
                  handleApplyGiftCard
                }
                className="flex gap-2 pt-2"
              >
                <input
                  type="text"
                  placeholder="Carte Cadeau"
                  value={
                    inputGiftCode
                  }
                  onChange={
                    event =>
                      setInputGiftCode(
                        event.target.value,
                      )
                  }
                  className="w-full p-2 border border-line bg-transparent uppercase"
                />

                <button
                  type="submit"
                  className="bg-stone-800 text-accent px-3 uppercase"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </form>

              {appliedGiftCards.map(
                giftCard => (
                  <div
                    key={giftCard.id}
                    className="flex justify-between items-center bg-inset p-2 border border-line"
                  >
                    <div>
                      <span className="font-mono text-green-400">
                        {giftCard.code}
                      </span>

                      <span className="block text-[10px] text-muted">
                        Solde : {giftCard.remainingBalance.toFixed(2)} €
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        removeAppliedGiftCard(
                          giftCard.id,
                        )
                      }
                      className="text-muted hover:text-red-400"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ),
              )}
            </div>

            <div className="p-6 border border-line space-y-4 text-xs">
              <h3 className="font-serif text-accent uppercase border-b border-line pb-2">
                Résumé
              </h3>

              <div className="space-y-2">
                <div className="flex justify-between">
                  <span>
                    Sous-total
                  </span>

                  <span>
                    {subtotal.toFixed(2)} €
                  </span>
                </div>

                {appliedCoupon
                  && couponMeetsMinimum && (
                  <div className="flex justify-between text-accent">
                    <span>
                      Réduction
                    </span>

                    <span>
                      -{discountAmount.toFixed(2)} €
                    </span>
                  </div>
                )}

                {appliedGiftCards.length > 0 && (
                  <div className="flex justify-between text-green-400">
                    <span>
                      Cartes cadeaux
                    </span>

                    <span>
                      -{giftCardAmountUsed.toFixed(2)} €
                    </span>
                  </div>
                )}

                {auth.currentUser && loyaltyPoints > 0 && (
                  <label className="flex items-start gap-2 border-t border-line pt-3 text-accent">
                    <input type="checkbox" checked={useLoyaltyPoints} onChange={e => setUseLoyaltyPoints(e.target.checked)} />
                    <span>Convertir mes {loyaltyPoints} points en {(loyaltyPoints / 100).toFixed(2)} € de réduction (1 point = 0,01 €)</span>
                  </label>
                )}
                <div className="border border-[#C4A77D]/30 bg-[#C4A77D]/5 p-3 text-sm text-accent">✨ Votre achat va vous rapporter <strong>{loyaltyPointsEarned} point(s)</strong>.</div>

                {!hasShippableItems && <div className="border-t border-line pt-3 text-green-400">Carte cadeau virtuelle : livraison par e-mail offerte</div>}
                {hasShippableItems && shippingMethods.length > 0 && <label className="block border-t border-line pt-3">Livraison ({totalWeight} g)
                  <select value={selectedShippingMethod ? String(selectedShippingMethod.id) : ""} onChange={e => { setShippingMethodId(e.target.value); setSelectedServicePoint(""); setServicePoints([]); }} className="w-full mt-2 p-2 bg-background border border-line">
                    <option value="">Choisir un transporteur</option>
                    {simplifiedShippingMethods.map(method => <option key={method.id} value={method.id}>{method.displayName}</option>)}
                  </select>
                </label>}
                {hasShippableItems && shippingPrice > 0 && appliedCoupon?.discountType === "free_shipping" && couponMeetsMinimum ? (
                  <div className="flex justify-between text-green-400"><span>Livraison</span><span>Offerte</span></div>
                ) : hasShippableItems && shippingPrice > 0 ? (
                  <div className="flex justify-between"><span>Livraison</span><span>{shippingPrice.toFixed(2)} €</span></div>
                ) : null}
                <div className="border-t border-line pt-3 space-y-2"><label className="flex items-center gap-2"><input type="checkbox" checked={giftPackaging} onChange={e => setGiftPackaging(e.target.checked)} /> Emballage cadeau + carte (+1,00 €)</label>{giftPackaging && <textarea value={giftMessage} onChange={e => setGiftMessage(e.target.value.slice(0, 300))} placeholder="Message à écrire sur la carte" className="w-full p-2 bg-background border border-line" />}</div>
                {giftPackaging && <div className="flex justify-between"><span>Emballage cadeau + carte</span><span>1,00 €</span></div>}
                {surpriseGiftEligible && <div className="border border-green-500/30 bg-green-500/10 p-2 text-green-400">🎁 Cadeau surprise privilège offert (commande de 200 € ou plus, hors livraison)</div>}
                {needsServicePoint && <div className="border-t border-line pt-3 space-y-2"><span className="block">Trouver un relais près de chez vous</span><div className="flex gap-2"><input value={postalCode} onChange={e => setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder="Code postal" className="w-full p-2 bg-background border border-line" /><button type="button" onClick={searchServicePoints} disabled={searchingPoints} className="px-3 bg-[#C4A77D] text-black">{searchingPoints ? "..." : "Rechercher"}</button></div>{servicePoints.length > 0 && <select value={selectedServicePoint} onChange={e => setSelectedServicePoint(e.target.value)} className="w-full p-2 bg-background border border-line"><option value="">Sélectionner un relais</option>{servicePoints.slice(0, 10).map(point => <option key={point.id} value={point.id}>{point.name} — {point.postal_code} {point.city} ({point.carrier})</option>)}</select>}</div>}

                <div className="pt-3 border-t border-line flex justify-between text-sm font-serif text-accent">
                  <span>
                    Total
                  </span>

                  <span>
                    {totalWithLoyalty.toFixed(2)} €
                  </span>
                </div>
              </div>

              <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" checked={acceptedTerms} onChange={e => setAcceptedTerms(e.target.checked)} required /> J’accepte les <Link href="/cgv-cgu" className="text-accent underline">CGV-CGU</Link>.</label>
              <button
                type="button"
                onClick={
                  handleCheckout
                }
                disabled={
                  isProcessing
                }
                className="w-full bg-[#C4A77D] text-black py-3 uppercase tracking-widest font-medium disabled:opacity-50"
              >
                {isProcessing
                  ? "Traitement..."
                  : "Payer la commande"}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default CartPage;
