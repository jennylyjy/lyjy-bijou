"use client";

import { useSyncExternalStore } from "react";

const eventName = "lyjy-cookie-consent";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(eventName, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(eventName, callback);
  };
}
function needsConsent() {
  return !["accepted", "essential"].includes(localStorage.getItem("lyjy_cookie_consent") || "");
}

export default function CookieConsent() {
  const visible = useSyncExternalStore(subscribe, needsConsent, () => false);
  if (!visible) return null;
  const choose = (choice: "accepted" | "essential") => {
    localStorage.setItem("lyjy_cookie_consent", choice);
    window.dispatchEvent(new Event(eventName));
  };
  return <div className="fixed bottom-0 left-0 right-0 z-[70] border-t border-[#C4A77D]/50 bg-surface p-4 text-xs text-foreground"><div className="mx-auto flex max-w-5xl flex-col gap-3 md:flex-row md:items-center md:justify-between"><p>LYJY utilise des cookies nécessaires au panier et à la connexion, ainsi que des cookies de mesure pour améliorer le site.</p><div className="flex gap-2"><button onClick={() => choose("accepted")} className="bg-[#C4A77D] px-4 py-2 text-black uppercase">Accepter</button><button onClick={() => choose("essential")} className="border border-stone-600 px-4 py-2 uppercase">Continuer sans statistiques</button></div></div></div>;
}
