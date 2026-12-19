"use client";

import { Suspense, useState, useEffect, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Sun, Moon, ShoppingBag, Check, Heart, Search } from "lucide-react";
import { useThemeStore } from "@/store/useThemeStore";
import { useCartStore } from "@/store/useCartStore";
import { db } from "@/lib/firebase";
import { collection, onSnapshot, query, where } from "firebase/firestore";

interface Product {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  theme: string;
  color: string;
  material: string;
  createdAt: number;
  price: number;
  originalPrice: number;
  reduction: number;
  stock: number;
  weight: number;
  configurable: boolean;
  isCustomGiftCard: boolean;
  giftCardConfig: { minAmount?: number; maxAmount?: number } | null;
  image: string;
  imageUrls: string[];
  ref: string;
}

const favoritesEvent = "lyjy-favorites-changed";
function subscribeToFavorites(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(favoritesEvent, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(favoritesEvent, callback); };
}
function readFavorites() { return localStorage.getItem("lyjy-favorites") || "[]"; }

export default function BoutiquePage() {
  return <Suspense fallback={<main>Chargement de la boutique…</main>}><Catalog /></Suspense>;
}

function Catalog() {
  const params = useSearchParams();
  const { isDayMode, toggleDayMode } = useThemeStore();
  const addToCart = useCartStore((state) => state.addItem);
  const cartItems = useCartStore((state) => state.items);
  
  const safeItems = Array.isArray(cartItems) ? cartItems : [];
  const totalItems = safeItems.reduce((sum, item) => sum + item.quantity, 0);

  const favoritesOnly = params.get("favoris") === "1";
  const [products, setProducts] = useState<Product[]>([]);
  const selectedCategory = params.get("categories") || "all";
  const selectedSubcategory = params.get("subcategories") || "all";
  const selectedTheme = params.get("themes") || "all";
  const selectedColor = params.get("colors") || "all";
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  const savedFavorites = useSyncExternalStore(subscribeToFavorites, readFavorites, () => "[]");
  let favorites: string[] = [];
  try { const parsed: unknown = JSON.parse(savedFavorites); if (Array.isArray(parsed)) favorites = parsed.filter((item): item is string => typeof item === "string"); } catch { /* Favoris locaux illisibles. */ }
  const [notification, setNotification] = useState("");


  // Récupération dynamique depuis Firestore
  useEffect(() => {
    const unsubscribe = onSnapshot(query(collection(db, "articles"), where("isAvailable", "==", true)), (snapshot) => {
      const fetchedProducts = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          name: data.title || "Bijou LYJY",
          category: data.category || "colliers",
          subcategory: data.subcategory || "",
          theme: data.theme || "",
          color: data.color || "",
          size: data.size || "",
          material: data.material || data.matiere || "",
          createdAt: data.createdAt || 0,
          price: Number(data.finalPrice ?? data.price) || 0,
          originalPrice: Number(data.price) || 0,
          reduction: data.reduction || 0,
          stock: Number(data.quantity) || 0,
          weight: Number(data.weight) || 0,
          configurable: Boolean(data.title?.toLowerCase().includes("calendrier") || data.category === "calendrier" || data.isAdvent || data.category === "calendrier-avent" || data.isCustomGiftCard || data.variants?.length),
          isCustomGiftCard: data.isCustomGiftCard === true,
          giftCardConfig: data.giftCardConfig || null,
          image: data.imageUrl || "/logo.png",
          imageUrls: data.imageUrls || [data.imageUrl || "/logo.png"],
          ref: data.ref || "",
          isAvailable: data.isAvailable !== false,
        };
      });
      
      setProducts(fetchedProducts);
    }, () => setNotification("Le catalogue est momentanément indisponible."));

    return () => {
      unsubscribe();
    };
  }, []);

  const filteredProducts = products.filter(product =>
    (!favoritesOnly || favorites.includes(product.id)) &&
    (selectedCategory === "all" || product.category === selectedCategory) &&
    (selectedSubcategory === "all" || product.subcategory === selectedSubcategory) &&
    (selectedTheme === "all" || product.theme === selectedTheme) &&
    (selectedColor === "all" || product.color === selectedColor) &&
    (!search.trim() || `${product.name} ${product.category} ${product.color} ${product.material}`.toLowerCase().includes(search.toLowerCase().trim()))
  ).sort((a, b) => sort === "priceAsc" ? a.price - b.price : sort === "priceDesc" ? b.price - a.price : sort === "name" ? a.name.localeCompare(b.name) : Number(b.createdAt || 0) - Number(a.createdAt || 0));
  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
    localStorage.setItem("lyjy-favorites", JSON.stringify(next));
    window.dispatchEvent(new Event(favoritesEvent));
  };
  const handleAddToCart = (product: Product, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
      stock: product.stock,
      weight: product.weight,
      image: product.image,
    });
    setNotification(`${product.name} a été ajouté au panier.`);
    setTimeout(() => setNotification(""), 3000);
  };

  return (
    <main className={`min-h-screen flex flex-col font-sans px-6 py-6 md:px-16 transition-colors duration-500 ${
      isDayMode ? "bg-background text-stone-900" : "bg-background text-foreground"
    }`}>
      <header className={`flex flex-wrap items-center justify-center gap-4 sm:justify-between border-b pb-6 mb-10 transition-colors duration-500 ${
        isDayMode ? "border-stone-200" : "border-line"
      }`}>
        <div className="hidden w-24 lg:block" />
        
        <h1 className="flex items-center justify-center gap-3 text-2xl font-serif tracking-[0.25em] text-accent md:text-3xl">
          <Image src="/logo.png" alt="LYJY" width={48} height={48} className="h-12 w-12 object-contain" />
          <span className="drop-shadow-[0_0_12px_rgba(196,167,125,0.35)]">Boutique LYJY</span>
        </h1>
        <p className="sr-only">Bijoux artisanaux faits main, idées cadeaux et créations personnalisées LYJY Atelier.</p>

        <div className="flex items-center gap-6">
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

          <Link href="/panier" className={`flex items-center gap-2 text-xs tracking-widest uppercase transition-colors ${
            isDayMode ? "text-stone-600 hover:text-accent" : "text-muted hover:text-accent"
          }`}>
            <ShoppingBag className="w-4 h-4" /> Panier ({totalItems})
          </Link>
        </div>
      </header>

      {notification && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#C4A77D] text-black text-xs px-4 py-3 shadow-lg flex items-center gap-2 tracking-wider uppercase font-light">
          <Check className="w-4 h-4" /> {notification}
        </div>
      )}

      <div className="max-w-6xl mx-auto w-full space-y-10">
        <div className="h-2" aria-hidden="true" />
        <div className="relative overflow-hidden border border-[#C4A77D]/80 bg-cover bg-center p-3 text-center shadow-[0_12px_35px_rgba(0,0,0,0.35)] sm:p-5 md:p-8" style={{ backgroundImage: "linear-gradient(rgba(8,5,4,0.58), rgba(8,5,4,0.72)), url('/lyjy-banner-new.jpg')" }}>
          <div className="relative z-10 flex items-center justify-center gap-2 sm:gap-5 md:gap-16">
            <Image src="/logo.png" alt="LYJY" width={144} height={144} className="block h-14 w-14 shrink-0 object-contain drop-shadow-[0_0_14px_rgba(196,167,125,0.8)] animate-heartbeat sm:h-24 sm:w-auto md:h-36" />
            <div className="min-w-0">
            <p className="text-[8px] uppercase tracking-[0.18em] text-[#f2d29b] sm:text-[10px] sm:tracking-[0.35em]">Offre de bienvenue</p>
            <h2 className="mt-1 font-serif text-sm font-semibold leading-tight tracking-[0.04em] text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] sm:mt-2 sm:text-xl sm:tracking-[0.12em] md:text-3xl">-5 % sur votre première commande</h2>
            <p className="mt-1 text-[9px] leading-tight text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.95)] sm:mt-2 sm:text-xs">Offre réservée aux 15 premières personnes qui passent leur toute première commande</p>
            <span className="mt-2 inline-block border border-[#f2d29b] bg-black/25 px-3 py-1 font-mono text-sm tracking-[0.2em] text-[#f2d29b] shadow-lg sm:mt-3 sm:px-5 sm:py-2 sm:text-lg sm:tracking-[0.25em]">LYJY5</span>
            </div>
            <Image src="/logo.png" alt="LYJY" width={144} height={144} className="block h-14 w-14 shrink-0 object-contain drop-shadow-[0_0_14px_rgba(196,167,125,0.8)] animate-heartbeat sm:h-24 sm:w-auto md:h-36" />
          </div>
        </div>
        <div className="border border-line p-3 md:p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-2">
            <label className="flex flex-1 items-center gap-2 border border-line px-3"><Search className="h-4 w-4 text-muted" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un article..." className="w-full bg-transparent p-2 text-sm outline-none" /></label>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="border border-line bg-background p-2 text-sm"><option value="newest">Nouveautés</option><option value="priceAsc">Prix croissant</option><option value="priceDesc">Prix décroissant</option><option value="name">Nom A-Z</option></select>
            <Link href="/favoris" className="flex items-center justify-center gap-2 border border-[#C4A77D] px-3 py-2 text-xs uppercase"><Heart className="h-4 w-4" /> Favoris ({favorites.length})</Link>
          </div>
        </div>
        {filteredProducts.length === 0 ? (
          <p className="text-center text-xs tracking-widest text-muted uppercase py-12">
            Aucun article disponible pour le moment.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-4 md:gap-8">
            {filteredProducts.map((product) => (
              <article
                key={product.id}
                className={`product-card relative mx-auto w-full max-w-none p-2 md:p-6 border flex flex-col justify-between transition-all duration-300 group ${
                  isDayMode ? "bg-stone-100 border-stone-200 hover:border-[#C4A77D]" : "bg-surface border-line hover:border-[#C4A77D]"
                }`}
              >
                <div>
                  <div className="product-card-image relative w-full h-24 sm:h-36 md:h-48 mb-2 md:mb-4 flex items-center justify-center bg-stone-900/10 overflow-hidden">
                    <Image
                      src={product.image}
                      alt={product.name}
                      width={180}
                      height={180}
                      className="object-cover h-full w-full group-hover:scale-105 transition-transform duration-500"
                    />
                    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(product.id); }} className="absolute left-2 top-2 z-10 rounded-full bg-black/70 p-2 text-white" aria-pressed={favorites.includes(product.id)} aria-label={favorites.includes(product.id) ? "Retirer des favoris" : "Ajouter aux favoris"}><Heart className={`h-4 w-4 ${favorites.includes(product.id) ? "fill-red-500 text-red-500" : ""}`} /></button>
                    {product.imageUrls && product.imageUrls.length > 1 && (
                      <span className="absolute top-2 right-2 bg-black/70 text-[#C4A77D] text-[10px] px-2 py-0.5 uppercase tracking-widest border border-[#C4A77D]/30">
                        +{product.imageUrls.length - 1} photos
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 mb-3 md:mb-6">
                    <h3 className="font-serif text-[10px] leading-tight sm:text-xs md:text-sm tracking-wider text-accent"><Link href={`/boutique/${product.id}`} className="after:absolute after:inset-0">{product.name}</Link></h3>
                    <p className="text-[9px] font-mono text-muted sm:text-[10px]">Réf. : {product.ref || "—"}</p>
                    <div className="flex items-center gap-2">
                      <p className="text-[10px] sm:text-xs md:text-sm font-light">
                        {product.isCustomGiftCard
                          ? `De ${(Number(product.giftCardConfig?.minAmount) || product.price).toFixed(2)} € à ${(Number(product.giftCardConfig?.maxAmount) || product.price).toFixed(2)} €`
                          : `${product.price.toFixed(2)} €`}
                      </p>
                      {product.reduction > 0 && (
                        <span className="line-through text-xs text-muted">{product.originalPrice.toFixed(2)} €</span>
                      )}
                    </div>
                  </div>
                </div>

                {product.configurable ? <Link className="relative mt-2 border border-line p-2 text-center text-xs text-accent" href={`/boutique/${product.id}`}>Choisir les options</Link> : <button disabled={product.stock <= 0}
                  onClick={(e) => handleAddToCart(product, e)}
                  className="relative w-full border border-[#C4A77D] text-accent py-2 md:py-3 text-[8px] sm:text-[10px] md:text-xs tracking-wider md:tracking-[0.2em] uppercase hover:bg-[#C4A77D] hover:text-black transition-all duration-300 font-light"
                >
                  {product.stock > 0 ? "Ajouter au panier" : "Rupture de stock"}
                </button>}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
