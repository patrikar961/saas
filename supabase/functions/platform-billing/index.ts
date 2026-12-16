// ShopTavitrine V176 → V187 — offre et paiements du commerçant (Stripe).
// Le commerçant connecté ne gère QUE sa boutique (retrouvée par son compte, jamais par un identifiant du navigateur).
//   « etat »        : offre (Essentielle, Complète, aucune), vitrine ouverte ou fermée, prix, demandes de maintenance.
//   « payer »       : Essentielle = 350 € une fois ; Complète = 450 € d'installation (149 € jusqu'au 31/01/2027, V223) + 50 €/mois.
//   « passer »      : Essentielle → Complète : 100 € (la différence) + 50 €/mois (50 €/mois seulement si l'installation Complète est déjà payée).
//   « maintenance » : Essentielle = intervention payée 50 € ; Complète = incluse, la demande est simplement enregistrée.
//   « gerer »       : espace Stripe du client (carte, factures, résiliation de l'abonnement mensuel).
// Secrets : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN, STRIPE_SECRET_KEY (saisi par le propriétaire de la plateforme).
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const PRIX = { essentielle: 35000, complete_installation: 45000, complete_mois: 5000, passage: 10000, maintenance: 5000 };
// V223 : offre de lancement — installation de la Complète à 149 € (au lieu de 450 €) pour tout paiement jusqu'au
// 31 janvier 2027 inclus, heure de Paris. Après cette date, le prix normal revient tout seul (même date que le site).
const LANCEMENT_FIN = Date.parse("2027-02-01T00:00:00+01:00");
const PRIX_LANCEMENT = 14900;
const enLancement = () => Date.now() < LANCEMENT_FIN;
const installationComplete = () => (enLancement() ? PRIX_LANCEMENT : PRIX.complete_installation);
const headers = (origin: string | null) => ({
  ...(origin && allowedOrigin && origin === allowedOrigin ? { "Access-Control-Allow-Origin": allowedOrigin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const reply = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), { status, headers: { ...headers(origin), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const str = (v: unknown, max = 160) => String(v ?? "").trim().slice(0, max);

async function stripe(chemin: string, params: Record<string, string>) {
  const cle = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
  const r = await fetch("https://api.stripe.com/v1/" + chemin, {
    method: "POST",
    headers: { Authorization: "Bearer " + cle, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("stripe " + r.status + " " + String(d?.error?.code ?? d?.error?.type ?? ""));
  return d as Record<string, unknown>;
}

const ligneUnique = (i: number, montant: number, nom: string) => ({
  [`line_items[${i}][quantity]`]: "1",
  [`line_items[${i}][price_data][currency]`]: "eur",
  [`line_items[${i}][price_data][unit_amount]`]: String(montant),
  [`line_items[${i}][price_data][product_data][name]`]: nom,
});
const ligneMensuelle = (i: number) => ({
  ...ligneUnique(i, PRIX.complete_mois, "ShopTavitrine Complète — maintenance et mises à jour (mensuel)"),
  [`line_items[${i}][price_data][recurring][interval]`]: "month",
});

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin || allowedOrigin === "*") return reply({ ok: false, error: "Origine frontend non configurée." }, 503, origin);
  if (origin && origin !== allowedOrigin) return reply({ ok: false, error: "Origine non autorisée." }, 403, origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== "POST") return reply({ ok: false, error: "Méthode non autorisée." }, 405, origin);
  try {
    const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ ok: false, error: "Service non configuré." }, 503, origin);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return reply({ ok: false, error: "Connexion requise." }, 401, origin);
    const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
    const user = ud?.user;
    if (ue || !user) return reply({ ok: false, error: "Session expirée. Reconnectez-vous." }, 401, origin);

    let body: Record<string, unknown> = {};
    try { const p = JSON.parse(await req.text()); if (p && typeof p === "object" && !Array.isArray(p)) body = p; } catch { /* corps vide */ }
    const action = str(body.action, 20);

    // Boutique du compte (une seule par compte, contrainte en base).
    const { data: m, error: me } = await db.from("platform_boutique_memberships").select("boutique_id,email,statut,role").eq("user_id", user.id).maybeSingle();
    if (me) throw me;
    if (!m || m.role !== "owner" || m.statut !== "active") return reply({ ok: false, error: "Aucune boutique active pour ce compte." }, 403, origin);
    const bid: string = m.boutique_id;
    const [{ data: b, error: be }, { data: s, error: se }, { data: offre, error: oe }] = await Promise.all([
      db.from("platform_boutiques").select("slug,nom").eq("id", bid).maybeSingle(),
      db.from("platform_subscriptions").select("statut,offre,formule,essai_fin,periode_fin,installation_payee_le,stripe_customer_id,stripe_subscription_id").eq("boutique_id", bid).maybeSingle(),
      db.rpc("platform_offre_v187", { p_boutique_id: bid }),
    ]);
    if (be) throw be; if (se) throw se; if (oe) throw oe;
    const configure = (Deno.env.get("STRIPE_SECRET_KEY") ?? "").startsWith("sk_");
    const offreEffective = String(offre ?? "aucune");
    const abonnementEnCours = !!s && (s.statut === "active" || s.statut === "impayee");

    if (action === "etat") {
      const { data: demandes } = await db.from("platform_paiements").select("type,montant_centimes,demande,traite,paye_le")
        .eq("boutique_id", bid).order("paye_le", { ascending: false }).limit(10);
      const { count: installComplete } = await db.from("platform_paiements").select("id", { count: "exact", head: true })
        .eq("boutique_id", bid).in("type", ["complete", "passage"]);
      return reply({
        ok: true,
        offre: offreEffective,                                   // ce dont la boutique dispose maintenant
        historique: !s,                                          // boutique créée par l'administrateur : accès libre
        abonnement: s ? { statut: s.statut, offre_choisie: s.offre, essai_fin: s.essai_fin, periode_fin: s.periode_fin,
          installation_payee: !!s.installation_payee_le, client: !!s.stripe_customer_id } : null,
        reprise_sans_installation: (installComplete ?? 0) > 0,  // Complète déjà installée puis résiliée : 50 €/mois seulement
        ouverte: offreEffective !== "aucune",
        prix: { essentielle: PRIX.essentielle / 100, complete_installation: installationComplete() / 100, complete_mois: PRIX.complete_mois / 100,
          complete_installation_normal: PRIX.complete_installation / 100, lancement_fin: enLancement() ? "2027-01-31" : null,
          passage: PRIX.passage / 100, maintenance: PRIX.maintenance / 100 },
        demandes: (demandes ?? []).filter((d: Record<string, unknown>) => d.type === "maintenance")
          .map((d: Record<string, unknown>) => ({ demande: d.demande, payee: Number(d.montant_centimes) > 0, traitee: d.traite, le: d.paye_le })),
        paiement_disponible: configure,
      }, 200, origin);
    }

    // Maintenance incluse (Complète ou boutique historique) : la demande est enregistrée, sans paiement.
    if (action === "maintenance" && offreEffective === "complete") {
      const demande = str(body.demande, 480);
      if (demande.length < 5) return reply({ ok: false, error: "Décrivez en quelques mots ce qu'il faut faire." }, 400, origin);
      const { data: r, error: re } = await db.rpc("platform_paiement_v187", { p_boutique_id: bid, p_type: "maintenance",
        p_session: "incluse:" + crypto.randomUUID(), p_montant: 0, p_demande: demande, p_customer: "" });
      if (re) throw re;
      if (!(r as Record<string, unknown>)?.ok) throw new Error("maintenance non enregistrée");
      return reply({ ok: true, incluse: true }, 200, origin);
    }

    // Adresse de retour : uniquement sur le site de la plateforme.
    const retour = str(body.retour, 500);
    if (!retour.startsWith(allowedOrigin + "/")) return reply({ ok: false, error: "Adresse de retour invalide." }, 400, origin);
    if (!configure) return reply({ ok: false, error: "Le paiement en ligne n'est pas encore ouvert. Réessayez plus tard." }, 503, origin);
    const sep = retour.includes("?") ? "&" : "?";
    const commun = (type: string, extra: Record<string, string> = {}): Record<string, string> => ({
      client_reference_id: bid, locale: "fr",
      "metadata[boutique_id]": bid, "metadata[type]": type, ...extra,
      success_url: retour + sep + "paiement=ok", cancel_url: retour + sep + "paiement=annule",
      ...(s?.stripe_customer_id ? { customer: s.stripe_customer_id } : { customer_email: user.email ?? m.email }),
    });
    const abonnement = (type: string): Record<string, string> => ({
      mode: "subscription",
      "subscription_data[metadata][boutique_id]": bid, "subscription_data[metadata][formule]": "complete", "subscription_data[metadata][type]": type,
      "metadata[formule]": "complete",
    });

    if (action === "payer") {
      if (offreEffective !== "aucune") return reply({ ok: false, error: "Votre offre est déjà réglée." }, 409, origin);
      const choix = str(body.offre, 12);
      if (choix !== "essentielle" && choix !== "complete") return reply({ ok: false, error: "Choisissez l'offre Essentielle ou Complète." }, 400, origin);
      if (s) { const { error: ce } = await db.rpc("platform_offre_choisir_v187", { p_boutique_id: bid, p_offre: choix }); if (ce) throw ce; }
      const p = choix === "essentielle"
        ? { mode: "payment", ...ligneUnique(0, PRIX.essentielle, "ShopTavitrine Essentielle — mini-application livrée (paiement unique)"),
            "payment_intent_data[metadata][boutique_id]": bid, ...commun("essentielle") }
        : { ...abonnement("complete"), ...ligneUnique(0, installationComplete(), enLancement()
              ? "ShopTavitrine Complète — mise en route, offre de lancement (paiement unique)"
              : "ShopTavitrine Complète — installation (paiement unique)"),
            ...ligneMensuelle(1), ...commun("complete") };
      const sess = await stripe("checkout/sessions", p);
      return reply({ ok: true, url: sess.url }, 200, origin);
    }

    if (action === "passer") {
      if (offreEffective === "complete" || abonnementEnCours) return reply({ ok: false, error: "Vous avez déjà la formule Complète." }, 409, origin);
      if (offreEffective !== "essentielle") return reply({ ok: false, error: "Réglez d'abord votre offre." }, 409, origin);
      const { count } = await db.from("platform_paiements").select("id", { count: "exact", head: true }).eq("boutique_id", bid).in("type", ["complete", "passage"]);
      const dejaInstallee = (count ?? 0) > 0;
      const p = { ...abonnement(dejaInstallee ? "reprise" : "passage"),
        ...(dejaInstallee ? ligneMensuelle(0) : { ...ligneUnique(0, PRIX.passage, "ShopTavitrine — passage à la formule Complète (différence)"), ...ligneMensuelle(1) }),
        ...commun(dejaInstallee ? "reprise" : "passage") };
      const sess = await stripe("checkout/sessions", p);
      return reply({ ok: true, url: sess.url }, 200, origin);
    }

    if (action === "maintenance") {
      if (offreEffective !== "essentielle") return reply({ ok: false, error: "Réglez d'abord votre offre." }, 409, origin);
      const demande = str(body.demande, 480);
      if (demande.length < 5) return reply({ ok: false, error: "Décrivez en quelques mots ce qu'il faut faire." }, 400, origin);
      const p = { mode: "payment", ...ligneUnique(0, PRIX.maintenance, "ShopTavitrine — intervention de maintenance"),
        "payment_intent_data[metadata][boutique_id]": bid, ...commun("maintenance", { "metadata[demande]": demande }) };
      const sess = await stripe("checkout/sessions", p);
      return reply({ ok: true, url: sess.url }, 200, origin);
    }

    if (action === "gerer") {
      if (!s?.stripe_customer_id) return reply({ ok: false, error: "Aucun paiement à gérer pour l'instant." }, 409, origin);
      const port = await stripe("billing_portal/sessions", { customer: s.stripe_customer_id, return_url: retour, locale: "fr" });
      return reply({ ok: true, url: port.url }, 200, origin);
    }
    return reply({ ok: false, error: "Action non autorisée." }, 400, origin);
  } catch (error) {
    console.error("platform-billing", error instanceof Error ? error.message : "erreur");
    return reply({ ok: false, error: "Le service de paiement ne répond pas. Réessayez dans un instant." }, 502, origin);
  }
});
