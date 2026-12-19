"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useThemeStore } from "@/store/useThemeStore";
import { useCartStore } from "@/store/useCartStore";
import "./globals.css";
import Link from "next/link";
import GlobalAlert from "@/components/GlobalAlert";
import PartyLensBanner from "@/components/PartyLensBanner";
import SiteSidebar from "@/components/SiteSidebar";
import CookieConsent from "@/components/CookieConsent";
import CursorSparkles from "@/components/CursorSparkles";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const isDayMode = useThemeStore((state) => state.isDayMode);
  const themeReady = useThemeStore((state) => state.ready);
  const syncCart = useCartStore((state) => state.syncCart);
  const pathname = usePathname();
  const hasSidebar = pathname !== "/" && pathname !== "/mon-compte" && !pathname.startsWith("/admin");

  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: light)");
    const followDevice = () => useThemeStore.setState({ isDayMode: preference.matches, ready: true });
    followDevice();
    preference.addEventListener("change", followDevice);
    return () => preference.removeEventListener("change", followDevice);
  }, []);

  // Synchronise et charge le bon panier dès le chargement de l'application
  useEffect(() => {
    localStorage.removeItem("lyjy_users");
    localStorage.removeItem("lyjy_last_order");
    syncCart();
  }, [syncCart]);

  return (
    <html lang="fr" data-theme={themeReady ? (isDayMode ? "light" : "dark") : undefined}>
      <head>
        <title>LYJY Atelier Bijoux</title>
        <meta name="description" content="Bijoux artisanaux et créations uniques faits main par LYJY Atelier." />
        <meta name="keywords" content="bijoux artisanaux, bijoux faits main, créations uniques, LYJY Atelier, colliers, bracelets, bagues" />
        <meta name="robots" content={["/", "/a-propos", "/faq", "/cgv-cgu", "/contact", "/boutique"].includes(pathname) || pathname.startsWith("/boutique/") ? "index,follow" : "noindex,nofollow"} />
        <link rel="canonical" href={"https://www.lyjy.fr" + pathname} />
        <meta property="og:title" content="LYJY Atelier Bijoux – Créations artisanales" />
        <meta property="og:description" content="Découvrez les bijoux artisanaux uniques de LYJY Atelier." />
        <meta property="og:url" content={"https://www.lyjy.fr" + pathname} />
        <meta property="og:image" content="https://lyjy.fr/lyjy-banner-email.jpg" />
        <meta property="og:type" content="website" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className={`min-h-screen font-sans transition-colors duration-500 ${
        isDayMode ? "bg-background text-stone-900" : "bg-background text-foreground"
      }`}>
        <div className={hasSidebar ? "lg:ml-64" : ""}><PartyLensBanner /></div>
        <div className={hasSidebar ? "lg:pl-64" : ""}><Suspense fallback={null}><SiteSidebar /></Suspense>{children}</div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
          "@context": "https://schema.org", "@type": "Store", name: "LYJY Atelier Bijoux", url: "https://www.lyjy.fr/", logo: "https://www.lyjy.fr/logo.png", image: "https://www.lyjy.fr/lyjy-banner-email.jpg", description: "Bijoux artisanaux et créations uniques faits main par LYJY Atelier.", email: "contact-lyjy@lyjy.fr", address: { "@type": "PostalAddress", addressCountry: "FR" }
        }) }} />
        <GlobalAlert />
        <CookieConsent />
        <CursorSparkles />
        {(pathname === "/" || pathname === "/mon-compte") && <footer className="fixed bottom-0 left-0 right-0 z-20 flex justify-center gap-6 py-2 bg-black/90 text-[10px] uppercase tracking-widest text-stone-400"><Link href="/contact">Contact</Link><Link href="/cgv-cgu">CGV-CGU</Link></footer>}
      </body>
    </html>
  );
}
