"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Sun,
  Moon,
  User,
  Package,
  MapPin,
  LogOut,
  Check,
  Truck,
  Gift,
} from "lucide-react";
import { useThemeStore } from "../../store/useThemeStore";
import { useCartStore } from "@/store/useCartStore";
import { db } from "../../lib/firebase";
import { auth } from "../../lib/firebase";
import { onAuthStateChanged, sendEmailVerification, signOut } from "firebase/auth";
import { collection, query, where, onSnapshot, doc, getDoc, setDoc } from "firebase/firestore";
import VirtualAdventCalendar from "@/components/VirtualAdventCalendar";

interface AccountOrder {
  id: string;
  createdAt?: string | { toDate: () => Date };
  date?: string;
  status: string;
  carrier?: string;
  trackingNumber?: string;
  total?: number | string;
  items?: { name?: string; title?: string; price: number; quantity: number }[];
}
interface AccountUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  loyaltyPoints?: number;
  referralCode?: string;
  referralUses?: number;
  addressDetails?: { street?: string; complement?: string; postalCode?: string; city?: string };
}
interface AddressSuggestion {
  properties?: { id?: string; name?: string; postcode?: string; city?: string; label?: string };
}

const orderTimestamp = (order: AccountOrder) => {
  const value = order.createdAt;
  if (typeof value === "object" && value?.toDate) return value.toDate().getTime();
  const parsed = new Date(typeof value === "string" ? value : order.date || 0).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

const formatOrderDate = (order: AccountOrder) => {
  const time = orderTimestamp(order);
  return time ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(time)) : order.date || "Date inconnue";
};

