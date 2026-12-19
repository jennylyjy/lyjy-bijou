"use client";
import NextImage from "next/image";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check } from "lucide-react";
import { useThemeStore } from "@/store/useThemeStore";
import { useCartStore, type CartItem } from "@/store/useCartStore";
import { db } from "@/lib/firebase";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { auth } from "@/lib/firebase";
// 1. Import du composant configurateur
import CalendarConfigurator from "@/components/CalendarConfigurator";
import GiftCardConfigurator, { type GiftCardOptions } from "@/components/GiftCardConfigurator";

interface Variant {
  label: string;
  imageUrl: string;
  size?: string;
  ref?: string;
  quantity?: number;
  isAvailable?: boolean;
}
interface Article {
  id: string;
  title: string;
  price: number;
  finalPrice?: number;
  quantity: number;
  category?: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  imageUrl?: string;
  imageUrls?: string[];
  variants?: Variant[];
  weight?: number;
  size?: string;
  reduction?: number;
  isAvailable?: boolean;
  isCustomGiftCard?: boolean;
  giftCardConfig?: { minAmount?: number; maxAmount?: number };
}
interface Review {
  id: string;
  rating?: number;
  text?: string;
  photoUrl?: string;
  userName?: string;
  verifiedPurchase?: boolean;
}

