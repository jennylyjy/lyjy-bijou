"use client";
import ParcelTracking from "../components/ParcelTracking";
import NextImage from "next/image";

import { Fragment, useState, useEffect } from "react";
import {
  Sun, Moon, Shield, Trash2, Check, Package, Clock,
  Send, CheckCircle2, FileText, X, Plus, Eye, EyeOff, Edit, LogOut, Truck,
  Tag, TrendingUp, AlertTriangle, Euro, Calendar, Users, Wand2, Gift, Sparkles, Settings, ChevronDown, ChevronUp
} from "lucide-react";
import { useThemeStore } from "../../store/useThemeStore";
import { db, storage, auth } from "../../lib/firebase";
import {
  collection, addDoc, doc, updateDoc, deleteDoc, onSnapshot, query, orderBy, getDocs, setDoc, getDoc, writeBatch, runTransaction, increment
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { signInWithEmailAndPassword, onIdTokenChanged, signOut, User } from "firebase/auth";
import CatalogTaxonomyManager from "@/components/CatalogTaxonomyManager";
import { CatalogTaxonomy, defaultCatalogTaxonomy } from "@/lib/catalogTaxonomy";
import { hasAdminAccess } from "@/lib/adminAuthorization";
import AdminLoginPanel from "@/components/admin/AdminLoginPanel";
import AdminTutorial from "@/components/admin/AdminTutorial";

interface CashItem {
  key: string;
  articleId: string;
  title: string;
  ref: string;
  category: string;
  price: number;
  quantity: number;
  variantLabel: string;
  variantSize: string;
  manual?: boolean;
}
interface CatalogVariant {
  ref?: string;
  label?: string;
  name?: string;
  size?: string;
  quantity?: number;
  isAvailable?: boolean;
  imageUrl?: string;
  file?: File | null;
  barcode?: string;
  ean?: string;
  code?: string;
}
type EditingVariant = Omit<CatalogVariant, "quantity"> & { quantity?: number | string };
interface CatalogArticle {
  id: string;
  title: string;
  ref?: string;
  category?: string;
  price?: number;
  finalPrice?: number;
  purchasePrice?: number;
  reduction?: number;
  quantity?: number;
  imageUrl?: string;
  imageUrls?: string[];
  variants?: CatalogVariant[];
  isAvailable?: boolean;
  isCustomGiftCard?: boolean;
  isAdvent?: boolean;
  barcode?: string;
  ean?: string;
  code?: string;
  adventConfig?: { options?: { label?: string }[]; categories?: string[]; boxCount?: number; finish?: string };
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  weight?: number;
  size?: string;
  subcategory?: string;
  theme?: string;
  color?: string;
  giftCardConfig?: { minAmount?: number; maxAmount?: number };
}
type EditingArticle = Omit<CatalogArticle, "price" | "purchasePrice" | "reduction" | "quantity" | "weight" | "variants" | "giftCardConfig"> & {
  price?: number | string;
  purchasePrice?: number | string;
  reduction?: number | string;
  quantity?: number | string;
  weight?: number | string;
  variants?: EditingVariant[];
  giftCardConfig?: { minAmount?: number | string; maxAmount?: number | string };
};
interface InventoryRow {
  key: string;
  article: CatalogArticle;
  variant: CatalogVariant | null;
  index: number;
  title: string;
  ref: string;
  quantity: number;
  price: number;
}
interface CodeItem {
  id: string;
  title: string;
  ref: string;
  label: string;
  imageUrl?: string;
  quantity: number;
}
interface CashSale {
  ticketNumber: string;
  items: CashItem[];
  total: number;
  paymentMethod: string;
  amountReceived: number;
  change: number;
  createdAt: string;
}
interface CashSession {
  status: "closed" | "open" | "paused";
  code?: string;
  openingCash?: number;
  openingCounts?: Record<string, number>;
  openedAt?: string;
  pausedAt?: string;
  resumedAt?: string;
  closedAt?: string;
  finalCash?: number;
  expectedCash?: number;
}
interface CashCustomer {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  loyaltyPoints?: number;
  pending?: boolean;
  addressDetails?: { postalCode?: string };
}
interface Customer {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  clientEmail?: string;
  phone?: string;
  address?: string;
  postalCode?: string;
  addressDetails?: { street?: string; complement?: string; postalCode?: string; city?: string; country?: string };
  loyaltyPoints?: number | string;
  referralCode?: string;
  referralUses?: number | string;
}
interface OrderItem {
  id?: string;
  name?: string;
  title?: string;
  price?: number | string;
  quantity?: number;
  ref?: string;
  variantLabel?: string;
  variantSize?: string;
  options?: { giftCard?: boolean; deliveryType?: string; recipientName?: string; recipientEmail?: string; senderName?: string; message?: string; amount?: number; shippingAddress?: OrderAddress; [key: string]: unknown };
}
interface OrderAddress { street?: string; complement?: string; postalCode?: string; city?: string; country?: string }
interface AdminOrder {
  docId: string;
  id?: string;
  userId?: string;
  source?: string;
  status?: string;
  clientName?: string;
  clientEmail?: string;
  email?: string;
  total?: number | string;
  date?: string;
  createdAt?: string | { seconds?: number; toDate?: () => Date };
  items?: OrderItem[];
  cartItems?: OrderItem[];
  address?: OrderAddress | string;
  addressDetails?: OrderAddress;
  shippingAddress?: OrderAddress;
  carrier?: string;
  trackingNumber?: string;
  shippingEmailSentAt?: string;
  deliveryEmailSentAt?: string;
  giftCardAmount?: number;
  giftCardsUsed?: string[];
  giftCardsCreated?: { deliveryType?: string; code?: string; amount?: number; recipientName?: string; shippingAddress?: OrderAddress }[];
  giftPackaging?: { enabled?: boolean; message?: string };
  surpriseGift?: { included?: boolean; threshold?: number };
  shipping?: { methodName?: string; servicePointId?: string; servicePoint?: { name?: string; street?: string; house_number?: string; postal_code?: string; city?: string } };
  referrerUid?: string;
  sessionId?: string;
  paymentMethod?: string;
  ticketNumber?: string;
}
interface CashClosure {
  id: string;
  closedAt?: string;
  openingCash?: number;
  finalCash?: number;
  expectedCash?: number;
  total?: number;
  byMethod?: Record<string, number>;
  sales?: AdminOrder[];
}
interface VirtualAdventCalendarRecord { id: string; title?: string; startDate?: string; endDate?: string }
interface GiftCard {
  id: string;
  code: string;
  initialAmount: number;
  remainingBalance: number;
  isActive: boolean;
}
interface Coupon {
  id: string;
  code: string;
  discountType?: string;
  discountValue?: number;
  currentUses?: number;
  maxUses?: number;
  expirationDate?: string;
}
interface ContactMessage {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  message?: string;
  orderNumber?: string;
  status?: string;
  createdAt?: string;
}
interface StockMovement {
  id: string;
  articleId?: string;
  articleTitle?: string;
  reference?: string;
  type?: string;
  quantity?: number;
  reason?: string;
  createdAt?: string;
}
interface ReturnRequest {
  id: string;
  clientName?: string;
  orderId?: string;
  reason?: string;
  status?: string;
  total?: number;
  createdAt?: string;
}
interface Mailbox { id: string; email: string }
interface ExternalMessage {
  id: string;
  uid: number;
  mailbox: string;
  subject: string;
  from: string;
  body: string;
  date?: string;
}

const formatCatalogRef = (value: unknown) => String(value || "").replace(/^LYJY[-_]?/i, "").replace(/[^0-9]/g, "");
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Erreur inconnue";
const code39Patterns: Record<string, string> = { "0":"101001101101", "1":"110100101011", "2":"101100101011", "3":"110110010101", "4":"101001101011", "5":"110100110101", "6":"101100110101", "7":"101001011011", "8":"110100101101", "9":"101100101101", "*":"100101101101" };
const barcodeSvg = (value: string) => {
  const pattern = `*${value}*`.split("").map(char => code39Patterns[char] || "").join("0");
  const width = pattern.length * 3 + 40;
  const rects = pattern.split("").map((bar, index) => bar === "1" ? `<rect x="${20 + index * 3}" y="10" width="3" height="90"/>` : "").join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="130" viewBox="0 0 ${width} 130"><rect width="100%" height="100%" fill="white"/><g fill="black">${rects}</g><text x="${width / 2}" y="120" text-anchor="middle" font-family="Arial" font-size="16">${value}</text></svg>`;
};

async function adminPost(url: string, init: RequestInit) {
  const user = auth.currentUser;
  if (!user) throw new Error("Session administrateur expirée.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + await user.getIdToken());
  return fetch(url, { ...init, headers });
}

  const getOrderDateMs = (order: AdminOrder) => {
    const value = order?.createdAt || order?.date;
    if (typeof value === "object" && value?.toDate) return value.toDate().getTime();
    if (typeof value === "object" && typeof value?.seconds === "number") return value.seconds * 1000;
    const parsed = new Date(typeof value === "string" ? value : 0).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  };

function AdminPage() {
  const { isDayMode, toggleDayMode } = useThemeStore();

  // AUTHENTIFICATION
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [adminAllowed, setAdminAllowed] = useState(false);
  const [statsSince, setStatsSince] = useState(0);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  // NAV ET DONNÉES
  const [activeTab, setActiveTab] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("desktop") === "caisse" ? "cashier" : "orders");
  const [orderSubTab, setOrderSubTab] = useState("preparing");
  const [users, setUsers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [articles, setArticles] = useState<CatalogArticle[]>([]);
  const [dashboardSync, setDashboardSync] = useState({ stock: "loading", orders: "loading" });
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [giftCards, setGiftCards] = useState<GiftCard[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [stockMovementSearch, setStockMovementSearch] = useState("");
  const [stockMovementFrom, setStockMovementFrom] = useState("");
  const [stockMovementTo, setStockMovementTo] = useState("");
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>([]);
  const [statsFrom, setStatsFrom] = useState("");
  const [statsTo, setStatsTo] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState(2);
  const [successMessage, setSuccessMessage] = useState("");
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<AdminOrder | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [contactRecipients, setContactRecipients] = useState<string[]>(["contact-lyjy@lyjy.fr"]);
  const [contactTo, setContactTo] = useState("contact-lyjy@lyjy.fr");
  const [contactSubject, setContactSubject] = useState("");
  const [contactMessage, setContactMessage] = useState("");
  const [contactStatus, setContactStatus] = useState("");
  const [selectedClientEmails, setSelectedClientEmails] = useState<string[]>([]);
  const [manualOrder, setManualOrder] = useState({ clientName: "", clientEmail: "", address: { street: "", complement: "", postalCode: "", city: "", country: "France" }, itemName: "Cadeau LYJY", quantity: "1", total: "0", sendConfirmation: true });
  const [manualOrderClientSearch, setManualOrderClientSearch] = useState("");
  const [manualOrderStatus, setManualOrderStatus] = useState("");
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryCounts, setInventoryCounts] = useState<Record<string, string>>({});
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [mailboxEmail, setMailboxEmail] = useState("");
  const [mailboxPassword, setMailboxPassword] = useState("");
  const [mailboxStatus, setMailboxStatus] = useState("");
  const [externalMessages, setExternalMessages] = useState<ExternalMessage[]>([]);
  const [selectedExternalMessage, setSelectedExternalMessage] = useState<ExternalMessage | null>(null);

  // MODALE D'EXPÉDITION
  const [shippingOrder, setShippingOrder] = useState<AdminOrder | null>(null);
  const [carrier, setCarrier] = useState("Colissimo");
  const [trackingNumber, setTrackingNumber] = useState("");

  // CODES PROMO (ENRICHI)
  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState("percent");
  const [promoValue, setPromoValue] = useState("");
  const [promoMaxUses, setPromoMaxUses] = useState("");
  const [promoExpiration, setPromoExpiration] = useState("");

  // CARTES CADEAUX
  const [gcCode, setGcCode] = useState("");
  const [gcAmount, setGcAmount] = useState("");
  const [customGiftCardTitle, setCustomGiftCardTitle] = useState("Carte Cadeau LYJY Sur-Mesure");
  const [customGiftCardDescription, setCustomGiftCardDescription] = useState("Offrez le montant de votre choix accompagné d'un message personnalisé.");
  const [customGiftCardMinAmount, setCustomGiftCardMinAmount] = useState("10");
  const [customGiftCardMaxAmount, setCustomGiftCardMaxAmount] = useState("500");
  const [isSubmittingCustomGiftCard, setIsSubmittingCustomGiftCard] = useState(false);

  // CRÉATION & ÉDITION D'ARTICLE (MULTIPLE PHOTOS)
  const [articleTitle, setArticleTitle] = useState("");
  const [articleDescription, setArticleDescription] = useState("");
  const [articleSeoTitle, setArticleSeoTitle] = useState("");
  const [articleSeoDescription, setArticleSeoDescription] = useState("");
  const [articlePrice, setArticlePrice] = useState("");
  const [articlePurchasePrice, setArticlePurchasePrice] = useState("");
  const [articleReduction, setArticleReduction] = useState("0");
  const [articleQuantity, setArticleQuantity] = useState("");
  const [articleWeight, setArticleWeight] = useState("");
  const [articleSize, setArticleSize] = useState("");
  const [articleCategory, setArticleCategory] = useState("");
  const [articleSubcategory, setArticleSubcategory] = useState("");
  const [articleTheme, setArticleTheme] = useState("");
  const [articleColor, setArticleColor] = useState("");
  const [catalogTaxonomy, setCatalogTaxonomy] = useState<CatalogTaxonomy>(defaultCatalogTaxonomy);
  const [articleImageFiles, setArticleImageFiles] = useState<FileList | null>(null);
  const [articleVariants, setArticleVariants] = useState<{ label: string; size: string; file: File | null; quantity: string }[]>([]);
  const [articleFilterCategory, setArticleFilterCategory] = useState("all");
  const [articleSearchRef, setArticleSearchRef] = useState("");
  const [expandedArticleIds, setExpandedArticleIds] = useState<string[]>([]);
  const [codeSearch, setCodeSearch] = useState("");
  const [isSubmittingArticle, setIsSubmittingArticle] = useState(false);
  const [cashSearch, setCashSearch] = useState("");
  const [cashBarcode, setCashBarcode] = useState("");
  const [cashCategory, setCashCategory] = useState("all");
  const [cashCart, setCashCart] = useState<CashItem[]>([]);
  const [cashPaymentMethod, setCashPaymentMethod] = useState("Espèces");
  const [cashAmountReceived, setCashAmountReceived] = useState("");
  const [cashPaymentOpen, setCashPaymentOpen] = useState(false);
  const [lastCashSale, setLastCashSale] = useState<CashSale | null>(null);
  const [cashTicketEmail, setCashTicketEmail] = useState("");
  const [isCashSubmitting, setIsCashSubmitting] = useState(false);
  const [cashSession, setCashSession] = useState<CashSession>({ status: "closed" });
  const [cashDialog, setCashDialog] = useState<"open" | "pause" | "close" | null>(null);
  const [cashDialogStep, setCashDialogStep] = useState<"code" | "count">("code");
  const [cashDialogCode, setCashDialogCode] = useState("");
  const [cashDialogCounts, setCashDialogCounts] = useState<Record<string, number>>({});
  const [manualDialog, setManualDialog] = useState(false);
  const [manualTitle, setManualTitle] = useState("Divers");
  const [manualPrice, setManualPrice] = useState("");
  const [cashClosures, setCashClosures] = useState<CashClosure[]>([]);
  const [cashCustomer, setCashCustomer] = useState<CashCustomer | null>(null);
  const [cashCustomerSearch, setCashCustomerSearch] = useState("");
  const [cashCustomerResults, setCashCustomerResults] = useState<CashCustomer[]>([]);
  const [cashCustomerDialog, setCashCustomerDialog] = useState(false);
  const [cashNewCustomer, setCashNewCustomer] = useState({ firstName: "", lastName: "", email: "", phone: "", street: "", postalCode: "", city: "" });
  const [cashCustomerWantsAccount, setCashCustomerWantsAccount] = useState<boolean | null>(null);
  const [cashCustomerSaving, setCashCustomerSaving] = useState(false);
  const [cashCustomerPrompt, setCashCustomerPrompt] = useState(false);
  const [cashLoyaltyPointsUsed, setCashLoyaltyPointsUsed] = useState(0);

  const [editingArticle, setEditingArticle] = useState<EditingArticle | null>(null);
  const [editImageFiles, setEditImageFiles] = useState<FileList | null>(null);

  // CALENDRIER DE L'AVENT
  const [adventTitle, setAdventTitle] = useState("Calendrier de l'Avent Sur-Mesure");
  const [adventPrice, setAdventPrice] = useState("49.90");
  const [adventStock, setAdventStock] = useState("10");
  const [adventBoxCount, setAdventBoxCount] = useState<number>(24);
  const [adventFinish, setAdventFinish] = useState<string>("mixte");
  const [adventCategories, setAdventCategories] = useState<string[]>(["colliers", "bagues", "boucles", "bracelets"]);
  const [adventDescription, setAdventDescription] = useState("");
  const [adventImageFiles, setAdventImageFiles] = useState<FileList | null>(null);
  const [isSubmittingAdvent, setIsSubmittingAdvent] = useState(false);

  // NOUVEAU : SYSTÈME D'OPTIONS ACTIVABLES PAR CASES À COCHER POUR LE CALENDRIER
  const [adventOptions, setAdventOptions] = useState([
    { id: "giftWrap", label: "Emballage cadeau de luxe inclus", enabled: true },
    { id: "cert", label: "Certificat d'authenticité personnalisé", enabled: true },
    { id: "pouch", label: "Pochette en velours signée", enabled: false },
    { id: "express", label: "Option livraison prioritaire offerte", enabled: false }
  ]);

  // CONFIGURATION GLOBALE CALENDRIER DE L'AVENT (FIRESTORE SETTINGS)
  const [adventEnabled, setAdventEnabled] = useState(false);
  const [adventBasePrice, setAdventBasePrice] = useState("49.90");
  const [adventNoticeMessage, setAdventNoticeMessage] = useState("");
  const [isSavingAdventConfig, setIsSavingAdventConfig] = useState(false);

  // CALENDRIER DE L'AVENT VIRTUEL AVEC BONS DE RÉDUCTION
  const [virtualAdventTitle, setVirtualAdventTitle] = useState("Calendrier de l'Avent Virtuel");
  const [virtualAdventStartDate, setVirtualAdventStartDate] = useState("2026-12-01");
  const [virtualAdventEndDate, setVirtualAdventEndDate] = useState("2026-12-24");
  const [isSubmittingVirtualAdvent, setIsSubmittingVirtualAdvent] = useState(false);
  const [virtualAdventCalendars, setVirtualAdventCalendars] = useState<VirtualAdventCalendarRecord[]>([]);
  const [virtualAdventRewards, setVirtualAdventRewards] = useState(
    Array.from({ length: 24 }, (_, index) => ({
      day: index + 1,
      enabled: true,
      discountType: "percent",
      discountValue: "10",
      minimumAmount: "0",
      code: "",
    }))
  );

  // Fonction pour basculer l'état d'une option du calendrier
  const handleToggleAdventOption = (id: string) => {
    setAdventOptions(prev =>
      prev.map(opt => opt.id === id ? { ...opt, enabled: !opt.enabled } : opt)
    );
  };

  // Fonction utilitaire pour générer un code aléatoire
  const generateRandomCode = (prefix: string) => {
    const randomString = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `${prefix}-${randomString}`;
  };

  const handleUpdateVirtualReward = (
    day: number,
    field: "enabled" | "discountType" | "discountValue" | "minimumAmount" | "code",
    value: boolean | string
  ) => {
    setVirtualAdventRewards(rewards => rewards.map(reward =>
      reward.day === day ? { ...reward, [field]: value } : reward
    ));
  };

  useEffect(() => {
    if (cashSession?.status === "closed") localStorage.removeItem("lyjy_cash_session");
    else localStorage.setItem("lyjy_cash_session", JSON.stringify(cashSession));
  }, [cashSession]);

  useEffect(() => {
    if (!currentUser || !adminAllowed) return;
    return onSnapshot(doc(db, "settings", "cashRegister"), snapshot => {
      if (snapshot.exists()) setCashSession(snapshot.data() as CashSession);
    }, () => setSuccessMessage("Synchronisation de caisse indisponible sur cet appareil."));
  }, [currentUser, adminAllowed]);

  useEffect(() => {
    if (!currentUser || !adminAllowed) return;
    return onSnapshot(doc(db, "settings", "statistics"), snapshot => {
      setStatsSince(snapshot.exists() ? Number(snapshot.data().since) || 0 : 0);
    });
  }, [currentUser, adminAllowed]);
  useEffect(() => {
    let active = true;
    const unsubscribe = onIdTokenChanged(auth, async user => {
      setAdminAllowed(false);
      setAuthLoading(true);
      const token = await user?.getIdTokenResult().catch(() => null);
      if (!active || auth.currentUser !== user) return;
      setCurrentUser(user);
      setAdminAllowed(Boolean(token && hasAdminAccess(token.claims)));
      setAuthLoading(false);
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  // ÉCOUTE EN TEMPS RÉEL FIRESTORE
  useEffect(() => {
    if (!currentUser || !adminAllowed) return;

    const unsubArticles = onSnapshot(collection(db, "articles"), { includeMetadataChanges: true }, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }) as CatalogArticle);
      setArticles(list);
      setDashboardSync(previous => ({ ...previous, stock: snapshot.metadata.fromCache ? "cache" : "live" }));
    }, () => setDashboardSync(previous => ({ ...previous, stock: "error" })));

    // Include legacy orders without createdAt. Firestore orderBy excludes missing fields.
    const qOrders = collection(db, "orders");
    const unsubOrders = onSnapshot(qOrders, { includeMetadataChanges: true }, (snapshot) => {
      setOrders(snapshot.docs.map(record => ({ ...record.data(), docId: record.id }) as AdminOrder).sort((a, b) => getOrderDateMs(b) - getOrderDateMs(a)));
      setDashboardSync(previous => ({ ...previous, orders: snapshot.metadata.fromCache ? "cache" : "live" }));
    }, () => setDashboardSync(previous => ({ ...previous, orders: "error" })));

    const unsubUsers = onSnapshot(collection(db, "users"), (snapshot) => {
      setUsers(snapshot.docs.map(record => ({ ...record.data(), id: record.id }) as Customer));
    });

    const unsubCoupons = onSnapshot(collection(db, "coupons"), (snapshot) => {
      setCoupons(snapshot.docs.map(record => ({ ...record.data(), id: record.id }) as Coupon));
    });

    const unsubGiftCards = onSnapshot(collection(db, "giftCards"), (snapshot) => {
      setGiftCards(snapshot.docs.map(record => {
        const data = record.data();
        return { id: record.id, code: String(data.code || ""), initialAmount: Number(data.initialAmount) || 0, remainingBalance: Number(data.remainingBalance) || 0, isActive: data.isActive !== false };
      }));
    });
    const unsubStockMovements = onSnapshot(query(collection(db, "stockMovements"), orderBy("createdAt", "desc")), (snapshot) => {
      setStockMovements(snapshot.docs.map(record => ({ ...record.data(), id: record.id }) as StockMovement).slice(0, 200));
    }, () => setStockMovements([]));
    const unsubReturns = onSnapshot(query(collection(db, "returnRequests"), orderBy("createdAt", "desc")), (snapshot) => {
      setReturnRequests(snapshot.docs.map(record => ({ ...record.data(), id: record.id }) as ReturnRequest));
    }, () => setReturnRequests([]));
    const unsubInventorySettings = onSnapshot(doc(db, "settings", "inventory"), snapshot => {
      if (snapshot.exists()) setLowStockThreshold(Math.max(0, Number(snapshot.data().lowStockThreshold) || 0));
    });
    const unsubContactSettings = onSnapshot(doc(db, "settings", "contact"), snapshot => {
      if (!snapshot.exists()) return;
      const recipients = Array.isArray(snapshot.data().recipients) ? snapshot.data().recipients.filter((value: unknown): value is string => typeof value === "string") : [];
      if (recipients.length) { setContactRecipients(recipients); setContactTo(recipients[0]); }
    });
    const unsubContactMessages = onSnapshot(query(collection(db, "contactMessages"), orderBy("createdAt", "desc")), snapshot => {
      setContactMessages(snapshot.docs.map(messageDoc => ({ ...messageDoc.data(), id: messageDoc.id }) as ContactMessage));
    }, () => setContactMessages([]));

    const unsubVirtualAdvents = onSnapshot(collection(db, "virtualAdventCalendars"), (snapshot) => {
      setVirtualAdventCalendars(snapshot.docs.map(calendarDoc => ({ ...calendarDoc.data(), id: calendarDoc.id }) as VirtualAdventCalendarRecord));
    });

    const unsubCashClosures = onSnapshot(query(collection(db, "cashClosures"), orderBy("closedAt", "desc")), snapshot => {
      setCashClosures(snapshot.docs.map(closureDoc => ({ ...closureDoc.data(), id: closureDoc.id }) as CashClosure));
    }, () => setCashClosures([]));

    const unsubCatalogTaxonomy = onSnapshot(doc(db, "settings", "catalogTaxonomy"), snapshot => {
      if (!snapshot.exists()) return;
      const data = snapshot.data();
      setCatalogTaxonomy({
        categories: data.categories || [],
        subcategories: data.subcategories || [],
        themes: data.themes || [],
        colors: data.colors || [],
      });
    });

    // Chargement de la configuration globale de l'Avent depuis Firestore
    const fetchAdventConfig = async () => {
      try {
        const configDocRef = doc(db, "settings", "advent");
        const configSnap = await getDoc(configDocRef);
        if (configSnap.exists()) {
          const data = configSnap.data();
          setAdventEnabled(!!data.enabled);
          if (data.basePrice !== undefined) setAdventBasePrice(String(data.basePrice));
          if (data.noticeMessage !== undefined) setAdventNoticeMessage(data.noticeMessage);
        }
      } catch (err) {
        console.error("Erreur chargement configuration Avent :", err);
      }
    };
    fetchAdventConfig();

    return () => {
      unsubArticles();
      unsubOrders();
      unsubUsers();
      unsubCoupons();
      unsubGiftCards();
      unsubStockMovements();
      unsubReturns();
      unsubInventorySettings();
      unsubContactSettings();
      unsubContactMessages();
      unsubVirtualAdvents();
      unsubCashClosures();
      unsubCatalogTaxonomy();
    };
  }, [currentUser, adminAllowed]);

  const handleDeleteVirtualAdvent = async (id: string) => {
    if (!window.confirm("Supprimer ce calendrier virtuel ? Il ne sera plus visible par les clients.")) return;
    try {
      await deleteDoc(doc(db, "virtualAdventCalendars", id));
      setSuccessMessage("Calendrier virtuel supprimé.");
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch {
      alert("Impossible de supprimer le calendrier virtuel.");
    }
  };

  const renderCashSaleRow = (sale: AdminOrder) => {
    const escape = (value: unknown) => escapeExternalHtml(String(value ?? ""));
    const time = getOrderDateMs(sale);
    const items = (sale.items || []).map(item => `${escape(item.title || item.name || "Article")}${item.ref ? ` (${escape(item.ref)})` : ""} x${escape(item.quantity || 0)}`).join("<br>");
    return `<tr><td>${time ? new Date(time).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "—"}</td><td>${escape(sale.ticketNumber)}</td><td>${items}</td><td>${escape(sale.paymentMethod)}</td><td>${(Number(sale.total) || 0).toFixed(2)} €</td></tr>`;
  };

  const visibleStatsOrders = orders.filter(o =>
    !["cancelled", "cancel"].includes(o.status || "") && (!statsSince || getOrderDateMs(o) >= statsSince)
  );
  const onlineOrders = orders.filter(o => o.source !== "caisse");
  const clientEmailsFromOrders = Array.from(new Set([
    ...orders.map((order: AdminOrder) => String(order?.clientEmail || order?.email || "").trim().toLowerCase()),
    ...users.map((user: Customer) => String(user?.email || user?.clientEmail || "").trim().toLowerCase()),
  ].filter((email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))));
  const manualOrderClientResults = users.filter((user: Customer) => `${user.firstName || ""} ${user.lastName || ""} ${user.email || ""} ${user.addressDetails?.postalCode || user.postalCode || ""}`.toLowerCase().includes(manualOrderClientSearch.trim().toLowerCase())).slice(0, 8);

  const totalRevenue = visibleStatsOrders
    .reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  const getArticleStock = (article: CatalogArticle) => {
    if (Array.isArray(article.variants) && article.variants.length > 0) {
      return article.variants
        .filter((variant: CatalogVariant) => variant.isAvailable !== false)
        .reduce((total: number, variant: CatalogVariant) => total + Math.max(0, Number(variant.quantity) || 0), 0);
    }
    return Math.max(0, Number(article.quantity) || 0);
  };
  const adventArticles = articles.filter(a => a.isAdvent || a.category === "calendrier-avent");
  const adventCategoryAvailability = catalogTaxonomy.categories
    .filter(item => item.isVisible && item.id !== "calendrier-avent")
    .map(item => item.id)
    .map(category => {
      const availableStock = articles
        .filter(article =>
          !article.isAdvent &&
          article.category?.toLowerCase() === category.toLowerCase() &&
          article.isAvailable !== false
        )
        .reduce((total, article) => total + Math.max(0, Number(article.quantity) || 0), 0);

      return { category, availableStock, isAvailable: availableStock > 0 };
    });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
    } catch {
      setLoginError("Identifiants incorrects. Vérifiez l'e-mail et le mot de passe.");
    }
  };

  const handleLogout = () => {
    signOut(auth);
  };

  const handleDeleteUser = async (id: string) => {
    if (confirm("Supprimer cet utilisateur de la base ?")) {
      try {
        if (currentUser) {
          const token = await currentUser.getIdToken();
          const response = await fetch("/api/admin/delete-user", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ uid: id }),
          });
          if (!response.ok) throw new Error("auth-delete-failed");
        }
        await deleteDoc(doc(db, "users", id));
        setSuccessMessage("Utilisateur supprimé.");
        setTimeout(() => setSuccessMessage(""), 3000);
      } catch {
        alert("Erreur suppression utilisateur.");
      }
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode || (promoType !== "free_shipping" && !promoValue)) return;

    try {
      await addDoc(collection(db, "coupons"), {
        code: promoCode.toUpperCase().trim(),
        discountType: promoType,
        discountValue: promoType === "free_shipping" ? 0 : parseFloat(promoValue) || 0,
        maxUses: promoMaxUses ? parseInt(promoMaxUses) : null,
        currentUses: 0,
        usedBy: [],
        expirationDate: promoExpiration ? new Date(promoExpiration).toISOString() : null,
        isActive: true,
        createdAt: new Date().toISOString()
      });

      setSuccessMessage("Code promo configuré avec succès !");
      setPromoCode("");
      setPromoValue("");
      setPromoMaxUses("");
      setPromoExpiration("");
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (err: unknown) {
      alert("Erreur création code promo : " + errorMessage(err));
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    if (confirm("Supprimer ce code promo ?")) {
      try {
        await deleteDoc(doc(db, "coupons", id));
        setSuccessMessage("Code promo supprimé.");
        setTimeout(() => setSuccessMessage(""), 3000);
      } catch {
        alert("Erreur suppression du code promo.");
      }
    }
  };

  const handleAddGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gcCode || !gcAmount) return;

    try {
      const amount = parseFloat(gcAmount) || 0;
      await addDoc(collection(db, "giftCards"), {
        code: gcCode.toUpperCase().trim(),
        initialAmount: amount,
        remainingBalance: amount,
        isActive: true,
        createdAt: new Date().toISOString()
      });

      setSuccessMessage("Carte cadeau créée avec succès !");
      setGcCode("");
      setGcAmount("");
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (err: unknown) {
      alert("Erreur création carte cadeau : " + errorMessage(err));
    }
  };

  const handleDeleteGiftCard = async (giftCard: GiftCard) => {
    if (!giftCard?.id) return;
    if (!confirm(`Supprimer définitivement la carte cadeau ${giftCard.code} ?`)) return;

    try {
      await deleteDoc(doc(db, "giftCards", giftCard.id));
      setSuccessMessage(`Carte cadeau ${giftCard.code} supprimée.`);
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (error: unknown) {
      alert("Impossible de supprimer cette carte cadeau : " + errorMessage(error));
    }
  };

  // Sauvegarde de la configuration globale de l'Avent
  const handleSaveAdventGlobalConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingAdventConfig(true);
    try {
      await setDoc(doc(db, "settings", "advent"), {
        enabled: adventEnabled,
        basePrice: parseFloat(adventBasePrice) || 49.90,
        noticeMessage: adventNoticeMessage,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      setSuccessMessage("Configuration globale du Calendrier de l'Avent enregistrée !");
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (error: unknown) {
      alert("Erreur lors de la sauvegarde : " + errorMessage(error));
    } finally {
      setIsSavingAdventConfig(false);
    }
  };

  const handleCreateCustomGiftCardProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const minAmount = parseFloat(customGiftCardMinAmount) || 0;
    const maxAmount = parseFloat(customGiftCardMaxAmount) || 0;
    if (!customGiftCardTitle.trim() || minAmount <= 0 || maxAmount < minAmount) {
      alert("Vérifiez le titre et les montants minimum et maximum.");
      return;
    }

    setIsSubmittingCustomGiftCard(true);
    try {
      await addDoc(collection(db, "articles"), {
        ref: `LYJY-GIFT-${Math.floor(100000 + Math.random() * 900000)}`,
        title: customGiftCardTitle.trim(),
        description: customGiftCardDescription.trim(),
        price: minAmount,
        reduction: 0,
        finalPrice: minAmount,
        quantity: 999999,
        category: "cartes-cadeaux",
        isCustomGiftCard: true,
        giftCardConfig: { minAmount, maxAmount },
        imageUrl: "/logo.png",
        imageUrls: ["/logo.png"],
        isAvailable: true,
        createdAt: new Date().toISOString(),
      });
      setSuccessMessage("L'offre de carte cadeau sur-mesure est maintenant disponible dans la boutique !");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Erreur inconnue";
      alert("Erreur création de l'offre : " + message);
    } finally {
      setIsSubmittingCustomGiftCard(false);
    }
  };

  const handleCreateVirtualAdvent = async (e: React.FormEvent) => {
    e.preventDefault();

    const enabledRewards = virtualAdventRewards.filter(reward => reward.enabled);
    if (!virtualAdventTitle.trim() || !virtualAdventStartDate || !virtualAdventEndDate) {
      alert("Renseignez le titre et les dates du calendrier virtuel.");
      return;
    }
    if (new Date(virtualAdventEndDate) < new Date(virtualAdventStartDate)) {
      alert("La date de fin doit être postérieure à la date de début.");
      return;
    }
    if (enabledRewards.length === 0 || enabledRewards.some(reward => (parseFloat(reward.discountValue) || 0) <= 0)) {
      alert("Activez au moins une case et indiquez une réduction supérieure à zéro.");
      return;
    }
    if (enabledRewards.some(reward => (parseFloat(reward.minimumAmount) || 0) < 0)) {
      alert("Le montant minimum d'utilisation ne peut pas être négatif.");
      return;
    }
    const customCodes = enabledRewards
      .map(reward => reward.code.trim().toUpperCase())
      .filter(Boolean);
    if (new Set(customCodes).size !== customCodes.length || customCodes.some(code => coupons.some(coupon => coupon.code === code))) {
      alert("Un des codes saisis existe déjà. Modifiez-le ou laissez le champ vide pour générer un code automatique.");
      return;
    }

    setIsSubmittingVirtualAdvent(true);
    try {
      const batch = writeBatch(db);
      const calendarRef = doc(collection(db, "virtualAdventCalendars"));
      const normalizedRewards = enabledRewards.map(reward => ({
        ...reward,
        code: (reward.code.trim() || generateRandomCode(`AVENT${reward.day}`)).toUpperCase(),
        discountValue: parseFloat(reward.discountValue) || 0,
        minimumAmount: parseFloat(reward.minimumAmount) || 0,
      }));

      batch.set(calendarRef, {
        title: virtualAdventTitle.trim(),
        startDate: virtualAdventStartDate,
        endDate: virtualAdventEndDate,
        isActive: true,
        rewards: normalizedRewards,
        createdAt: new Date().toISOString(),
      });

      normalizedRewards.forEach(reward => {
        const couponRef = doc(collection(db, "coupons"));
        batch.set(couponRef, {
          code: reward.code,
          discountType: reward.discountType,
          discountValue: reward.discountValue,
          minimumAmount: reward.minimumAmount,
          maxUses: null,
          currentUses: 0,
          usedBy: [],
          expirationDate: `${virtualAdventEndDate}T23:59:59.999Z`,
          isActive: true,
          source: "virtual-advent",
          virtualAdventId: calendarRef.id,
          adventDay: reward.day,
          createdAt: new Date().toISOString(),
        });
      });

      await batch.commit();
      setVirtualAdventRewards(rewards => rewards.map(reward => ({ ...reward, code: "" })));
      setSuccessMessage(`Calendrier virtuel créé avec ${normalizedRewards.length} bons de réduction !`);
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Erreur inconnue";
      alert("Erreur création du calendrier virtuel : " + message);
    } finally {
      setIsSubmittingVirtualAdvent(false);
    }
  };

  // Annulation et Remboursement automatique sur les Cartes Cadeaux
  const handleCancelAndRefundOrder = async (order: AdminOrder) => {
    if ((Array.isArray(order.giftCardsUsed) && order.giftCardsUsed.length > 0) || Number(order.giftCardAmount) > 0) {
      if (!confirm(`Annuler la commande ${order.id} et recréditer les cartes cadeaux utilisées ? Le paiement bancaire reste à rembourser séparément.`)) return;
      try {
        const response = await adminPost("/api/admin/refund-gift-cards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId: order.docId }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setSuccessMessage(result.result === "already" ? "Les cartes cadeaux ont déjà été recréditées." : "Cartes cadeaux recréditées et commande annulée. Le paiement bancaire reste à rembourser séparément.");
      } catch (error) {
        alert(error instanceof Error ? error.message : "Remboursement impossible.");
      }
      return;
    }
    if (!confirm(`Voulez-vous marquer la commande ${order.id} comme annulée ? Le remboursement du paiement doit être effectué séparément.`)) return;

    try {
      const orderRef = doc(db, "orders", order.docId);
      await updateDoc(orderRef, { status: "cancelled" });

      setSuccessMessage(`Commande ${order.id} marquée comme annulée. Le paiement reste à rembourser séparément.`);
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (err: unknown) {
      alert("Erreur lors de l'annulation : " + errorMessage(err));
    }
  };
  const handleDeleteOrder = async (order: AdminOrder) => {
    if (!confirm(`Supprimer définitivement la commande ${order.id || ""} ?`)) return;
    try { await deleteDoc(doc(db, "orders", order.docId)); setSuccessMessage("Commande supprimée."); setTimeout(() => setSuccessMessage(""), 3000); } catch { alert("Impossible de supprimer la commande."); }
  };

  const handleUpdateOrderStatus = async (docId: string, newStatus: string, trackingInfo?: { carrier: string; trackingNumber: string }) => {
    try {
      const orderRef = doc(db, "orders", docId);
      const updateData: { status: string; carrier?: string; trackingNumber?: string } = { status: newStatus };
      if (trackingInfo) {
        updateData.carrier = trackingInfo.carrier;
        updateData.trackingNumber = trackingInfo.trackingNumber;
      }
      await updateDoc(orderRef, updateData);

      let mailFailed = false;
      if (newStatus === "sent" && trackingInfo) {
        const order = orders.find(o => o.docId === docId);
        if (order?.clientEmail && !order.shippingEmailSentAt) {
          await adminPost("/api/send-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              type: "SHIPPING_NOTIF",
              email: order.clientEmail,
              orderDetails: { id: order.id, ...trackingInfo }
            })
          }).then(response => { if (!response.ok) throw new Error(); return updateDoc(orderRef, { shippingEmailSentAt: new Date().toISOString() }); }).catch(() => { mailFailed = true; });
        }
      }

      if (newStatus === "delivered") {
        const order = orders.find(o => o.docId === docId);
        if (order?.clientEmail && !order.deliveryEmailSentAt) {
          await adminPost("/api/send-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "DELIVERY_NOTIF", email: order.clientEmail, orderDetails: { id: order.id } }) })
            .then(response => { if (!response.ok) throw new Error(); return updateDoc(orderRef, { deliveryEmailSentAt: new Date().toISOString() }); }).catch(() => { mailFailed = true; });
        }
      }

      setSuccessMessage(mailFailed ? "Statut enregistré. L’envoi de l’e-mail a échoué." : `Statut de la commande mis à jour : ${newStatus}`);
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (error) {
      console.error("Erreur mise à jour commande :", error);
      alert("Erreur lors de la mise à jour de la commande.");
    }
  };

  const createManualOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    const email = manualOrder.clientEmail.trim().toLowerCase();
    const quantity = Math.max(1, Number(manualOrder.quantity) || 1);
    const total = Math.max(0, Number(manualOrder.total) || 0);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !manualOrder.itemName.trim()) { setManualOrderStatus("Renseignez un e-mail client et le cadeau."); return; }
    setManualOrderStatus("Création de la commande…");
    const selectedUser = users.find(user => user.email?.toLowerCase() === email);
    const order = { ...(selectedUser ? { userId: selectedUser.id } : {}), id: `CMD-M-${Date.now().toString().slice(-8)}`, clientName: manualOrder.clientName.trim() || "Client", clientEmail: email, address: manualOrder.address, status: "preparing", total, subtotal: total, items: [{ name: manualOrder.itemName.trim(), title: manualOrder.itemName.trim(), quantity, price: total / quantity, options: { manualGift: true } }], source: "manual", isGift: true, createdAt: new Date().toISOString(), date: new Date().toLocaleDateString("fr-FR") };
    try { await addDoc(collection(db, "orders"), order); }
    catch { setManualOrderStatus("Impossible de créer la commande."); return; }
    let mailSent = true;
    if (manualOrder.sendConfirmation) { mailSent = await adminPost("/api/send-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "ORDER_CONFIRMATION", email, orderDetails: { ...order, id: order.id, attachPdf: false } }) }).then(response => response.ok).catch(() => false); }
    setManualOrderStatus(`Commande ${order.id} créée. ${mailSent ? "Disponible dans le compte client." : "Échec de l’envoi de confirmation."}`); setManualOrder(current => ({ ...current, clientName: "", clientEmail: "", address: { street: "", complement: "", postalCode: "", city: "", country: "France" }, itemName: "Cadeau LYJY", quantity: "1", total: "0" }));
  };

  const handleConfirmShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shippingOrder) return;

    const orderDocId = shippingOrder.docId || shippingOrder.id;
    if (!orderDocId) { alert("Cette commande n’a pas d’identifiant Firestore valide."); return; }
    await handleUpdateOrderStatus(orderDocId, "sent", {
      carrier,
      trackingNumber,
    });

    setShippingOrder(null);
    setTrackingNumber("");
    setCarrier("Colissimo");
  };

  const handleGenerateInvoice = (order: AdminOrder) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const escape = (value: unknown) => escapeExternalHtml(String(value ?? ""));
    const address = typeof order.address === "object" ? order.address : undefined;

    let itemsList = order.items || order.cartItems || [];
    if (itemsList.length === 0 && order.total) {
      itemsList = [{ name: "Commande globale", quantity: 1, price: order.total }];
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Bon de commande - ${escape(order.id)}</title>
          <style>
            @media print {
              body {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
                margin: 0;
                padding: 20px;
                background-color: #ffffff;
                color: #111111;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              }
              .no-print { display: none; }
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              padding: 40px;
              color: #111;
              background: #fff;
              max-width: 800px;
              margin: 0 auto;
            }
            .brand-header { display: flex; align-items: center; gap: 20px; margin-bottom: 30px; border-bottom: 2px solid #C4A77D; padding-bottom: 20px; }
            .brand-header img { width: 60px; height: 60px; object-fit: contain; }
            h1 { color: #C4A77D; font-family: serif; letter-spacing: 2px; margin: 0; font-size: 22px; }
            .header { display: flex; justify-content: space-between; margin-bottom: 40px; font-size: 13px; line-height: 1.6; }
            .header div { flex: 1; }
            .header div:last-child { text-align: right; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #e5e5e5; padding: 12px; text-align: left; font-size: 12px; vertical-align: top; }
            th { background: #f9f8f6; text-transform: uppercase; font-weight: 600; letter-spacing: 1px; color: #444; }
            .options-list { font-size: 10px; color: #666; margin-top: 4px; text-transform: uppercase; line-height: 1.4; }
            .total { text-align: right; margin-top: 30px; font-size: 16px; font-weight: bold; font-family: serif; color: #C4A77D; }
            .print-btn-container { text-align: center; margin-top: 40px; }
            .print-btn { background: #C4A77D; color: #000; border: none; padding: 12px 30px; font-size: 12px; text-transform: uppercase; letter-spacing: 2px; cursor: pointer; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="brand-header">
            <img src="/logo.png" alt="Logo LYJY" />
            <h1>LYJY ATELIER BIJOUX</h1>
          </div>
          <div class="header">
            <div>
              <strong>Bon de Commande :</strong> ${escape(order.id)}<br/>
              <strong>Date :</strong> ${escape(order.date || new Date().toLocaleDateString())}<br/>
              ${order.carrier ? `<strong>Transporteur :</strong> ${escape(order.carrier)}<br/>` : ''}
              ${order.shipping?.methodName ? `<strong>Livraison :</strong> ${escape(order.shipping.methodName)}<br/><strong>Type :</strong> ${order.shipping.servicePointId ? 'Point relais' : 'Domicile'}<br/>` : ''}
              ${order.shipping?.servicePoint ? `<strong>Relais :</strong> ${escape(order.shipping.servicePoint.name)}, ${escape(order.shipping.servicePoint.street)} ${escape(order.shipping.servicePoint.house_number)}, ${escape(order.shipping.servicePoint.postal_code)} ${escape(order.shipping.servicePoint.city)}<br/>` : ''}
              ${order.giftPackaging?.enabled ? `<strong>Emballage cadeau + carte :</strong> 1,00 €<br/><strong>Message :</strong> ${escape(order.giftPackaging.message || '(aucun message)')}<br/>` : ''}
              ${order.surpriseGift?.included ? `<strong>Cadeau surprise privilège :</strong> À ajouter au colis (offert dès ${escape(order.surpriseGift.threshold)} € hors livraison)<br/>` : ''}
              ${order.trackingNumber ? `<strong>N° Suivi :</strong> ${escape(order.trackingNumber)}<br/>` : ''}
            </div>
            <div>
              <strong>Client :</strong> ${escape(order.clientName || 'Client')}<br/>
              <strong>E-mail :</strong> ${escape(order.clientEmail || 'N/A')}<br/>
              <strong>Adresse de livraison :</strong><br/>
              ${escape(address?.street || order.addressDetails?.street || order.shippingAddress?.street || (typeof order.address === 'string' ? order.address : 'N/A'))}<br/>
              ${escape(address?.complement || order.addressDetails?.complement || order.shippingAddress?.complement)}<br/>
              ${escape(address?.postalCode || order.addressDetails?.postalCode || order.shippingAddress?.postalCode)} ${escape(address?.city || order.addressDetails?.city || order.shippingAddress?.city)}
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Article & Personnalisation</th>
                <th>Quantité</th>
                <th>Prix Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemsList.map((item: OrderItem) => {
                const optionsObj = item.options || {};
                const optionsHtml = Object.keys(optionsObj).length > 0
                  ? `<div class="options-list">${Object.entries(optionsObj).map(([k, v]) => `<div><strong>${escape(k)} :</strong> ${escape(v)}</div>`).join('')}</div>`
                  : '';

                const itemTotalPrice = typeof item.price === 'string'
                  ? item.price
                  : ((item.price || 0) * (item.quantity || 1)).toFixed(2) + ' €';

                return `
                  <tr>
                    <td>
                      <strong>${escape(item.name || item.title || 'Article')}</strong>
                      ${optionsHtml}
                    </td>
                    <td>${escape(item.quantity || 1)}</td>
                    <td>${escape(itemTotalPrice)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
          <div class="total">Total : ${escape(typeof order.total === 'number' ? order.total.toFixed(2) + ' €' : order.total)}</div>

          <div class="print-btn-container no-print">
            <button class="print-btn" onclick="window.print()">Imprimer / Enregistrer en PDF</button>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const parsedPrice = parseFloat(articlePrice) || 0;
  const parsedReduction = parseFloat(articleReduction) || 0;
  const calculatedFinalPrice = parsedPrice * (1 - parsedReduction / 100);

  // AJOUT D'UN ARTICLE AVEC MULTIPLES PHOTOS
  const handleAddArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!articleTitle || !articlePrice || !articleCategory) {
      alert("Veuillez remplir les champs obligatoires");
      return;
    }

    setIsSubmittingArticle(true);
    let imageUrls: string[] = ["/logo.png"];

    try {
      if (articleImageFiles && articleImageFiles.length > 0) {
        const uploadedUrls: string[] = [];
        for (let i = 0; i < articleImageFiles.length; i++) {
          const file = articleImageFiles[i];
          const storageRef = ref(storage, `articles/${crypto.randomUUID()}_${i}_${file.name}`);
          const snapshot = await uploadBytes(storageRef, file);
          const downloadUrl = await getDownloadURL(snapshot.ref);
          uploadedUrls.push(downloadUrl);
        }
        imageUrls = uploadedUrls;
      }

      const generatedRef = `${Math.floor(100000 + Math.random() * 900000)}`;
      const variants: { ref: string; label: string; size: string; imageUrl: string; quantity: number; isAvailable: boolean }[] = [];
      for (let i = 0; i < articleVariants.length; i++) {
        const variant = articleVariants[i];
        if (!variant.label.trim() || !variant.file) continue;
        const storageRef = ref(storage, `articles/variants/${crypto.randomUUID()}_${i}_${variant.file.name}`);
        const snapshot = await uploadBytes(storageRef, variant.file);
        variants.push({ ref: `${generatedRef}${String(variants.length + 1).padStart(2, "0")}`, label: variant.label.trim(), size: variant.size.trim(), imageUrl: await getDownloadURL(snapshot.ref), quantity: Math.max(0, parseInt(variant.quantity) || 0), isAvailable: true });
      }
      const totalQuantity = variants.length > 0
        ? variants.reduce((total, variant) => total + variant.quantity, 0)
        : parseInt(articleQuantity) || 0;

      await addDoc(collection(db, "articles"), {
        ref: generatedRef,
        title: articleTitle,
        description: articleDescription,
        seoTitle: articleSeoTitle.trim() || articleTitle.trim(),
        seoDescription: articleSeoDescription.trim() || articleDescription.trim().slice(0, 160),
        price: parsedPrice,
        purchasePrice: Math.max(0, parseFloat(articlePurchasePrice) || 0),
        reduction: parsedReduction,
        finalPrice: calculatedFinalPrice,
        quantity: totalQuantity,
        weight: parseInt(articleWeight) || 0,
        size: articleSize.trim(),
        category: articleCategory.toLowerCase(),
        subcategory: articleSubcategory.toLowerCase(),
        theme: articleTheme.toLowerCase(),
        color: articleColor.toLowerCase(),
        imageUrl: imageUrls[0],
        imageUrls: imageUrls,
        variants,
        isAvailable: true,
        createdAt: new Date().toISOString()
      });

      setSuccessMessage("Article ajouté avec succès !");
      setArticleTitle("");
      setArticleDescription("");
      setArticlePrice("");
      setArticleReduction("0");
      setArticleQuantity("");
      setArticleWeight("");
      setArticleSize("");
      setArticleSubcategory("");
      setArticleTheme("");
      setArticleColor("");
      setArticleCategory("");
      setArticleImageFiles(null);
      setArticleVariants([]);
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (error: unknown) {
      alert("Erreur enregistrement article : " + errorMessage(error));
    } finally {
      setIsSubmittingArticle(false);
    }
  };

  // AJOUT ET CONFIGURATION D'UN CALENDRIER DE L'AVENT AVEC OPTIONS ACTIVÉES
  const handleCategoryToggleAdvent = (cat: string) => {
    setAdventCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  const handleAddAdventCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adventTitle || !adventPrice) {
      alert("Veuillez remplir les champs obligatoires");
      return;
    }

    const availableCategories = adventCategoryAvailability
      .filter(item => item.isAvailable && adventCategories.includes(item.category))
      .map(item => item.category);

    if (availableCategories.length === 0) {
      alert("Sélectionnez au moins une catégorie de bijoux disponible.");
      return;
    }

    setIsSubmittingAdvent(true);
    let imageUrls: string[] = ["/logo.png"];

    try {
      if (adventImageFiles && adventImageFiles.length > 0) {
        const uploadedUrls: string[] = [];
        for (let i = 0; i < adventImageFiles.length; i++) {
          const file = adventImageFiles[i];
          const storageRef = ref(storage, `articles/advent_${crypto.randomUUID()}_${i}_${file.name}`);
          const snapshot = await uploadBytes(storageRef, file);
          const downloadUrl = await getDownloadURL(snapshot.ref);
          uploadedUrls.push(downloadUrl);
        }
        imageUrls = uploadedUrls;
      }

      const generatedRef = `LYJY-ADV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const priceNum = parseFloat(adventPrice) || 0;

      // Filtrer uniquement les options cochées pour l'enregistrement
      const activeAdventOptions = adventOptions.filter(opt => opt.enabled);

      await addDoc(collection(db, "articles"), {
        ref: generatedRef,
        title: adventTitle,
        description: adventDescription,
        price: priceNum,
        reduction: 0,
        finalPrice: priceNum,
        quantity: parseInt(adventStock) || 0,
        category: "calendrier-avent",
        isAdvent: true,
        adventConfig: {
          boxCount: adventBoxCount,
          finish: adventFinish,
          categories: availableCategories,
          options: activeAdventOptions, // Enregistrement des options à cocher actives
        },
        imageUrl: imageUrls[0],
        imageUrls: imageUrls,
        isAvailable: true,
        createdAt: new Date().toISOString()
      });

      setSuccessMessage("Calendrier de l'Avent créé avec succès !");
      setAdventTitle("Calendrier de l'Avent Sur-Mesure");
      setAdventPrice("49.90");
      setAdventStock("10");
      setAdventDescription("");
      setAdventImageFiles(null);
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (error: unknown) {
      alert("Erreur enregistrement du calendrier : " + errorMessage(error));
    } finally {
      setIsSubmittingAdvent(false);
    }
  };

  // SAUVEGARDE DE L'ÉDITION D'UN ARTICLE
  const handleSaveEditedArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle) return;

    try {
      const existingImageUrls = Array.isArray(editingArticle.imageUrls) && editingArticle.imageUrls.length > 0
        ? editingArticle.imageUrls.filter((url: unknown): url is string => typeof url === "string" && url.trim().length > 0)
        : (typeof editingArticle.imageUrl === "string" && editingArticle.imageUrl.trim() ? [editingArticle.imageUrl] : []);
      let imageUrls = existingImageUrls;

      if (editImageFiles && editImageFiles.length > 0) {
        const newUploadedUrls: string[] = [];
        for (let i = 0; i < editImageFiles.length; i++) {
          const file = editImageFiles[i];
          const storageRef = ref(storage, `articles/${crypto.randomUUID()}_${i}_${file.name}`);
          const snapshot = await uploadBytes(storageRef, file);
          const downloadUrl = await getDownloadURL(snapshot.ref);
          newUploadedUrls.push(downloadUrl);
        }
        // La première nouvelle photo devient la photo principale ; les suivantes
        // sont ajoutées à la suite de la galerie existante.
        imageUrls = [newUploadedUrls[0], ...imageUrls.slice(1), ...newUploadedUrls.slice(1)];
      }

      const pPrice = Number(editingArticle.price) || 0;
      const pRed = Number(editingArticle.reduction) || 0;
      const fPrice = pPrice * (1 - pRed / 100);

      const editedVariants: { ref: string; label: string; size: string; imageUrl: string; quantity: number; isAvailable: boolean }[] = [];
      const editingVariants = editingArticle.variants || [];
      for (let i = 0; i < editingVariants.length; i++) {
        const variant = editingVariants[i];
        if (!String(variant.label || "").trim()) continue;
        let variantImageUrl = variant.imageUrl || "/logo.png";
        if (variant.file) {
          const variantRef = ref(storage, `articles/variants/${crypto.randomUUID()}_${i}_${variant.file.name}`);
          const snapshot = await uploadBytes(variantRef, variant.file);
          variantImageUrl = await getDownloadURL(snapshot.ref);
        }
        const compactArticleRef = String(editingArticle.ref || "").replace(/^LYJY[-_]?/i, "").replace(/[^0-9]/g, "");
        editedVariants.push({
          ref: String(variant.ref || `${compactArticleRef}${String(editedVariants.length + 1).padStart(2, "0")}`).replace(/^LYJY[-_]?/i, "").replace(/[^0-9]/g, ""),
          label: String(variant.label).trim(),
          size: String(variant.size || "").trim(),
          imageUrl: variantImageUrl,
          quantity: Math.max(0, Number(variant.quantity) || 0),
          isAvailable: variant.isAvailable !== false,
        });
      }
      const hasVariants = editedVariants.length > 0;

      const articleRef = doc(db, "articles", editingArticle.id);
      const updatedData: Record<string, unknown> = {
        ref: String(editingArticle.ref || "").replace(/^LYJY[-_]?/i, "").replace(/[^0-9]/g, ""),
        title: editingArticle.title,
        description: editingArticle.description || "",
        seoTitle: editingArticle.seoTitle || editingArticle.title || "",
        seoDescription: editingArticle.seoDescription || editingArticle.description || "",
        price: pPrice,
        purchasePrice: Math.max(0, Number(editingArticle.purchasePrice) || 0),
        reduction: pRed,
        finalPrice: fPrice,
        quantity: hasVariants ? editedVariants.filter(variant => variant.isAvailable).reduce((total, variant) => total + variant.quantity, 0) : Number(editingArticle.quantity) || 0,
        weight: Number(editingArticle.weight) || 0,
        size: String(editingArticle.size || "").trim(),
        category: (editingArticle.category || "").toLowerCase(),
        subcategory: String(editingArticle.subcategory || "").toLowerCase(),
        theme: String(editingArticle.theme || "").toLowerCase(),
        color: String(editingArticle.color || "").toLowerCase(),
        variants: editedVariants,
      };
      // Sans nouveau fichier, on ne réécrit pas les photos déjà stockées.
      // Cela évite de remplacer une URL Firebase existante par le logo de secours.
      if (editImageFiles && editImageFiles.length > 0 && imageUrls.length > 0) {
        updatedData.imageUrl = imageUrls[0];
        updatedData.imageUrls = imageUrls;
      }

      if (editingArticle.isAdvent || editingArticle.category === "calendrier-avent") {
        const selectedCategories = editingArticle.adventConfig?.categories || [];
        const adventConfig = {
          ...(editingArticle.adventConfig || {}),
          categories: selectedCategories.filter((category: string) =>
            adventCategoryAvailability.some(item => item.category === category && item.isAvailable)
          ),
        };

        if (adventConfig.categories.length === 0) {
          alert("Le calendrier doit contenir au moins une catégorie disponible.");
          return;
        }
        updatedData.adventConfig = adventConfig;
      }

      if (editingArticle.isCustomGiftCard) {
        const minAmount = Number(editingArticle.giftCardConfig?.minAmount) || 0;
        const maxAmount = Number(editingArticle.giftCardConfig?.maxAmount) || 0;
        if (minAmount <= 0 || maxAmount < minAmount) {
          alert("Vérifiez les montants minimum et maximum de la carte cadeau.");
          return;
        }
        updatedData.giftCardConfig = { minAmount, maxAmount };
        updatedData.price = minAmount;
        updatedData.finalPrice = minAmount;
      }

      await updateDoc(articleRef, updatedData);
      await addDoc(collection(db, "stockMovements"), { articleId: editingArticle.id, articleTitle: editingArticle.title, type: "adjustment", quantity: updatedData.quantity, reason: "Modification article", createdAt: new Date().toISOString() });

      setSuccessMessage("Article mis à jour !");
      setEditingArticle(null);
      setEditImageFiles(null);
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (err: unknown) {
      alert("Erreur mise à jour article : " + errorMessage(err));
    }
  };

  const handleToggleAvailability = async (id: string, currentStatus: boolean) => {
    try {
      await updateDoc(doc(db, "articles", id), { isAvailable: !currentStatus });
    } catch (error) {
      console.error("Erreur modification statut :", error);
    }
  };

  const handleDeleteArticle = async (article: CatalogArticle) => {
    const confirmation = window.prompt(
      `Cette action est définitive. Pour confirmer la suppression de « ${article.title || "cet article"} », saisissez SUPPRIMER :`,
    );
    if (confirmation !== "SUPPRIMER") return;
    {
      try {
        await deleteDoc(doc(db, "articles", article.id));
        setSuccessMessage("Article supprimé.");
        setTimeout(() => setSuccessMessage(""), 3000);
      } catch (error) {
        console.error("Erreur suppression :", error);
      }
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-accent font-serif">
        Chargement de l’administration...
      </div>
    );
  }

  if (!currentUser) {
    return <AdminLoginPanel isDayMode={isDayMode} error={loginError} email={loginEmail} password={loginPassword} onEmail={setLoginEmail} onPassword={setLoginPassword} onSubmit={handleLogin} />;
  }

  if (!adminAllowed) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
        <div className="max-w-md text-center space-y-4 border border-red-900/50 p-8">
          <Shield className="mx-auto text-red-400" />
          <h1 className="text-xl text-accent">Accès non autorisé</h1>
          <p className="text-sm text-muted">Ce compte n’est pas présent dans la liste des administrateurs.</p>
          <button onClick={() => signOut(auth)} className="text-xs uppercase tracking-widest text-accent">Se déconnecter</button>
        </div>
      </main>
    );
  }

  const filteredOrders = onlineOrders.filter((o) => o.status === orderSubTab);
  const salesOrders = onlineOrders.filter((order: AdminOrder) => {
    if (order.status === "cancelled" || order.status === "cancel") return false;
    const date = new Date(getOrderDateMs(order));
    return (!statsFrom || date >= new Date(`${statsFrom}T00:00:00`)) && (!statsTo || date <= new Date(`${statsTo}T23:59:59`));
  });
  const salesRevenue = salesOrders.reduce((sum: number, order: AdminOrder) => sum + (Number(order.total) || 0), 0);
  const salesCost = salesOrders.flatMap((order: AdminOrder) => Array.isArray(order.items) ? order.items : []).reduce((sum: number, item: OrderItem) => { const article = articles.find(candidate => candidate.id === item.id || candidate.title === item.name || candidate.title === item.title); return sum + (Number(article?.purchasePrice) || 0) * (Number(item.quantity) || 1); }, 0);
  const estimatedProfit = salesRevenue - salesCost;
  const estimatedMargin = salesRevenue > 0 ? (estimatedProfit / salesRevenue) * 100 : 0;
  const averageOrder = salesOrders.length ? salesRevenue / salesOrders.length : 0;
  const bestSellingProducts = salesOrders.flatMap((order: AdminOrder) => Array.isArray(order.items) ? order.items : []).reduce((totals: Record<string, number>, item: OrderItem) => { const key = item.name || item.title || "Article"; totals[key] = (totals[key] || 0) + (Number(item.quantity) || 1); return totals; }, {});
  const topProducts = Object.entries(bestSellingProducts).sort(([, a], [, b]) => b - a).slice(0, 5);
  const revenueByDay = salesOrders.reduce((totals: Record<string, number>, order: AdminOrder) => {
    const date = new Date(getOrderDateMs(order));
    const key = Number.isNaN(date.getTime()) ? "Date inconnue" : date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
    totals[key] = (totals[key] || 0) + (Number(order.total) || 0);
    return totals;
  }, {});
  const revenueChart = Object.entries(revenueByDay).slice(-14);
  const maxDailyRevenue = Math.max(...revenueChart.map(([, value]) => value), 1);
  const filteredStockMovements = stockMovements.filter((movement: StockMovement) => { const query = stockMovementSearch.trim().toLowerCase(); const date = new Date(movement.createdAt || 0); return (!query || `${movement.articleTitle || ""} ${movement.reference || ""}`.toLowerCase().includes(query)) && (!stockMovementFrom || date >= new Date(`${stockMovementFrom}T00:00:00`)) && (!stockMovementTo || date <= new Date(`${stockMovementTo}T23:59:59`)); });
  const filteredArticles = articles.filter((article) => {
    const matchesCategory = articleFilterCategory === "all" || article.category === articleFilterCategory.toLowerCase();
    const search = articleSearchRef.trim().toLowerCase();
    return matchesCategory && (!search || String(article.ref || "").toLowerCase().includes(search));
  });
  const stockArticles = articles.filter((article) => !article.isCustomGiftCard && !article.isAdvent && article.category !== "calendrier-avent");
  const inventoryRows = stockArticles.flatMap<InventoryRow>((article: CatalogArticle) => Array.isArray(article.variants) && article.variants.length ? article.variants.map((variant: CatalogVariant, index: number) => ({ key: `${article.id}:${index}`, article, variant, index, title: `${article.title} · ${variant.label || variant.name || ("Variante " + (index + 1))}`, ref: variant.ref || `${article.ref || ""}${String(index + 1).padStart(2, "0")}`, quantity: Math.max(0, Number(variant.quantity) || 0), price: Number(article.finalPrice ?? article.price) || 0 })) : [{ key: article.id, article, variant: null, index: -1, title: article.title, ref: article.ref || "", quantity: Math.max(0, Number(article.quantity) || 0), price: Number(article.finalPrice ?? article.price) || 0 }]);
  const filteredInventoryRows = inventoryRows.filter((row: InventoryRow) => !inventorySearch.trim() || `${row.title} ${row.ref}`.toLowerCase().includes(inventorySearch.trim().toLowerCase()));
  const totalStockQuantity = inventoryRows.reduce((total, row) => total + row.quantity, 0);
  const totalStockValue = inventoryRows.reduce((total, row) => total + row.price * row.quantity, 0);
  const lowStockArticles = stockArticles.filter(article => {
    const stock = inventoryRows.filter(row => row.article.id === article.id).reduce((total, row) => total + row.quantity, 0);
    return stock > 0 && stock <= lowStockThreshold;
  });
  const cashProducts = articles.filter((article) => article.isAvailable !== false && !article.isCustomGiftCard && !article.isAdvent && article.category !== "calendrier-avent" && getArticleStock(article) > 0 && (cashCategory === "all" || article.category === cashCategory) && (`${article.title || ""} ${article.ref || ""}`).toLowerCase().includes(cashSearch.trim().toLowerCase()));
  const cashGrossTotal = cashCart.reduce((total, item) => total + item.price * item.quantity, 0);
  const cashLoyaltyDiscount = Math.min(cashGrossTotal, Math.max(0, Number(cashLoyaltyPointsUsed) || 0) * 0.01);
  const cashTotal = Math.max(0, cashGrossTotal - cashLoyaltyDiscount);
  const cashChange = Math.max(0, (Number(cashAmountReceived) || 0) - cashTotal);
  const cashDenominations = [
    ["0.01", "1 ct"], ["0.02", "2 ct"], ["0.05", "5 ct"], ["0.10", "10 ct"], ["0.20", "20 ct"], ["0.50", "50 ct"],
    ["1", "1 €"], ["2", "2 €"], ["5", "5 €"], ["10", "10 €"], ["20", "20 €"], ["50", "50 €"], ["100", "100 €"], ["200", "200 €"], ["500", "500 €"]
  ];
  const codeItems = articles.filter((article: CatalogArticle) => !article.isCustomGiftCard && !article.isAdvent && article.category !== "calendrier-avent").flatMap((article: CatalogArticle) => {
    const parent = { id: `${article.id}-article`, title: article.title, ref: formatCatalogRef(article.ref), label: "Article", imageUrl: article.imageUrl, quantity: Number(article.quantity) || 0 };
    const variants = Array.isArray(article.variants) ? article.variants.map((variant: CatalogVariant, index: number) => ({ id: `${article.id}-variant-${index}`, title: article.title, ref: formatCatalogRef(variant.ref || `${article.ref}${String(index + 1).padStart(2, "0")}`), label: variant.label || `Variante ${index + 1}`, imageUrl: variant.imageUrl, quantity: Number(variant.quantity) || 0 })) : [];
    return [parent, ...variants];
  }).filter((item: CodeItem) => item.ref && item.ref.includes(codeSearch.replace(/\D/g, "")));
  const downloadBarcode = (item: CodeItem) => {
    const svg = barcodeSvg(item.ref);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const link = document.createElement("a"); link.href = url; link.download = `code-barres-${item.ref}.svg`; link.click(); URL.revokeObjectURL(url);
  };

  const sendAdminContactEmail = async () => { const recipients = selectedClientEmails.length ? selectedClientEmails : [contactTo.trim()]; if (!recipients.every(email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || !contactSubject.trim() || !contactMessage.trim()) { setContactStatus("Choisissez au moins un destinataire et renseignez l’objet et le message."); return; } setContactStatus("Envoi en cours…"); const responses = await Promise.all(recipients.map(email => adminPost("/api/send-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "ADMIN_MESSAGE", email, subject: contactSubject.trim(), message: contactMessage.trim() }) }))); const success = responses.every(response => response.ok); setContactStatus(success ? `${recipients.length} e-mail(s) envoyé(s) avec le modèle LYJY.` : "Échec de l’envoi pour au moins un destinataire."); if (success) { setContactSubject(""); setContactMessage(""); setSelectedClientEmails([]); } };
  const markContactMessageRead = async (message: ContactMessage) => { await updateDoc(doc(db, "contactMessages", message.id), { status: "read", readAt: new Date().toISOString() }); };
  const deleteContactMessage = async (message: ContactMessage) => { if (!message?.id || !window.confirm(`Supprimer définitivement le message de ${message.email || "ce contact"} ?`)) return; await deleteDoc(doc(db, "contactMessages", message.id)); setSuccessMessage("Message supprimé."); setTimeout(() => setSuccessMessage(""), 3000); };
  const validateInventoryCount = async (row: InventoryRow) => {
    const raw = inventoryCounts[row.key];
    if (raw === undefined || String(raw).trim() === "") return;
    const counted = Number(raw);
    if (!Number.isSafeInteger(counted) || counted < 0) return alert("Saisissez une quantité entière positive ou nulle.");
    try {
      await runTransaction(db, async tx => {
        const articleRef = doc(db, "articles", row.article.id);
        const snapshot = await tx.get(articleRef);
        if (!snapshot.exists()) throw new Error("Article introuvable.");
        const data = snapshot.data();
        let previous = Number(data.quantity) || 0;
        if (row.variant) {
          const variants: CatalogVariant[] = Array.isArray(data.variants) ? data.variants.map((variant: CatalogVariant) => ({ ...variant })) : [];
          const index = variants.findIndex(variant => row.variant?.ref ? variant.ref === row.variant.ref : variant.label === row.variant?.label && variant.size === row.variant?.size);
          if (index < 0) throw new Error("Variante introuvable. Actualisez l’inventaire.");
          previous = Number(variants[index].quantity) || 0;
          variants[index] = { ...variants[index], quantity: counted, isAvailable: counted > 0 };
          const total = variants.reduce((sum, variant) => sum + Math.max(0, Number(variant.quantity) || 0), 0);
          tx.update(articleRef, { variants, quantity: total, isAvailable: total > 0 });
        } else {
          tx.update(articleRef, { quantity: counted, isAvailable: counted > 0 });
        }
        if (counted !== previous) tx.set(doc(collection(db, "stockMovements")), { articleId: row.article.id, articleTitle: row.article.title, reference: row.ref, type: "inventory", quantity: counted - previous, reason: "Comptage inventaire", createdAt: new Date().toISOString() });
      });
      setInventoryCounts(current => { const next = { ...current }; delete next[row.key]; return next; });
    } catch (error) {
      alert(errorMessage(error));
    }
  };
  const mailboxHeaders = async () => ({ Authorization: `Bearer ${await currentUser?.getIdToken()}` });
  const loadMailboxes = async () => { const response = await fetch("/api/admin/mailbox", { headers: await mailboxHeaders() }); if (response.ok) setMailboxes((await response.json()).mailboxes || []); };
  const connectMailbox = async (action: "test" | "save") => { setMailboxStatus(action === "test" ? "Test de connexion…" : "Enregistrement…"); const response = await fetch("/api/admin/mailbox", { method: "POST", headers: { "Content-Type": "application/json", ...(await mailboxHeaders()) }, body: JSON.stringify({ action, email: mailboxEmail, password: mailboxPassword, host: "imap.mail.ovh.net", port: 993 }) }); setMailboxStatus(response.ok ? (action === "test" ? "Connexion OVH réussie." : "Boîte OVH ajoutée.") : ((await response.json()).error || "Impossible de connecter la boîte.")); if (response.ok && action === "save") { setMailboxPassword(""); loadMailboxes(); } };
  const escapeExternalHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#039;");
  const sanitizeExternalHtml = (value: string) => { const parsed = new DOMParser().parseFromString(value, "text/html"); parsed.querySelectorAll("script,style,iframe,object,form,link,meta").forEach(node => node.remove()); parsed.querySelectorAll("*").forEach(node => { Array.from(node.attributes).forEach(attribute => { const name = attribute.name.toLowerCase(); const val = attribute.value.trim().toLowerCase(); if (name.startsWith("on") || ((name === "href" || name === "src") && (val.startsWith("javascript:") || val.startsWith("data:text/html")))) node.removeAttribute(attribute.name); }); }); return parsed.body.innerHTML; };
  const syncExternalMessages = async () => { setMailboxStatus("Synchronisation des boîtes OVH…"); const response = await fetch("/api/admin/mailbox", { method: "POST", headers: { "Content-Type": "application/json", ...(await mailboxHeaders()) }, body: JSON.stringify({ action: "messages", email: mailboxEmail || "admin" }) }); const rawMessages = response.ok ? ((await response.json()).messages || []) : []; const next = rawMessages.map((message: ExternalMessage) => ({ ...message, subject: escapeExternalHtml(String(message.subject || "")), from: escapeExternalHtml(String(message.from || "")), body: sanitizeExternalHtml(String(message.body || "")) })); setExternalMessages(next); setSelectedExternalMessage(next[0] || null); setMailboxStatus(response.ok ? "Boîtes OVH synchronisées." : "Synchronisation impossible."); };
  const deleteExternalMessage = async (message: ExternalMessage) => { if (!window.confirm("Supprimer définitivement cet e-mail de la boîte OVH ?")) return; const response = await fetch("/api/admin/mailbox", { method: "POST", headers: { "Content-Type": "application/json", ...(await mailboxHeaders()) }, body: JSON.stringify({ action: "delete", mailbox: message.mailbox, uid: message.uid }) }); if (response.ok) setExternalMessages(current => current.filter(item => item.id !== message.id)); };
  const printLabel = (item: CodeItem) => {
    const price = articles.find((article: CatalogArticle) => article.title === item.title)?.finalPrice ?? articles.find((article: CatalogArticle) => article.title === item.title)?.price ?? 0;
    const printWindow = window.open("", "_blank", "width=420,height=300");
    if (!printWindow) return alert("Autorisez les fenêtres pop-up pour imprimer l’étiquette.");
    printWindow.document.write(`<html><body style="font-family:Arial;text-align:center;padding:12px"><strong>${escapeExternalHtml(item.title)}</strong><br><span style="font-size:22px">${Number(price).toFixed(2)} €</span><br>${barcodeSvg(item.ref)}<script>window.onload=()=>window.print()</script></body></html>`); printWindow.document.close();
  };
  const createReturnRequest = async (order: AdminOrder) => {
    const reason = window.prompt("Motif du retour / remboursement :");
    if (!reason?.trim()) return;
    await addDoc(collection(db, "returnRequests"), { orderId: order.id, orderDocId: order.docId, clientName: order.clientName || order.clientEmail || "Client", clientEmail: order.clientEmail || "", total: Number(order.total) || 0, reason: reason.trim(), status: "requested", createdAt: new Date().toISOString() });
    setSuccessMessage("Demande de retour enregistrée."); setTimeout(() => setSuccessMessage(""), 3000);
  };
  const updateReturnStatus = async (request: ReturnRequest, status: string) => {
    await updateDoc(doc(db, "returnRequests", request.id), { status, updatedAt: new Date().toISOString() });
  };
  const downloadReferencesPdf = () => {
    const rows = codeItems.map((item: CodeItem) => `<tr><td><img class="thumb" loading="lazy" decoding="async" src="${item.imageUrl || "/logo.png"}" onerror="this.src='/logo.png'" /></td><td><strong>${item.title}</strong><br/><span class="muted">${item.label}</span></td><td class="ref">${item.ref}</td><td class="qty">${item.quantity}</td></tr>`).join("");
    const report = `<html><head><title>Références et stocks LYJY</title><style>@page{size:A4;margin:12mm}body{font-family:Arial;padding:10px;color:#222}h1{color:#9a773f;font-size:22px}p{color:#666;font-size:11px}table{width:100%;border-collapse:collapse;margin-top:12px;table-layout:fixed}th,td{border:1px solid #bbb;padding:4px;text-align:left;vertical-align:middle;font-size:10px;line-height:1.2}th{background:#eee}.thumb{width:58px;height:58px;object-fit:cover;border:1px solid #ccc}.ref{font-family:monospace;font-size:11px}.qty{font-size:14px;font-weight:bold}.muted{color:#777;font-size:9px}</style></head><body><h1>LYJY Atelier — Références et stocks</h1><p>Chaque ligne indique la photo, l’article, la référence et la quantité disponible.<br/>Généré le ${new Date().toLocaleString("fr-FR")}</p><table><thead><tr><th style="width:18%">Photo</th><th style="width:42%">Article</th><th style="width:25%">Référence</th><th style="width:15%">Qté</th></tr></thead><tbody>${rows || `<tr><td colspan="4">Aucune référence</td></tr>`}</tbody></table></body></html>`;
    const blob = new Blob([report], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `references-stocks-lyjy-${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  const downloadFile = (filename: string, content: string, type = "text/plain") => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
  };
  const exportReferencesCsv = () => {
    const csv = ["Référence;Article;Type;Quantité", ...codeItems.map((item: CodeItem) => [item.ref, item.title, item.label, item.quantity].map((value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";"))].join("\n");
    downloadFile("references-et-stocks.csv", `\ufeff${csv}`, "text/csv;charset=utf-8");
  };
  const exportBackupJson = () => downloadFile("sauvegarde-lyjy.json", JSON.stringify({ exportedAt: new Date().toISOString(), articles, users, orders: onlineOrders, coupons, giftCards }, null, 2), "application/json");
  const exportCustomersCsv = () => {
    const csv = ["Prénom;Nom;Email;Téléphone;Adresse;Points fidélité", ...users.map((user: Customer) => [user.firstName, user.lastName, user.email, user.phone, [user.addressDetails?.street, user.addressDetails?.postalCode, user.addressDetails?.city].filter(Boolean).join(", "), user.loyaltyPoints || 0].map((value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";"))].join("\n");
    downloadFile("clients-lyjy.csv", `\ufeff${csv}`, "text/csv;charset=utf-8");
  };
  const exportSalesCsv = () => {
    const csv = ["Commande;Date;Client;Email;Total;Statut", ...onlineOrders.map((order: AdminOrder) => [order.id, order.date || order.createdAt, order.clientName, order.clientEmail, order.total, order.status].map((value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(";"))].join("\n");
    downloadFile("ventes-lyjy.csv", `\ufeff${csv}`, "text/csv;charset=utf-8");
  };
  const countedCash = cashDenominations.reduce((sum, [value]) => sum + Number(value) * (cashDialogCounts[value] || 0), 0);
  const keypad = (value: string) => setCashDialogCode(current => `${current}${value}`.slice(0, 12));
  const saveCashSession = async (session: CashSession) => {
    setCashSession(session);
    try {
      await setDoc(doc(db, "settings", "cashRegister"), { ...session, updatedAt: new Date().toISOString() });
    } catch (error) {
      alert("La caisse n'a pas pu être synchronisée. Vérifiez la connexion et les droits administrateur.");
      throw error;
    }
  };
  const saveCustomer = async () => {
    if (!editingCustomer?.id) return;
    await updateDoc(doc(db, "users", editingCustomer.id), {
      firstName: editingCustomer.firstName || "",
      lastName: editingCustomer.lastName || "",
      email: editingCustomer.email || "",
      phone: editingCustomer.phone || "",
      loyaltyPoints: Math.max(0, Number(editingCustomer.loyaltyPoints) || 0),
      referralCode: editingCustomer.referralCode || "",
      referralUses: Math.max(0, Number(editingCustomer.referralUses) || 0),
      addressDetails: { street: editingCustomer.addressDetails?.street || "", complement: editingCustomer.addressDetails?.complement || "", postalCode: editingCustomer.addressDetails?.postalCode || "", city: editingCustomer.addressDetails?.city || "" },
    });
    setEditingCustomer(null);
    setSuccessMessage("Informations client enregistrées."); setTimeout(() => setSuccessMessage(""), 3000);
  };
  const addCashItem = (article: CatalogArticle, variant: CatalogVariant | null = null) => {
    const key = `${article.id}-${variant?.label || "article"}`;
      setCashCart((current) => {
      const existing = current.find((item) => item.key === key);
      if (existing) return current.map((item) => item.key === key ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, { key, articleId: article.id, title: article.title, ref: formatCatalogRef(variant?.ref || article.ref), category: article.category || "", price: Number(article.finalPrice ?? article.price) || 0, quantity: 1, variantLabel: variant?.label || "", variantSize: variant?.size || "" }];
    });
  };
  const handleCashBarcodeScan = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const normalizeScanCode = (value: unknown) => {
      // Certains scanners sont configurés en clavier US alors que Windows
      // est en AZERTY : les chiffres arrivent alors sous forme de & é " ' ( - è _ ç à.
      const azertyDigits: Record<string, string> = { "&": "1", "é": "2", "\"": "3", "'": "4", "(": "5", "-": "6", "è": "7", "_": "8", "\\": "8", "ç": "9", "à": "0", "²": "0", ")": "-" };
      const raw = String(value || "").replace(/²/g, "0").normalize("NFKC").replace(/[\u0000-\u001F\u007F]/g, "").trim();
      const decoded = [...raw].map(character => azertyDigits[character] ?? character).join("");
      return decoded.toUpperCase().replace(/^LYJY[-_]?/, "").replace(/[^0-9]/g, "");
    };
    // La scanette envoie la valeur directement dans le champ. Ne jamais
    // reprendre `cashBarcode` ici : lors de deux scans rapides, cela pouvait
    // réutiliser la référence du scan précédent.
    const scannedValue = event.currentTarget.value;
    const code = normalizeScanCode(scannedValue);
    event.currentTarget.value = "";
    setCashBarcode("");
    if (!code) return;
    const matchesScan = (value: unknown) => {
      const candidate = normalizeScanCode(value);
      if (!candidate) return false;
      return candidate === code;
    };
    const matchesReference = (value: unknown) => formatCatalogRef(value) === code || matchesScan(value);
    const variantMatch = articles.flatMap((item: CatalogArticle) => (Array.isArray(item.variants) ? item.variants.map((variant: CatalogVariant, index: number) => ({ article: item, variant: { ...variant, ref: variant.ref || `${formatCatalogRef(item.ref)}${String(index + 1).padStart(2, "0")}` } })) : [])).find(({ variant }) => [variant.barcode, variant.ean, variant.ref, variant.code].some(matchesReference));
    if (variantMatch) { addCashItem(variantMatch.article, variantMatch.variant); return; }
    const article = articles.find((item: CatalogArticle) => [item.ref, item.barcode, item.ean, item.code].some(matchesReference));
    if (article) { addCashItem(article); return; }
    setCashSearch(String(scannedValue).replace(/[\u0000-\u001F\u007F]/g, "").trim());
    alert(`Aucun article trouvé pour le code « ${code} ».`);
    setCashBarcode("");
  };
  const addManualCashItem = () => {
    if (cashSession?.status !== "open") return alert("Ouvrez la caisse avant d'ajouter une vente.");
    setManualTitle("Divers"); setManualPrice(""); setManualDialog(true);
  };
  const confirmManualCashItem = () => {
    const price = Number(manualPrice.replace(",", "."));
    if (!Number.isFinite(price) || price <= 0) return alert("Prix invalide.");
    setCashCart(current => [...current, { key: `manual-${Date.now()}`, articleId: "", title: manualTitle.trim() || "Divers", ref: "DIVERS", category: "divers", price, quantity: 1, variantLabel: "", variantSize: "", manual: true }]);
    setManualDialog(false);
  };
  const searchCashCustomers = async (value: string) => {
    setCashCustomerSearch(value);
    const normalized = value.trim().toLowerCase();
    if (!normalized) return setCashCustomerResults([]);
    const snapshot = await getDocs(collection(db, "users"));
    setCashCustomerResults(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as CashCustomer).filter(customer => `${customer.firstName || ""} ${customer.lastName || ""} ${customer.email || ""} ${customer.addressDetails?.postalCode || ""}`.toLowerCase().includes(normalized)).slice(0, 8));
  };
  const createCashCustomerInvite = async () => {
    const customer = cashNewCustomer;
    if (!customer.firstName.trim() || !customer.lastName.trim() || !customer.email.includes("@")) return alert("Prénom, nom et e-mail sont obligatoires.");
    setCashCustomerSaving(true);
    try {
      const token = crypto.randomUUID();
      await setDoc(doc(db, "pendingCustomers", token), { ...customer, email: customer.email.trim().toLowerCase(), loyaltyPoints: 0, createdAt: new Date().toISOString(), source: "caisse", status: "pending" });
      const response = await adminPost("/api/customer-invite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: customer.email, firstName: customer.firstName, token }) });
      if (!response.ok) throw new Error("L'invitation n'a pas pu être envoyée.");
      setCashCustomer({ id: `pending:${token}`, ...customer, loyaltyPoints: 0, pending: true });
      setCashCustomerDialog(false); setCashCustomerWantsAccount(true); setCashPaymentOpen(true); setCashPaymentMethod("Espèces"); setCashAmountReceived(""); setSuccessMessage("Client enregistré. L'invitation a été envoyée par e-mail."); setTimeout(() => setSuccessMessage(""), 4000);
    } catch (error: unknown) { alert(errorMessage(error)); }
    finally { setCashCustomerSaving(false); }
  };
  const startCashPayment = () => {
    if (!cashCustomer && cashCustomerWantsAccount === null) return setCashCustomerPrompt(true);
    setCashPaymentOpen(true); setCashPaymentMethod("Espèces"); setCashAmountReceived("");
  };
  const validateCashSale = async () => {
    if (!cashCart.length || isCashSubmitting) return;
    if (cashSession?.status !== "open") return alert("Ouvrez la caisse avant d'enregistrer une vente.");
    setIsCashSubmitting(true);
    try {
      const earnedPoints = Math.floor(cashTotal);
      const usedPoints = Math.min(Number(cashCustomer?.loyaltyPoints) || 0, Math.floor(cashLoyaltyDiscount * 100));
      const sale = { ticketNumber: `CAISSE-${crypto.randomUUID().slice(0,8).toUpperCase()}`, items: cashCart, subtotal: cashGrossTotal, total: cashTotal, loyaltyPointsEarned: earnedPoints, loyaltyPointsUsed: usedPoints, customerUid: cashCustomer?.pending ? null : cashCustomer?.id || null, customerName: cashCustomer ? `${cashCustomer.firstName || ""} ${cashCustomer.lastName || ""}`.trim() : "Client comptoir", customerEmail: cashCustomer?.email || "", paymentMethod: cashPaymentMethod, amountReceived: cashPaymentMethod === "Espèces" ? Number(cashAmountReceived) || cashTotal : cashTotal, change: cashPaymentMethod === "Espèces" ? cashChange : 0, status: "validated", source: "caisse", sessionId: cashSession.openedAt, createdAt: new Date().toISOString() };
      const orderRef = doc(collection(db, "orders"));
      await runTransaction(db, async tx => {
        const ids = [...new Set<string>(cashCart.filter(item => !item.manual).map(item => item.articleId))];
        const snapshots = await Promise.all(ids.map(id => tx.get(doc(db, "articles", id))));
        const customerRef = cashCustomer?.id ? doc(db, cashCustomer.pending ? "pendingCustomers" : "users", cashCustomer.pending ? cashCustomer.id.slice(8) : cashCustomer.id) : null;
        const customer = customerRef ? await tx.get(customerRef) : null;
        if (usedPoints > Number(customer?.data()?.loyaltyPoints || 0)) throw new Error("Solde de points insuffisant.");
        for (const snapshot of snapshots) {
          const article = snapshot.data();
          if (!article) throw new Error("Article introuvable.");
          const variants = Array.isArray(article.variants) ? article.variants.map(v => ({...v})) : [];
          let remaining = Number(article.quantity || 0);
          for (const item of cashCart.filter(i => !i.manual && i.articleId === snapshot.id)) {
            remaining -= item.quantity;
            if (remaining < 0) throw new Error("Stock insuffisant : " + item.title);
            if (item.variantLabel) {
              const variant = variants.find(v => item.ref && v.ref === item.ref) || variants.find(v => v.label === item.variantLabel && (!item.variantSize || v.size === item.variantSize));
              if (!variant || variant.isAvailable === false || variant.quantity < item.quantity) throw new Error("Variante indisponible : " + item.title);
              variant.quantity -= item.quantity;
              variant.isAvailable = variant.quantity > 0;
            }
            tx.set(doc(collection(db,"stockMovements")), {articleId:snapshot.id, articleTitle:item.title, type:"sale",quantity:-item.quantity, reason:"Vente caisse "+cashPaymentMethod, reference:item.ref || "",createdAt:sale.createdAt});
          }
          tx.update(snapshot.ref,{quantity:remaining,isAvailable:remaining>0,...(variants.length ? {variants} : {})});
        }
        tx.set(orderRef,sale);
        if (customerRef) tx.update(customerRef,{loyaltyPoints:increment(earnedPoints-usedPoints)});
      });
      setLastCashSale(sale);
      setCashCart([]); setCashAmountReceived(""); setCashPaymentOpen(false); setCashLoyaltyPointsUsed(0); setCashCustomer(null); setCashCustomerSearch(""); setSuccessMessage(`Vente enregistrée. ${earnedPoints} point${earnedPoints > 1 ? "s" : ""} fidélité gagné${earnedPoints > 1 ? "s" : ""}.`); setTimeout(() => setSuccessMessage(""), 3000);
    } catch (error: unknown) { alert(errorMessage(error)); }
    finally { setIsCashSubmitting(false); }
  };
  const ticketText = (sale: CashSale) => { const date = new Date(sale.createdAt); return `LYJY ATELIER\nTICKET DE CAISSE\nN° ${sale.ticketNumber}\n${date.toLocaleDateString("fr-FR")} ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}\n------------------------------\n${sale.items.map((item: CashItem) => `${item.title}\nRéf : ${item.ref || "—"}${item.variantLabel ? ` | Variante : ${item.variantLabel}` : ""}${item.variantSize ? ` | Taille : ${item.variantSize}` : ""}\n${item.quantity} x ${Number(item.price).toFixed(2)} € = ${(item.price * item.quantity).toFixed(2)} €`).join("\n------------------------------\n")}\n------------------------------\nTOTAL : ${Number(sale.total).toFixed(2)} €\nPaiement : ${sale.paymentMethod}\nMontant reçu : ${Number(sale.amountReceived).toFixed(2)} €\nMonnaie rendue : ${Number(sale.change).toFixed(2)} €\nMerci pour votre achat !`;
  };
  const copyCashTicket = async () => {
    if (!lastCashSale) return;
    try {
      await navigator.clipboard.writeText(ticketText(lastCashSale));
      setSuccessMessage("Ticket copié. Tu peux maintenant le coller dans Fun Print."); setTimeout(() => setSuccessMessage(""), 3000);
    } catch { alert("Impossible de copier le ticket."); }
  };
  const emailCashTicket = async () => {
    if (!lastCashSale || !cashTicketEmail.trim()) return;
    const response = await adminPost("/api/send-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "ORDER_CONFIRMATION", email: cashTicketEmail.trim(), orderDetails: { id: lastCashSale.ticketNumber, clientName: "Client comptoir", total: lastCashSale.total, subtotal: lastCashSale.total, items: lastCashSale.items.map((item: CashItem) => ({ name: item.title, price: item.price, quantity: item.quantity, options: { ref: item.ref, variant: item.variantLabel, size: item.variantSize } })), paymentMethod: lastCashSale.paymentMethod, amountReceived: lastCashSale.amountReceived, change: lastCashSale.change, attachPdf: true } }) });
    if (!response.ok) throw new Error("Impossible d'envoyer le ticket.");
    setSuccessMessage("Ticket envoyé par e-mail."); setCashTicketEmail("");
  };
  const openCashRegister = () => {
    if (cashSession?.status !== "closed") return;
    setCashDialog("open"); setCashDialogStep("code"); setCashDialogCode(""); setCashDialogCounts({});
  };
  const toggleCashPause = async () => {
    if (cashSession?.status === "paused") {
      setCashDialog("pause"); setCashDialogStep("code"); setCashDialogCode("");
      return;
    }
    if (cashSession?.status === "open") { await saveCashSession({ ...cashSession, status: "paused", pausedAt: new Date().toISOString() }); }
  };
  const confirmCashDialog = async () => {
    if (cashDialog === "pause") {
      if (cashDialogCode !== cashSession.code) return alert("Code caisse incorrect.");
      await saveCashSession({ ...cashSession, status: "open", resumedAt: new Date().toISOString() });
      setCashDialog(null); return;
    }
    if (cashDialog === "open" && cashDialogStep === "code") {
      if (cashDialogCode.length < 4) return alert("Le code doit contenir au moins 4 chiffres.");
      setCashDialogStep("count"); setCashDialogCounts({}); return;
    }
    if (cashDialog === "open" && cashDialogStep === "count") {
      await saveCashSession({ status: "open", code: cashDialogCode, openingCash: countedCash, openingCounts: cashDialogCounts, openedAt: new Date().toISOString() });
      setCashDialog(null); setSuccessMessage(`Caisse ouverte avec ${countedCash.toFixed(2)} € de fond de caisse.`); setTimeout(() => setSuccessMessage(""), 3000);
    }
    if (cashDialog === "close" && cashDialogStep === "code") {
      if (cashDialogCode !== cashSession.code) return alert("Code caisse incorrect.");
      setCashDialogStep("count"); setCashDialogCounts({});
    } else if (cashDialog === "close" && cashDialogStep === "count") {
      setCashDialog(null); finishCashClosure(countedCash);
    }
  };
  const closeCashRegister = () => {
    if (cashSession?.status !== "open" && cashSession?.status !== "paused") return;
    setCashDialog("close"); setCashDialogStep("code"); setCashDialogCode(""); setCashDialogCounts({});
  };
  const finishCashClosure = async (finalCash: number) => {
    if (!cashSession.openedAt) return alert("La date d’ouverture de la caisse est introuvable.");
    const daySales = orders.filter(order => order.source === "caisse" && order.sessionId === cashSession.openedAt);
    const byMethod = daySales.reduce((summary: Record<string, number>, sale) => {
      summary[sale.paymentMethod || "Autre"] = (summary[sale.paymentMethod || "Autre"] || 0) + (Number(sale.total) || 0);
      return summary;
    }, {});
    const total = daySales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    const cashSales = byMethod["Espèces"] || 0;
    const expectedCash = Number(cashSession.openingCash || 0) + cashSales;
    const closure = { sessionId: cashSession.openedAt, openedAt: cashSession.openedAt, closedAt: new Date().toISOString(), openingCash: Number(cashSession.openingCash || 0), finalCash, expectedCash, total, byMethod, sales: daySales };
    await addDoc(collection(db, "cashClosures"), closure);
    const reportRows = daySales.map(renderCashSaleRow).join("");
    const reportWindow = window.open("", "_blank", "width=900,height=700");
    if (reportWindow) {
      reportWindow.document.write(`<!doctype html><html><head><title>Clôture caisse LYJY</title><style>body{font-family:Arial,sans-serif;padding:32px;color:#222}h1{color:#9a773f}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #ccc;padding:8px;text-align:left;font-size:12px}th{background:#eee}.totals{margin-top:24px;line-height:1.8}</style></head><body><h1>LYJY ATELIER — Clôture de caisse</h1><p>Date : ${new Date().toLocaleString("fr-FR")}</p><p>Ouverture : ${new Date(cashSession.openedAt).toLocaleString("fr-FR")}</p><table><thead><tr><th>Heure</th><th>Ticket</th><th>Articles / références</th><th>Paiement</th><th>Total</th></tr></thead><tbody>${reportRows || `<tr><td colspan="5">Aucune vente caisse aujourd'hui</td></tr>`}</tbody></table><div class="totals"><strong>Total ventes : ${total.toFixed(2)} €</strong><br>${Object.entries(byMethod).map(([method, amount]) => `${method} : ${(amount as number).toFixed(2)} €`).join("<br>")}<br>Monnaie ouverture : ${Number(cashSession.openingCash || 0).toFixed(2)} €<br>Espèces attendues : ${expectedCash.toFixed(2)} €<br>Espèces comptées : ${finalCash.toFixed(2)} €<br>Écart de caisse : ${(finalCash - expectedCash).toFixed(2)} €</div><script>window.onload=()=>window.print()</script></body></html>`);
      reportWindow.document.close();
    }
    await saveCashSession({ status: "closed", closedAt: new Date().toISOString(), finalCash, expectedCash });
    setSuccessMessage("Caisse clôturée et récapitulatif prêt à enregistrer en PDF."); setTimeout(() => setSuccessMessage(""), 4000);
  };
  const viewCashClosurePdf = (closure: CashClosure) => {
    const rows = (closure.sales || []).map(renderCashSaleRow).join("");
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) return;
    win.document.write(`<!doctype html><html><head><title>Clôture caisse LYJY</title><style>body{font-family:Arial;padding:32px;color:#222}h1{color:#9a773f}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #ccc;padding:8px;font-size:12px;text-align:left}th{background:#eee}.totals{margin-top:24px;line-height:1.8}</style></head><body><h1>LYJY ATELIER — Clôture de caisse</h1><p>Date : ${new Date(closure.closedAt || "").toLocaleString("fr-FR")}</p><table><thead><tr><th>Heure</th><th>Ticket</th><th>Articles / références</th><th>Paiement</th><th>Total</th></tr></thead><tbody>${rows || `<tr><td colspan="5">Aucune vente</td></tr>`}</tbody></table><div class="totals"><strong>Total ventes : ${Number(closure.total || 0).toFixed(2)} €</strong><br>${Object.entries(closure.byMethod || {}).map(([method, amount]) => `${method} : ${(amount as number).toFixed(2)} €`).join("<br>")}<br>Fond de caisse : ${Number(closure.openingCash || 0).toFixed(2)} €<br>Espèces attendues : ${Number(closure.expectedCash || 0).toFixed(2)} €<br>Espèces comptées : ${Number(closure.finalCash || 0).toFixed(2)} €<br>Écart : ${(Number(closure.finalCash || 0) - Number(closure.expectedCash || 0)).toFixed(2)} €</div><script>window.onload=()=>window.print()</script></body></html>`);
    win.document.close();
  };
  const deleteCashClosure = async (closure: CashClosure) => {
    if (!window.confirm(`Supprimer le PDF de clôture du ${new Date(closure.closedAt || "").toLocaleString("fr-FR")} ?`)) return;
    try {
      await deleteDoc(doc(db, "cashClosures", closure.id));
      setSuccessMessage("PDF de clôture supprimé."); setTimeout(() => setSuccessMessage(""), 3000);
    } catch { alert("Impossible de supprimer ce PDF de clôture."); }
  };

  return (
    <main className={`min-h-screen flex flex-col font-sans px-6 py-6 md:px-16 transition-colors duration-500 ${
      isDayMode ? "bg-background text-stone-900" : "bg-background text-foreground"
    }`}>
      <header className={`flex items-center justify-between border-b pb-6 mb-10 transition-colors duration-500 ${
        isDayMode ? "border-stone-200" : "border-line"
      }`}>
        <h1 className="text-lg font-serif tracking-[0.2em] text-accent">Administration LYJY</h1>

        <div className="flex items-center gap-4">
          <button
            onClick={toggleDayMode}
            className="flex items-center gap-2 cursor-pointer text-xs tracking-[0.2em] uppercase font-light"
          >
            {isDayMode ? <Moon className="w-4 h-4 text-stone-700" /> : <Sun className="w-4 h-4 text-yellow-500" />}
            <span>{isDayMode ? "Nuit" : "Jour"}</span>
          </button>
          <button onClick={() => setActiveTab("tutorial")} className={`pb-2 transition-colors ${activeTab === "tutorial" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}>Tutoriel</button>
          <a href="/admin/tirage" className="pb-2 text-muted transition-colors hover:text-accent">Tirage au sort</a>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 uppercase tracking-widest border border-red-500/30 px-3 py-1"
            title="Déconnexion"
          >
            <LogOut className="w-3 h-3" /> Quitter
          </button>
        </div>
      </header>

      <div className="max-w-5xl mx-auto w-full space-y-6">

        <div className="text-xs text-muted" role="status" aria-live="polite">
          {Object.values(dashboardSync).includes("error")
            ? "Synchronisation interrompue. Les compteurs peuvent être anciens. Rechargez la page."
            : Object.values(dashboardSync).includes("loading")
              ? "Chargement des commandes et du stock…"
              : Object.values(dashboardSync).includes("cache")
                ? "Données locales affichées. Connexion au serveur en cours…"
                : "Commandes et stock synchronisés en direct."}
          <span className="block mt-1">Commandes du site et de la caisse{statsSince ? " depuis le " + new Date(statsSince).toLocaleString("fr-FR") : " depuis le début"}. Stock physique de l’inventaire, articles masqués compris.</span>
        </div>
        {/* DASHBOARD STATISTIQUES (KPIs) */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          <div className={`p-5 border space-y-2 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
            <div className="flex justify-between items-center text-muted">
              <span className="text-xs uppercase tracking-widest">Chiffre d’Affaires</span>
              <Euro className="w-4 h-4 text-accent" />
            </div>
            <p className="text-2xl font-serif text-accent">{totalRevenue.toFixed(2)} €</p>
          </div>

          <div className={`p-5 border space-y-2 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
            <div className="flex justify-between items-center text-muted">
              <span className="text-xs uppercase tracking-widest">Commandes Validées</span>
              <TrendingUp className="w-4 h-4 text-green-400" />
            </div>
            <p className="text-2xl font-serif">{visibleStatsOrders.length}</p>
          </div>

          <div className={`p-5 border space-y-2 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
            <div className="flex justify-between items-center text-muted">
              <span className="text-xs uppercase tracking-widest">Alerte Stock Faible</span>
              <AlertTriangle className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-serif text-amber-500">{lowStockArticles.length} bijou(x)</p>
          </div>

          <div className={`p-5 border space-y-2 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
            <div className="flex justify-between items-center text-muted">
              <span className="text-xs uppercase tracking-widest">Stock total</span>
              <Package className="w-4 h-4 text-accent" />
            </div>
            <p className="text-2xl font-serif text-accent">{totalStockQuantity}</p>
            <p className="text-[10px] uppercase tracking-widest text-muted">pièce(s) en stock</p>
          </div>

          <div className={`p-5 border space-y-2 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
            <div className="flex justify-between items-center text-muted">
              <span className="text-xs uppercase tracking-widest">Valeur du stock</span>
              <Euro className="w-4 h-4 text-accent" />
            </div>
            <p className="text-2xl font-serif text-accent">{totalStockValue.toFixed(2)} €</p>
            <p className="text-[10px] uppercase tracking-widest text-muted">au prix client</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!window.confirm("Remettre à zéro le chiffre d’affaires et le nombre de commandes validées ? Les commandes resteront conservées dans l’onglet Commandes.")) return;
            const now = Date.now();
            setDoc(doc(db, "settings", "statistics"), { since: now, updatedAt: new Date().toISOString() }).then(() => setStatsSince(now)).catch(() => alert("Impossible de synchroniser la remise à zéro."));
            setSuccessMessage("Statistiques remises à zéro.");
            setTimeout(() => setSuccessMessage(""), 3000);
          }}
          className="text-[10px] uppercase tracking-widest text-muted hover:text-accent"
        >
          Remettre les statistiques à zéro
        </button>
        <div className="flex flex-wrap items-end gap-3 border border-line p-4"><label className="text-xs uppercase tracking-widest text-muted">Seuil d’alerte stock<input type="number" min="0" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(Math.max(0, Number(e.target.value) || 0))} className="mt-1 block w-28 border border-line bg-background p-2 text-sm text-foreground" /></label><button type="button" onClick={() => setDoc(doc(db, "settings", "inventory"), { lowStockThreshold, updatedAt: new Date().toISOString() })} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Enregistrer le seuil</button></div>

        {/* NAVIGATION DES ONGLETS */}
        <div className="flex gap-4 border-b border-line pb-4 text-xs tracking-[0.2em] uppercase flex-wrap">
          <button
            onClick={() => setActiveTab("orders")}
            className={`pb-2 transition-colors ${activeTab === "orders" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}
          >
            Commandes ({onlineOrders.length})
          </button>
          <button
            onClick={() => setActiveTab("articles")}
            className={`pb-2 transition-colors ${activeTab === "articles" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}
          >
            Articles ({articles.length})
          </button>
          <button onClick={() => setActiveTab("inventory")} className={`pb-2 transition-colors ${activeTab === "inventory" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}>Inventaire ({inventoryRows.length})</button>
          <a href="/admin/tirage" className="pb-2 text-muted transition-colors hover:text-accent">Tirage au sort</a>
          <button
            onClick={() => setActiveTab("advent")}
            className={`pb-2 transition-colors ${activeTab === "advent" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}
          >
            Calendrier Avent ({adventArticles.length})
          </button>
          <button
            onClick={() => setActiveTab("coupons")}
            className={`pb-2 transition-colors ${activeTab === "coupons" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}
          >
            Codes Promo ({coupons.length})
          </button>
          <button
            onClick={() => setActiveTab("giftCards")}
            className={`pb-2 transition-colors ${activeTab === "giftCards" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}
          >
            Cartes Cadeaux ({giftCards.length})
          </button>
          <button
            onClick={() => setActiveTab("users")}
            className={`pb-2 transition-colors ${activeTab === "users" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}
          >
            Inscrits ({users.length})
          </button>
          <button onClick={() => setActiveTab("codes")} className={`pb-2 transition-colors ${activeTab === "codes" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}>
            Codes / QR ({codeItems.length})
          </button>
          <button onClick={() => setActiveTab("stockHistory")} className={`pb-2 transition-colors ${activeTab === "stockHistory" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}>Historique stock</button>
          <button onClick={() => setActiveTab("returns")} className={`pb-2 transition-colors ${activeTab === "returns" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}>Retours ({returnRequests.length})</button>
          <button onClick={() => setActiveTab("cashier")} className={`pb-2 transition-colors ${activeTab === "cashier" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}>Caisse</button>
          <button onClick={() => { setActiveTab("contact"); loadMailboxes().catch(() => undefined); }} className={`pb-2 transition-colors ${activeTab === "contact" ? "text-accent border-b-2 border-[#C4A77D]" : "text-muted hover:text-secondary"}`}>Contact ({contactMessages.filter(message => message.status === "unread").length})</button>
        </div>

        {successMessage && (
          <div className="bg-green-500/10 border border-green-500/30 text-green-400 text-xs p-3 flex items-center gap-2">
            <Check className="w-4 h-4" /> {successMessage}
          </div>
        )}

        {activeTab === "cashier" && lastCashSale && <div className="border border-green-500/30 bg-green-500/10 p-4 space-y-3"><p className="text-sm text-green-400">Vente terminée. Que souhaitez-vous faire du ticket ?</p><div className="flex flex-col md:flex-row gap-2"><button type="button" onClick={copyCashTicket} className="border border-[#C4A77D] px-4 py-2 text-xs uppercase">Copier le ticket</button><input type="email" value={cashTicketEmail} onChange={(e) => setCashTicketEmail(e.target.value)} placeholder="E-mail du client" className="flex-1 border border-line bg-background px-3 py-2 text-sm" /><button type="button" onClick={() => emailCashTicket().catch((error) => alert(error.message))} disabled={!cashTicketEmail.trim()} className="bg-[#C4A77D] px-4 py-2 text-xs uppercase text-black disabled:opacity-50">Envoyer par e-mail</button></div></div>}

        {activeTab === "tutorial" && <AdminTutorial />}

        {activeTab === "inventory" && <section className={`p-6 border space-y-5 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}><h2 className="font-serif text-2xl text-accent">Inventaire boutique</h2><p className="text-sm text-muted">Comptage réel, écarts et validation du stock.</p><input value={inventorySearch} onChange={e => setInventorySearch(e.target.value)} placeholder="Rechercher un article ou une référence" className="w-full border border-line bg-background p-3 text-sm" /><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-line text-xs uppercase text-muted"><th className="p-3">Article</th><th className="p-3">Référence</th><th className="p-3">Stock théorique</th><th className="p-3">Comptage réel</th><th className="p-3">Écart</th><th className="p-3">Action</th></tr></thead><tbody>{filteredInventoryRows.map((row: InventoryRow) => { const counted = inventoryCounts[row.key] === undefined ? null : Number(inventoryCounts[row.key]); const delta = counted === null || !Number.isFinite(counted) ? null : counted - row.quantity; return <tr key={row.key} className="border-b border-line"><td className="p-3 text-accent">{row.title}</td><td className="p-3 text-muted">{row.ref || "—"}</td><td className="p-3">{row.quantity}</td><td className="p-3"><input type="number" min="0" value={inventoryCounts[row.key] ?? ""} onChange={e => setInventoryCounts(current => ({ ...current, [row.key]: e.target.value }))} className="w-24 border border-line bg-background p-2" /></td><td className="p-3">{delta === null ? "—" : delta > 0 ? `+${delta}` : delta}</td><td className="p-3"><button type="button" onClick={() => validateInventoryCount(row).catch(() => alert("Impossible de valider."))} disabled={inventoryCounts[row.key] === undefined || inventoryCounts[row.key] === ""} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase disabled:opacity-40">Valider</button></td></tr>; })}</tbody></table></div></section>}

        {activeTab === "stockHistory" && <section className={`p-6 border space-y-5 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}><h2 className="font-serif text-2xl text-accent">Historique des mouvements de stock</h2><div className="flex flex-wrap gap-2"><input value={stockMovementSearch} onChange={e => setStockMovementSearch(e.target.value)} placeholder="Article ou référence" className="border border-line bg-background p-2 text-sm" /><input type="date" value={stockMovementFrom} onChange={e => setStockMovementFrom(e.target.value)} className="border border-line bg-background p-2 text-sm" /><input type="date" value={stockMovementTo} onChange={e => setStockMovementTo(e.target.value)} className="border border-line bg-background p-2 text-sm" /></div>{filteredStockMovements.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-line text-xs uppercase text-muted"><th className="p-3">Date</th><th className="p-3">Article</th><th className="p-3">Référence</th><th className="p-3">Type</th><th className="p-3">Quantité</th><th className="p-3">Motif</th></tr></thead><tbody>{filteredStockMovements.map((movement: StockMovement) => <tr key={movement.id} className="border-b border-line"><td className="p-3 text-muted">{movement.createdAt ? new Date(movement.createdAt).toLocaleString("fr-FR") : "—"}</td><td className="p-3">{movement.articleTitle || movement.articleId}</td><td className="p-3 text-muted">{movement.reference || "—"}</td><td className="p-3 text-accent">{movement.type || "—"}</td><td className="p-3">{movement.quantity ?? "—"}</td><td className="p-3 text-muted">{movement.reason || "—"}</td></tr>)}</tbody></table></div> : <p className="text-sm text-muted">Aucun mouvement pour ces filtres.</p>}</section>}

        {activeTab === "returns" && <section className={`p-6 border space-y-5 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}><h2 className="font-serif text-2xl text-accent">Retours et remboursements</h2>{returnRequests.length ? <div className="space-y-3">{returnRequests.map((request: ReturnRequest) => <div key={request.id} className="flex flex-col gap-3 border border-line p-4 md:flex-row md:items-center md:justify-between"><div><p className="text-accent">Commande {request.orderId}</p><p className="text-sm">{request.clientName} · {Number(request.total || 0).toFixed(2)} €</p><p className="text-xs text-muted">{request.reason} · {request.createdAt ? new Date(request.createdAt).toLocaleString("fr-FR") : ""}</p></div><div className="flex flex-wrap gap-2"><span className="border border-line px-2 py-2 text-xs uppercase">{request.status}</span><button type="button" onClick={() => updateReturnStatus(request, "accepted")} className="border border-[#C4A77D] px-2 py-2 text-xs uppercase">Accepter</button><button type="button" onClick={() => updateReturnStatus(request, "refunded")} className="border border-green-600/60 px-2 py-2 text-xs uppercase text-green-400">Remboursé</button><button type="button" onClick={() => updateReturnStatus(request, "refused")} className="border border-red-500/60 px-2 py-2 text-xs uppercase text-red-400">Refuser</button></div></div>)}</div> : <p className="text-sm text-muted">Aucune demande de retour.</p>}</section>}

        {activeTab === "contact" && <section className={`p-6 border space-y-6 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
          <div><h2 className="font-serif text-2xl text-accent">Contact et e-mails</h2><p className="mt-2 text-sm text-muted">Les messages envoyés depuis le formulaire du site apparaissent ici. Les adresses ajoutées servent de destinataires pour les e-mails administratifs.</p></div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {false && (<div className="space-y-4 border border-line p-4"><h3 className="text-accent">Boîtes OVH connectées</h3><input value={mailboxEmail} onChange={e => setMailboxEmail(e.target.value)} placeholder="adresse@ton-domaine.fr" className="w-full border border-line bg-background p-2 text-sm" /><input type="password" value={mailboxPassword} onChange={e => setMailboxPassword(e.target.value)} placeholder="Mot de passe OVH" className="w-full border border-line bg-background p-2 text-sm" /><div className="flex flex-wrap gap-2"><button type="button" onClick={() => connectMailbox("test").catch(() => setMailboxStatus("Connexion impossible."))} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Tester</button><button type="button" onClick={() => connectMailbox("save").catch(() => setMailboxStatus("Enregistrement impossible."))} className="bg-[#C4A77D] px-3 py-2 text-xs uppercase text-black">Connecter la boîte</button></div>{mailboxStatus && <p className="text-sm text-accent">{mailboxStatus}</p>}{mailboxes.map(mailbox => <div key={mailbox.id} className="border-b border-line py-2 text-sm">{mailbox.email} <span className="text-muted">(IMAP OVH)</span></div>)}<p className="text-xs text-muted">Serveur OVH : imap.mail.ovh.net · port 993 SSL. Le mot de passe est chiffré côté serveur.</p></div>)}
            <div className="space-y-4 border border-line p-4"><h3 className="text-accent">Envoyer un e-mail</h3><p className="text-xs text-muted">{selectedClientEmails.length ? `${selectedClientEmails.length} client(s) sélectionné(s)` : "Destinataire manuel"}</p><input type="email" list="contact-recipient-suggestions" value={contactTo} onChange={e => setContactTo(e.target.value)} placeholder="destinataire@example.com" className="w-full border border-line bg-background p-2 text-sm" /><datalist id="contact-recipient-suggestions">{Array.from(new Set([...contactRecipients, ...clientEmailsFromOrders])).map(address => <option key={address} value={address} />)}</datalist><input value={contactSubject} onChange={e => setContactSubject(e.target.value)} placeholder="Objet" className="w-full border border-line bg-background p-2 text-sm" /><textarea value={contactMessage} onChange={e => setContactMessage(e.target.value)} placeholder="Votre message" rows={7} className="w-full border border-line bg-background p-2 text-sm" /><button type="button" onClick={() => sendAdminContactEmail().catch(() => setContactStatus("Échec de l’envoi."))} className="bg-[#C4A77D] px-4 py-2 text-xs uppercase text-black">Envoyer avec le style LYJY</button>{contactStatus && <p className="text-sm text-accent">{contactStatus}</p>}</div>
          </div>
          {false && (<div className="border border-line p-4"><div className="mb-4 flex items-center justify-between gap-3"><h3 className="text-accent">Boîte de réception OVH</h3><button type="button" onClick={() => syncExternalMessages().catch(() => setMailboxStatus("Synchronisation impossible."))} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Synchroniser</button></div><div className="grid min-h-[480px] grid-cols-1 overflow-hidden border border-line md:grid-cols-[190px_280px_1fr]"><aside className="border-b border-line p-3 md:border-b-0 md:border-r"><p className="mb-3 text-xs uppercase tracking-widest text-muted">Boîtes</p>{mailboxes.map(mailbox => <button key={mailbox.id} type="button" onClick={() => setExternalMessages(current => current.filter(message => message.mailbox === mailbox.email))} className="block w-full truncate px-2 py-2 text-left text-sm text-accent">✉ {mailbox.email}</button>)}</aside><div className="border-b border-line md:border-b-0 md:border-r">{externalMessages.length ? externalMessages.map(message => <button key={message.id} type="button" onClick={() => setSelectedExternalMessage(message)} className={`block w-full border-b border-line p-3 text-left ${selectedExternalMessage?.id === message.id ? "bg-[#C4A77D]/15" : ""}`}><p className="truncate text-sm">{message.subject}</p><p className="truncate text-xs text-muted">{message.from}</p><p className="text-[10px] text-stone-600">{message.date ? new Date(message.date).toLocaleString("fr-FR") : ""}</p></button>) : <p className="p-4 text-sm text-muted">Synchronise pour voir les messages.</p>}</div><div className="p-5">{selectedExternalMessage ? <><div className="mb-5 flex items-start justify-between gap-3 border-b border-line pb-4"><div><h4 className="text-lg text-accent">{selectedExternalMessage?.subject}</h4><p className="text-xs text-muted">De : {selectedExternalMessage?.from}<br />{selectedExternalMessage?.date ? new Date(selectedExternalMessage?.date || "").toLocaleString("fr-FR") : ""}</p></div><button type="button" onClick={() => selectedExternalMessage && deleteExternalMessage(selectedExternalMessage)} className="text-xs uppercase text-red-400">Supprimer</button></div><div className="max-w-none whitespace-pre-wrap text-sm leading-7 text-foreground" dangerouslySetInnerHTML={{ __html: selectedExternalMessage?.body || "Aucun contenu lisible." }} /></> : <p className="text-sm text-muted">Sélectionne un message pour le lire.</p>}</div></div></div>)}
          <div className="border border-line p-4"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="text-accent">E-mails clients</h3><div className="flex gap-2"><button type="button" onClick={() => setSelectedClientEmails(selectedClientEmails.length === clientEmailsFromOrders.length ? [] : clientEmailsFromOrders)} className="border border-line px-3 py-2 text-xs uppercase">{selectedClientEmails.length === clientEmailsFromOrders.length ? "Tout désélectionner" : "Tout sélectionner"}</button></div></div>{clientEmailsFromOrders.length ? <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto md:grid-cols-2">{clientEmailsFromOrders.map(email => <label key={email} className="flex items-center gap-2 border border-line p-2 text-sm"><input type="checkbox" checked={selectedClientEmails.includes(email)} onChange={event => setSelectedClientEmails(current => event.target.checked ? Array.from(new Set([...current, email])) : current.filter(item => item !== email))} /><span className="truncate">{email}</span><button type="button" onClick={() => { setContactTo(email); setSelectedClientEmails([email]); }} className="ml-auto text-xs uppercase text-accent">Choisir</button></label>)}</div> : <p className="text-sm text-muted">Aucune adresse client trouvée dans les commandes.</p>}</div>
          <div className="border border-line p-4"><h3 className="mb-4 text-accent">Messages reçus via le site</h3>{contactMessages.length ? <div className="space-y-3">{contactMessages.map(message => <article key={message.id} className="border border-line p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{message.firstName} {message.lastName} · <a className="text-accent" href={`mailto:${message.email}`}>{message.email}</a></p><div className="flex items-center gap-3"><span className="text-xs text-muted">{message.createdAt ? new Date(message.createdAt).toLocaleString("fr-FR") : ""}</span><button type="button" onClick={() => deleteContactMessage(message).catch(() => alert("Impossible de supprimer le message."))} className="text-xs uppercase text-red-400">Supprimer</button></div></div>{message.orderNumber && <p className="mt-1 text-xs text-muted">Commande : {message.orderNumber}</p>}<p className="mt-3 whitespace-pre-wrap text-sm">{message.message}</p>{message.status === "unread" && <button type="button" onClick={() => markContactMessageRead(message)} className="mt-3 border border-[#C4A77D] px-3 py-1 text-xs uppercase">Marquer comme lu</button>}</article>)}</div> : <p className="text-sm text-muted">Aucun message reçu pour le moment.</p>}</div>
        </section>}

        {activeTab === "codes" && <section className={`p-6 border space-y-6 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div><h2 className="font-serif text-2xl text-accent">Codes-barres et QR codes</h2><p className="text-xs text-muted mt-1">Télécharge les codes de chaque article et de chaque variante.</p></div>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={downloadReferencesPdf} className="border border-[#C4A77D] px-4 py-3 text-xs uppercase tracking-widest">PDF références + quantités</button><button type="button" onClick={exportReferencesCsv} className="border border-line px-4 py-3 text-xs uppercase tracking-widest">Export CSV</button><button type="button" onClick={exportCustomersCsv} className="border border-line px-4 py-3 text-xs uppercase tracking-widest">Export clients</button><button type="button" onClick={exportSalesCsv} className="border border-line px-4 py-3 text-xs uppercase tracking-widest">Export ventes</button><button type="button" onClick={exportBackupJson} className="border border-line px-4 py-3 text-xs uppercase tracking-widest">Sauvegarde JSON</button></div>
            <input value={codeSearch} onChange={(e) => setCodeSearch(e.target.value)} placeholder="Rechercher une référence..." className="border border-line bg-background p-3 text-sm" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {codeItems.map((item: CodeItem) => {
              const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(item.ref)}`;
              return <div key={item.id} className="border border-line p-4 flex flex-col gap-3">
                <div className="flex items-center gap-3"><NextImage width={768} height={512} unoptimized src={item.imageUrl || "/logo.png"} alt="" className="h-12 w-12 object-cover border border-line" /><div><p className="text-accent">{item.title}</p><p className="text-xs text-muted">{item.label} · Réf. {item.ref}</p></div></div>
                <div className="flex items-center justify-center gap-6 bg-white p-3"><div><svg xmlns="http://www.w3.org/2000/svg" width="190" height="100" viewBox="0 0 190 100"><rect width="190" height="100" fill="white"/><g fill="black">{item.ref.split("").map((digit: string, index: number) => <rect key={index} x={10 + index * 12} y="8" width="6" height="70" />)}</g><text x="95" y="93" textAnchor="middle" fontSize="13" fill="black">{item.ref}</text></svg></div><NextImage width={768} height={512} unoptimized src={qrUrl} alt={`QR ${item.ref}`} className="h-24 w-24" /></div>
                <div className="flex flex-wrap gap-2"><button type="button" onClick={() => downloadBarcode(item)} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Télécharger code-barres</button><button type="button" onClick={() => printLabel(item)} className="border border-line px-3 py-2 text-xs uppercase">Imprimer étiquette</button><a href={qrUrl} download={`qr-${item.ref}.png`} target="_blank" rel="noreferrer" className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Télécharger QR code</a></div>
              </div>;
            })}
          </div>
        </section>}

        {activeTab === "cashier" && <section className={`p-6 border grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6 ${isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"}`}>
          <div>
            <h2 className="font-serif text-2xl text-accent mb-4">Caisse enregistreuse</h2>
            <div className="mb-5 flex flex-wrap items-center gap-2 border border-line p-3">
              <span className={`mr-2 text-xs uppercase tracking-widest ${cashSession?.status === "open" ? "text-green-400" : cashSession?.status === "paused" ? "text-amber-400" : "text-red-400"}`}>
                Caisse : {cashSession?.status === "open" ? "ouverte" : cashSession?.status === "paused" ? "en pause" : "fermée"}
              </span>
              {cashSession?.status === "closed" && <button type="button" onClick={openCashRegister} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Ouverture caisse</button>}
              {(cashSession?.status === "open" || cashSession?.status === "paused") && <button type="button" onClick={toggleCashPause} className="border border-stone-600 px-3 py-2 text-xs uppercase">{cashSession.status === "paused" ? "Reprendre" : "Pause"}</button>}
              {(cashSession?.status === "open" || cashSession?.status === "paused") && <button type="button" onClick={closeCashRegister} className="border border-red-500/60 px-3 py-2 text-xs uppercase text-red-300">Clôture caisse</button>}
              {cashSession?.status !== "closed" && <span className="text-xs text-muted">Fond initial : {Number(cashSession.openingCash || 0).toFixed(2)} €</span>}
            </div>
{cashCustomerPrompt && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-md border border-[#C4A77D] bg-surface p-6 text-center"><h3 className="font-serif text-xl text-accent">Créer un compte client ?</h3><p className="my-4 text-sm text-muted">Le client pourra recevoir ses points fidélité et retrouver ses achats en ligne. Un e-mail lui sera envoyé pour créer son mot de passe.</p><div className="grid grid-cols-2 gap-3"><button type="button" onClick={() => { setCashCustomerPrompt(false); setCashCustomerDialog(true); }} className="bg-[#C4A77D] py-3 text-black uppercase">Oui, inscrire</button><button type="button" onClick={() => { setCashCustomerPrompt(false); setCashCustomerWantsAccount(false); setCashPaymentOpen(true); setCashPaymentMethod("Espèces"); setCashAmountReceived(""); }} className="border border-line py-3 uppercase">Non, continuer</button></div></div></div>}\n            {cashCustomerDialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-2xl border border-[#C4A77D] bg-surface p-5"><div className="mb-4 flex items-center justify-between"><h3 className="font-serif text-xl text-accent">Créer un compte client</h3><button type="button" onClick={() => setCashCustomerDialog(false)} className="text-muted"><X /></button></div><p className="mb-4 text-sm text-muted">Le client recevra un e-mail pour choisir son mot de passe. Ses points seront automatiquement rattachés à son compte.</p><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{([["firstName","Prénom"],["lastName","Nom"],["email","E-mail"],["phone","Téléphone"],["street","Adresse"],["postalCode","Code postal"],["city","Ville"]] as const).map(([field,label]) => <label key={field} className="text-xs uppercase tracking-widest text-muted"><span>{label}</span><input type={field === "email" ? "email" : "text"} value={cashNewCustomer[field]} onChange={event => setCashNewCustomer(current => ({ ...current, [field]: event.target.value }))} className="mt-1 w-full border border-line bg-background p-3 text-sm normal-case tracking-normal text-foreground" /></label>)}</div><button type="button" onClick={createCashCustomerInvite} disabled={cashCustomerSaving} className="mt-5 w-full bg-[#C4A77D] py-3 text-black uppercase">{cashCustomerSaving ? "Envoi en cours..." : "Créer et envoyer l'invitation"}</button></div></div>}
            {cashDialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-xl border border-[#C4A77D] bg-surface p-5"><div className="mb-4 flex items-center justify-between"><h3 className="font-serif text-xl text-accent">{cashDialog === "open" ? (cashDialogStep === "code" ? "Créer le code caisse" : "Fond de caisse de départ") : cashDialogStep === "code" ? "Code caisse" : "Comptage de clôture"}</h3><button type="button" onClick={() => setCashDialog(null)} className="text-muted"><X /></button></div>{cashDialogStep === "code" ? <><div className="mb-4 border border-line bg-background p-4 text-center text-2xl tracking-[0.5em]">{cashDialogCode || "••••"}</div><div className="grid grid-cols-3 gap-2">{["1","2","3","4","5","6","7","8","9","←","0","C"].map(key => <button key={key} type="button" onClick={() => key === "C" ? setCashDialogCode("") : key === "←" ? setCashDialogCode(value => value.slice(0, -1)) : keypad(key)} className="border border-line py-3 text-lg hover:bg-[#C4A77D] hover:text-black">{key}</button>)}</div><button type="button" onClick={confirmCashDialog} className="mt-4 w-full bg-[#C4A77D] py-3 text-black uppercase">Valider</button></> : <><p className="mb-3 text-sm text-muted">Indiquez le nombre de pièces et de billets présents.</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{cashDenominations.map(([value, label]) => <label key={value} className="border border-line p-2 text-xs"><span className="block text-muted">{label}</span><input type="number" min="0" step="1" value={cashDialogCounts[value] || ""} onChange={event => setCashDialogCounts(current => ({ ...current, [value]: Math.max(0, Number(event.target.value) || 0) }))} className="mt-1 w-full border border-line bg-background p-2 text-center" /></label>)}</div><p className="mt-4 flex justify-between border-t border-line pt-3 text-lg text-accent"><span>Total compté</span><strong>{countedCash.toFixed(2)} €</strong></p><button type="button" onClick={confirmCashDialog} className="mt-3 w-full bg-green-600 py-3 uppercase text-white">{cashDialog === "close" ? "Valider la clôture" : "Valider le fond de caisse"}</button></>}</div></div>}
            {manualDialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-sm border border-[#C4A77D] bg-surface p-5"><div className="mb-4 flex items-center justify-between"><h3 className="font-serif text-xl text-accent">Divers manuel</h3><button type="button" onClick={() => setManualDialog(false)} className="text-muted"><X /></button></div><input value={manualTitle} onChange={event => setManualTitle(event.target.value)} placeholder="Description" className="mb-3 w-full border border-line bg-background p-3" /><div className="mb-4 border border-line bg-background p-4 text-center text-2xl tracking-widest">{manualPrice || "0,00"} €</div><div className="grid grid-cols-3 gap-2">{["1","2","3","4","5","6","7","8","9",",","0","←","C"].map(key => <button key={key} type="button" onClick={() => key === "C" ? setManualPrice("") : key === "←" ? setManualPrice(value => value.slice(0, -1)) : setManualPrice(value => `${value}${key}`)} className="border border-line py-3 text-lg hover:bg-[#C4A77D] hover:text-black">{key}</button>)}</div><button type="button" onClick={confirmManualCashItem} className="mt-4 w-full bg-green-600 py-3 uppercase text-white">Ajouter au ticket</button></div></div>}
            <div className="mb-4 border border-line p-3"><div className="flex flex-wrap items-center gap-2"><span className="text-xs uppercase tracking-widest text-muted">Client de la vente</span>{cashCustomer ? <span className="border border-green-500/40 px-2 py-1 text-sm text-green-300">{cashCustomer.firstName} {cashCustomer.lastName} · {cashCustomer.loyaltyPoints || 0} points</span> : <span className="text-sm text-muted">Client comptoir</span>}<button type="button" onClick={() => { setCashCustomer(null); setCashCustomerResults([]); setCashCustomerSearch(""); setCashCustomerWantsAccount(null); }} className="ml-auto border border-[#C4A77D] px-3 py-2 text-xs uppercase">{cashCustomer ? "Changer" : "Associer un client"}</button></div>{cashCustomerWantsAccount === null && !cashCustomer && <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto_auto]"><input value={cashCustomerSearch} onChange={event => searchCashCustomers(event.target.value)} placeholder="Nom, prénom ou code postal..." className="border border-line bg-background p-3 text-sm" /><button type="button" onClick={() => setCashCustomerDialog(true)} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Nouveau client</button><button type="button" onClick={() => setCashCustomerWantsAccount(false)} className="border border-line px-3 py-2 text-xs uppercase">Sans compte</button></div>}{cashCustomerResults.length > 0 && !cashCustomer && <div className="mt-2 grid gap-1">{cashCustomerResults.map(customer => <button key={customer.id} type="button" onClick={() => { setCashCustomer(customer); setCashCustomerResults([]); setCashCustomerSearch(`${customer.firstName} ${customer.lastName}`); }} className="border border-line p-2 text-left text-sm hover:border-[#C4A77D]">{customer.firstName} {customer.lastName} · {customer.addressDetails?.postalCode || ""} · {customer.email}</button>)}</div>}{cashCustomer && <p className="mt-2 text-xs text-muted">Cette vente ajoutera automatiquement les points au compte client.</p>}</div><div className="mb-3 flex gap-2"><input value={cashBarcode} onChange={event => setCashBarcode(event.target.value.replace(/[\u0000-\u001F\u007F]/g, "").replace(/²/g, "0"))} onKeyDown={handleCashBarcodeScan} placeholder="Scanner une référence / code-barres puis Entrée..." autoComplete="off" className="w-full border border-[#C4A77D] bg-background p-3 text-sm" /><span className="flex items-center border border-line px-3 text-xs uppercase tracking-widest text-muted">SCAN</span></div><div className="grid grid-cols-1 md:grid-cols-[1fr_220px_auto] gap-3 mb-4"><input value={cashSearch} onChange={(e) => setCashSearch(e.target.value)} placeholder="Rechercher par article ou référence..." className={`w-full p-3 border ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line text-foreground"}`} /><select value={cashCategory} onChange={(e) => setCashCategory(e.target.value)} className={`w-full p-3 border ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`}><option value="all">Toutes les catégories</option>{catalogTaxonomy.categories.filter(item => item.isVisible).map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select><button type="button" onClick={addManualCashItem} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Divers manuel</button></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto pr-2">{cashProducts.map((article: CatalogArticle) => <div key={article.id} className="border border-line p-3 space-y-2"><NextImage width={768} height={512} unoptimized src={article.imageUrl || article.imageUrls?.[0] || "/logo.png"} alt={article.title} className="w-full h-28 object-cover" /><p className="text-accent">{article.title}</p><p className="text-[10px] text-muted">Réf. : {formatCatalogRef(article.ref) || "—"}</p><p className="text-xs text-muted">Stock : {getArticleStock(article)} · {(Number(article.finalPrice ?? article.price) || 0).toFixed(2)} €</p>{Array.isArray(article.variants) && article.variants.filter((variant: CatalogVariant) => variant.isAvailable !== false && Number(variant.quantity) > 0).length > 0 ? <div className="flex flex-wrap gap-2">{article.variants.filter((variant: CatalogVariant) => variant.isAvailable !== false && Number(variant.quantity) > 0).map((variant: CatalogVariant, index: number) => { const cashVariant = { ...variant, ref: variant.ref || `${formatCatalogRef(article.ref)}${String(index + 1).padStart(2, "0")}` }; return <button key={variant.label} type="button" onClick={() => addCashItem(article, cashVariant)} className="border border-[#C4A77D]/50 px-2 py-1 text-xs">{variant.label}{variant.size ? ` · ${variant.size}` : ""}{cashVariant.ref ? ` · Réf. ${formatCatalogRef(cashVariant.ref)}` : ""}</button>; })}</div> : <button type="button" onClick={() => addCashItem(article)} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Ajouter</button>}</div>)}</div>
          </div>
          <div className="border border-line p-4 h-fit"><h3 className="text-accent uppercase tracking-widest mb-4">Ticket</h3><div className="mb-3 border border-[#C4A77D]/50 bg-[#C4A77D]/10 p-2 text-center text-sm text-accent">Fidélité : <strong>{Math.floor(cashTotal)} point{Math.floor(cashTotal) > 1 ? "s" : ""}</strong>{cashCustomer ? ` · Après vente : ${Number(cashCustomer.loyaltyPoints || 0) + Math.floor(cashTotal)} points` : ""}</div>{cashCart.length === 0 ? <p className="text-sm text-muted">Aucun article ajouté.</p> : <div className="space-y-3">{cashCart.map((item) => <div key={item.key} className="flex justify-between gap-3 border-b border-line pb-2 text-sm"><div><p>{item.title}</p><p className="text-xs text-muted">{item.variantLabel}{item.variantSize ? ` · ${item.variantSize}` : ""} × {item.quantity}</p></div><button type="button" onClick={() => setCashCart(cashCart.filter((line) => line.key !== item.key))} className="text-red-400 text-xs">Retirer</button></div>)}<p className="flex justify-between border-t border-line pt-3 text-xl text-accent"><span>TOTAL</span><span>{cashTotal.toFixed(2)} €</span></p><button type="button" onClick={startCashPayment} className="w-full bg-[#C4A77D] py-3 text-black uppercase tracking-widest">TOTAL / ENCAISSER</button>{cashPaymentOpen && <div className="space-y-3 border border-[#C4A77D]/40 p-3"><p className="text-xs uppercase tracking-widest text-muted">Mode de paiement</p>{cashCustomer && Number(cashCustomer.loyaltyPoints || 0) > 0 && <div className="border border-[#C4A77D]/50 bg-[#C4A77D]/10 p-3"><label className="block text-xs uppercase tracking-widest text-muted">Utiliser mes points fidélité ({cashCustomer.loyaltyPoints} disponibles)</label><div className="mt-2 flex items-center gap-2"><input type="number" min="0" max={Math.min(Number(cashCustomer.loyaltyPoints || 0), Math.floor(cashGrossTotal * 100))} step="1" value={cashLoyaltyPointsUsed || ""} onChange={event => setCashLoyaltyPointsUsed(Math.min(Number(cashCustomer.loyaltyPoints || 0), Math.floor(cashGrossTotal * 100), Math.max(0, Number(event.target.value) || 0)))} placeholder="0" className="w-full border border-line bg-background p-2" /><span className="text-sm text-accent">− {(cashLoyaltyPointsUsed * 0.01).toFixed(2)} €</span></div></div>}<div className="grid grid-cols-2 gap-2">{["Espèces", "Carte bancaire", "Chèque", "Autre"].map((method) => <button key={method} type="button" onClick={() => { setCashPaymentMethod(method); if (method !== "Espèces") setCashAmountReceived(cashTotal.toFixed(2)); }} className={`border px-2 py-3 text-xs ${cashPaymentMethod === method ? "border-[#C4A77D] bg-[#C4A77D] text-black" : "border-line"}`}>{method}</button>)}</div>{cashPaymentMethod === "Espèces" && <><label className="block text-xs uppercase tracking-widest text-muted">Montant reçu</label><input type="number" min={cashTotal} step="0.01" value={cashAmountReceived} onChange={(e) => setCashAmountReceived(e.target.value)} placeholder={cashTotal.toFixed(2)} className="w-full border border-line bg-background p-3 text-lg" /><p className="flex justify-between text-lg text-green-400"><span>Monnaie à rendre</span><span>{cashChange.toFixed(2)} €</span></p></>}{cashPaymentMethod !== "Espèces" && <p className="text-sm text-muted">Montant à encaisser : <strong className="text-accent">{cashTotal.toFixed(2)} €</strong></p>}<button type="button" disabled={isCashSubmitting || (cashPaymentMethod === "Espèces" && (Number(cashAmountReceived) || 0) < cashTotal)} onClick={validateCashSale} className="w-full bg-green-600 py-3 text-white uppercase">{isCashSubmitting ? "Enregistrement..." : "Valider le paiement"}</button></div>}</div>}</div><div className="mt-6 border-t border-line pt-5 lg:col-span-2"><h3 className="mb-3 font-serif text-xl text-accent">PDF des clôtures de caisse</h3>{cashClosures.length === 0 ? <p className="text-sm text-muted">Aucun PDF de clôture enregistré.</p> : <div className="space-y-2">{cashClosures.map(closure => <div key={closure.id} className="flex flex-wrap items-center justify-between gap-3 border border-line p-3"><div><p className="text-sm">Clôture du {new Date(closure.closedAt || "").toLocaleString("fr-FR")}</p><p className="text-xs text-muted">{Number(closure.total || 0).toFixed(2)} € de ventes · espèces {Number(closure.byMethod?.Espèces || 0).toFixed(2)} € · carte {Number(closure.byMethod?.["Carte bancaire"] || 0).toFixed(2)} €</p></div><div className="flex items-center gap-2"><button type="button" onClick={() => viewCashClosurePdf(closure)} className="border border-[#C4A77D] px-3 py-2 text-xs uppercase">Voir le PDF</button><button type="button" onClick={() => deleteCashClosure(closure)} className="border border-red-500/50 p-2 text-red-400 hover:bg-red-500/10" title="Supprimer le PDF"><Trash2 className="h-4 w-4" /></button></div></div>)}</div>}</div>
        </section>}

        {/* ONGLET COMMANDES */}
        {activeTab === "orders" && (
          <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
            <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
              <Package className="w-5 h-5" /> Suivi et Gestion des Commandes
            </h2>
            <form onSubmit={createManualOrder} className="border border-[#C4A77D]/50 bg-[#C4A77D]/5 p-4 space-y-3">
              <div><h3 className="text-accent">Créer une commande cadeau</h3><p className="mt-1 text-xs text-muted">La commande sera visible dans le compte du client. Les e-mails d’expédition et de livraison seront ensuite envoyés depuis les boutons de suivi.</p></div>
              <div className="relative"><input value={manualOrderClientSearch} onChange={event => setManualOrderClientSearch(event.target.value)} placeholder="Rechercher un client par nom, e-mail ou code postal..." className="w-full border border-[#C4A77D] bg-background p-3 text-sm" />{manualOrderClientSearch.trim() && <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto border border-line bg-surface">{manualOrderClientResults.length ? manualOrderClientResults.map((user: Customer) => <button key={user.id} type="button" onClick={() => { const address = user.addressDetails || {}; setManualOrder(current => ({ ...current, clientName: `${user.firstName || ""} ${user.lastName || ""}`.trim(), clientEmail: user.email || "", address: { street: address.street || "", complement: address.complement || "", postalCode: address.postalCode || "", city: address.city || "", country: address.country || "France" } })); setManualOrderClientSearch(`${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email || ""); }} className="block w-full border-b border-line p-3 text-left text-sm hover:bg-[#C4A77D]/10"><span className="block text-accent">{user.firstName} {user.lastName}</span><span className="text-xs text-muted">{user.email} · {user.addressDetails?.postalCode || user.postalCode || ""}</span></button>) : <p className="p-3 text-sm text-muted">Aucun client trouvé.</p>}</div>}</div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2"><input value={manualOrder.clientName} onChange={event => setManualOrder(current => ({ ...current, clientName: event.target.value }))} placeholder="Nom du client" className="border border-line bg-background p-3 text-sm" /><input type="email" required value={manualOrder.clientEmail} onChange={event => setManualOrder(current => ({ ...current, clientEmail: event.target.value }))} placeholder="E-mail du client" className="border border-line bg-background p-3 text-sm" /><input required value={manualOrder.itemName} onChange={event => setManualOrder(current => ({ ...current, itemName: event.target.value }))} placeholder="Cadeau / article" className="border border-line bg-background p-3 text-sm" /><div className="grid grid-cols-2 gap-3"><input type="number" min="1" value={manualOrder.quantity} onChange={event => setManualOrder(current => ({ ...current, quantity: event.target.value }))} placeholder="Quantité" className="border border-line bg-background p-3 text-sm" /><input type="number" min="0" step="0.01" value={manualOrder.total} onChange={event => setManualOrder(current => ({ ...current, total: event.target.value }))} placeholder="Montant (€)" className="border border-line bg-background p-3 text-sm" /></div></div>
              <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={manualOrder.sendConfirmation} onChange={event => setManualOrder(current => ({ ...current, sendConfirmation: event.target.checked }))} /> Envoyer aussi l’e-mail de confirmation avec le style LYJY</label>
              <button type="submit" className="bg-[#C4A77D] px-4 py-3 text-xs uppercase tracking-widest text-black">Créer la commande cadeau</button>{manualOrderStatus && <p className="text-sm text-accent">{manualOrderStatus}</p>}
            </form>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-5"><div className="border border-line p-4"><p className="text-[10px] uppercase tracking-widest text-muted">Chiffre d’affaires</p><p className="mt-2 text-2xl text-accent">{salesRevenue.toFixed(2)} €</p></div><div className="border border-line p-4"><p className="text-[10px] uppercase tracking-widest text-muted">Coût d’achat</p><p className="mt-2 text-2xl text-secondary">{salesCost.toFixed(2)} €</p></div><div className="border border-line p-4"><p className="text-[10px] uppercase tracking-widest text-muted">Bénéfice estimé</p><p className="mt-2 text-2xl text-green-400">{estimatedProfit.toFixed(2)} €</p></div><div className="border border-line p-4"><p className="text-[10px] uppercase tracking-widest text-muted">Marge</p><p className="mt-2 text-2xl text-accent">{estimatedMargin.toFixed(1)} %</p></div><div className="border border-line p-4"><p className="text-[10px] uppercase tracking-widest text-muted">Panier moyen</p><p className="mt-2 text-2xl text-accent">{averageOrder.toFixed(2)} €</p></div></div>
            <div className="flex flex-wrap items-end gap-3 border border-line p-4"><label className="text-xs uppercase text-muted">Du<input type="date" value={statsFrom} onChange={(e) => setStatsFrom(e.target.value)} className="mt-1 block border border-line bg-background p-2 text-sm" /></label><label className="text-xs uppercase text-muted">Au<input type="date" value={statsTo} onChange={(e) => setStatsTo(e.target.value)} className="mt-1 block border border-line bg-background p-2 text-sm" /></label><button type="button" onClick={() => { setStatsFrom(""); setStatsTo(""); }} className="border border-line px-3 py-2 text-xs uppercase">Toute la période</button></div>
            <div className="border border-line p-4"><h3 className="mb-3 text-xs uppercase tracking-widest text-accent">Meilleures ventes</h3>{topProducts.length ? <div className="grid gap-2 md:grid-cols-2">{topProducts.map(([name, quantity]) => <div key={name} className="flex justify-between border-b border-line pb-2 text-sm"><span>{name}</span><strong className="text-accent">{quantity}</strong></div>)}</div> : <p className="text-sm text-muted">Aucune vente enregistrée.</p>}</div>
            <div className="border border-line p-4"><h3 className="mb-4 text-xs uppercase tracking-widest text-accent">Chiffre d’affaires par jour</h3>{revenueChart.length ? <div className="flex h-44 items-end gap-2 overflow-x-auto">{revenueChart.map(([day, value]) => <div key={day} className="flex min-w-12 flex-1 flex-col items-center justify-end gap-2"><span className="text-[10px] text-muted">{value.toFixed(0)} €</span><div className="w-full rounded-t bg-[#C4A77D] transition-all" style={{ height: `${Math.max(8, (value / maxDailyRevenue) * 115)}px` }} title={`${day} : ${value.toFixed(2)} €`} /><span className="text-[10px] text-muted">{day}</span></div>)}</div> : <p className="text-sm text-muted">Aucune vente enregistrée sur cette période.</p>}</div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs tracking-widest uppercase">
              {[
                { id: "preparing", label: "À préparer", icon: Clock },
                { id: "ready", label: "Prêtes", icon: CheckCircle2 },
                { id: "shipping", label: "À expédier", icon: Send },
                { id: "sent", label: "Expédiées", icon: Package },
                { id: "delivered", label: "Livrées", icon: CheckCircle2 },
                { id: "cancelled", label: "Annulées", icon: X },
              ].map((sub) => {
                const IconComponent = sub.icon;
                const count = onlineOrders.filter(o => o.status === sub.id).length;
                return (
                  <button
                    key={sub.id}
                    onClick={() => setOrderSubTab(sub.id)}
                    className={`p-3 border flex items-center justify-center gap-2 transition-all ${
                      orderSubTab === sub.id
                        ? "border-[#C4A77D] text-accent bg-[#C4A77D]/10"
                        : isDayMode ? "border-stone-200 text-muted" : "border-line text-muted"
                    }`}
                  >
                    <IconComponent className="w-4 h-4" /> {sub.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="overflow-x-auto pt-4">
              <table className="w-full text-left text-xs tracking-wider">
                <thead>
                  <tr className={`border-b uppercase tracking-widest text-muted ${isDayMode ? "border-stone-200" : "border-line"}`}>
                    <th className="pb-3 font-light">N° Commande</th>
                    <th className="pb-3 font-light">Client</th>
                    <th className="pb-3 font-light">Date</th>
                    <th className="pb-3 font-light">Total</th>
                    <th className="pb-3 font-light text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-900/50">
                  {filteredOrders.length === 0 ? (
                    <tr><td colSpan={5} className="py-8 text-center text-muted italic">Aucune commande dans cette catégorie.</td></tr>
                  ) : (
                    filteredOrders.map((order) => (
                      <tr key={order.docId} className="hover:bg-stone-900/10 transition-colors">
                        <td className="py-4 font-serif text-sm text-accent">{order.id}</td>
                        <td className="py-4">
                          <button onClick={() => setSelectedOrderDetails(order)} className="hover:text-accent underline text-left">
                            {order.clientName || order.clientEmail || 'Client'}
                          </button>
                        </td>
                        <td className="py-4 text-muted">{order.date || (getOrderDateMs(order) ? new Date(getOrderDateMs(order)).toLocaleDateString() : "—")}</td>
                        <td className="py-4 font-light">{typeof order.total === 'number' ? order.total.toFixed(2) + ' €' : order.total}</td>
                        <td className="py-4 text-right space-x-2">
                          <button onClick={() => handleGenerateInvoice(order)} className="px-2 py-1 border border-[#C4A77D] text-accent text-[10px] uppercase hover:bg-[#C4A77D] hover:text-black inline-flex items-center gap-1" title="Bon de commande">
                            <FileText className="w-3 h-3" /> Bon
                          </button>
                          <button onClick={() => createReturnRequest(order)} className="px-2 py-1 border border-stone-600 text-secondary text-[10px] uppercase hover:border-[#C4A77D]" title="Créer un retour">Retour</button>
                          <button onClick={() => handleDeleteOrder(order)} className="px-2 py-1 border border-red-700 text-red-500 hover:bg-red-600 hover:text-white" title="Supprimer la commande"><Trash2 className="w-3 h-3" /></button>
                          {orderSubTab !== "cancelled" && orderSubTab !== "sent" && orderSubTab !== "delivered" && (
                             <button onClick={() => handleCancelAndRefundOrder(order)} className="px-2 py-1 border border-red-500 text-red-500 text-[10px] uppercase hover:bg-red-500 hover:text-white">
                               Annuler & Rembourser
                             </button>
                          )}
                          {orderSubTab === "sent" && <button onClick={() => handleUpdateOrderStatus(order.docId, "delivered")} className="px-3 py-1 border border-green-500/50 text-green-400 text-[10px] uppercase">Marquer livrée</button>}
                          {orderSubTab === "preparing" && (
                            <button onClick={() => handleUpdateOrderStatus(order.docId, "ready")} className="px-3 py-1 bg-[#C4A77D] text-black text-[10px] uppercase hover:bg-[#b3956c]">Prêt →</button>
                          )}
                          {orderSubTab === "ready" && (
                            <button onClick={() => handleUpdateOrderStatus(order.docId, "shipping")} className="px-3 py-1 bg-[#C4A77D] text-black text-[10px] uppercase hover:bg-[#b3956c]">À expédier →</button>
                          )}
                          {orderSubTab === "shipping" && (
                            <button
                              onClick={() => { setEditingArticle(null); setShippingOrder(order); }}
                              className="px-3 py-1 bg-[#C4A77D] text-black text-[10px] uppercase hover:bg-[#b3956c] inline-flex items-center gap-1"
                            >
                              <Truck className="w-3 h-3" /> Expédier →
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ONGLET ARTICLES */}
        {activeTab === "articles" && (
          <div className="space-y-8">
            <CatalogTaxonomyManager taxonomy={catalogTaxonomy} isDayMode={isDayMode} onChange={setCatalogTaxonomy} />

            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                <Plus className="w-5 h-5" /> Ajouter un nouvel article
              </h2>

              <form onSubmit={handleAddArticle} className="space-y-4 text-xs tracking-wider">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Titre de l’article *</label>
                    <input
                      type="text" required value={articleTitle} onChange={(e) => setArticleTitle(e.target.value)}
                      placeholder="Ex: Collier Éclat d'Or"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Poids de l’article (g)</label>
                    <input type="number" min="0" step="1" value={articleWeight} onChange={(e) => setArticleWeight(e.target.value)} placeholder="Ex: 80"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`} />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Taille de l’article</label>
                    <input type="text" value={articleSize} onChange={(e) => setArticleSize(e.target.value)} placeholder="Ex: Ajustable, 16 cm, Enfant"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`} />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Catégorie *</label>
                    <select
                      value={articleCategory} onChange={(e) => setArticleCategory(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`} required
                    >
                      <option value="">Sélectionner une catégorie</option>
                      {catalogTaxonomy.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.label}{cat.isVisible ? "" : " (masquée)"}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {([
                    { label: "Sous-catégorie", value: articleSubcategory, setter: setArticleSubcategory, items: catalogTaxonomy.subcategories },
                    { label: "Thème", value: articleTheme, setter: setArticleTheme, items: catalogTaxonomy.themes },
                    { label: "Couleur", value: articleColor, setter: setArticleColor, items: catalogTaxonomy.colors },
                  ]).map(field => (
                    <div key={field.label}>
                      <label className="block uppercase text-muted mb-1">{field.label}</label>
                      <select value={field.value} onChange={(e) => field.setter(e.target.value)} className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`}>
                        <option value="">Aucun(e)</option>
                        {field.items.map(item => <option key={item.id} value={item.id}>{item.label}{item.isVisible ? "" : " (masqué)"}</option>)}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Prix initial (€) *</label>
                    <input
                      type="number" step="0.01" required value={articlePrice} onChange={(e) => setArticlePrice(e.target.value)}
                      placeholder="120"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                    <label className="block uppercase text-muted mb-1">Prix d’achat (€)</label>
                    <input type="number" step="0.01" min="0" value={articlePurchasePrice} onChange={(e) => setArticlePurchasePrice(e.target.value)} className={`w-full p-3 border ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} placeholder="Pour calculer la marge" />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Réduction (%)</label>
                    <input
                      type="number" min="0" max="100" value={articleReduction} onChange={(e) => setArticleReduction(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Prix Final Client</label>
                    <div className={`w-full p-3 border text-sm font-serif text-accent ${isDayMode ? "bg-stone-200 border-stone-300" : "bg-inset border-line"}`}>
                      {calculatedFinalPrice.toFixed(2)} €
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Quantité en stock</label>
                    <input
                      type="number" value={articleQuantity} onChange={(e) => setArticleQuantity(e.target.value)} placeholder="10"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Photos de l’article (Plusieurs possibles)</label>
                    <input
                      type="file" accept="image/*" multiple onChange={(e) => setArticleImageFiles(e.target.files)}
                      className="w-full text-xs text-muted file:mr-4 file:py-2 file:px-4 file:border-0 file:text-xs file:bg-[#C4A77D] file:text-black hover:file:bg-[#b3956c]"
                    />
                    {articleImageFiles && articleImageFiles.length > 0 && (
                      <span className="text-[10px] text-accent mt-1 block">{articleImageFiles.length} fichier(s) sélectionné(s)</span>
                    )}
                  </div>
                </div>

                <div className={`border p-4 space-y-4 ${isDayMode ? "border-stone-300 bg-white" : "border-line bg-background"}`}>
                  <div>
                    <label className="block uppercase text-muted mb-1">Variantes couleur ou lettre</label>
                    <p className="text-[10px] text-muted">Ajoutez le nom, la taille, la photo et le stock de chaque variante. Le stock total sera calculé automatiquement.</p>
                  </div>
                  {articleVariants.map((variant, index) => (
                    <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_120px_1.3fr_100px_auto] gap-2 items-center">
                      <input value={variant.label} onChange={(e) => setArticleVariants(prev => prev.map((item, i) => i === index ? { ...item, label: e.target.value } : item))} placeholder="Nom / lettre" className={`p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-surface border-line text-foreground"}`} />
                      <input value={variant.size} onChange={(e) => setArticleVariants(prev => prev.map((item, i) => i === index ? { ...item, size: e.target.value } : item))} placeholder="Taille" className={`p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-surface border-line text-foreground"}`} />
                      <input type="file" accept="image/*" onChange={(e) => setArticleVariants(prev => prev.map((item, i) => i === index ? { ...item, file: e.target.files?.[0] || null } : item))} className="w-full text-xs text-muted file:mr-3 file:py-2 file:px-3 file:border-0 file:text-xs file:bg-[#C4A77D] file:text-black" />
                      <input type="number" min="0" value={variant.quantity} onChange={(e) => setArticleVariants(prev => prev.map((item, i) => i === index ? { ...item, quantity: e.target.value } : item))} placeholder="Stock" className={`p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-surface border-line text-foreground"}`} />
                      <button type="button" onClick={() => setArticleVariants(prev => prev.filter((_, i) => i !== index))} className="text-red-400 text-xs uppercase">Supprimer</button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setArticleVariants(prev => [...prev, { label: "", size: "", file: null, quantity: "0" }])} className="border border-[#C4A77D]/50 text-accent px-3 py-2 text-[10px] uppercase tracking-widest">+ Ajouter une variante</button>
                </div>

                <div>
                  <label className="block uppercase text-muted mb-1">Description</label>
                  <textarea
                    rows={3} value={articleDescription} onChange={(e) => setArticleDescription(e.target.value)} placeholder="Description..."
                    className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                  />
                </div>

                <button
                  type="submit" disabled={isSubmittingArticle}
                  className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#b3956c] transition-colors font-medium"
                >
                  {isSubmittingArticle ? "Enregistrement..." : "Créer l'article"}
                </button>
              </form>
            </div>

            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b pb-4 border-line">
                <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                  <Package className="w-5 h-5" /> Catalogue des Articles ({filteredArticles.length})
                </h2>

                <div className="flex items-center gap-2 text-xs">
                  <span className="uppercase tracking-widest text-muted">Filtrer :</span>
                  <select
                    value={articleFilterCategory} onChange={(e) => setArticleFilterCategory(e.target.value)}
                    className={`p-2 border ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                  >
                    <option value="all">Toutes les catégories</option>
                    {catalogTaxonomy.categories.filter(item => item.isVisible).map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.label}</option>
                    ))}
                  </select>
                  <input type="search" value={articleSearchRef} onChange={(e) => setArticleSearchRef(e.target.value)} placeholder="Rechercher par référence…" className={`p-2 border ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`} />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tracking-wider">
                  <thead>
                    <tr className={`border-b uppercase tracking-widest text-muted ${isDayMode ? "border-stone-200" : "border-line"}`}>
                      <th className="pb-3 font-light">Images</th>
                      <th className="pb-3 font-light">Réf / Titre</th>
                      <th className="pb-3 font-light">Catégorie</th>
                      <th className="pb-3 font-light">Prix</th>
                      <th className="pb-3 font-light">Stock</th>
                      <th className="pb-3 font-light">Statut</th>
                      <th className="pb-3 font-light text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900/50">
                    {filteredArticles.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-muted italic">Aucun article dans cette catégorie.</td></tr>
                    ) : (
                      filteredArticles.map((art) => {
                        const variants = Array.isArray(art.variants) ? art.variants : [];
                        const isExpanded = expandedArticleIds.includes(art.id);
                        return (
                        <Fragment key={art.id}>
                        <tr key={art.id} className="hover:bg-stone-900/10 transition-colors">
                          <td className="py-4">
                            <div className="flex items-center gap-1">
                              <NextImage width={768} height={512} unoptimized src={art.imageUrl || "/logo.png"} alt={art.title} className="w-10 h-10 object-cover border border-line" />
                              {art.imageUrls && art.imageUrls.length > 1 && (
                                <span className="text-[10px] bg-[#C4A77D]/20 text-accent px-1 py-0.5 rounded">
                                  +{art.imageUrls.length - 1}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-4">
                            <span className="block font-serif text-sm text-accent">{art.title}</span>
                            <span className="text-[10px] text-muted">Réf : {formatCatalogRef(art.ref)}</span>
                          </td>
                          <td className="py-4 text-muted uppercase">{art.category}</td>
                          <td className="py-4">
                            {(art.reduction ?? 0) > 0 ? (
                              <div>
                                <span className="line-through text-muted text-[10px]">{art.price} €</span>
                                <span className="text-accent font-medium ml-1">{art.finalPrice?.toFixed(2)} €</span>
                                <span className="block text-[9px] text-green-400">-{art.reduction}%</span>
                              </div>
                            ) : (
                              <span>{art.price} €</span>
                            )}
                          </td>
                          <td className="py-4 text-muted">{art.quantity}</td>
                          <td className="py-4">
                            <span className={`px-2 py-1 text-[10px] uppercase ${art.isAvailable !== false ? "bg-green-500/15 text-green-400 border border-green-500/30" : "bg-red-500/15 text-red-400 border border-red-500/30"}`}>
                              {art.isAvailable !== false ? "Disponible" : "Non dispo"}
                            </span>
                          </td>
                          <td className="py-4 text-right space-x-2">
                            {variants.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedArticleIds((ids) => ids.includes(art.id) ? ids.filter((id) => id !== art.id) : [...ids, art.id])}
                                className="p-2 border border-stone-600 text-secondary hover:border-[#C4A77D] hover:text-accent"
                                title={isExpanded ? "Masquer les variantes" : "Afficher les variantes"}
                                aria-label={isExpanded ? "Masquer les variantes" : "Afficher les variantes"}
                              >
                                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                              </button>
                            )}
                            <button
                              onClick={() => setEditingArticle(art)}
                              className="p-2 border border-stone-600 text-secondary hover:border-[#C4A77D] hover:text-accent"
                              title="Modifier l'article"
                            >
                              <Edit className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => handleToggleAvailability(art.id, art.isAvailable !== false)}
                              className="p-2 border border-stone-600 text-secondary hover:border-[#C4A77D] hover:text-accent"
                              title="Changer la disponibilité"
                            >
                              {art.isAvailable !== false ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>

                            <button
                              onClick={() => handleDeleteArticle(art)}
                              className="text-red-400 hover:text-red-300 p-2"
                              title="Supprimer l'article"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr key={`${art.id}-variants`} className={isDayMode ? "bg-stone-100" : "bg-black/40"}>
                            <td colSpan={7} className="px-4 pb-4">
                              <div className="border-l-2 border-[#C4A77D]/50 ml-5 pl-4 py-2 space-y-2">
                                <p className="text-[10px] uppercase tracking-widest text-accent">Variantes de l’article</p>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {variants.map((variant: CatalogVariant, index: number) => (
                                    <div key={`${variant.ref || variant.label || "variant"}-${index}`} className="flex items-center justify-between gap-3 border border-line px-3 py-2 text-xs">
                                      <span className="text-secondary">{variant.label || "Variante"}{variant.size ? ` · Taille : ${variant.size}` : ""}</span>
                                      <span className="flex items-center gap-3 whitespace-nowrap"><span className="text-muted">Qté : <strong className={Number(variant.quantity) > 0 ? "text-green-400" : "text-red-400"}>{Number(variant.quantity) || 0}</strong></span><span className="font-mono text-accent">{formatCatalogRef(variant.ref || `${art.ref}${String(index + 1).padStart(2, "0")}`)}</span></span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                        </Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET CALENDRIER DE L'AVENT */}
        {activeTab === "advent" && (
          <div className="space-y-8">
            {/* BLOC DE CONFIGURATION GLOBALE DE L'AVENT (LIÉ À FIRESTORE) */}
            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                <Settings className="w-5 h-5" /> Paramètres Globaux du Calendrier de l’Avent
              </h2>

              <form onSubmit={handleSaveAdventGlobalConfig} className="space-y-6 text-xs tracking-wider">
                <div className="flex items-center justify-between p-4 border border-line bg-black/40">
                  <div>
                    <span className="font-serif text-sm block text-foreground">Activer le Calendrier de l’Avent sur la boutique</span>
                    <span className="text-[10px] text-muted">Permet d’afficher l’offre et l’accès au configurateur pour les clients.</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adventEnabled}
                      onChange={(e) => setAdventEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-stone-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#C4A77D]"></div>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Prix de Base Global (€)</label>
                    <input
                      type="number" step="0.01" value={adventBasePrice} onChange={(e) => setAdventBasePrice(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Message d’information / Bannière</label>
                    <input
                      type="text" value={adventNoticeMessage} onChange={(e) => setAdventNoticeMessage(e.target.value)}
                      placeholder="Ex: Édition limitée de Noël 2026 !"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                </div>

                <button
                  type="submit" disabled={isSavingAdventConfig}
                  className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#b3956c] transition-colors font-medium flex items-center gap-2"
                >
                  <Check className="w-4 h-4" /> {isSavingAdventConfig ? "Enregistrement..." : "Sauvegarder les paramètres globaux"}
                </button>
              </form>
            </div>

            {/* CRÉATION D'UN CALENDRIER VIRTUEL AVEC BONS DE RÉDUCTION */}
            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <div>
                <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                  <Gift className="w-5 h-5" /> Créer un Calendrier de l&apos;Avent Virtuel
                </h2>
                <p className="mt-2 text-xs text-muted">
                  Chaque case active crée automatiquement un code promo utilisable dans le panier.
                </p>
              </div>

              {virtualAdventCalendars.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs uppercase tracking-widest text-muted">Calendriers créés</h3>
                  {virtualAdventCalendars.map((calendar) => (
                    <div key={calendar.id} className="flex items-center justify-between border border-line p-3">
                      <div>
                        <p className="text-sm text-accent">{calendar.title}</p>
                        <p className="text-[10px] text-muted">{calendar.startDate} → {calendar.endDate}</p>
                      </div>
                      <button type="button" onClick={() => handleDeleteVirtualAdvent(calendar.id)} className="text-red-400 hover:text-red-300" aria-label="Supprimer le calendrier">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleCreateVirtualAdvent} className="space-y-6 text-xs tracking-wider">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Titre *</label>
                    <input
                      type="text"
                      required
                      value={virtualAdventTitle}
                      onChange={(e) => setVirtualAdventTitle(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Date de début *</label>
                    <input
                      type="date"
                      required
                      value={virtualAdventStartDate}
                      onChange={(e) => setVirtualAdventStartDate(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Date de fin *</label>
                    <input
                      type="date"
                      required
                      value={virtualAdventEndDate}
                      onChange={(e) => setVirtualAdventEndDate(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {virtualAdventRewards.map((reward) => (
                    <div
                      key={reward.day}
                      className={`p-4 border space-y-3 ${
                        reward.enabled
                          ? "border-[#C4A77D]/50 bg-[#C4A77D]/5"
                          : isDayMode ? "border-stone-300 bg-stone-200/40 opacity-60" : "border-line bg-black/40 opacity-60"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-serif text-sm text-accent">Case {reward.day}</span>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <span className="text-[9px] uppercase text-muted">Active</span>
                          <input
                            type="checkbox"
                            checked={reward.enabled}
                            onChange={(e) => handleUpdateVirtualReward(reward.day, "enabled", e.target.checked)}
                            className="w-4 h-4 accent-[#C4A77D]"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={reward.discountType}
                          disabled={!reward.enabled}
                          onChange={(e) => handleUpdateVirtualReward(reward.day, "discountType", e.target.value)}
                          className={`p-2 border ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`}
                        >
                          <option value="percent">Pourcentage (%)</option>
                          <option value="fixed">Montant (€)</option>
                        </select>
                        <input
                          type="number"
                          min="0.01"
                          max={reward.discountType === "percent" ? "100" : undefined}
                          step="0.01"
                          disabled={!reward.enabled}
                          value={reward.discountValue}
                          onChange={(e) => handleUpdateVirtualReward(reward.day, "discountValue", e.target.value)}
                          className={`p-2 border ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`}
                          aria-label={`Réduction de la case ${reward.day}`}
                        />
                      </div>

                      <div>
                        <label className="block mb-1 text-[9px] uppercase text-muted">
                          Montant minimum du panier (€)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          disabled={!reward.enabled}
                          value={reward.minimumAmount}
                          onChange={(e) => handleUpdateVirtualReward(reward.day, "minimumAmount", e.target.value)}
                          className={`w-full p-2 border ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`}
                          aria-label={`Montant minimum de la case ${reward.day}`}
                        />
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          disabled={!reward.enabled}
                          value={reward.code}
                          onChange={(e) => handleUpdateVirtualReward(reward.day, "code", e.target.value.toUpperCase())}
                          placeholder="Code automatique"
                          className={`min-w-0 flex-1 p-2 border uppercase ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`}
                        />
                        <button
                          type="button"
                          disabled={!reward.enabled}
                          onClick={() => handleUpdateVirtualReward(reward.day, "code", generateRandomCode(`AVENT${reward.day}`))}
                          className="px-3 border border-[#C4A77D]/50 text-accent disabled:opacity-40"
                          title="Générer un code"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingVirtualAdvent}
                  className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#b3956c] transition-colors font-medium flex items-center gap-2 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {isSubmittingVirtualAdvent ? "Création en cours..." : "Créer le calendrier virtuel et ses bons"}
                </button>
              </form>
            </div>

            {/* FORMULAIRE DE CRÉATION D'UNE OFFRE DE CALENDRIER */}
            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                <Sparkles className="w-5 h-5" /> Configurer une Offre de Calendrier de l’Avent (Catalogue)
              </h2>

              <form onSubmit={handleAddAdventCalendar} className="space-y-6 text-xs tracking-wider">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Titre de l’offre *</label>
                    <input
                      type="text" required value={adventTitle} onChange={(e) => setAdventTitle(e.target.value)}
                      placeholder="Ex: Calendrier de l'Avent Merveilleux"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Prix (€) *</label>
                    <input
                      type="number" step="0.01" required value={adventPrice} onChange={(e) => setAdventPrice(e.target.value)}
                      placeholder="49.90"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Stock Initial *</label>
                    <input
                      type="number" required value={adventStock} onChange={(e) => setAdventStock(e.target.value)}
                      placeholder="10"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                </div>

                {/* SÉLECTION DU NOMBRE DE CASES */}
                <div>
                  <label className="block uppercase text-muted mb-2">Nombre de cases (Choix possible)</label>
                  <div className="flex gap-3">
                    {[6, 12, 24].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setAdventBoxCount(count)}
                        className={`px-5 py-2.5 border text-xs tracking-widest uppercase transition-colors ${
                          adventBoxCount === count
                            ? "bg-[#C4A77D] text-black border-[#C4A77D] font-medium"
                            : isDayMode ? "bg-white border-stone-300 text-stone-700" : "bg-background border-line text-muted"
                        }`}
                      >
                        {count} Cases
                      </button>
                    ))}
                  </div>
                </div>

                {/* SÉLECTION DE LA FINITION DES BIJOUX */}
                <div>
                  <label className="block uppercase text-muted mb-2">Finition des bijoux inclus</label>
                  <div className="flex gap-3 flex-wrap">
                    {[
                      { id: "dore", label: "Doré à l'or fin" },
                      { id: "argente", label: "Argenté" },
                      { id: "mixte", label: "Mixte (Doré & Argenté)" }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAdventFinish(f.id)}
                        className={`px-5 py-2.5 border text-xs tracking-widest uppercase transition-colors ${
                          adventFinish === f.id
                            ? "bg-[#C4A77D] text-black border-[#C4A77D] font-medium"
                            : isDayMode ? "bg-white border-stone-300 text-stone-700" : "bg-background border-line text-muted"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* NOUVEAU : SYSTÈME DE CASES À COCHER POUR ACTIVER/DÉSACTIVER LES OPTIONS DU CALENDRIER */}
                <div>
                  <label className="block uppercase text-muted mb-2">
                    Options incluses / activables pour ce calendrier
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {adventOptions.map((opt) => (
                      <label
                        key={opt.id}
                        className={`flex items-center justify-between p-3 border cursor-pointer transition-colors ${
                          opt.enabled
                            ? "border-[#C4A77D] bg-[#C4A77D]/10 text-accent"
                            : isDayMode ? "border-stone-300 bg-white text-stone-600" : "border-line bg-background text-muted"
                        }`}
                      >
                        <span className="uppercase tracking-wider text-[11px] font-medium">{opt.label}</span>
                        <input
                          type="checkbox"
                          checked={opt.enabled}
                          onChange={() => handleToggleAdventOption(opt.id)}
                          className="w-4 h-4 accent-[#C4A77D] cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* SELECTION DES CATEGORIES DANS LE TIRAGE ALEATOIRE */}
                <div>
                  <label className="block uppercase text-muted mb-2">
                    Catégories de bijoux incluses dans le tirage aléatoire
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {adventCategoryAvailability.map(({ category: cat, availableStock, isAvailable }) => {
                      const isSelected = adventCategories.includes(cat) && isAvailable;
                      return (
                        <label
                          key={cat}
                          className={`p-3 border text-left flex items-center justify-between uppercase tracking-wider text-[11px] transition-colors ${
                            isSelected
                              ? "border-[#C4A77D] text-accent bg-[#C4A77D]/10"
                              : isAvailable
                                ? isDayMode ? "border-stone-300 bg-white text-stone-600" : "border-line bg-background text-muted"
                                : "border-red-500/30 bg-red-500/5 text-red-400/70 cursor-not-allowed"
                          }`}
                        >
                          <span>
                            <span className="block">{cat}</span>
                            <span className="block mt-1 text-[9px] normal-case tracking-normal">
                              {isAvailable ? `${availableStock} en stock` : "Indisponible"}
                            </span>
                          </span>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!isAvailable}
                            onChange={() => handleCategoryToggleAdvent(cat)}
                            className="w-4 h-4 accent-[#C4A77D]"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Visuels de présentation (Photos)</label>
                    <input
                      type="file" accept="image/*" multiple onChange={(e) => setAdventImageFiles(e.target.files)}
                      className="w-full text-xs text-muted file:mr-4 file:py-2 file:px-4 file:border-0 file:text-xs file:bg-[#C4A77D] file:text-black hover:file:bg-[#b3956c]"
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Description / Composition</label>
                    <textarea
                      rows={2} value={adventDescription} onChange={(e) => setAdventDescription(e.target.value)}
                      placeholder="Indiquez les détails ou surprises incluses..."
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                </div>

                <button
                  type="submit" disabled={isSubmittingAdvent}
                  className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#b3956c] transition-colors font-medium flex items-center gap-2"
                >
                  <Gift className="w-4 h-4" /> {isSubmittingAdvent ? "Enregistrement..." : "Créer le Calendrier de l'Avent"}
                </button>
              </form>
            </div>

            {/* LISTE DES CALENDRIERS DE L'AVENT ACTIFS */}
            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                <Gift className="w-5 h-5" /> Calendriers de l’Avent en Vente ({adventArticles.length})
              </h2>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tracking-wider">
                  <thead>
                    <tr className={`border-b uppercase tracking-widest text-muted ${isDayMode ? "border-stone-200" : "border-line"}`}>
                      <th className="pb-3 font-light">Visuel</th>
                      <th className="pb-3 font-light">Réf / Offre</th>
                      <th className="pb-3 font-light">Configuration</th>
                      <th className="pb-3 font-light">Prix</th>
                      <th className="pb-3 font-light">Stock</th>
                      <th className="pb-3 font-light">Statut</th>
                      <th className="pb-3 font-light text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900/50">
                    {adventArticles.length === 0 ? (
                      <tr><td colSpan={7} className="py-8 text-center text-muted italic">Aucun calendrier de l’avent pour le moment.</td></tr>
                    ) : (
                      adventArticles.map((adv) => (
                        <tr key={adv.id} className="hover:bg-stone-900/10 transition-colors">
                          <td className="py-4">
                            <NextImage width={768} height={512} unoptimized src={adv.imageUrl || "/logo.png"} alt={adv.title} className="w-10 h-10 object-cover border border-line" />
                          </td>
                          <td className="py-4">
                            <span className="block font-serif text-sm text-accent">{adv.title}</span>
                            <span className="text-[10px] text-muted">Réf : {adv.ref}</span>
                          </td>
                          <td className="py-4 text-muted">
                            <div>{adv.adventConfig?.boxCount || 24} Cases • Finition {adv.adventConfig?.finish || 'mixte'}</div>
                            <div className="text-[10px] text-muted">
                              Options actives : {adv.adventConfig?.options?.map(o => o.label).join(', ') || 'Aucune'}
                            </div>
                          </td>
                          <td className="py-4 font-medium text-accent">{adv.price} €</td>
                          <td className="py-4 text-muted">{adv.quantity}</td>
                          <td className="py-4">
                            <span className={`px-2 py-1 text-[10px] uppercase ${adv.isAvailable !== false ? "bg-green-500/15 text-green-400 border border-green-500/30" : "bg-red-500/15 text-red-400 border border-red-500/30"}`}>
                              {adv.isAvailable !== false ? "En ligne" : "Masqué"}
                            </span>
                          </td>
                          <td className="py-4 text-right space-x-2">
                            <button
                              onClick={() => handleToggleAvailability(adv.id, adv.isAvailable !== false)}
                              className="p-2 border border-stone-600 text-secondary hover:border-[#C4A77D] hover:text-accent"
                              title="Afficher/Masquer"
                            >
                              {adv.isAvailable !== false ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => handleDeleteArticle(adv)}
                              className="text-red-400 hover:text-red-300 p-2"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET CODES PROMO */}
        {activeTab === "coupons" && (
          <div className="space-y-6">
            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <div className="flex justify-between items-center">
                <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                  <Tag className="w-5 h-5" /> Créer un Code Promo Avancé
                </h2>
                <button
                  type="button"
                  onClick={() => setPromoCode(generateRandomCode("LYJY"))}
                  className="flex items-center gap-1 text-[10px] uppercase tracking-widest bg-[#C4A77D]/10 border border-[#C4A77D]/40 text-accent px-3 py-1.5 hover:bg-[#C4A77D] hover:text-black transition-colors"
                >
                  <Wand2 className="w-3 h-3" /> Générer un code auto
                </button>
              </div>

              <form onSubmit={handleAddCoupon} className="space-y-4 text-xs tracking-wider">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Code Promo *</label>
                    <input
                      type="text" required value={promoCode} onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Ex: BIENVENUE10"
                      className={`w-full p-3 border text-sm uppercase ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Type de Réduction *</label>
                    <select
                      value={promoType} onChange={(e) => setPromoType(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    >
                      <option value="percent">Pourcentage (%)</option>
                      <option value="fixed">Montant Fixe (€)</option>
                      <option value="free_shipping">Livraison gratuite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Valeur *</label>
                    {promoType === "free_shipping" ? (
                      <div className={`w-full p-3 border text-sm text-accent ${isDayMode ? "bg-stone-100 border-stone-300" : "bg-background border-line"}`}>Frais de livraison offerts</div>
                    ) : (
                      <input type="number" step="0.01" required value={promoValue} onChange={(e) => setPromoValue(e.target.value)} placeholder="Ex: 10" className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`} />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1 flex items-center gap-1">
                      <Users className="w-3 h-3 text-accent" /> Nombre d’utilisations Max (Optionnel)
                    </label>
                    <input
                      type="number" min="1" value={promoMaxUses} onChange={(e) => setPromoMaxUses(e.target.value)}
                      placeholder="Ex: 50 (laisser vide si illimité)"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                    <span className="text-[10px] text-muted mt-1 block">Chaque utilisateur ne pourra l’utiliser qu’une seule fois.</span>
                  </div>

                  <div>
                    <label className="block uppercase text-muted mb-1 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-accent" /> Date d’expiration (Optionnel)
                    </label>
                    <input
                      type="date" value={promoExpiration} onChange={(e) => setPromoExpiration(e.target.value)}
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                    <span className="text-[10px] text-muted mt-1 block">Valide jusqu’à la fin de cette journée.</span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#b3956c] transition-colors font-medium"
                >
                  Enregistrer le Code Promo
                </button>
              </form>
            </div>

            <div className={`p-8 border ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent mb-6 flex items-center gap-2">
                <Tag className="w-5 h-5" /> Liste des Codes Promo Actifs ({coupons.length})
              </h2>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tracking-wider">
                  <thead>
                    <tr className={`border-b uppercase tracking-widest text-muted ${isDayMode ? "border-stone-200" : "border-line"}`}>
                      <th className="pb-3 font-light">Code</th>
                      <th className="pb-3 font-light">Réduction</th>
                      <th className="pb-3 font-light">Utilisations</th>
                      <th className="pb-3 font-light">Expiration</th>
                      <th className="pb-3 font-light">Règle Client</th>
                      <th className="pb-3 font-light text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900/50">
                    {coupons.length === 0 ? (
                      <tr><td colSpan={6} className="py-6 text-center text-muted italic">Aucun code promo configuré.</td></tr>
                    ) : (
                      coupons.map((c) => {
                        const isExpired = c.expirationDate && new Date(c.expirationDate) < new Date();
                        const isMaxReached = c.maxUses && (c.currentUses || 0) >= c.maxUses;

                        return (
                          <tr key={c.id} className="hover:bg-stone-900/10 transition-colors">
                            <td className="py-4 font-mono font-bold text-sm text-accent uppercase">{c.code}</td>
                            <td className="py-4 text-secondary font-medium">
                              {c.discountType === "free_shipping" ? "Livraison gratuite" : `${c.discountValue} ${c.discountType === "percent" ? "%" : "€"}`}
                            </td>
                            <td className="py-4 text-muted">
                              {c.currentUses || 0} / {c.maxUses ? c.maxUses : "∞"}
                              {isMaxReached && <span className="block text-[9px] text-red-400">Épuisé</span>}
                            </td>
                            <td className="py-4 text-muted">
                              {c.expirationDate ? new Date(c.expirationDate).toLocaleDateString() : "Permanente"}
                              {isExpired && <span className="block text-[9px] text-red-400">Expiré</span>}
                            </td>
                            <td className="py-4 text-muted">
                              <span className="px-2 py-0.5 border border-line text-[10px] uppercase">
                                1x / Utilisateur
                              </span>
                            </td>
                            <td className="py-4 text-right">
                              <button onClick={() => handleDeleteCoupon(c.id)} className="text-red-400 hover:text-red-300 p-2" title="Supprimer">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET CARTES CADEAUX */}
        {activeTab === "giftCards" && (
          <div className="space-y-6">
            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <div>
                <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                  <Gift className="w-5 h-5" /> Créer une Offre de Carte Cadeau Sur-Mesure
                </h2>
                <p className="mt-2 text-xs text-muted">Cette offre apparaîtra dans la boutique et permettra au client de choisir librement son montant et son message.</p>
              </div>

              <form onSubmit={handleCreateCustomGiftCardProduct} className="space-y-4 text-xs tracking-wider">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Titre de l&apos;offre *</label>
                    <input type="text" required value={customGiftCardTitle} onChange={(e) => setCustomGiftCardTitle(e.target.value)} className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block uppercase text-muted mb-1">Minimum (€) *</label>
                      <input type="number" min="1" step="1" required value={customGiftCardMinAmount} onChange={(e) => setCustomGiftCardMinAmount(e.target.value)} className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} />
                    </div>
                    <div>
                      <label className="block uppercase text-muted mb-1">Maximum (€) *</label>
                      <input type="number" min="1" step="1" required value={customGiftCardMaxAmount} onChange={(e) => setCustomGiftCardMaxAmount(e.target.value)} className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block uppercase text-muted mb-1">Description</label>
                  <textarea rows={2} value={customGiftCardDescription} onChange={(e) => setCustomGiftCardDescription(e.target.value)} className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} />
                </div>
                <button type="submit" disabled={isSubmittingCustomGiftCard} className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase font-medium disabled:opacity-50">
                  {isSubmittingCustomGiftCard ? "Création..." : "Publier la carte cadeau personnalisable"}
                </button>
              </form>
            </div>

            <div className={`p-8 border space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <div className="flex justify-between items-center">
                <h2 className="font-serif text-xl tracking-[0.2em] text-accent flex items-center gap-2">
                  <Euro className="w-5 h-5" /> Créer une Carte Cadeau
                </h2>
                <button
                  type="button"
                  onClick={() => setGcCode(generateRandomCode("GIFT"))}
                  className="flex items-center gap-1 text-[10px] uppercase tracking-widest bg-[#C4A77D]/10 border border-[#C4A77D]/40 text-accent px-3 py-1.5 hover:bg-[#C4A77D] hover:text-black transition-colors"
                >
                  <Wand2 className="w-3 h-3" /> Générer un code auto
                </button>
              </div>

              <form onSubmit={handleAddGiftCard} className="space-y-4 text-xs tracking-wider">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Code Unique *</label>
                    <input
                      type="text" required value={gcCode} onChange={(e) => setGcCode(e.target.value)}
                      placeholder="Ex: GIFT-XYZ123"
                      className={`w-full p-3 border text-sm uppercase ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Montant initial (€) *</label>
                    <input
                      type="number" step="0.01" required value={gcAmount} onChange={(e) => setGcAmount(e.target.value)}
                      placeholder="Ex: 50"
                      className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#b3956c] transition-colors font-medium"
                >
                  Créer la Carte Cadeau
                </button>
              </form>
            </div>

            <div className={`p-8 border ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent mb-6 flex items-center gap-2">
                <Euro className="w-5 h-5" /> Suivi des Cartes Cadeaux ({giftCards.length})
              </h2>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tracking-wider">
                  <thead>
                    <tr className={`border-b uppercase tracking-widest text-muted ${isDayMode ? "border-stone-200" : "border-line"}`}>
                      <th className="pb-3 font-light">Code</th>
                      <th className="pb-3 font-light">Montant Initial</th>
                      <th className="pb-3 font-light">Solde Restant</th>
                      <th className="pb-3 font-light">Utilisée ?</th>
                      <th className="pb-3 font-light">Statut</th>
                      <th className="pb-3 font-light text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-900/50">
                    {giftCards.length === 0 ? (
                      <tr><td colSpan={6} className="py-6 text-center text-muted italic">Aucune carte cadeau configurée.</td></tr>
                    ) : (
                      giftCards.map((gc) => {
                        const isUsed = gc.remainingBalance < gc.initialAmount;
                        const isDepleted = gc.remainingBalance <= 0;

                        return (
                          <tr key={gc.id} className="hover:bg-stone-900/10 transition-colors">
                            <td className="py-4 font-mono font-bold text-sm text-accent uppercase">{gc.code}</td>
                            <td className="py-4 text-muted">{gc.initialAmount} €</td>
                            <td className="py-4 font-medium text-green-400">{gc.remainingBalance?.toFixed(2)} €</td>
                            <td className="py-4 text-secondary">
                              {isUsed ? (
                                <span className="text-amber-400 font-medium">Oui</span>
                              ) : (
                                <span className="text-muted">Non</span>
                              )}
                            </td>
                            <td className="py-4">
                              <span className={`px-2 py-1 text-[10px] uppercase ${!isDepleted && gc.isActive !== false ? "bg-green-500/15 text-green-400 border border-green-500/30" : "bg-red-500/15 text-red-400 border border-red-500/30"}`}>
                                {!isDepleted && gc.isActive !== false ? "Active" : "Épuisée"}
                              </span>
                            </td>
                            <td className="py-4 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDeleteGiftCard(gc)}
                                className="p-2 text-red-400 transition-colors hover:text-red-300"
                                title="Supprimer cette carte cadeau"
                                aria-label={`Supprimer la carte ${gc.code}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET UTILISATEURS */}
        {activeTab === "users" && (
          <div className={`p-8 border ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
            <h2 className="font-serif text-xl tracking-[0.2em] text-accent mb-6 flex items-center gap-2">
              <Shield className="w-5 h-5" /> Inscrits sur la plateforme ({users.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tracking-wider">
                <thead>
                  <tr className={`border-b uppercase tracking-widest text-muted ${isDayMode ? "border-stone-200" : "border-line"}`}>
                    <th className="pb-3 font-light">Nom / Prénom</th>
                    <th className="pb-3 font-light">E-mail / téléphone</th>
                    <th className="pb-3 font-light">Adresse</th>
                    <th className="pb-3 font-light">Points</th>
                    <th className="pb-3 font-light">Code parrainage</th>
                    <th className="pb-3 font-light">Utilisations</th>
                    <th className="pb-3 font-light text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-900/50">
                  {users.length === 0 ? (
                    <tr><td colSpan={7} className="py-6 text-center text-muted italic">Aucun client inscrit dans Firestore.</td></tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-stone-900/10 transition-colors">
                        <td className="py-4 font-serif text-sm">{u.firstName} {u.lastName}</td>
                        <td className="py-4 text-muted">{u.email}<br />{u.phone || "—"}</td>
                        <td className="py-4 text-muted">
                          {u.addressDetails ? `${u.addressDetails.street}, ${u.addressDetails.postalCode} ${u.addressDetails.city}` : u.address || "Aucune adresse"}
                        </td>
                        <td className="py-4 text-accent">{Number(u.loyaltyPoints) || 0}</td>
                        <td className="py-4 font-mono text-accent">{u.referralCode || `LYJY-${String(u.id).slice(0, 6).toUpperCase()}`}</td>
                        <td className="py-4 text-accent">{u.referralUses || orders.filter(order => order.referrerUid === u.id).length}</td>
                        <td className="py-4 text-right">
                          <button onClick={() => setEditingCustomer({ ...u, addressDetails: { ...(u.addressDetails || {}) } })} className="mr-2 text-accent hover:text-white p-2" title="Modifier le client"><Edit className="w-4 h-4" /></button><button onClick={() => handleDeleteUser(u.id)} className="text-red-400 hover:text-red-300 p-2">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {editingCustomer && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-2xl border border-[#C4A77D] bg-surface p-6"><div className="mb-5 flex items-center justify-between"><h3 className="font-serif text-xl text-accent">Modifier le client</h3><button type="button" onClick={() => setEditingCustomer(null)}><X /></button></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{([["firstName","Prénom"],["lastName","Nom"],["email","E-mail"],["phone","Téléphone"]] as const).map(([field,label]) => <label key={field} className="text-xs uppercase tracking-widest text-muted">{label}<input value={editingCustomer[field] || ""} onChange={event => setEditingCustomer(current => current && ({ ...current, [field]: event.target.value }))} className="mt-1 w-full border border-line bg-background p-3 text-sm normal-case tracking-normal text-foreground" /></label>)}<label className="text-xs uppercase tracking-widest text-muted sm:col-span-2">Adresse<input value={editingCustomer.addressDetails?.street || ""} onChange={event => setEditingCustomer(current => current && ({ ...current, addressDetails: { ...current.addressDetails, street: event.target.value } }))} className="mt-1 w-full border border-line bg-background p-3 text-sm normal-case tracking-normal" /></label>{([["postalCode","Code postal"],["city","Ville"],["complement","Complément"]] as const).map(([field,label]) => <label key={field} className="text-xs uppercase tracking-widest text-muted">{label}<input value={editingCustomer.addressDetails?.[field] || ""} onChange={event => setEditingCustomer(current => current && ({ ...current, addressDetails: { ...current.addressDetails, [field]: event.target.value } }))} className="mt-1 w-full border border-line bg-background p-3 text-sm normal-case tracking-normal" /></label>)}<label className="text-xs uppercase tracking-widest text-muted">Points fidélité<input type="number" min="0" value={editingCustomer.loyaltyPoints || 0} onChange={event => setEditingCustomer(current => current && ({ ...current, loyaltyPoints: event.target.value }))} className="mt-1 w-full border border-[#C4A77D] bg-background p-3 text-sm" /></label><label className="text-xs uppercase tracking-widest text-muted">Utilisations parrainage<input type="number" min="0" value={editingCustomer.referralUses || 0} onChange={event => setEditingCustomer(current => current && ({ ...current, referralUses: event.target.value }))} className="mt-1 w-full border border-line bg-background p-3 text-sm" /></label><label className="text-xs uppercase tracking-widest text-muted sm:col-span-2">Code parrainage<input value={editingCustomer.referralCode || ""} onChange={event => setEditingCustomer(current => current && ({ ...current, referralCode: event.target.value.toUpperCase() }))} className="mt-1 w-full border border-line bg-background p-3 text-sm" /></label></div><button type="button" onClick={() => saveCustomer().catch(() => alert("Impossible d'enregistrer les modifications."))} className="mt-5 w-full bg-[#C4A77D] py-3 text-black uppercase">Enregistrer les modifications</button></div></div>}

        {/* MODALE SUR-MESURE D'EXPÉDITION ET SUIVI */}
        {shippingOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
            <div className={`p-8 border max-w-md w-full space-y-6 ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-surface border-line text-foreground"}`}>
              <div className="flex justify-between items-center border-b pb-4 border-line">
                <h3 className="font-serif text-base tracking-[0.2em] text-accent flex items-center gap-2">
                  <Truck className="w-5 h-5" /> Expédier la commande
                </h3>
                <button onClick={() => setShippingOrder(null)} className="text-muted hover:text-foreground"><X className="w-5 h-5" /></button>
              </div>

              <form onSubmit={handleConfirmShipping} className="space-y-4 text-xs">
                <div>
                  <span className="text-muted uppercase block mb-1">Commande</span>
                  <p className="font-serif text-sm text-accent">{shippingOrder.id} - {shippingOrder.clientName}</p>
                </div>

                <div>
                  <label className="block uppercase text-muted mb-1">Choix du Transporteur</label>
                  <select
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    className={`w-full p-3 border text-sm ${isDayMode ? "bg-stone-50 border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                  >
                    <option value="Colissimo">Colissimo (La Poste)</option>
                    <option value="Mondial Relay">Mondial Relay</option>
                    <option value="Chronopost">Chronopost</option>
                    <option value="Autre">Autre transporteur</option>
                  </select>
                </div>

                <div>
                  <label className="block uppercase text-muted mb-1">Numéro de Suivi de Colis</label>
                  <input
                    type="text"
                    required
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Ex: 8P0012345678"
                    className={`w-full p-3 border text-sm ${isDayMode ? "bg-stone-50 border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`}
                  />
                </div>

                {editingArticle?.isCustomGiftCard && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block uppercase text-muted mb-1">Montant minimum (€)</label>
                      <input
                        type="number"
                        min="1"
                        value={editingArticle.giftCardConfig?.minAmount || 10}
                        onChange={(e) => setEditingArticle({
                          ...editingArticle,
                          giftCardConfig: { ...(editingArticle.giftCardConfig || {}), minAmount: e.target.value },
                        })}
                        className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                      />
                    </div>
                    <div>
                      <label className="block uppercase text-muted mb-1">Montant maximum (€)</label>
                      <input
                        type="number"
                        min="1"
                        value={editingArticle.giftCardConfig?.maxAmount || 500}
                        onChange={(e) => setEditingArticle({
                          ...editingArticle,
                          giftCardConfig: { ...(editingArticle.giftCardConfig || {}), maxAmount: e.target.value },
                        })}
                        className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                      />
                    </div>
                  </div>
                )}

                {(editingArticle?.isAdvent || editingArticle?.category === "calendrier-avent") && (
                  <div>
                    <label className="block uppercase text-muted mb-2">Catégories proposées dans ce calendrier</label>
                    <div className="grid grid-cols-2 gap-3">
                      {adventCategoryAvailability.map(({ category, availableStock, isAvailable }) => {
                        const selectedCategories = editingArticle.adventConfig?.categories || [];
                        const isSelected = selectedCategories.includes(category) && isAvailable;

                        return (
                          <label
                            key={category}
                            className={`flex items-center justify-between p-3 border ${
                              isSelected
                                ? "border-[#C4A77D] bg-[#C4A77D]/10 text-accent"
                                : isAvailable
                                  ? isDayMode ? "border-stone-300" : "border-line"
                                  : "border-red-500/30 text-red-400/70 cursor-not-allowed"
                            }`}
                          >
                            <span>
                              <span className="block uppercase">{category}</span>
                              <span className="block mt-1 text-[9px] normal-case">
                                {isAvailable ? `${availableStock} en stock` : "Indisponible"}
                              </span>
                            </span>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={!isAvailable}
                              onChange={() => {
                                const nextCategories = isSelected
                                  ? selectedCategories.filter((item: string) => item !== category)
                                  : [...selectedCategories, category];
                                setEditingArticle({
                                  ...editingArticle,
                                  adventConfig: { ...(editingArticle.adventConfig || {}), categories: nextCategories },
                                });
                              }}
                              className="w-4 h-4 accent-[#C4A77D]"
                            />
                          </label>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[10px] text-muted">
                      Une catégorie sans stock est automatiquement retirée lors de l’enregistrement.
                    </p>
                  </div>
                )}

                {editingArticle && <div className="grid grid-cols-1 gap-3 border border-line p-4"><p className="text-[10px] uppercase tracking-widest text-accent">Référencement SEO</p><input value={editingArticle.seoTitle || ""} onChange={(e) => setEditingArticle({ ...editingArticle, seoTitle: e.target.value })} placeholder="Titre SEO" className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} /><textarea rows={2} value={editingArticle.seoDescription || ""} onChange={(e) => setEditingArticle({ ...editingArticle, seoDescription: e.target.value })} placeholder="Description SEO" className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} /></div>}
                <div className="flex justify-end gap-3 pt-4 border-t border-line">
                  <button
                    type="button"
                    onClick={() => setShippingOrder(null)}
                    className="px-4 py-2 uppercase border border-line hover:bg-inset"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2 uppercase bg-[#C4A77D] text-black font-medium hover:bg-[#b3956c] transition-colors"
                  >
                    Valider l’expédition
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODALE D'ÉDITION D'UN ARTICLE */}
        {editingArticle && (
          <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 backdrop-blur-sm p-4 md:p-8 overflow-y-auto">
            <div className={`p-8 border max-w-2xl w-full max-h-[calc(100vh-2rem)] overflow-y-auto space-y-6 ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-surface border-line text-foreground"}`}>
              <div className="flex justify-between items-center border-b pb-4 border-line">
                <h3 className="font-serif text-lg tracking-[0.2em] text-accent">Modifier l’article : {editingArticle.ref}</h3>
                <button onClick={() => setEditingArticle(null)} className="text-muted hover:text-foreground"><X className="w-5 h-5" /></button>
              </div>

              <form onSubmit={handleSaveEditedArticle} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Titre</label>
                    <input
                      type="text" required value={editingArticle.title}
                      onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                      className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Catégorie</label>
                    <select required value={editingArticle.category}
                      onChange={(e) => setEditingArticle({ ...editingArticle, category: e.target.value })}
                      className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                    >
                      {!catalogTaxonomy.categories.some(item => item.id === editingArticle.category) && (
                        <option value={editingArticle.category}>{editingArticle.category} (valeur actuelle)</option>
                      )}
                      {catalogTaxonomy.categories.map(item => <option key={item.id} value={item.id}>{item.label}{item.isVisible ? "" : " (masquée)"}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {([
                    { key: "subcategory", label: "Sous-catégorie", items: catalogTaxonomy.subcategories },
                    { key: "theme", label: "Thème", items: catalogTaxonomy.themes },
                    { key: "color", label: "Couleur", items: catalogTaxonomy.colors },
                  ]).map(field => (
                    <div key={field.key}>
                      <label className="block uppercase text-muted mb-1">{field.label}</label>
                      <select value={editingArticle[field.key as "subcategory" | "theme" | "color"] || ""} onChange={(e) => setEditingArticle({ ...editingArticle, [field.key]: e.target.value })} className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}>
                        <option value="">Aucun(e)</option>
                        {field.items.map(item => <option key={item.id} value={item.id}>{item.label}{item.isVisible ? "" : " (masqué)"}</option>)}
                      </select>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block uppercase text-muted mb-1">Prix (€)</label>
                    <input
                      type="number" step="0.01" required value={editingArticle.price}
                      onChange={(e) => setEditingArticle({ ...editingArticle, price: e.target.value })}
                      className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                    />
                    <label className="block uppercase text-muted mb-1">Prix d’achat (€)</label>
                    <input type="number" step="0.01" min="0" value={editingArticle.purchasePrice || ""} onChange={(e) => setEditingArticle({ ...editingArticle, purchasePrice: e.target.value })} className={`w-full p-3 border ${isDayMode ? "bg-white border-stone-300" : "bg-background border-line"}`} placeholder="Pour calculer la marge" />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Réduction (%)</label>
                    <input
                      type="number" min="0" max="100" value={editingArticle.reduction || 0}
                      onChange={(e) => setEditingArticle({ ...editingArticle, reduction: e.target.value })}
                      className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Stock</label>
                    <input
                      type="number" value={editingArticle.quantity || 0}
                      onChange={(e) => setEditingArticle({ ...editingArticle, quantity: e.target.value })}
                      className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                    />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Poids (g)</label>
                    <input type="number" min="0" step="1" value={editingArticle.weight || 0}
                      onChange={(e) => setEditingArticle({ ...editingArticle, weight: e.target.value })}
                      className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`} />
                  </div>
                  <div>
                    <label className="block uppercase text-muted mb-1">Taille</label>
                    <input type="text" value={editingArticle.size || ""} onChange={(e) => setEditingArticle({ ...editingArticle, size: e.target.value })} placeholder="Ex: Ajustable, 16 cm, Enfant"
                      className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`} />
                  </div>
                </div>

                <div>
                  <label className="block uppercase text-muted mb-1">Remplacer la photo principale / ajouter des photos</label>
                  <input
                    type="file" accept="image/*" multiple onChange={(e) => setEditImageFiles(e.target.files)}
                    className="w-full text-xs text-muted file:mr-4 file:py-2 file:px-4 file:border-0 file:bg-[#C4A77D] file:text-black"
                  />
                  {editingArticle.imageUrls && (
                    <div className="flex gap-2 mt-2 flex-wrap">
                      {editingArticle.imageUrls.map((img: string, idx: number) => (
                        <NextImage width={768} height={512} unoptimized key={idx} src={img} alt="preview" className="w-12 h-12 object-cover border border-line" />
                      ))}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 border border-line p-4"><p className="text-[10px] uppercase tracking-widest text-accent">Référencement SEO</p><input value={articleSeoTitle} onChange={(e) => setArticleSeoTitle(e.target.value)} placeholder="Titre SEO (facultatif)" className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`} /><textarea rows={2} value={articleSeoDescription} onChange={(e) => setArticleSeoDescription(e.target.value)} placeholder="Description SEO (160 caractères conseillés)" className={`w-full p-3 border text-sm ${isDayMode ? "bg-white border-stone-300 text-stone-900" : "bg-background border-line text-foreground"}`} /></div>

                <div className={`border p-4 space-y-4 ${isDayMode ? "border-stone-300 bg-stone-50" : "border-line bg-background"}`}>
                  <div>
                    <label className="block uppercase text-muted mb-1">Modifier les variantes</label>
                    <p className="text-[10px] text-muted">Modifiez le nom, la taille, le stock ou remplacez la photo de chaque variante. Le stock total est recalculé automatiquement.</p>
                  </div>
                  {(editingArticle.variants || []).map((variant: EditingVariant, index: number) => (
                    <div key={index} className="grid grid-cols-1 md:grid-cols-[1fr_120px_1.3fr_100px_auto] gap-2 items-center">
                      <input value={variant.label || ""} onChange={(e) => setEditingArticle({ ...editingArticle, variants: (editingArticle.variants || []).map((item: EditingVariant, i: number) => i === index ? { ...item, label: e.target.value } : item) })} placeholder="Nom / lettre" className={`p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-surface border-line"}`} />
                      <input value={variant.size || ""} onChange={(e) => setEditingArticle({ ...editingArticle, variants: (editingArticle.variants || []).map((item: EditingVariant, i: number) => i === index ? { ...item, size: e.target.value } : item) })} placeholder="Taille" className={`p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-surface border-line"}`} />
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <NextImage width={768} height={512} unoptimized src={variant.imageUrl || "/logo.png"} alt={`Photo ${variant.label || "variante"}`} className="h-12 w-12 object-cover border border-line" />
                          <span className="text-[10px] text-muted">Photo actuelle</span>
                        </div>
                        <input type="file" accept="image/*" onChange={(e) => setEditingArticle({ ...editingArticle, variants: (editingArticle.variants || []).map((item: EditingVariant, i: number) => i === index ? { ...item, file: e.target.files?.[0] || null } : item) })} className="w-full text-xs text-muted file:mr-3 file:py-2 file:px-3 file:border-0 file:text-xs file:bg-[#C4A77D] file:text-black" />
                        <span className="block text-[10px] text-muted">Choisir une photo pour la remplacer</span>
                        {variant.file?.name && <span className="text-[10px] text-accent">Nouvelle photo : {variant.file.name}</span>}
                      </div>
                      <input type="number" min="0" value={variant.quantity ?? 0} onChange={(e) => setEditingArticle({ ...editingArticle, variants: (editingArticle.variants || []).map((item: EditingVariant, i: number) => i === index ? { ...item, quantity: e.target.value } : item) })} placeholder="Stock" className={`p-3 border text-sm ${isDayMode ? "bg-white border-stone-300" : "bg-surface border-line"}`} />
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setEditingArticle({ ...editingArticle, variants: (editingArticle.variants || []).map((item: EditingVariant, i: number) => i === index ? { ...item, isAvailable: item.isAvailable === false } : item) })} className={`p-2 border ${variant.isAvailable === false ? "border-red-500/40 text-red-400" : "border-green-500/40 text-green-400"}`} title={variant.isAvailable === false ? "Réactiver la variante" : "Masquer la variante"}>
                          {variant.isAvailable === false ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button type="button" onClick={() => setEditingArticle({ ...editingArticle, variants: (editingArticle.variants || []).filter((_: EditingVariant, i: number) => i !== index) })} className="text-red-400 text-xs uppercase">Supprimer</button>
                      </div>
                    </div>
                  ))}
                  <button type="button" onClick={() => setEditingArticle({ ...editingArticle, variants: [...(editingArticle.variants || []), { label: "", size: "", imageUrl: "/logo.png", quantity: 0, isAvailable: true, file: null }] })} className="border border-[#C4A77D]/50 text-accent px-3 py-2 text-[10px] uppercase tracking-widest">+ Ajouter une variante</button>
                </div>

                <div>
                  <label className="block uppercase text-muted mb-1">Description</label>
                  <textarea
                    rows={3} value={editingArticle.description || ""}
                    onChange={(e) => setEditingArticle({ ...editingArticle, description: e.target.value })}
                    className={`w-full p-3 border ${isDayMode ? "bg-stone-50 border-stone-300" : "bg-background border-line"}`}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-line">
                  <button type="button" onClick={() => setEditingArticle(null)} className="px-4 py-2 uppercase border border-line">Annuler</button>
                  <button type="submit" className="px-6 py-2 uppercase bg-[#C4A77D] text-black font-medium">Enregistrer</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODALE DÉTAILS COMMANDE */}
        {selectedOrderDetails && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className={`p-8 border max-w-lg w-full space-y-6 ${isDayMode ? "bg-stone-100 border-stone-200" : "bg-surface border-line"}`}>
              <div className="flex justify-between items-center border-b pb-4 border-line">
                <h3 className="font-serif text-lg tracking-[0.2em] text-accent">Détails commande</h3>
                <button onClick={() => setSelectedOrderDetails(null)} className="text-muted hover:text-foreground text-sm uppercase">Fermer</button>
              </div>

              <div className="space-y-4 text-xs tracking-wider">
                <div className={`p-4 border ${isDayMode ? "border-stone-200 bg-white" : "border-line bg-background"}`}>
                  <span className="text-muted uppercase block mb-1">Client</span>
                  <p className="font-serif text-sm">{selectedOrderDetails.clientName || selectedOrderDetails.clientEmail}</p>
                  <p className="text-muted">{selectedOrderDetails.clientEmail}</p>
                  <p className="mt-2 text-muted">
                    <strong>Adresse :</strong> {typeof selectedOrderDetails.address === "string" ? selectedOrderDetails.address : [selectedOrderDetails.address?.street, selectedOrderDetails.address?.postalCode, selectedOrderDetails.address?.city].filter(Boolean).join(", ") || "N/A"}
                  </p>
                  {selectedOrderDetails.trackingNumber && <ParcelTracking key={selectedOrderDetails.docId + ":" + selectedOrderDetails.trackingNumber} orderId={selectedOrderDetails.docId} carrier={selectedOrderDetails.carrier} number={selectedOrderDetails.trackingNumber} />}
                  {selectedOrderDetails.shipping?.methodName && (
                    <p className="mt-2 text-accent"><strong>Livraison :</strong> {selectedOrderDetails.shipping.methodName} — {selectedOrderDetails.shipping.servicePointId ? "Point relais" : "Domicile"}</p>
                  )}
                  {selectedOrderDetails.giftPackaging?.enabled && <p className="mt-2 text-amber-300"><strong>Emballage cadeau + carte :</strong> 1,00 € — Message : {selectedOrderDetails.giftPackaging.message || "(aucun message)"}</p>}
                  {selectedOrderDetails.surpriseGift?.included && <p className="mt-2 text-green-400"><strong>🎁 Cadeau surprise privilège à ajouter au colis</strong> — offert dès {selectedOrderDetails.surpriseGift.threshold} € hors livraison.</p>}
                  {selectedOrderDetails.shipping?.servicePoint && <p className="text-muted"><strong>Relais :</strong> {selectedOrderDetails.shipping.servicePoint.name}, {selectedOrderDetails.shipping.servicePoint.street} {selectedOrderDetails.shipping.servicePoint.house_number || ""}, {selectedOrderDetails.shipping.servicePoint.postal_code} {selectedOrderDetails.shipping.servicePoint.city}</p>}
                </div>

                <div className={`p-4 border ${isDayMode ? "border-stone-200 bg-white" : "border-line bg-background"}`}>
                  <span className="text-muted uppercase block mb-2">Articles commandés</span>
                  <ul className="space-y-2">
                    {(selectedOrderDetails.items || selectedOrderDetails.cartItems || []).map((item: OrderItem, i: number) => (
                      <li key={i} className="border-b border-line pb-2 last:border-0">
                        <div className="flex justify-between">
                          <span>{item.name || item.title || 'Article'} (x{item.quantity || 1})</span>
                          <span className="font-light">{typeof item.price === 'string' ? item.price : ((item.price || 0) * (item.quantity || 1)).toFixed(2) + ' €'}</span>
                        </div>
                        {item.options?.giftCard && (
                          <div className={`mt-2 p-3 text-[10px] ${item.options.deliveryType === "physical" ? "border border-amber-500/40 bg-amber-500/10 text-amber-300" : "border border-blue-500/30 bg-blue-500/10 text-blue-300"}`}>
                            <strong className="block mb-1 uppercase">
                              {item.options.deliveryType === "physical" ? "À préparer et expédier par courrier" : "Carte virtuelle envoyée par e-mail"}
                            </strong>
                            <p>Destinataire : {item.options.recipientName}</p>
                            {item.options.recipientEmail && <p>E-mail : {item.options.recipientEmail}</p>}
                            {item.options.deliveryType === "physical" && item.options.shippingAddress && (
                              <p>
                                Adresse : {item.options.shippingAddress.street}{item.options.shippingAddress.complement ? `, ${item.options.shippingAddress.complement}` : ""}, {item.options.shippingAddress.postalCode} {item.options.shippingAddress.city}, {item.options.shippingAddress.country}
                              </p>
                            )}
                            <p>Offert par : {item.options.senderName}</p>
                            {item.options.message && <p>Message à imprimer : {item.options.message}</p>}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                  {selectedOrderDetails.giftCardsCreated?.some(card => card.deliveryType === "physical") && (
                    <div className="mt-3 border border-amber-500/40 bg-amber-500/10 p-3 text-[10px] text-amber-300">
                      <strong className="block mb-2 uppercase">Codes à inscrire sur les cartes physiques</strong>
                      {selectedOrderDetails.giftCardsCreated
                        .filter(card => card.deliveryType === "physical")
                        .map(card => (
                          <p key={card.code} className="font-mono">{card.recipientName} — {card.code} — {card.amount} €</p>
                        ))}
                    </div>
                  )}
                  <div className="border-t border-line mt-3 pt-3 flex justify-between font-serif text-sm text-accent">
                    <span>Total</span>
                    <span>{typeof selectedOrderDetails.total === 'number' ? selectedOrderDetails.total.toFixed(2) + ' €' : selectedOrderDetails.total}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

export default AdminPage;
