// SHOPTAVITRINE V230 — vérification d'identité DANS la boutique (pièce d'identité + selfie vidéo).
// Actions :
//   « deposer »  public : le client (référence + jeton de suivi de SA commande) obtient une autorisation d'envoi
//                         à usage unique vers l'espace PRIVÉ de la boutique (photo de la pièce, selfie vidéo).
//   « etat »     public : ce que le client a déjà déposé pour cette commande.
//   « fini »     public : les deux fichiers sont là → la boutique est prévenue (une fois).
//   « voir »     commerçant connecté (propriétaire uniquement, jamais l'assistance) : liens de 10 minutes.
//   « effacer »  commerçant connecté : efface tout de suite les fichiers de la commande.
//   « purge »    minuteur de la base (secret interne) : efface ce qui est décidé ou déposé depuis plus de 7 jours.
// Aucun fichier n'a d'adresse publique. Secrets utilisés (déjà présents) : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_ORIGIN.
import { createClient } from "npm:@supabase/supabase-js@2";
import { notifyOwner } from "./notify.ts";

const BUCKET = "corner69-verif";
const origine = (Deno.env.get("ADMIN_ORIGIN") ?? "").trim().replace(/\/+$/, "");
const cors = (o: string | null) => ({
  ...(o && origine && o === origine ? { "Access-Control-Allow-Origin": origine } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin",
});
const json = (d: unknown, s = 200, o: string | null = null) =>
  new Response(JSON.stringify(d), { status: s, headers: { ...cors(o), "Content-Type": "application/json", "Cache-Control": "no-store" } });
const str = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const egal = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const sha256 = async (v: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
};
const MAX = { piece: 15 * 1024 * 1024, selfie: 50 * 1024 * 1024 };
const TERMINEES = ["livree", "annulee", "archivee"];

Deno.serve(async (req) => {
  const o = req.headers.get("Origin");
  if (!origine || origine === "*") return json({ ok: false, error: "Service non configuré." }, 503, o);
  if (o && o !== origine) return json({ ok: false, error: "Origine non autorisée." }, 403, o);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(o) });
  if (req.method !== "POST") return json({ ok: false, error: "Méthode non autorisée." }, 405, o);
  try {
    const url = Deno.env.get("SUPABASE_URL"), service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !service) return json({ ok: false, error: "Service non configuré." }, 503, o);
    const db = createClient(url, service, { auth: { persistSession: false } });
    const brut = await req.text();
    if (brut.length > 4000) return json({ ok: false, error: "Requête trop volumineuse." }, 413, o);
    let body: Record<string, unknown>;
    try { const p = JSON.parse(brut); if (!isObj(p)) throw 0; body = p; } catch { return json({ ok: false, error: "Corps JSON invalide." }, 400, o); }
    const action = str(body.action, 16);
    const stock = db.storage.from(BUCKET);

    /* ---------- Minuteur : purge (décidé, commande terminée, ou déposé depuis plus de 7 jours) ---------- */
    if (action === "purge") {
      const { data: conf } = await db.from("platform_verif_config").select("internal_secret").eq("id", 1).maybeSingle();
      const recu = req.headers.get("x-purge-secret") ?? "";
      if (!conf?.internal_secret || !egal(recu, conf.internal_secret)) return json({ ok: false }, 401, o);
      const limite = new Date(Date.now() - 7 * 86400_000).toISOString();
      const { data: rows } = await db.from("tenant_verif_files").select("id,path").or(`a_effacer.eq.true,cree_le.lt.${limite}`).limit(500);
      const liste = rows ?? [];
      for (let i = 0; i < liste.length; i += 100) {
        const lot = liste.slice(i, i + 100);
        const { error } = await stock.remove(lot.map((r) => r.path));
        if (error) throw error;
        await db.from("tenant_verif_files").delete().in("id", lot.map((r) => r.id));
      }
      return json({ ok: true, effaces: liste.length }, 200, o);
    }

    const slug = str(body.slug, 49).toLowerCase(), ref = str(body.ref, 40).toUpperCase();
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(slug) || !/^[A-Z0-9]{6,40}$/.test(ref)) return json({ ok: false, error: "Demande invalide." }, 400, o);
    const { data: boutique } = await db.from("platform_boutiques").select("id,statut").eq("slug", slug).maybeSingle();
    if (!boutique || boutique.statut !== "active") return json({ ok: false, error: "Boutique indisponible." }, 404, o);
    const bid: string = boutique.id;

    /* ---------- Commerçant (propriétaire uniquement : l'assistance ShopTavitrine ne voit jamais ces documents) ---------- */
    if (action === "voir" || action === "effacer") {
      const auth = req.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ")) return json({ ok: false, error: "Connexion requise." }, 401, o);
      const { data: ud, error: ue } = await db.auth.getUser(auth.slice(7));
      if (ue || !ud?.user) return json({ ok: false, error: "Session expirée." }, 401, o);
      const { data: m } = await db.from("platform_boutique_memberships").select("role,statut").eq("boutique_id", bid).eq("user_id", ud.user.id).maybeSingle();
      if (!m || m.statut !== "active" || m.role !== "owner") return json({ ok: false, error: "Réservé au commerçant de la boutique." }, 403, o);
      const { data: rows } = await db.from("tenant_verif_files").select("id,kind,path,mime,cree_le").eq("boutique_id", bid).eq("order_ref", ref).eq("a_effacer", false).order("cree_le");
      if (action === "effacer") {
        if (rows?.length) {
          const { error } = await stock.remove(rows.map((r) => r.path));
          if (error) throw error;
          await db.from("tenant_verif_files").delete().in("id", rows.map((r) => r.id));
        }
        return json({ ok: true }, 200, o);
      }
      const fichiers = [];
      for (const r of rows ?? []) {
        const { data: s } = await stock.createSignedUrl(r.path, 600);
        if (s?.signedUrl) fichiers.push({ kind: r.kind, mime: r.mime, url: s.signedUrl, le: r.cree_le });
      }
      return json({ ok: true, fichiers }, 200, o);
    }

    /* ---------- Client : sa commande, prouvée par son jeton de suivi ---------- */
    const jeton = str(body.token, 200);
    if (jeton.length < 16) return json({ ok: false, error: "Suivi invalide." }, 400, o);
    const { data: cmd } = await db.from("tenant_orders").select("id,ref,statut,client").eq("boutique_id", bid).eq("ref", ref).eq("suivi_hash", await sha256(jeton)).maybeSingle();
    if (!cmd) return json({ ok: false, error: "Commande introuvable." }, 404, o);
    const aFaire = isObj(cmd.client) && cmd.client.verification === "a_faire" && !TERMINEES.includes(cmd.statut);
    const { data: deja } = await db.from("tenant_verif_files").select("id,kind,path,notifie_le").eq("boutique_id", bid).eq("order_ref", ref).eq("a_effacer", false);

    if (action === "etat") {
      return json({ ok: true, a_faire: aFaire, recus: [...new Set((deja ?? []).map((r) => r.kind))] }, 200, o);
    }
    if (!aFaire) return json({ ok: false, error: "Cette commande n'attend pas de vérification." }, 409, o);

    if (action === "deposer") {
      const kind = str(body.kind, 8), mime = str(body.mime, 40).toLowerCase(), taille = Number(body.size);
      if (kind !== "piece" && kind !== "selfie") return json({ ok: false, error: "Demande invalide." }, 400, o);
      const ext = EXT[mime];
      if (!ext || (kind === "piece") !== mime.startsWith("image/")) {
        return json({ ok: false, error: kind === "piece" ? "Envoyez une photo (JPEG, PNG, HEIC)." : "Envoyez une vidéo (MP4 ou MOV)." }, 415, o);
      }
      if (!Number.isFinite(taille) || taille < 1 || taille > MAX[kind]) {
        return json({ ok: false, error: kind === "piece" ? "Photo trop lourde : 15 Mo maximum." : "Vidéo trop lourde : 50 Mo maximum. Filmez 3 à 5 secondes." }, 413, o);
      }
      // Anti-abus : au plus 8 dépôts par commande ; un nouveau dépôt remplace le précédent du même type.
      const { count } = await db.from("tenant_verif_files").select("id", { count: "exact", head: true }).eq("boutique_id", bid).eq("order_ref", ref);
      if ((count ?? 0) >= 8) return json({ ok: false, error: "Trop d'envois pour cette commande. Contactez la boutique." }, 429, o);
      const anciens = (deja ?? []).filter((r) => r.kind === kind);
      if (anciens.length) {
        await stock.remove(anciens.map((r) => r.path));
        await db.from("tenant_verif_files").delete().in("id", anciens.map((r) => r.id));
      }
      const path = `${bid}/${ref}/${kind}-${crypto.randomUUID()}.${ext}`;
      const { data: s, error: se } = await stock.createSignedUploadUrl(path);
      if (se || !s) throw se ?? new Error("signature");
      const { error: ie } = await db.from("tenant_verif_files").insert({ boutique_id: bid, order_ref: ref, kind, path, mime, taille: Math.round(taille) });
      if (ie) throw ie;
      return json({ ok: true, upload: { url: s.signedUrl } }, 200, o);
    }

    if (action === "fini") {
      // Les deux fichiers doivent être réellement présents dans le stockage.
      const { data: objets } = await stock.list(`${bid}/${ref}`, { limit: 50 });
      const presents = new Set((objets ?? []).map((x) => `${bid}/${ref}/${x.name}`));
      const ok = (deja ?? []).filter((r) => presents.has(r.path));
      const kinds = new Set(ok.map((r) => r.kind));
      if (!kinds.has("piece") || !kinds.has("selfie")) return json({ ok: false, error: "Il manque la photo de la pièce ou le selfie.", recus: [...kinds] }, 409, o);
      if (!ok.some((r) => r.notifie_le)) {
        await db.from("tenant_verif_files").update({ notifie_le: new Date().toISOString() }).in("id", ok.map((r) => r.id));
        await Promise.race([notifyOwner(db, bid, `🪪 Pièce d'identité et selfie reçus pour la commande <code>${ref}</code>. Vérifiez-les dans votre espace commerçant, puis confirmez la commande.`),
          new Promise((r) => setTimeout(r, 4500))]);
      }
      return json({ ok: true, recus: ["piece", "selfie"] }, 200, o);
    }
    return json({ ok: false, error: "Action non autorisée." }, 400, o);
  } catch (e) {
    console.error("verif-api", e instanceof Error ? e.message : "erreur");
    return json({ ok: false, error: "Erreur interne." }, 500, o);
  }
});
