"use client";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Heart, ArrowLeft } from "lucide-react";
function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  return () => window.removeEventListener("storage", notify);
}
function hasFavorites() {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem("lyjy-favorites") || "[]");
    return Array.isArray(ids) && ids.length > 0;
  } catch { return false; }
}

export default function FavorisPage() {
  const saved = useSyncExternalStore(subscribe, hasFavorites, () => false);
  return <main className="min-h-screen bg-background px-6 py-10 text-foreground"><div className="mx-auto max-w-5xl"><Link href="/boutique" className="mb-8 inline-flex items-center gap-2 text-sm text-accent"><ArrowLeft className="h-4 w-4" /> Retour boutique</Link><h1 className="mb-4 flex items-center gap-3 font-serif text-3xl text-accent"><Heart /> Mes favoris</h1>{saved ? <p className="text-muted">Tes favoris sont conservés sur cet appareil. <Link className="text-accent underline" href="/boutique?favoris=1">Voir mes bijoux favoris</Link></p> : <p className="text-muted">Aucun favori pour le moment.</p>}</div></main>;
}
