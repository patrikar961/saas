// SHOPTAVITRINE V282 — surveillance du site.
// Toutes les 15 minutes (pg_cron → platform_surveillance_lancer_v282), puis à la demande depuis l'administration :
// on vérifie que le site, la base et chaque service répondent. Un service en panne à deux vérifications d'affilée
// déclenche une notification sur les téléphones de l'administrateur (push-api, alertes V281) ; le retour à la normale aussi.
// Actions :
//   « verifier »  pg_cron (en-tête x-surv-secret) ou administrateur connecté (ADMIN_USER_IDS) : lance les vérifications.
//   « etat »      administrateur : dernière vérification + journal des dernières 24 h.
// Secrets utilisés (déjà présents) : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, ADMIN_ORIGIN, ADMIN_USER_IDS.
import { createClient } from "npm:@supabase/supabase-js@2";

const origine = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const SITE = /^https:\/\/[a-z0-9.-]+$/i.test(origine) ? origine : "https://shoptavitrine.com";
const cors = (o: string | null) => ({
  ...(o && origine && o === origine ? { "Access-Control-Allow-Origin": origine } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin",
});
const json = (d: unknown, s = 200, o: string | null = null) =>
  new Response(JSON.stringify(d), { status: s, headers: { ...cors(o), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const egal = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export type Resultat = { ok: boolean; ms: number; detail: string };
export const NOMS: Record<string, string> = {
  site: "Site (page d'accueil)", gestion: "Espace commerçant", base: "Base de données", vitrine: "Vitrines (catalogue)",
  resolution: "Adresses des boutiques", commandes: "Gestion des commandes", livreur: "Page livreur",
  notifications: "Notifications", inscription: "Inscriptions",
};

/* Une vérification : délai maximal 10 s, jamais d'exception. */
async function sonde(fn: () => Promise<{ ok: boolean; detail: string }>): Promise<Resultat> {
  const t0 = Date.now();
  try {
    const r = await Promise.race([fn(), new Promise<{ ok: boolean; detail: string }>((res) => setTimeout(() => res({ ok: false, detail: "ne répond pas (plus de 10 s)" }), 10000))]);
    return { ok: r.ok, ms: Date.now() - t0, detail: r.detail };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, detail: "injoignable" + (e instanceof Error && e.message ? " : " + e.message.slice(0, 80) : "") };
  }
}
/* Un service répond « normalement » : un code attendu et une réponse JSON (une panne donne 5xx, du HTML ou rien). */
async function appelService(url: string, init: RequestInit, attendus: number[]): Promise<{ ok: boolean; detail: string }> {
  const r = await fetch(url, init);
  const txt = await r.text();
  let estJson = true; try { JSON.parse(txt); } catch { estJson = false; }
  if (!attendus.includes(r.status)) return { ok: false, detail: `réponse ${r.status}` };
  if (!estJson) return { ok: false, detail: "réponse illisible" };
  return { ok: true, detail: `réponse ${r.status}` };
}

// deno-lint-ignore no-explicit-any
export async function verifier(db: any, base: string, anon: string, slugTest: string | null): Promise<Record<string, Resultat>> {
  const f = (nom: string) => `${base}/functions/v1/${nom}`;
  const h = { "Content-Type": "application/json", apikey: anon };
  const post = (corps: unknown) => ({ method: "POST", headers: h, body: JSON.stringify(corps) });
  const checks: Record<string, () => Promise<{ ok: boolean; detail: string }>> = {
    site: async () => {
      const r = await fetch(SITE + "/", { redirect: "follow" }); const t = await r.text();
      return r.status === 200 && /shoptavitrine/i.test(t) ? { ok: true, detail: "page affichée" } : { ok: false, detail: `réponse ${r.status}` };
    },
    gestion: async () => {
      const r = await fetch(SITE + "/gestion.html", { redirect: "follow" }); await r.text();
      return r.status === 200 ? { ok: true, detail: "page affichée" } : { ok: false, detail: `réponse ${r.status}` };
    },
    base: async () => {
      const { error } = await db.from("platform_boutiques").select("id").limit(1);
      return error ? { ok: false, detail: "erreur de lecture" } : { ok: true, detail: "lecture OK" };
    },
    // Avec une boutique ouverte : le vrai catalogue. Sans : le service doit au moins refuser proprement.
    vitrine: () => slugTest
      ? appelService(f("tenant-storefront-api"), post({ slug: slugTest, action: "catalogue" }), [200])
      : appelService(f("tenant-storefront-api"), post({ slug: "surveillance-test", action: "catalogue" }), [404]),
    resolution: () => slugTest
      ? appelService(f("boutique-resolve") + "?slug=" + encodeURIComponent(slugTest), { headers: { apikey: anon } }, [200])
      : appelService(f("boutique-resolve") + "?slug=surveillance-test", { headers: { apikey: anon } }, [404]),
    commandes: () => appelService(f("tenant-business-api"), post({}), [401]),
    livreur: () => appelService(f("tenant-courier-api"), post({ scope: "public", action: "tracking-gps" }), [400, 401, 403, 404]),
    notifications: () => appelService(f("push-api"), post({ action: "cle" }), [200]),
    inscription: () => appelService(f("platform-signup"), post({}), [400, 401]),
  };
  const cles = Object.keys(checks);
  const res = await Promise.all(cles.map((k) => sonde(checks[k])));
  return Object.fromEntries(cles.map((k, i) => [k, res[i]]));
}

/* Règle d'alerte : un service compte « en panne » à partir de 2 échecs d'affilée (une coupure de quelques secondes
   n'alerte pas). On prévient quand la liste des pannes change, et quand tout est revenu. */
export function decider(echecsAvant: Record<string, number>, alerteAvant: string[], resultats: Record<string, Resultat>) {
  const echecs: Record<string, number> = {};
  for (const [k, r] of Object.entries(resultats)) echecs[k] = r.ok ? 0 : (echecsAvant[k] ?? 0) + 1;
  const pannes = Object.keys(echecs).filter((k) => echecs[k] >= 2).sort();
  const avant = [...alerteAvant].sort();
  const nouvelles = pannes.filter((k) => !avant.includes(k));
  let message: { titre: string; corps: string } | null = null;
  if (nouvelles.length) {
    message = { titre: "⚠️ Problème sur ShopTavitrine", corps: pannes.map((k) => `${NOMS[k] ?? k} : ${resultats[k]?.detail ?? "en panne"}`).join("\n").slice(0, 300) };
  } else if (avant.length && !pannes.length) {
    message = { titre: "✅ ShopTavitrine refonctionne", corps: "Tous les services répondent de nouveau." };
  }
  return { echecs, pannes, message };
}

Deno.serve(async (req) => {
  const o = req.headers.get("Origin");
  if (o && origine && o !== origine) return json({ ok: false, error: "Origine non autorisée." }, 403, o);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(o) });
  if (req.method !== "POST") return json({ ok: false, error: "Méthode non autorisée." }, 405, o);
  try {
    const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    if (!url || !service) return json({ ok: false, error: "Service non configuré." }, 503, o);
    const db = createClient(url, service, { auth: { persistSession: false } });
    let body: Record<string, unknown> = {};
    try { const p = JSON.parse(await req.text()); if (p && typeof p === "object" && !Array.isArray(p)) body = p; } catch { /* corps vide */ }
    const action = String(body.action ?? "").slice(0, 12);
    if (!["verifier", "etat"].includes(action)) return json({ ok: false, error: "Action non autorisée." }, 400, o);

    // Qui appelle : pg_cron (secret) ou un administrateur connecté.
    const { data: conf, error: ce } = await db.from("platform_surveillance").select("secret,echecs,alerte").eq("id", 1).maybeSingle();
    if (ce) throw ce;
    const secret = req.headers.get("x-surv-secret") ?? "";
    let autorise = !!(conf?.secret && secret && egal(secret, conf.secret)) && action === "verifier";
    if (!autorise) {
      const auth = req.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ")) return json({ ok: false, error: "Connexion requise." }, 401, o);
      const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
      if (ue || !ud?.user) return json({ ok: false, error: "Session expirée." }, 401, o);
      const admins = (Deno.env.get("ADMIN_USER_IDS") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      if (!admins.includes(ud.user.id)) return json({ ok: false, error: "Accès refusé." }, 403, o);
      autorise = true;
    }

    if (action === "etat") {
      const depuis = new Date(Date.now() - 24 * 3600_000).toISOString();
      const { data: j, error: je } = await db.from("platform_surveillance_journal").select("verif_le,ok,resultats").gte("verif_le", depuis)
        .order("verif_le", { ascending: false }).limit(120);
      if (je) throw je;
      return json({ ok: true, noms: NOMS, journal: j ?? [], pannes: Array.isArray(conf?.alerte) ? conf!.alerte : [] }, 200, o);
    }

    // Une boutique ouverte sert de « client test » pour la vitrine (lecture seule du catalogue).
    let slugTest: string | null = null;
    const { data: bs } = await db.from("platform_boutiques").select("id,slug").eq("statut", "active").eq("central_runtime_status", "ready")
      .order("cree_le", { ascending: true }).limit(20);
    for (const b of bs ?? []) {
      const { data: ouverte } = await db.rpc("platform_boutique_ouverte_v176", { p_boutique_id: b.id });
      if (ouverte !== false) { slugTest = b.slug; break; }
    }
    const resultats = await verifier(db, url, anon, slugTest);
    const d = decider((conf?.echecs ?? {}) as Record<string, number>, Array.isArray(conf?.alerte) ? conf!.alerte as string[] : [], resultats);
    const toutOk = Object.values(resultats).every((r) => r.ok);
    const { error: ie } = await db.from("platform_surveillance_journal").insert({ ok: toutOk, resultats });
    if (ie) throw ie;
    const { error: ue2 } = await db.from("platform_surveillance").update({ echecs: d.echecs, alerte: d.pannes, maj_le: new Date().toISOString() }).eq("id", 1);
    if (ue2) throw ue2;
    let prevenu = 0;
    if (d.message) {
      const { data: pc } = await db.from("platform_push_config").select("internal_secret").eq("id", 1).maybeSingle();
      if (pc?.internal_secret) {
        const r = await fetch(`${url}/functions/v1/push-api`, { method: "POST", headers: { "Content-Type": "application/json", "x-push-secret": pc.internal_secret },
          body: JSON.stringify({ action: "evenement", type: "alerte", titre: d.message.titre, corps: d.message.corps }) }).catch(() => null);
        const rj = r ? await r.json().catch(() => ({})) : {};
        prevenu = Number(rj.envoyes) || 0;
      }
    }
    return json({ ok: true, tout_ok: toutOk, resultats, pannes: d.pannes, alerte_envoyee: !!d.message, prevenu }, 200, o);
  } catch (e) {
    console.error("surveillance", e instanceof Error ? e.message : "erreur");
    return json({ ok: false, error: "Erreur interne." }, 500, o);
  }
});
