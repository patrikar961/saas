import { createClient } from "npm:@supabase/supabase-js@2";

// V300 : aperçus des liens partagés (WhatsApp, Instagram, Messenger, SMS…).
// Liste PUBLIQUE des boutiques ouvertes avec seulement ce que leur vitrine montre déjà à tout le monde :
// identifiant, nom, texte d'aperçu, une image (déposée dans l'espace médias de CETTE boutique, adresse recalculée ici).
// Aucun secret, aucun e-mail, aucun paiement, aucun réglage interne. Sert au générateur des pages shoptavitrine.com/b/<slug>/.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
});
const BUCKET = "corner69-tenant-media";
const IMG = /\.(jpg|jpeg|png|webp)$/i;
const SECTEURS: Record<string, string> = {
  mode: "Mode et vêtements", cafe: "Café", fleuriste: "Fleurs", restaurant: "Restaurant", artisan: "Créations artisanales",
  service: "Services", epicerie: "Épicerie", tech: "High-tech", maison: "Maison et déco", sport: "Sport",
};
const propre = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// deno-lint-ignore no-explicit-any
function imagePublique(db: any, id: string, m: any, dossiers: string[]): string {
  const chemin = m && typeof m === "object" ? String(m.path ?? "") : "";
  if (!chemin.startsWith(id + "/") || chemin.includes("..") || !IMG.test(chemin)) return "";
  if (!dossiers.some(d => chemin.startsWith(id + "/" + d + "/"))) return "";
  if (m.type && m.type !== "image") return "";
  return db.storage.from(BUCKET).getPublicUrl(chemin).data.publicUrl;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return json({ error: "Méthode non autorisée." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return json({ error: "Service non configuré." }, 503);
    const db = createClient(url, key, { auth: { persistSession: false } });
    const { data: bs, error } = await db.from("platform_boutiques").select("id,slug,nom,secteur,statut,central_runtime_status")
      .eq("statut", "active").order("slug", { ascending: true }).limit(2000);
    if (error) throw error;
    const ouvertes = (bs ?? []).filter((b: { slug: string; central_runtime_status: string }) =>
      /^[a-z0-9][a-z0-9-]{1,48}$/.test(b.slug) && b.central_runtime_status === "ready");
    const ids = ouvertes.map((b: { id: string }) => b.id);
    const reglages = new Map<string, Record<string, unknown>>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data } = await db.from("tenant_settings").select("boutique_id,donnees").in("boutique_id", ids.slice(i, i + 200));
      // deno-lint-ignore no-explicit-any
      (data ?? []).forEach((r: any) => reglages.set(r.boutique_id, r.donnees && typeof r.donnees === "object" ? r.donnees : {}));
    }
    const boutiques = [];
    for (const b of ouvertes) {
      // deno-lint-ignore no-explicit-any
      const d: any = reglages.get(b.id) ?? {};
      const infos = d.infos && typeof d.infos === "object" ? d.infos : {};
      const nom = propre((typeof d.nom === "string" && d.nom.trim()) || b.nom || b.slug, 70);
      const secteur = SECTEURS[String(b.secteur ?? "")] ?? "";
      const description = propre(infos.apercu_texte, 200) || propre(d.slogan, 200) || propre(d.accroche, 200).replace(/\*\*/g, "") ||
        `Découvrez ${nom}${secteur ? " · " + secteur : ""} : commandez en ligne et suivez votre commande.`;
      // Image : choix du commerçant (bannière, logo ou photo d'un produit), sinon la première disponible dans cet ordre.
      const banniere = (Array.isArray(d.catalogue_medias) ? d.catalogue_medias : []).map((m: unknown) => imagePublique(db, b.id, m, ["catalog"])).find(Boolean) ?? "";
      const pl = d.prechargeur && typeof d.prechargeur === "object" ? d.prechargeur : {};
      const logo = imagePublique(db, b.id, pl.image ? Object.assign({ type: "image" }, pl.image) : null, ["catalog"]);
      let produit = "";
      const choix = ["banniere", "logo", "produit"].includes(infos.apercu_image) ? infos.apercu_image : "";
      if (choix === "produit" || (!banniere && !logo)) {
        const { data: ps } = await db.from("tenant_products").select("contenu").eq("boutique_id", b.id).eq("actif", true).order("nom", { ascending: true }).limit(20);
        for (const p of ps ?? []) {
          const g = Array.isArray(p?.contenu?.media_gallery) ? p.contenu.media_gallery : [];
          produit = g.map((m: unknown) => imagePublique(db, b.id, m, ["products", "catalog"])).find(Boolean) ?? "";
          if (produit) break;
        }
      }
      const ordre = choix === "logo" ? [logo, banniere, produit] : choix === "produit" ? [produit, banniere, logo] : [banniere, logo, produit];
      boutiques.push({ slug: b.slug, nom, description, image: ordre.find(Boolean) ?? "" });
    }
    return json({ boutiques });
  } catch (_e) {
    return json({ error: "Liste momentanément indisponible." }, 500);
  }
});
