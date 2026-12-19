"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ArrowLeft } from "lucide-react";
import { useThemeStore } from "../../store/useThemeStore";
import { auth } from "@/lib/firebase";
import { useCartStore } from "@/store/useCartStore";

interface OrderItem {
  name?: string;
  title?: string;
  price: number;
  quantity: number;
  options?: { variant?: string; formule?: string; finition?: string; categories?: string[] } | null;
}
interface Order {
  id: string;
  date?: string;
  items?: OrderItem[];
  address?: { street?: string; postalCode?: string; city?: string };
  total?: number | string;
}

export default function OrderSuccessPage() {
  const { isDayMode } = useThemeStore();
  const [order, setOrder] = useState<Order | null>(null);

  const [notice, setNotice] = useState("Vérification de la commande…");

  useEffect(() => {
    let active = true;
    const id = new URLSearchParams(location.search).get("session_id");
    async function confirm() {
      if (!id) {
        const saved = JSON.parse(localStorage.getItem("lyjy_last_order") || "null");
        if (saved?.id && Array.isArray(saved.items)) setOrder(saved);
        setNotice("Aucune commande à afficher sur cet appareil.");
        return;
      }
      await auth.authStateReady();
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error("Connectez-vous pour retrouver votre commande.");
      const response = await fetch("/api/stripe/session",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({id})});
      const result = await response.json();
      if (!active) return;
      if (!response.ok) throw new Error(result.error);
      if (!result.order) { setNotice("Paiement en attente de confirmation."); return; }
      setOrder(result.order);
      const key = "lyjy_checkout_"+id;
      if (localStorage.getItem(key) === JSON.stringify(useCartStore.getState().items)) useCartStore.getState().clearCart();
      localStorage.removeItem(key);
      sessionStorage.removeItem("lyjy_checkout_request");
    }
    confirm().catch(error => { if (active) setNotice(error instanceof Error ? error.message : "Impossible de charger la commande."); });
    return () => { active = false; };
  }, []);

  return (
    <main className={`min-h-screen flex flex-col font-sans px-6 py-12 md:px-16 items-center justify-center transition-colors duration-500 ${
      isDayMode ? "bg-background text-stone-900" : "bg-background text-foreground"
    }`}>
      <div className="max-w-xl w-full space-y-8 text-center">
        {order && <div className="space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#C4A77D]/10 border border-[#C4A77D]/30 flex items-center justify-center text-accent">
            <Check className="w-8 h-8" />
          </div>
          <h1 className="font-serif text-2xl tracking-[0.2em] text-accent">Commande Validée avec Succès</h1>
          <p className="text-xs text-muted uppercase tracking-widest">
            Merci pour votre achat. Votre commande a bien été transmise à notre atelier et est en cours de préparation.
          </p>
        </div>

        }
        {order ? (
          <div className={`p-6 border text-left space-y-6 text-xs tracking-wider ${
            isDayMode ? "bg-white border-stone-200" : "bg-surface border-line"
          }`}>
            <div className="flex justify-between border-b border-line pb-4">
              <div>
                <span className="text-muted block uppercase text-[10px]">N° de commande</span>
                <span className="font-serif text-sm text-accent">{order.id}</span>
              </div>
              <div className="text-right">
                <span className="text-muted block uppercase text-[10px]">Date</span>
                <span>{order.date || new Date().toLocaleDateString("fr-FR")}</span>
              </div>
            </div>

            <div>
              <span className="text-muted block uppercase text-[10px] mb-2">Récapitulatif des articles</span>
              <ul className="space-y-3">
                {order.items?.map((item, idx) => (
                  <li key={idx} className="flex flex-col space-y-1 border-b border-stone-800/50 pb-2 last:border-none">
                    <div className="flex justify-between font-medium">
                      <span>{item.name || item.title} (x{item.quantity})</span>
                      <span className="font-light">{(item.price * item.quantity).toFixed(2)} €</span>
                    </div>

                    {/* AFFICHAGE DES OPTIONS DU CALENDRIER SUR LA PAGE DE SUCCÈS */}
                    {item.options && (
                      <div className="text-[11px] space-y-0.5 border-l-2 border-[#C4A77D] pl-2 py-0.5 text-muted">
                        {item.options.variant && (
                          <p><span className="text-muted uppercase">Couleur / lettre :</span> {item.options.variant}</p>
                        )}
                        {item.options.formule && (
                          <p><span className="text-muted uppercase">Formule :</span> {item.options.formule}</p>
                        )}
                        {item.options.finition && (
                          <p><span className="text-muted uppercase">Finition :</span> {item.options.finition}</p>
                        )}
                        {item.options.categories && item.options.categories.length > 0 && (
                          <p>
                            <span className="text-muted uppercase">Choix :</span>{" "}
                            {item.options.categories.join(", ")}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-line pt-4">
              <span className="text-muted block uppercase text-[10px] mb-1">Adresse de livraison</span>
              <p className="text-secondary">
                {order.address?.street || "Adresse non renseignée"}<br />
                {order.address?.postalCode || ""} {order.address?.city || ""}
              </p>
            </div>

            <div className="border-t border-line pt-4 flex justify-between font-serif text-sm text-accent">
              <span>Total payé</span>
              <span>{typeof order.total === 'number' ? order.total.toFixed(2) + ' €' : order.total}</span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted italic">{notice}</p>
        )}

        <div>
          <Link 
            href="/boutique" 
            className="inline-flex items-center gap-2 border border-[#C4A77D] text-accent px-6 py-3 text-xs tracking-[0.3em] uppercase hover:bg-[#C4A77D] hover:text-black transition-all"
          >
            <ArrowLeft className="w-4 h-4" /> Retour à la boutique
          </Link>
        </div>
      </div>
    </main>
  );
}
