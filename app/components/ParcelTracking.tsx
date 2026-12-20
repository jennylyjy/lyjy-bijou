"use client";

import { useState } from "react";
import { Truck } from "lucide-react";
import { auth } from "../../lib/firebase";

type Tracking = {
  expected?: string;
  notFound?: boolean;
  events: { date: string; phase: string; description: string; issue: boolean; carrier: boolean }[];
};

const labels: Record<string, string> = {
  accepted: "Pris en charge", announced: "Envoi annoncé", in_transit: "En transit",
  out_for_delivery: "En cours de livraison", delivered: "Livré",
  ready_for_pickup: "Disponible au point de retrait", returned: "Retourné",
  delivery_attempt_failed: "Tentative de livraison échouée",
};

function carrierUrl(carrier: string, number: string) {
  const code = encodeURIComponent(number.replace(/\s/g, ""));
  if (/mondial/i.test(carrier)) return "https://www.mondialrelay.fr/suivi-de-colis/?NumeroExpedition=" + code;
  if (/chronopost/i.test(carrier)) return "https://www.chronopost.fr/tracking-no-carte/suivi-page?listeNumeropiece=" + code;
  if (/colissimo|la\s*poste|lettre suivie/i.test(carrier)) return "https://www.laposte.fr/outils/suivre-vos-envois?code=" + code;
}

export default function ParcelTracking({ orderId, carrier = "", number }: {
  orderId: string; carrier?: string; number: string;
}) {
  const [data, setData] = useState<Tracking>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const url = carrierUrl(carrier, number);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error();
      const response = await fetch("/api/sendcloud/tracking", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const result = await response.json();
      if (!response.ok) {
        const messages: Record<string, string> = {
          POSTAL_AUTH: "La Poste refuse la clé de production (401). Vérifiez la clé de cette application et son abonnement à Suivi V2.",
          POSTAL_ACCESS: "La Poste refuse l’accès au suivi (403). Vérifiez les droits et l’abonnement Suivi V2 de l’application.",
          POSTAL_LIMIT: "Le quota de suivi La Poste est atteint. Réessayez plus tard.",
        };
        setData(undefined);
        setError(messages[result.code] || "Suivi indisponible pour le moment. Réessayez plus tard.");
        return;
      }
      setData(result);
    } catch {
      setError("Suivi indisponible pour le moment. Réessayez plus tard.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="my-3 rounded-xl border border-line p-4 text-left text-sm normal-case tracking-normal">
      <div className="flex flex-wrap items-center gap-2">
        <Truck size={18} className="text-accent" aria-hidden />
        <strong>{carrier || "Colis"}</strong>
        <span className="break-all">{number}</span>
        <button type="button" disabled={loading} onClick={load} className="ml-auto rounded-lg border border-line px-3 py-2 text-accent hover:underline">
          {loading ? "Recherche…" : data ? "Actualiser" : "Voir les étapes"}
        </button>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-2">{error}</p>}
        {data && !data.events.length && <p className="mt-2">{data.notFound ? "Numéro introuvable dans Sendcloud." : "Aucune étape transmise pour le moment."}{url && " Consultez le suivi du transporteur ci-dessous."}</p>}
        {data?.expected && data.events[0]?.phase !== "delivered" && (
          <p className="mt-3">Livraison estimée le {new Date(data.expected).toLocaleDateString("fr-FR", { timeZone: "UTC" })}</p>
        )}
        {!!data?.events.length && <ol className="mt-3 max-h-64 space-y-3 overflow-y-auto">
          {data.events.map((event, index) => (
            <li key={index} className="border-l-2 border-line pl-3 first:border-accent">
              <p className="font-medium">{event.issue ? event.description : labels[event.phase] || event.description}</p>
              <p className="text-xs text-muted">{event.carrier ? carrier || "Transporteur" : "Sendcloud"} · {new Date(event.date).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}</p>
            </li>
          ))}
        </ol>}
      </div>
      {url && <a className="mt-2 inline-block text-xs underline" href={url} target="_blank" rel="noreferrer">Suivre sur le site du transporteur ↗</a>}
    </section>
  );
}