export default function ArticleDetailPage() {
  const { id } = useParams();
  const { isDayMode } = useThemeStore();
  const addItem = useCartStore((state) => state.addItem);

  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState<string>("");
  const [selectedVariant, setSelectedVariant] = useState<Variant | null>(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewPhoto, setReviewPhoto] = useState("");
  const [posting, setPosting] = useState(false);
  const [relatedArticles, setRelatedArticles] = useState<Article[]>([]);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    async function fetchArticle() {
      if (!id) return;
      try {
        const docRef = doc(db, "articles", String(id));
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = { ...docSnap.data(), id: docSnap.id } as Article;
          setArticle(data);
          setActiveImage(data.imageUrl || data.imageUrls?.[0] || "/logo.png");
          // Aucune variante n'est sélectionnée par défaut : le client voit d'abord la galerie générale.
          setSelectedVariant(null);
          const viewed: { id: string }[] = JSON.parse(localStorage.getItem("lyjy_recent_articles") || "[]");
          localStorage.setItem("lyjy_recent_articles", JSON.stringify([{ id: docSnap.id, title: data.title, imageUrl: data.imageUrl || data.imageUrls?.[0] || "/logo.png", price: data.finalPrice ?? data.price }, ...viewed.filter(item => item.id !== docSnap.id)].slice(0, 8)));
        }
      } catch (err) {
        console.error("Erreur chargement article :", err);
      } finally {
        setLoading(false);
      }
    }
    fetchArticle();
  }, [id]);

  useEffect(() => {
    if (!article) return;
    const title = String(article.seoTitle || article.title || "LYJY Atelier");
    const description = String(article.seoDescription || article.description || "Création artisanale LYJY Atelier Bijoux.").slice(0, 160);
    document.title = `${title} | LYJY Atelier`;
    let meta = document.querySelector('meta[name="description"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "description";
      document.head.appendChild(meta);
    }
    meta.content = description;
    return () => {
      document.title = "LYJY Atelier Bijoux";
    };
  }, [article]);

  useEffect(() => { if (!id) return; return onSnapshot(query(collection(db, "reviews"), where("articleId", "==", String(id))), snap => setReviews(snap.docs.map(item => ({ ...item.data(), id: item.id }) as Review))); }, [id]);
  const submitReview = async () => {
    if (!auth.currentUser || !reviewText.trim() || !id || posting) return;
    setPosting(true);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + await auth.currentUser.getIdToken() },
        body: JSON.stringify({articleId: String(id), rating: reviewRating, text: reviewText.trim(), photoUrl: reviewPhoto || null}),
      });
      if (!response.ok) throw new Error();
      setReviewText("");
      setReviewPhoto("");
    } catch {
      alert("Publication impossible. Vérifiez votre connexion et la taille de la photo.");
    } finally { setPosting(false); }
  };

  useEffect(() => {
    if (!article) return;
    return onSnapshot(query(collection(db, "articles"), where("isAvailable", "==", true)), (snapshot) => {
      const categories = snapshot.docs
        .map(articleDoc => articleDoc.data())
        .filter(data => !data.isAdvent && data.category !== "calendrier-avent")
        .filter(data => data.isAvailable !== false && (Number(data.quantity) || 0) > 0)
        .map(data => String(data.category || "").toLowerCase())
        .filter(Boolean);

      setAvailableCategories(Array.from(new Set(categories)));
      setRelatedArticles(snapshot.docs.map(item => ({ ...item.data(), id: item.id }) as Article).filter(item => item.id !== article.id && item.category === article.category && item.isAvailable !== false && Number(item.quantity) > 0).slice(0, 4));
    });
  }, [article]);

  // Ajout au panier standard (pour les bijoux classiques)
  const handleAddToCart = () => {
    if (!article) return;
    addItem({
      id: article.id,
      name: article.title,
      price: article.finalPrice ?? article.price,
      quantity: 1,
      image: selectedVariant?.imageUrl || article.imageUrl || "/logo.png",
      weight: Number(article.weight) || 0,
      stock: Number(selectedVariant?.quantity ?? article.quantity) || 0,
      options: selectedVariant ? { variant: selectedVariant.label, size: selectedVariant.size || undefined, ref: selectedVariant.ref || undefined } : undefined
    });
    setSuccessMessage("Article ajouté au panier !");
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  // 2. Gestion de l'ajout au panier avec options personnalisées (pour le calendrier)
  const handleConfiguredAddToCart = (customOptions: CartItem["options"]) => {
    if (!article) return;
    addItem({
      id: article.id,
      name: article.title,
      price: article.finalPrice ?? article.price,
      quantity: 1,
      image: article.imageUrl || "/logo.png",
      weight: Number(article.weight) || 0,
      stock: Number(article.quantity) || 0,
      options: customOptions // Stocke la formule, la finition et les catégories choisies
    });
    setSuccessMessage("Calendrier personnalisé ajouté au panier !");
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const handleGiftCardAddToCart = (customOptions: GiftCardOptions) => {
    if (!article) return;
    addItem({
      id: article.id,
      name: `${article.title} — ${customOptions.recipientName}`,
      price: customOptions.amount,
      quantity: 1,
      image: article.imageUrl || "/logo.png",
      weight: Number(article.weight) || 0,
      stock: Number(article.quantity) || 0,
      options: { ...customOptions },
    });
    setSuccessMessage("Carte cadeau personnalisée ajoutée au panier !");
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-accent font-serif">
        Chargement de l’article...
      </div>
    );
  }

  if (!article) {
    return (
      <main className={`min-h-screen flex flex-col items-center justify-center space-y-4 ${isDayMode ? "bg-background text-stone-900" : "bg-background text-foreground"}`}>
        <p className="uppercase tracking-widest text-xs">Article introuvable.</p>
        <Link href="/boutique" className="text-accent underline text-xs uppercase">Retour à la boutique</Link>
      </main>
    );
  }

  const imagesList = article.imageUrls && article.imageUrls.length > 0 ? article.imageUrls : [article.imageUrl || "/logo.png"];
  const variants = Array.isArray(article.variants) ? article.variants.filter(variant => variant?.label && variant?.imageUrl && variant.isAvailable !== false) : [];
  const galleryImages = Array.from(new Set([...imagesList, ...variants.map(variant => variant.imageUrl)]));
  const isCalendar = article.category?.toLowerCase() === "calendrier" || article.title?.toLowerCase().includes("calendrier");
  const isCustomGiftCard = article.isCustomGiftCard === true;

  return (
    <main className={`min-h-screen flex flex-col font-sans px-6 py-6 md:px-16 transition-colors duration-500 ${
      isDayMode ? "bg-background text-stone-900" : "bg-background text-foreground"
    }`}>
      <header className={`flex items-center justify-between border-b pb-6 mb-10 ${isDayMode ? "border-stone-200" : "border-line"}`}>
        <Link href="/boutique" className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted hover:text-accent">
          <ArrowLeft className="w-4 h-4" /> Retour boutique
        </Link>
        <h1 className="text-lg font-serif tracking-[0.2em] text-accent">LYJY ATELIER</h1>
      </header>

      {successMessage && (
        <div className="max-w-xl mx-auto mb-6 bg-green-500/15 border border-green-500/30 text-green-400 text-xs p-3 text-center flex items-center justify-center gap-2">
          <Check className="w-4 h-4" /> {successMessage}
        </div>
      )}

      <div className="max-w-5xl mx-auto w-full grid grid-cols-1 md:grid-cols-2 gap-12 items-start">
        {/* Galerie Photos */}
        <div className="space-y-4">
          <div className="group aspect-square border border-line bg-inset overflow-hidden">
            <button type="button" onClick={() => setZoomOpen(true)} className="h-full w-full cursor-zoom-in"><NextImage width={768} height={512} unoptimized src={activeImage} alt={article.title} onError={(event) => { event.currentTarget.src = "/logo.png"; }} loading="eager" fetchPriority="high" decoding="async" className="h-full w-full origin-center object-cover transition-transform duration-300 ease-out group-hover:scale-150" /></button>
          </div>
          {galleryImages.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {galleryImages.map((img: string, idx: number) => (
                <button 
                  key={idx} 
                  onClick={() => {
                    const matchingVariant = variants.find(variant => variant.imageUrl === img);
                    setSelectedVariant(matchingVariant || null);
                    setActiveImage(img);
                  }}
                  className={`w-16 h-16 border flex-shrink-0 overflow-hidden transition-all ${!selectedVariant && activeImage === img ? "border-[#C4A77D] opacity-100" : "border-line opacity-60 hover:opacity-100"}`}
                >
                    <NextImage width={768} height={512} unoptimized src={img} alt="miniature" onError={(event) => { event.currentTarget.src = "/logo.png"; }} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {variants.length > 0 && (
            <div className="space-y-2">
              <p className="uppercase text-[10px] tracking-widest text-muted">Choisissez votre couleur / lettre</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => { setSelectedVariant(null); setActiveImage(imagesList[0] || "/logo.png"); }} className={`h-10 px-4 rounded-full border text-[10px] uppercase tracking-wider transition-all ${!selectedVariant ? "border-[#C4A77D] ring-2 ring-[#C4A77D]/30 text-accent" : "border-line text-secondary hover:border-[#C4A77D]"}`}>
                  Toutes les photos
                </button>
                {variants.map(variant => (
                  <button type="button" key={`${variant.label}-${variant.imageUrl}`} onClick={() => { if (selectedVariant?.label === variant.label) { setSelectedVariant(null); setActiveImage(imagesList[0] || "/logo.png"); } else { setSelectedVariant(variant); setActiveImage(variant.imageUrl); } }} title={variant.label} className={`min-w-10 h-10 px-3 rounded-full border text-xs uppercase transition-all ${selectedVariant?.label === variant.label ? "border-[#C4A77D] ring-2 ring-[#C4A77D]/30 text-accent" : "border-line text-secondary hover:border-[#C4A77D]"}`}>
                    {variant.label}{variant.ref && <span className="ml-1 block text-[9px] normal-case text-muted">Réf. {variant.ref}</span>}
                  </button>
                ))}
              </div>
              {selectedVariant && (selectedVariant.size || selectedVariant.label) && (
                <p className="text-xs text-muted">
                  Variante : <span className="text-accent">{selectedVariant.label}</span>
                  {selectedVariant.size && <> · Taille : <span className="text-accent">{selectedVariant.size}</span></>}
                  {selectedVariant.ref && <> · Réf. : <span className="text-accent">{selectedVariant.ref}</span></>}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Informations & Choix */}
        <div className="space-y-6 text-xs tracking-wider">
          <span className="uppercase text-muted tracking-widest">{article.category}</span>
          <h1 className="font-serif text-2xl tracking-[0.15em] text-accent">{article.title}</h1>

          <div className="flex items-center gap-4 text-base font-serif">
            {isCustomGiftCard ? (
              <span className="text-accent">
                De {(Number(article.giftCardConfig?.minAmount) || Number(article.price) || 0).toFixed(2)} € à {(Number(article.giftCardConfig?.maxAmount) || Number(article.price) || 0).toFixed(2)} €
              </span>
            ) : (article.reduction ?? 0) > 0 ? (
              <>
                <span className="line-through text-muted text-sm">{article.price} €</span>
                <span className="text-accent">{article.finalPrice?.toFixed(2)} €</span>
                <span className="bg-red-500/20 text-red-400 text-[10px] px-2 py-0.5 uppercase border border-red-500/30">-{article.reduction}%</span>
              </>
            ) : (
              <span className={isDayMode ? "text-stone-900" : "text-foreground"}>{article.price} €</span>
            )}
          </div>

          <div className="border-t border-line pt-4 space-y-2">
            <h3 className="uppercase text-muted font-medium">Description</h3>
            <p className="text-muted leading-relaxed font-sans">{article.description || "Aucune description pour le moment."}</p>
            {article.size && <p className="text-muted"><span className="uppercase text-[10px] tracking-widest text-muted">Taille :</span> {article.size}</p>}
          </div>

          {/* 3. Affichage conditionnel : Configurateur si Calendrier, sinon bouton classique */}
          {isCustomGiftCard ? (
            <GiftCardConfigurator
              article={article}
              isDayMode={isDayMode}
              onAddToCart={handleGiftCardAddToCart}
            />
          ) : isCalendar ? (
            <CalendarConfigurator 
              article={article}
              availableCategories={availableCategories}
              isDayMode={isDayMode} 
              onAddToCart={handleConfiguredAddToCart} 
            />
          ) : (
            <button
              onClick={handleAddToCart}
              disabled={article.quantity <= 0 || (variants.length > 0 && !selectedVariant)}
              className="w-full bg-[#C4A77D] text-black py-4 uppercase tracking-[0.3em] font-medium hover:bg-[#b3956c] transition-colors disabled:opacity-50"
            >
              {article.quantity <= 0 ? "Rupture de stock" : variants.length && !selectedVariant ? "Sélectionnez une variante" : "Ajouter au panier"}
            </button>
          )}
        </div>
      </div>
      <section className="max-w-5xl mx-auto w-full mt-12 border-t border-line pt-8 space-y-5"><h2 className="font-serif text-xl text-accent">Avis clients ({reviews.length})</h2>{auth.currentUser && <div className="space-y-2"><div className="flex gap-2">{[1,2,3,4,5].map(value => <button type="button" key={value} onClick={() => setReviewRating(value)} className={value <= reviewRating ? "text-accent text-xl" : "text-stone-600 text-xl"}>★</button>)}</div><textarea value={reviewText} onChange={e => setReviewText(e.target.value)} maxLength={3000} placeholder="Votre avis après votre achat" className="w-full p-3 bg-background border border-line" /><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const file = e.target.files?.[0]; setReviewPhoto(""); if (!file) return; if (file.size > 700000) { e.target.value = ""; alert("Photo trop grande (700 Ko maximum)."); return; } const reader = new FileReader(); reader.onload = () => setReviewPhoto(String(reader.result)); reader.readAsDataURL(file); }} className="text-xs" /><button type="button" disabled={posting} onClick={submitReview} className="px-4 py-2 bg-[#C4A77D] text-black uppercase text-xs">Publier</button></div>}{reviews.map(review => <article key={review.id} className="border-b border-line pb-3"><div className="text-accent">{"★".repeat(typeof review.rating === "number" && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5 ? review.rating : 0)}</div><p className="text-secondary">{review.text}</p>{review.photoUrl && <NextImage width={768} height={512} unoptimized src={review.photoUrl} alt="Photo client" className="mt-2 h-24 w-24 object-cover" />}{review.verifiedPurchase && <small className="mr-2 text-green-400">✓ Achat vérifié</small>}<small className="text-muted">{review.userName}</small></article>)}</section>
      {relatedArticles.length > 0 && <section className="max-w-5xl mx-auto w-full mt-12 border-t border-line pt-8"><h2 className="font-serif text-xl text-accent">Vous aimerez aussi</h2><div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">{relatedArticles.map(item => <Link key={item.id} href={`/boutique/${item.id}`} className="border border-line p-2"><NextImage width={768} height={512} unoptimized src={item.imageUrl || "/logo.png"} alt={item.title} onError={(event) => { event.currentTarget.src = "/logo.png"; }} loading="lazy" className="aspect-square w-full object-cover" /><p className="mt-2 text-xs text-accent">{item.title}</p></Link>)}</div></section>}
      {zoomOpen && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/90 p-6" onClick={() => setZoomOpen(false)}><NextImage width={768} height={512} unoptimized src={activeImage} alt={article.title} className="max-h-[90vh] max-w-[90vw] object-contain" /></div>}
    </main>
  );
}