export default function AccountPage() {
  const { isDayMode, toggleDayMode } = useThemeStore();

  const resetCart = useCartStore((state) => state.resetCart);
  const router = useRouter();

  const [activeTab, setActiveTab] = useState("dashboard");
  const [currentUser, setCurrentUser] = useState<AccountUser | null>(null);
  const [userOrders, setUserOrders] = useState<AccountOrder[]>([]);
  const [successMessage, setSuccessMessage] = useState("");

  const [street, setStreet] = useState("");
  const [complement, setComplement] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");

  const [queryInput, setQueryInput] = useState("");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteEmail, setDeleteEmail] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    let stopOrders: (() => void) | undefined;
    let active = true;
    const stopAuth = onAuthStateChanged(auth, async session => {
      stopOrders?.();
      setUserOrders([]);
      if (!session) {
        setCurrentUser(null);
        router.replace("/connexion");
        return;
      }
      try {
        const profile = await getDoc(doc(db, "users", session.uid));
        if (!active || auth.currentUser !== session) return;
        const data = profile.data() || {};
        const user = { ...data, uid: session.uid, email: session.email || "", emailVerified: session.emailVerified };
        setCurrentUser(user);
        setStreet(data.addressDetails?.street || "");
        setComplement(data.addressDetails?.complement || "");
        setPostalCode(data.addressDetails?.postalCode || "");
        setCity(data.addressDetails?.city || "");
        const orders = query(collection(db, "orders"), session.emailVerified ? where("clientEmail", "==", user.email) : where("userId", "==", session.uid));
        stopOrders = onSnapshot(orders, snapshot => {
          const list = snapshot.docs.map(record => ({ ...record.data(), id: record.id }) as AccountOrder);
          setUserOrders(list.sort((a, b) => orderTimestamp(b) - orderTimestamp(a)));
        }, () => setSuccessMessage("Impossible de charger l’historique des commandes."));
      } catch {
        if (active) setSuccessMessage("Impossible de charger votre profil.");
      }
    });
    return () => { active = false; stopAuth(); stopOrders?.(); };
  }, [router]);

  useEffect(() => {
    if (queryInput.length < 3) return;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(
            queryInput
          )}&limit=5`, { signal: controller.signal }
        );
        const data = await res.json();
        if (!controller.signal.aborted) setSuggestions(data.features || []);
      } catch (err) {
        if (!controller.signal.aborted) console.error("Erreur lors de la récupération des adresses", err);
      }
    }, 300);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [queryInput]);

  const handleSelectAddress = (feature: AddressSuggestion) => {
    const props = feature.properties || {};
    setStreet(props.name || "");
    setPostalCode(props.postcode || "");
    setCity(props.city || "");
    setQueryInput("");
    setSuggestions([]);
  };

  const handleLogout = async () => {
    try { await signOut(auth); } catch { setSuccessMessage("La déconnexion a échoué. Réessayez."); return; }
    resetCart();
    localStorage.removeItem("lyjy_current_user");
    router.push("/");
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || deleteConfirmation !== "SUPPRIMER" || deleteEmail.trim().toLowerCase() !== String(currentUser.email).toLowerCase()) return;
    setShowDeleteConfirm(true);
    return;
  };

  const confirmDeleteAccount = async () => {
    setShowDeleteConfirm(false);
    setIsDeletingAccount(true);
    try {
      if (!auth.currentUser || !currentUser) throw new Error("session");
      if (auth.currentUser.email?.toLowerCase() !== String(currentUser.email).toLowerCase()) throw new Error("session-mismatch");
      const token = await auth.currentUser.getIdToken(true);
      const response = await fetch("/api/account/delete", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ email: currentUser.email }) });
      if (!response.ok) {
        alert(response.status === 401 ? "Déconnectez-vous puis reconnectez-vous pour confirmer la suppression dans les cinq minutes." : "Suppression refusée. Contactez l’atelier si le problème persiste.");
        return;
      }
      await signOut(auth).catch(() => undefined);
      resetCart();
      localStorage.removeItem("lyjy_current_user");
      router.push("/");
    } catch {
      setSuccessMessage("La suppression a échoué. Reconnectez-vous puis réessayez.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    const addressDetails = {
      street,
      complement,
      postalCode,
      city,
    };

    const updatedUser = {
      ...currentUser,
      addressDetails,
    };

    if (!auth.currentUser || auth.currentUser.uid !== currentUser.uid) return;
    try { await setDoc(doc(db, "users", currentUser.uid), { addressDetails }, { merge: true }); }
    catch { setSuccessMessage("Adresse non enregistrée. Veuillez réessayer."); return; }
    setCurrentUser(updatedUser);
    localStorage.setItem("lyjy_current_user", JSON.stringify(updatedUser));


    setSuccessMessage("Adresse enregistrée avec succès !");

    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "preparing":
        return "En cours de préparation";
      case "ready":
        return "Prête";
      case "shipping":
        return "En cours d'expédition";
      case "sent":
        return "Expédiée";
      case "delivered":
        return "Livrée";
      case "cancelled":
        return "Annulée";
      default:
        return status;
    }
  };

  const getTrackingUrl = (order: AccountOrder) => {
    const tracking = encodeURIComponent(String(order.trackingNumber || ""));
    if (!tracking) return "";
    if (String(order.carrier || "").toLowerCase().includes("mondial")) return `https://www.mondialrelay.fr/suivi-de-colis/?NumeroExpedition=${tracking}`;
    if (String(order.carrier || "").toLowerCase().includes("chronopost")) return `https://www.chronopost.fr/tracking-no-carte/suivi-page?listeNumeropiece=${tracking}`;
    return `https://www.laposte.fr/outils/suivre-vos-envois?code=${tracking}`;
  };

  if (!currentUser) return <main className="grid min-h-screen place-content-center px-6 text-muted" role="status">{successMessage || "Chargement de votre compte…"}</main>;

  return (
    <main
      className={`min-h-screen flex flex-col font-sans px-6 py-6 md:px-16 transition-colors duration-500 ${
        isDayMode ? "bg-background text-stone-900" : "bg-background text-foreground"
      }`}
    >
      {!currentUser.emailVerified && <div className="mb-4 border border-line p-3 text-sm">Pour retrouver les anciennes commandes associées à votre e-mail, confirmez votre adresse puis reconnectez-vous. <button className="underline text-accent" onClick={async () => { if (!auth.currentUser) return; try { await sendEmailVerification(auth.currentUser); alert("E-mail de vérification envoyé."); } catch { alert("Envoi indisponible. Réessayez plus tard."); } }}>Recevoir le lien de vérification</button></div>}
      <header
        className={`flex items-center justify-between border-b pb-6 mb-10 transition-colors duration-500 ${
          isDayMode ? "border-stone-200" : "border-line"
        }`}
      >
        <Link
          href="/boutique"
          className={`flex items-center gap-2 text-xs tracking-widest uppercase transition-colors ${
            isDayMode
              ? "text-stone-600 hover:text-accent"
              : "text-muted hover:text-accent"
          }`}
        >
          <ArrowLeft className="w-4 h-4" /> Retour boutique
        </Link>

        <h1 className="text-lg font-serif tracking-[0.2em] text-accent">
          Mon Compte
        </h1>

        <button
          onClick={toggleDayMode}
          className="flex items-center gap-2 cursor-pointer group focus:outline-none text-xs tracking-[0.2em] uppercase font-light"
        >
          {isDayMode ? (
            <Moon className="w-4 h-4 text-stone-700 group-hover:text-accent transition-colors" />
          ) : (
            <Sun className="w-4 h-4 text-yellow-500 group-hover:text-accent transition-colors" />
          )}

          <span className={isDayMode ? "text-stone-800" : "text-secondary"}>
            {isDayMode ? "Mode Nuit" : "Mode Jour"}
          </span>
        </button>
      </header>

      <div className="max-w-4xl mx-auto w-full grid grid-cols-1 md:grid-cols-3 gap-8">
        <div
          className={`p-6 border h-fit space-y-4 ${
            isDayMode
              ? "bg-stone-100 border-stone-200"
              : "bg-surface border-line"
          }`}
        >
          <h3 className="font-serif text-sm tracking-widest text-accent uppercase pb-2 border-b border-line">
            Tableau de bord
          </h3>

          <ul className="space-y-3 text-xs tracking-wider">
            <li>
              <button
                onClick={() => setActiveTab("dashboard")}
                className={`w-full text-left transition-colors flex items-center gap-2 ${
                  activeTab === "dashboard"
                    ? "text-accent"
                    : "hover:text-accent"
                }`}
              >
                <User className="w-4 h-4" /> Vue d&apos;ensemble
              </button>
            </li>

            <li>
              <button
                onClick={() => setActiveTab("orders")}
                className={`w-full text-left transition-colors flex items-center gap-2 ${
                  activeTab === "orders"
                    ? "text-accent"
                    : "hover:text-accent"
                }`}
              >
                <Package className="w-4 h-4" /> Mes commandes (
                {userOrders.length})
              </button>
            </li>

            <li>
              <button
                onClick={() => setActiveTab("virtual-advent")}
                className={`w-full text-left transition-colors flex items-center gap-2 ${
                  activeTab === "virtual-advent"
                    ? "text-accent"
                    : "hover:text-accent"
                }`}
              >
                <Gift className="w-4 h-4" /> Mon calendrier virtuel
              </button>
            </li>

            <li>
              <button
                onClick={() => setActiveTab("addresses")}
                className={`w-full text-left transition-colors flex items-center gap-2 ${
                  activeTab === "addresses"
                    ? "text-accent"
                    : "hover:text-accent"
                }`}
              >
                <MapPin className="w-4 h-4" /> Mes adresses
              </button>
            </li>

            <li>
              <button
                onClick={() => setActiveTab("details")}
                className={`w-full text-left transition-colors flex items-center gap-2 ${
                  activeTab === "details"
                    ? "text-accent"
                    : "hover:text-accent"
                }`}
              >
                <User className="w-4 h-4" /> Détails du compte
              </button>
            </li>

            <li className="pt-4 border-t border-line">
              <button
                onClick={handleLogout}
                className="text-red-400 hover:text-red-300 transition-colors flex items-center gap-2 w-full text-left"
              >
                <LogOut className="w-4 h-4" /> Déconnexion
              </button>
            </li>
          </ul>
        </div>

        <div
          className={`md:col-span-2 p-8 border space-y-6 ${
            isDayMode
              ? "bg-stone-100 border-stone-200"
              : "bg-surface border-line"
          }`}
        >
          {activeTab === "dashboard" && (
            <>
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent">
                Bienvenue, {currentUser.firstName} {currentUser.lastName}
              </h2>

              <p className="text-xs text-muted tracking-wider">
                Depuis votre tableau de bord, vous pouvez consulter vos
                commandes récentes, gérer vos adresses de livraison et modifier
                vos informations personnelles.
              </p>

              <div className="p-4 border border-[#C4A77D]/40 bg-[#C4A77D]/5">
                <h4 className="text-xs uppercase tracking-widest text-accent mb-1">Programme fidélité</h4>
                <p className="text-2xl font-serif">{currentUser.loyaltyPoints || 0} points</p>
                <p className="text-[11px] text-muted mt-1">1 point = 0,01 € de réduction sur votre prochaine commande.</p>
              </div>
              <div className="p-4 border border-[#C4A77D]/40 bg-[#C4A77D]/5">
                <h4 className="text-xs uppercase tracking-widest text-accent mb-1">Parrainage</h4>
                <p className="text-sm text-muted">Votre code unique</p>
                <p className="mt-1 font-mono text-xl tracking-widest text-accent">{currentUser.referralCode || `LYJY-${String(currentUser.uid || "").slice(0, 6).toUpperCase()}`}</p>
                <p className="mt-2 text-[11px] text-muted">Utilisations : {currentUser.referralUses || 0}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
                <div
                  onClick={() => setActiveTab("orders")}
                  className={`p-4 border cursor-pointer hover:border-[#C4A77D] transition-colors ${
                    isDayMode
                      ? "border-stone-200 bg-white"
                      : "border-line bg-background"
                  }`}
                >
                  <h4 className="text-xs uppercase tracking-widest text-accent mb-1">
                    Commandes
                  </h4>

                  <p className="text-2xl font-serif">{userOrders.length}</p>
                </div>

                <div
                  onClick={() => setActiveTab("addresses")}
                  className={`p-4 border cursor-pointer hover:border-[#C4A77D] transition-colors ${
                    isDayMode
                      ? "border-stone-200 bg-white"
                      : "border-line bg-background"
                  }`}
                >
                  <h4 className="text-xs uppercase tracking-widest text-accent mb-1">
                    Adresses enregistrées
                  </h4>

                  <p className="text-2xl font-serif">
                    {currentUser.addressDetails ? "1" : "0"}
                  </p>
                </div>
              </div>
            </>
          )}

          {activeTab === "orders" && (
            <div className="space-y-4">
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent">
                Mes Commandes
              </h2>

              {userOrders.length === 0 ? (
                <div className="space-y-4">
                  <p className="text-xs text-muted tracking-wider">
                    Vous n&apos;avez passé aucune commande pour le moment.
                  </p>

                  <div className="pt-4">
                    <Link
                      href="/boutique"
                      className="border border-[#C4A77D] text-accent px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#C4A77D] hover:text-black transition-all"
                    >
                      Découvrir la collection
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {userOrders.map((order) => (
                    <div
                      key={order.id}
                      className={`p-4 border space-y-3 ${
                        isDayMode
                          ? "border-stone-200 bg-white"
                          : "border-line bg-background"
                      }`}
                    >
                      <div className="flex justify-between items-center text-xs tracking-wider border-b pb-2 border-line">
                        <span className="font-serif text-sm text-accent">
                          {order.id}
                        </span>

                        <span className="text-muted">{formatOrderDate(order)}</span>
                      </div>

                      <div className="text-xs tracking-wider space-y-2">
                        <p>
                          <strong>Statut : </strong>{" "}
                          <span className="text-accent">
                            {getStatusLabel(order.status)}
                          </span>
                        </p>

                        {order.trackingNumber && (
                          <div className="p-2 bg-green-500/10 border border-green-500/20 text-green-400 flex items-center gap-2">
                            <Truck className="w-4 h-4" />
                            <span>
                              N° de suivi {order.carrier || "transporteur"} :{" "}
                              <a href={getTrackingUrl(order)} target="_blank" rel="noreferrer" className="underline"><strong>{order.trackingNumber}</strong></a>
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-4 gap-1 pt-2 text-[10px] uppercase tracking-wider">
                          {["preparing", "ready", "sent", "delivered"].map((step) => {
                            const steps = ["preparing", "ready", "sent", "delivered"];
                            const reached = steps.indexOf(order.status) >= steps.indexOf(step);
                            return <div key={step} className={`border-t-2 pt-2 text-center ${reached ? "border-[#C4A77D] text-accent" : "border-line text-stone-600"}`}>{step === "preparing" ? "Préparation" : step === "ready" ? "Prête" : step === "sent" ? "Expédiée" : "Livrée"}</div>;
                          })}
                        </div>

                        <p>
                          <strong>Total : </strong>{" "}
                          {typeof order.total === "number"
                            ? `${order.total.toFixed(2)} €`
                            : order.total}
                        </p>

                        <div className="pt-2">
                          <span className="text-muted block mb-1">
                            Articles :
                          </span>

                          <ul className="list-disc list-inside text-muted space-y-1">
                            {(order.items || []).map(
                              (item, i: number) => (
                                <li key={i}>
                                  {item.name || item.title} (x
                                  {item.quantity}) -{" "}
                                  {(item.price * item.quantity).toFixed(2)} €
                                </li>
                              )
                            )}
                          </ul>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "virtual-advent" && (
            <VirtualAdventCalendar userEmail={currentUser.email} isDayMode={isDayMode} />
          )}

          {activeTab === "addresses" && (
            <div className="space-y-6">
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent">
                Adresse de Livraison
              </h2>

              {successMessage && (
                <div className="bg-green-500/10 border border-green-500/30 text-green-400 text-xs p-3 flex items-center gap-2">
                  <Check className="w-4 h-4" /> {successMessage}
                </div>
              )}

              <div className="space-y-2 relative">
                <label className="block text-xs tracking-widest uppercase text-muted">
                  Recherche automatique (API Adresse)
                </label>

                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Tapez votre adresse pour l'auto-compléter..."
                  className={`w-full p-3 text-sm border focus:outline-none focus:border-[#C4A77D] transition-colors ${
                    isDayMode
                      ? "bg-white border-stone-300 text-stone-900"
                      : "bg-background border-line text-foreground"
                  }`}
                />

                {queryInput.length >= 3 && suggestions.length > 0 && (
                  <ul
                    className={`absolute z-10 w-full border shadow-lg max-h-48 overflow-y-auto ${
                      isDayMode
                        ? "bg-white border-stone-300 text-stone-900"
                        : "bg-inset border-line text-foreground"
                    }`}
                  >
                    {suggestions.map((item, index) => (
                      <li
                        key={index}
                        onClick={() => handleSelectAddress(item)}
                        className="p-3 text-xs cursor-pointer hover:bg-[#C4A77D] hover:text-black transition-colors border-b border-stone-800/50 last:border-none"
                      >
                        {item.properties?.label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form onSubmit={handleSaveAddress} className="space-y-4 pt-2">
                <div className="space-y-2">
                  <label className="block text-xs tracking-widest uppercase text-muted">
                    Numéro et nom de voie
                  </label>

                  <input
                    type="text"
                    required
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="30 rue de la Paix"
                    className={`w-full p-3 text-sm border focus:outline-none focus:border-[#C4A77D] transition-colors ${
                      isDayMode
                        ? "bg-white border-stone-300 text-stone-900"
                        : "bg-background border-line text-foreground"
                    }`}
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs tracking-widest uppercase text-muted">
                    Complément d&apos;adresse (Appartement, bâtiment...)
                  </label>

                  <input
                    type="text"
                    value={complement}
                    onChange={(e) => setComplement(e.target.value)}
                    placeholder="Bâtiment B, 2ème étage"
                    className={`w-full p-3 text-sm border focus:outline-none focus:border-[#C4A77D] transition-colors ${
                      isDayMode
                        ? "bg-white border-stone-300 text-stone-900"
                        : "bg-background border-line text-foreground"
                    }`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs tracking-widest uppercase text-muted">
                      Code postal
                    </label>

                    <input
                      type="text"
                      required
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="75001"
                      className={`w-full p-3 text-sm border focus:outline-none focus:border-[#C4A77D] transition-colors ${
                        isDayMode
                          ? "bg-white border-stone-300 text-stone-900"
                          : "bg-background border-line text-foreground"
                      }`}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs tracking-widest uppercase text-muted">
                      Ville
                    </label>

                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Paris"
                      className={`w-full p-3 text-sm border focus:outline-none focus:border-[#C4A77D] transition-colors ${
                        isDayMode
                          ? "bg-white border-stone-300 text-stone-900"
                          : "bg-background border-line text-foreground"
                      }`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="bg-[#C4A77D] text-black px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#b3956c] transition-colors font-light mt-2"
                >
                  Enregistrer l&apos;adresse
                </button>
              </form>
            </div>
          )}

          {activeTab === "details" && (
            <div className="space-y-6">
              <h2 className="font-serif text-xl tracking-[0.2em] text-accent">
                Détails du Compte
              </h2>

              <div className="space-y-4 text-xs tracking-wider">
                <div
                  className={`p-4 border ${
                    isDayMode
                      ? "border-stone-200 bg-white"
                      : "border-line bg-background"
                  }`}
                >
                  <span className="text-muted uppercase block mb-1">
                    Prénom & Nom
                  </span>

                  <p className="text-sm font-serif">
                    {currentUser.firstName} {currentUser.lastName}
                  </p>
                </div>

                <div
                  className={`p-4 border ${
                    isDayMode
                      ? "border-stone-200 bg-white"
                      : "border-line bg-background"
                  }`}
                >
                  <span className="text-muted uppercase block mb-1">
                    Adresse e-mail
                  </span>

                  <p className="text-sm font-serif">{currentUser.email}</p>
                </div>

                <div
                  className={`p-4 border ${
                    isDayMode
                      ? "border-stone-200 bg-white"
                      : "border-line bg-background"
                  }`}
                >
                  <span className="text-muted uppercase block mb-1">
                    Adresse de livraison
                  </span>

                  {currentUser.addressDetails &&
                  currentUser.addressDetails.street ? (
                    <div className="text-sm font-serif">
                      <p>{currentUser.addressDetails.street}</p>

                      {currentUser.addressDetails.complement && (
                        <p>{currentUser.addressDetails.complement}</p>
                      )}

                      <p>
                        {currentUser.addressDetails.postalCode}{" "}
                        {currentUser.addressDetails.city}
                      </p>
                    </div>
                  ) : (
                    <p className="text-muted italic">
                      Aucune adresse enregistrée.
                    </p>
                  )}
                </div>
              </div>

              <form onSubmit={handleDeleteAccount} className="mt-8 border border-red-500/30 p-4 space-y-3">
                <h3 className="text-sm uppercase tracking-widest text-red-400">Supprimer mon compte</h3>
                <p className="text-xs text-muted">Cette action est définitive. Écrivez SUPPRIMER et confirmez votre adresse e-mail.</p>
                <input value={deleteConfirmation} onChange={(e) => setDeleteConfirmation(e.target.value)} placeholder="SUPPRIMER" className="w-full border border-line bg-background p-3 text-sm" required />
                <input type="email" value={deleteEmail} onChange={(e) => setDeleteEmail(e.target.value)} placeholder="Votre adresse e-mail" className="w-full border border-line bg-background p-3 text-sm" required />
                <button type="submit" disabled={isDeletingAccount || deleteConfirmation !== "SUPPRIMER" || deleteEmail.trim().toLowerCase() !== String(currentUser.email).toLowerCase()} className="border border-red-500 px-4 py-2 text-xs uppercase tracking-widest text-red-400 disabled:opacity-40">
                  {isDeletingAccount ? "Suppression..." : "Supprimer définitivement"}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md border border-[#C4A77D]/60 bg-surface p-8 shadow-2xl">
            <h2 className="font-serif text-xl tracking-[0.15em] text-accent">Confirmer la suppression</h2>
            <p className="mt-4 text-sm text-secondary">Cette action est définitive. Votre compte et vos données de profil seront supprimés.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setShowDeleteConfirm(false)} className="border border-line px-5 py-3 text-xs uppercase tracking-widest text-secondary">Annuler</button>
              <button type="button" onClick={() => void confirmDeleteAccount()} className="border border-red-500 bg-red-500/10 px-5 py-3 text-xs uppercase tracking-widest text-red-400">Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
