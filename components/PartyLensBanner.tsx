"use client";
import NextImage from "next/image";
import { usePathname } from "next/navigation";

export default function PartyLensBanner() {
  const pathname = usePathname();
  if (pathname === "/" || pathname.startsWith("/admin")) return null;
  return <>
    <a className="block border-b border-line bg-surface text-foreground" href="https://www.partylens.fr/register?demo=true" target="_blank" rel="noopener noreferrer"><div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 md:gap-6"><NextImage width={768} height={512} unoptimized className="h-10 w-10 shrink-0 object-contain md:h-12 md:w-12" src="https://www.partylens.fr/logo-partylens.png" alt="PartyLens" /><div className="min-w-0 flex-1"><p className="hidden text-xs text-accent md:block">🔥 L’animation qui fait parler toute la soirée</p><h2 className="font-serif text-base leading-tight md:text-xl">Le photobooth qui déclenche le « WAAAHOU ».</h2><p className="mt-1 hidden text-xs text-muted md:block">📸 Photobooth · 🖼️ Galerie photo live · 🎙️ Livre d’or audio · ⚡ QR code</p></div><span className="max-w-28 shrink-0 border border-line px-3 py-2 text-center text-xs text-accent sm:max-w-none">Je veux ça pour ma soirée →</span></div></a>
  </>;
}
