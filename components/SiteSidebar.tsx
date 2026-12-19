"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { defaultCatalogTaxonomy, CatalogTaxonomy, TaxonomyKey, taxonomyLabels } from "@/lib/catalogTaxonomy";
import { ShoppingBag, UserRound, LogIn, UserPlus, RotateCcw, Menu, X } from "lucide-react";
import { useCartStore } from "@/store/useCartStore";

const filterKeys: TaxonomyKey[] = ["categories", "subcategories", "themes", "colors"];

export default function SiteSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const cartItems = useCartStore((state) => state.items);
  const [user, setUser] = useState(auth.currentUser);
  const [taxonomy, setTaxonomy] = useState<CatalogTaxonomy>(defaultCatalogTaxonomy);
  const [mobileOpen, setMobileOpen] = useState(false);
  const visible = pathname !== "/" && pathname !== "/mon-compte" && !pathname.startsWith("/admin");

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => onSnapshot(doc(db, "settings", "catalogTaxonomy"), (snapshot) => {
    if (!snapshot.exists()) return;
    const data = snapshot.data();
    setTaxonomy({ categories: data.categories || [], subcategories: data.subcategories || [], themes: data.themes || [], colors: data.colors || [] });
  }), []);

  if (!visible) return null;
  const totalItems = (Array.isArray(cartItems) ? cartItems : []).reduce((sum, item) => sum + item.quantity, 0);
  const setFilter = (key: TaxonomyKey, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set(key, value);
    setMobileOpen(false);
    router.push(`/boutique?${params.toString()}`);
  };


  return <>
    <div className="relative z-30 flex border-b border-line bg-surface px-3 py-1 lg:hidden"><button type="button" aria-expanded={mobileOpen} aria-controls="catalog-menu" aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"} onClick={() => setMobileOpen(!mobileOpen)} className="inline-flex items-center gap-2 px-2 py-2 text-xs font-medium text-accent">
      {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      {mobileOpen ? "Fermer" : "Menu"}
    </button></div>
    {mobileOpen && <button aria-label="Fermer le menu" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-black/60 lg:hidden" />}
    <aside id="catalog-menu" onClick={event => { if ((event.target as Element).closest("a")) setMobileOpen(false); }} className={`fixed left-0 top-0 bottom-0 z-50 w-52 overflow-y-auto border-r border-line bg-surface px-3 py-7 text-secondary transition-transform duration-300 lg:w-64 lg:translate-x-0 lg:px-5 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
    {mobileOpen && <button className="block ml-auto p-2 lg:hidden" aria-label="Fermer le menu" onClick={() => setMobileOpen(false)}><X size={20} /></button>}
    <Link href="/boutique" className="mb-8 flex h-28 items-center justify-center overflow-visible"><Image src="/logo.png" alt="LYJY" width={128} height={128} className="h-32 w-32 scale-[1.65] object-contain" /></Link>
    <div className="space-y-2 border-b border-line pb-5">
      <Link href="/boutique" className="flex items-center gap-2 border border-[#C4A77D] bg-inset px-3 py-3 text-xs uppercase tracking-widest text-sapphire"><RotateCcw className="h-4 w-4 text-accent" /> Toute la boutique</Link>
      {user ? <Link href="/mon-compte" className="flex items-center gap-2 px-3 py-2 text-xs uppercase tracking-widest hover:text-accent"><UserRound className="h-4 w-4" /> Mon compte</Link> : <>
        <Link href="/connexion" className="flex items-center gap-2 px-3 py-2 text-xs uppercase tracking-widest hover:text-accent"><LogIn className="h-4 w-4" /> Connexion</Link>
        <Link href="/inscription" className="flex items-center gap-2 px-3 py-2 text-xs uppercase tracking-widest hover:text-accent"><UserPlus className="h-4 w-4" /> Inscription</Link>
      </>}
      <Link href="/panier" className="flex items-center gap-2 px-3 py-2 text-xs uppercase tracking-widest hover:text-accent"><ShoppingBag className="h-4 w-4" /> Panier ({totalItems})</Link>
    </div>
    <div className="space-y-2 py-5">
      <p className="px-3 text-[10px] uppercase tracking-[0.25em] text-muted">Filtres</p>
      {filterKeys.map((key) => <div key={key} className="border-b border-line pb-3">
        <p className="px-3 py-3 text-xs uppercase tracking-widest text-accent">{taxonomyLabels[key]}</p>
        <div className="space-y-1 px-3"><button type="button" onClick={() => setFilter(key, "all")} className="block w-full py-1 text-left text-xs text-secondary hover:text-accent">Tous</button>{taxonomy[key].filter(item => item.isVisible).map(item => <button type="button" key={item.id} onClick={() => setFilter(key, item.id)} className={`block w-full py-1 text-left text-xs hover:text-accent ${searchParams.get(key) === item.id ? "text-accent" : "text-muted"}`}>{item.label}</button>)}</div>
      </div>)}
    </div>
    <div className="space-y-3 border-t border-line pt-5 text-xs uppercase tracking-widest"><Link href="/contact" className="block hover:text-accent">Contact</Link><Link href="/faq" className="block hover:text-accent">FAQ</Link><Link href="/cgv-cgu" className="block hover:text-accent">CGV-CGU</Link></div>
    </aside>
  </>;
}
