/* CORNER69 V50 — tests de la logique serveur de tenant-courier-api.
   La fonction RÉELLE (index.ts) est transpilée et exécutée dans Node ; seule la base
   Supabase est remplacée par une base en mémoire. Ce test ne prouve pas le
   comportement du vrai projet Supabase : il prouve la logique d'autorisation.
   Lancement : NODE_PATH=$(npm root -g) node tests/test-v50-courier-api.js */
const ts = require("typescript"), fs = require("fs"), path = require("path"), crypto = require("crypto"), vm = require("vm");
const src = fs.readFileSync(path.resolve(__dirname, "../supabase/functions/tenant-courier-api/index.ts"), "utf8");
let js = ts.transpileModule(src, { compilerOptions: { target: "ES2022", module: "ES2022" } }).outputText;
js = js.replace(/^import .*createClient.*$/m, "const { createClient } = globalThis.__sb;");

let ok = 0, ko = 0;
const check = (c, m) => { if (c) { ok++; console.log("  ✓", m); } else { ko++; console.log("  ✗ ÉCHEC :", m); } };
const uuid = () => crypto.randomUUID();

/* ---------- base en mémoire ---------- */
const DB = {};
const PK = { tenant_order_assignments: ["boutique_id", "order_id"], tenant_order_geo: ["boutique_id", "order_id"], tenant_courier_sessions: ["token_hash"] };
function table(n) { return DB[n] || (DB[n] = []); }
class Q {
  constructor(t) { this.t = t; this.f = []; this.mode = "all"; this.op = "select"; this.ord = null; this.lim = null; this.payload = null; this.ret = false; }
  select() { this.ret = true; return this; }
  eq(k, v) { this.f.push(r => r[k] === v); return this; }
  is(k, v) { this.f.push(r => (r[k] === null || r[k] === undefined) === (v === null)); return this; }
  in(k, a) { this.f.push(r => a.includes(r[k])); return this; }
  lt(k, v) { this.f.push(r => r[k] < v); return this; }
  order(k, o) { this.ord = [k, o && o.ascending === false ? -1 : 1]; return this; }
  limit(n) { this.lim = n; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "single"; return this; }
  insert(p) { this.op = "insert"; this.payload = p; return this; }
  update(p) { this.op = "update"; this.payload = p; return this; }
  upsert(p) { this.op = "upsert"; this.payload = p; return this; }
  delete() { this.op = "delete"; return this; }
  then(res, rej) { return Promise.resolve(this.run()).then(res, rej); }
  run() {
    const rows = table(this.t); let out = [], error = null;
    const match = r => this.f.every(fn => fn(r));
    if (this.op === "insert") {
      const arr = Array.isArray(this.payload) ? this.payload : [this.payload];
      for (const p of arr) {
        const row = Object.assign({ id: uuid(), cree_le: new Date().toISOString() }, this.t === "tenant_courier_sessions" ? { id: undefined } : {}, p);
        if (this.t === "tenant_couriers" && row.secret_lookup && rows.some(r => r.boutique_id === row.boutique_id && r.secret_lookup === row.secret_lookup)) { error = { code: "23505" }; break; }
        if (this.t === "tenant_couriers") Object.assign(row, { actif: true, vehicule: "", voir_montants: false, voir_articles: false, lien_utilise_le: null, lien_expire_le: null }, p);
        rows.push(row); out.push(row);
      }
    } else if (this.op === "update") { rows.filter(match).forEach(r => { Object.assign(r, this.payload); out.push(r); }); }
    else if (this.op === "delete") { for (let i = rows.length - 1; i >= 0; i--) if (match(rows[i])) out.push(rows.splice(i, 1)[0]); }
    else if (this.op === "upsert") {
      for (const p of (Array.isArray(this.payload) ? this.payload : [this.payload])) {
        const k = PK[this.t]; const ex = rows.find(r => k.every(c => r[c] === p[c]));
        if (ex) { Object.assign(ex, p); out.push(ex); } else { rows.push(Object.assign({}, p)); out.push(p); }
      }
    } else {
      out = rows.filter(match);
      if (this.ord) out = out.slice().sort((a, b) => (a[this.ord[0]] > b[this.ord[0]] ? 1 : a[this.ord[0]] < b[this.ord[0]] ? -1 : 0) * this.ord[1]);
      if (this.lim) out = out.slice(0, this.lim);
    }
    if (error) return { data: null, error };
    const clone = x => JSON.parse(JSON.stringify(x));
    if (this.mode === "maybe") return { data: out[0] ? clone(out[0]) : null, error: null };
    if (this.mode === "single") return out[0] ? { data: clone(out[0]), error: null } : { data: null, error: { message: "no row" } };
    return { data: clone(out), error: null };
  }
}
const USERS = {};
globalThis.__sb = { createClient: () => ({
  from: t => new Q(t),
  rpc: async (name, args) => {
    if (name === "tenant_courier_session_create_v86") {
      const courier = table("tenant_couriers").find(c => c.boutique_id === args.p_boutique_id && c.id === args.p_courier_id);
      if (!courier || !courier.actif) return { data: false, error: null };
      table("tenant_courier_sessions").push({ token_hash: args.p_token_hash, boutique_id: args.p_boutique_id, courier_id: args.p_courier_id, expire_le: args.p_expire_at });
      return { data: true, error: null };
    }
    if (name === "tenant_courier_gps_live_stop_v84") {
      const valid = table("tenant_courier_sessions").some(s => s.token_hash === args.p_session_hash && s.boutique_id === args.p_boutique_id && s.courier_id === args.p_courier_id && new Date(s.expire_le) > new Date());
      const courier = table("tenant_couriers").find(c => c.boutique_id === args.p_boutique_id && c.id === args.p_courier_id && c.actif);
      if (!valid || !courier) return { data: false, error: null };
      const positions = table("tenant_courier_live_positions");
      for (let i = positions.length - 1; i >= 0; i--) {
        if (positions[i].boutique_id === args.p_boutique_id && positions[i].courier_id === args.p_courier_id) positions.splice(i, 1);
      }
      return { data: true, error: null };
    }
    if (name === "tenant_courier_gps_live_stop") {
      const positions = table("tenant_courier_live_positions");
      for (let i = positions.length - 1; i >= 0; i--) {
        if (positions[i].boutique_id === args.p_boutique_id && positions[i].courier_id === args.p_courier_id) positions.splice(i, 1);
      }
      return { data: true, error: null };
    }
    if (name === "tenant_courier_disable_atomic_v82") {
      const courier = table("tenant_couriers").find(c => c.boutique_id === args.p_boutique_id && c.id === args.p_courier_id);
      if (!courier) return { data: false, error: null };
      courier.actif = false;
      for (const t of ["tenant_courier_sessions", "tenant_courier_live_positions"]) {
        const rows = table(t);
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i].boutique_id === args.p_boutique_id && rows[i].courier_id === args.p_courier_id) rows.splice(i, 1);
        }
      }
      return { data: true, error: null };
    }
    if (name === "tenant_courier_delete_if_unused_v82") {
      const courier = table("tenant_couriers").find(c => c.boutique_id === args.p_boutique_id && c.id === args.p_courier_id);
      if (!courier) return { data: "not_found", error: null };
      if (table("tenant_order_assignments").some(a => a.boutique_id === args.p_boutique_id && a.courier_id === args.p_courier_id) ||
          table("tenant_order_notes").some(n => n.boutique_id === args.p_boutique_id && n.courier_id === args.p_courier_id))
        return { data: "has_history", error: null };
      for (const t of ["tenant_courier_sessions", "tenant_courier_live_positions"]) {
        const rows = table(t);
        for (let i = rows.length - 1; i >= 0; i--) {
          if (rows[i].boutique_id === args.p_boutique_id && rows[i].courier_id === args.p_courier_id) rows.splice(i, 1);
        }
      }
      const idx = table("tenant_couriers").findIndex(c => c.boutique_id === args.p_boutique_id && c.id === args.p_courier_id);
      if (idx >= 0) table("tenant_couriers").splice(idx, 1);
      return { data: "deleted", error: null };
    }
    if (name !== "tenant_courier_tour_replace") return { data: null, error: { code: "42883" } };
    const assignments = table("tenant_order_assignments");
    const upserts = Array.isArray(args.p_upserts) ? args.p_upserts : [];
    const removals = Array.isArray(args.p_remove_order_ids) ? args.p_remove_order_ids : [];
    const slots = new Set();
    for (const x of upserts) {
      const slot = x.courier_id + ":" + x.position;
      if (slots.has(slot)) return { data: null, error: { code: "23505" } };
      slots.add(slot);
      if (!table("tenant_couriers").some(c => c.boutique_id === args.p_boutique_id && c.id === x.courier_id && c.actif))
        return { data: null, error: { code: "23503" } };
      if (!table("tenant_orders").some(o => o.boutique_id === args.p_boutique_id && o.id === x.order_id && (o.client?.mode ?? "livraison") === "livraison" && !["annulee", "archivee", "livree"].includes(o.statut)))
        return { data: null, error: { code: "23503" } };
      const conflict = assignments.some(a => a.boutique_id === args.p_boutique_id && a.courier_id === x.courier_id && a.position === x.position && a.order_id !== x.order_id && !removals.includes(a.order_id) && !upserts.some(y => y.order_id === a.order_id));
      if (conflict) return { data: null, error: { code: "23505" } };
    }
    let removed = 0;
    for (let i = assignments.length - 1; i >= 0; i--) if (assignments[i].boutique_id === args.p_boutique_id && removals.includes(assignments[i].order_id)) { assignments.splice(i, 1); removed++; }
    for (const x of upserts) {
      const existing = assignments.find(a => a.boutique_id === args.p_boutique_id && a.order_id === x.order_id);
      if (existing) Object.assign(existing, x); else assignments.push({ ...x });
    }
    return { data: { enregistres: upserts.length, retires: removed }, error: null };
  },
  auth: { getUser: async tok => USERS[tok] ? { data: { user: USERS[tok] }, error: null } : { data: { user: null }, error: { message: "bad" } } }
}) };

/* ---------- exécuter la vraie fonction ---------- */
let handler;
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "svc", ADMIN_ORIGIN: "https://shop.example", COURIER_SECRET_PEPPER: "p".repeat(40) };
const sandbox = { Deno: { env: { get: k => env[k] }, serve: h => { handler = h; } }, crypto: crypto.webcrypto, TextEncoder, Response, Request, URL, console: { error() {}, log: console.log }, globalThis };
sandbox.globalThis = sandbox; sandbox.__sb = globalThis.__sb;
vm.runInNewContext(js, sandbox);

async function call(body, opts) {
  opts = opts || {};
  const headers = { "Content-Type": "application/json", Origin: opts.origin || "https://shop.example" };
  if (opts.token) headers.Authorization = "Bearer " + opts.token;
  const r = await handler(new Request("https://f/x", { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: r.status, json: await r.json() };
}

(async () => {
  const A = uuid(), B = uuid();
  table("platform_boutiques").push({ id: A, slug: "boutique-a", statut: "active", central_runtime_status: "ready" }, { id: B, slug: "boutique-b", statut: "active", central_runtime_status: "ready" });
  USERS.tokA = { id: "uA" }; USERS.tokB = { id: "uB" };
  table("platform_boutique_memberships").push({ boutique_id: A, user_id: "uA", role: "owner", statut: "active" }, { boutique_id: B, user_id: "uB", role: "owner", statut: "active" });
  const suiviTok = "suivi-token-client-0123456789";
  const mkOrder = (b, ref, extra) => { const o = { boutique_id: b, id: uuid(), ref, statut: "preparee", cree_le: new Date().toISOString(), maj_le: new Date().toISOString(),
    client: { nom: "Client " + ref, tel: "0601020304", adresse: "1 rue X", code_postal: "56100", ville: "Lorient", mode: "livraison", contact_canal: "sms", contact_valeur: "0601020304", paiement: "pcs", codes_pcs: "SECRETPCS-9999" },
    lignes: [{ nom: "Café", qte: 2, prix: 10 }], totaux: { total: 42.5 }, suivi_hash: crypto.createHash("sha256").update(suiviTok).digest("hex") }; Object.assign(o, extra || {}); table("tenant_orders").push(o); return o; };
  const o1 = mkOrder(A, "A1"), o2 = mkOrder(A, "A2"), o3 = mkOrder(A, "A3"), oMeet = mkOrder(A, "AM", { client: { nom: "M", mode: "meetup" } }), oB = mkOrder(B, "B1");

  console.log("1. Autorisations commerçant et isolation entre boutiques");
  let r = await call({ slug: "boutique-a", scope: "owner", action: "couriers-list" });
  check(r.status === 401, "sans jeton : refusé (401)");
  r = await call({ slug: "boutique-a", scope: "owner", action: "couriers-list" }, { token: "tokB" });
  check(r.status === 403, "le propriétaire de la boutique B ne peut pas gérer la boutique A (403)");
  r = await call({ slug: "boutique-a", scope: "owner", action: "couriers-list" }, { origin: "https://evil.example", token: "tokA" });
  check(r.status === 403, "origine non autorisée : refusé");
  r = await call({ slug: "boutique-a", scope: "owner", action: "courier-save", nom: "Karim", mode_acces: "code", code: "482913" }, { token: "tokA" });
  check(r.status === 200 && r.json.secret === "482913" && r.json.livreur.voir_montants === false && r.json.livreur.voir_articles === false, "création d'un livreur (code) : visibilité fermée par défaut");
  const k = r.json.livreur.id;
  r = await call({ slug: "boutique-a", scope: "owner", action: "courier-save", nom: "Doublon", mode_acces: "code", code: "482913" }, { token: "tokA" });
  check(r.status === 409, "un code déjà pris est refusé");
  r = await call({ slug: "boutique-a", scope: "owner", action: "courier-save", nom: "Léa", mode_acces: "password" }, { token: "tokA" });
  const pwd = r.json.secret; const lea = r.json.livreur.id;
  check(/^[A-Za-z0-9]{12}$/.test(pwd), "mot de passe généré (12 caractères)");
  r = await call({ slug: "boutique-a", scope: "owner", action: "couriers-list" }, { token: "tokA" });
  check(r.json.livreurs.length === 2 && !JSON.stringify(r.json).includes("482913") && !JSON.stringify(r.json).includes(pwd) && !JSON.stringify(r.json).includes("secret_lookup"), "la liste ne contient jamais de secret ni de hash");
  check(!table("tenant_couriers").some(c => JSON.stringify(c).includes("482913") || JSON.stringify(c).includes(pwd)), "aucun secret en clair dans la base");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "B1", courier_id: k, position: 1 }] }, { token: "tokA" });
  check(r.status === 404, "impossible d'affecter une commande d'une autre boutique");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A1", courier_id: uuid(), position: 1 }] }, { token: "tokA" });
  check(r.status === 404, "impossible d'affecter à un livreur inconnu / d'une autre boutique");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "AM", courier_id: k, position: 1 }] }, { token: "tokA" });
  check(r.status === 409, "un retrait en main propre (meet-up) ne peut pas entrer en tournée");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A2", courier_id: k, position: 1 }, { ref: "A1", courier_id: k, position: 2 }, { ref: "A3", courier_id: lea, position: 1 }] }, { token: "tokA" });
  check(r.status === 200 && r.json.enregistres === 3, "affectations et ordre enregistrés côté serveur");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A1", courier_id: k, position: 1 }, { ref: "A1", courier_id: lea, position: 1 }] }, { token: "tokA" });
  check(r.status === 400, "une même commande ne peut pas apparaître deux fois dans une tournée envoyée");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A1", courier_id: k, position: 1 }, { ref: "A2", courier_id: k, position: 1 }] }, { token: "tokA" });
  check(r.status === 409, "deux commandes ne peuvent pas occuper le même rang pour un livreur");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A1", courier_id: k, position: 0 }] }, { token: "tokA" });
  check(r.status === 400, "une position nulle est refusée au lieu d'être corrigée silencieusement");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A1", courier_id: k, position: 1.5 }] }, { token: "tokA" });
  check(r.status === 400, "une position décimale est refusée");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A1", courier_id: k, position: 10000 }] }, { token: "tokA" });
  check(r.status === 400, "une position hors plage est refusée");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: Array.from({ length: 201 }, (_, i) => ({ ref: "A" + (i + 1), courier_id: k, position: i + 1 })) }, { token: "tokA" });
  check(r.status === 413, "une tournée dépassant 200 arrêts est refusée sans troncature silencieuse");
  table("tenant_courier_live_positions").push({ boutique_id: A, order_id: uuid(), courier_id: lea, lat: 48.8, lng: 2.3, maj_le: new Date().toISOString() });
  await call({ slug: "boutique-a", scope: "owner", action: "courier-save", id: lea, nom: "Léa", mode_acces: "password", actif: false }, { token: "tokA" });
  check(!table("tenant_courier_live_positions").some(p => p.boutique_id === A && p.courier_id === lea), "désactiver un livreur purge immédiatement ses positions GPS live");
  r = await call({ slug: "boutique-a", scope: "owner", action: "tour-set", items: [{ ref: "A3", courier_id: lea, position: 1 }] }, { token: "tokA" });
  check(r.status === 404, "un livreur désactivé ne peut pas recevoir de nouvelles commandes");
  await call({ slug: "boutique-a", scope: "owner", action: "courier-save", id: lea, nom: "Léa", mode_acces: "password", actif: true }, { token: "tokA" });

  console.log("2. Livreur : identité = session, ordre serveur, confidentialité");
  r = await call({ slug: "boutique-a", scope: "courier", action: "login", secret: "000000" });
  check(r.status === 401, "mauvais code refusé");
  r = await call({ slug: "boutique-b", scope: "courier", action: "login", secret: "482913" });
  check(r.status === 401, "le code d'une boutique ne fonctionne pas dans une autre boutique");
  const expiredSessionB = { token_hash: "expired-session-b", boutique_id: B, courier_id: uuid(), expire_le: new Date(Date.now() - 60000).toISOString() };
  table("tenant_courier_sessions").push(expiredSessionB);
  r = await call({ slug: "boutique-a", scope: "courier", action: "login", secret: "482913" });
  const sk = r.json.session; check(r.status === 200 && sk.length === 48, "connexion par code historique");
  check(table("tenant_courier_sessions").some(s => s.token_hash === "expired-session-b"), "le nettoyage des sessions expirées reste limité à la boutique connectée");
  check(!table("tenant_courier_sessions").some(s => s.token_hash === sk), "le jeton de session n'est pas stocké en clair (hash seulement)");
  r = await call({ slug: "boutique-a", scope: "courier", action: "tour", courier_id: lea, livreur: "Léa" }, { token: sk });
  let refs = r.json.commandes.map(c => c.ref);
  check(JSON.stringify(refs) === '["A2","A1"]', "ordre de tournée fixé par le serveur : " + refs + " (courier_id fourni par le navigateur ignoré)");
  check(!refs.includes("A3"), "le livreur ne voit pas la commande de l'autre livreur");
  let txt = JSON.stringify(r.json);
  check(!txt.includes("42.5") && !/"total"/.test(txt) && r.json.commandes[0].montant_masque === true, "montants absents de la réponse tant que non autorisés");
  check(!txt.includes("Café") && !/"articles"/.test(txt) && r.json.commandes[0].articles_masques === true, "articles absents de la réponse tant que non autorisés");
  check(!/SECRETPCS|pcs|paiement|codes/i.test(txt), "aucune donnée de paiement ni code PCS dans la réponse");
  await call({ slug: "boutique-a", scope: "owner", action: "courier-save", id: k, nom: "Karim", mode_acces: "code", voir_montants: true, voir_articles: false, actif: true }, { token: "tokA" });
  r = await call({ slug: "boutique-a", scope: "courier", action: "tour" }, { token: sk });
  check(r.json.commandes[0].total === 42.5 && !JSON.stringify(r.json).includes("Café"), "permission relue à chaque requête : montants visibles, articles toujours masqués (sans reconnexion)");
  await call({ slug: "boutique-a", scope: "owner", action: "courier-save", id: k, nom: "Karim", mode_acces: "code", voir_montants: true, voir_articles: true, actif: true }, { token: "tokA" });
  r = await call({ slug: "boutique-a", scope: "courier", action: "tour" }, { token: sk });
  check(r.json.commandes[0].articles[0].nom === "Café" && !JSON.stringify(r.json).match(/SECRETPCS|prix/), "articles visibles une fois autorisés, sans prix unitaire ni PCS");

  console.log("3. Livreur : actions limitées à ses commandes");
  r = await call({ slug: "boutique-a", scope: "courier", action: "note", ref: "A3", texte: "x" }, { token: sk });
  check(r.status === 404, "note sur la commande d'un autre livreur refusée");
  r = await call({ slug: "boutique-a", scope: "courier", action: "mark", ref: "A3", etape: 3 }, { token: sk });
  check(r.status === 404, "changement de statut sur la commande d'un autre livreur refusé");
  r = await call({ slug: "boutique-a", scope: "courier", action: "mark", ref: "B1", etape: 3 }, { token: sk });
  check(r.status === 404, "commande d'une autre boutique introuvable");
  r = await call({ slug: "boutique-a", scope: "courier", action: "mark", ref: "A1", etape: 4 }, { token: sk });
  check(r.status === 409, "« livrée » avant « parti » refusé");
  r = await call({ slug: "boutique-a", scope: "courier", action: "mark", ref: "A1", etape: 2 }, { token: sk });
  check(r.status === 400, "le livreur ne peut marquer que 3 ou 4");
  r = await call({ slug: "boutique-a", scope: "courier", action: "mark", ref: "A1", etape: 3 }, { token: sk });
  check(r.status === 200 && table("tenant_orders").find(o => o.ref === "A1").statut === "expediee", "« Partir » : statut expediee enregistré");
  r = await call({ slug: "boutique-a", scope: "courier", action: "mark", ref: "A1", etape: 4 }, { token: sk });
  check(r.status === 200 && table("tenant_orders").find(o => o.ref === "A1").statut === "livree", "« Livrée » enregistrée");
  r = await call({ slug: "boutique-b", scope: "courier", action: "tour" }, { token: sk });
  check(r.status === 401, "une session de la boutique A est inutilisable sur la boutique B");

  console.log("4. Notes vers le client");
  r = await call({ slug: "boutique-a", scope: "courier", action: "note", ref: "A2", texte: "Je suis en bas de chez vous" }, { token: sk });
  await call({ slug: "boutique-a", scope: "courier", action: "note", ref: "A2", texte: "Deuxième message" }, { token: sk });
  const notes = table("tenant_order_notes");
  check(r.status === 200 && notes.length === 2 && notes.every(n => n.courier_id === k && n.order_id === o2.id && n.boutique_id === A), "notes enregistrées avec la bonne commande, le bon livreur (session) et la bonne boutique");
  r = await call({ slug: "boutique-a", scope: "courier", action: "note", ref: "A2", texte: "   " }, { token: sk });
  check(r.status === 400, "note vide refusée");
  r = await call({ slug: "boutique-a", scope: "public", action: "tracking-notes", ref: "A2", token: suiviTok });
  check(r.status === 200 && r.json.notes.length === 2 && r.json.notes[0].livreur === "Karim" && !JSON.stringify(r.json).includes(k), "le suivi client lit l'historique avec son jeton, sans identifiant interne");
  r = await call({ slug: "boutique-a", scope: "public", action: "tracking-notes", ref: "A2", token: "faux-jeton-faux-jeton-faux" });
  check(r.status === 404, "mauvais jeton de suivi : refusé");
  r = await call({ slug: "boutique-b", scope: "public", action: "tracking-notes", ref: "A2", token: suiviTok });
  check(r.status === 404, "le suivi d'une commande ne s'ouvre pas via une autre boutique");

  console.log("5. Modes d'accès : mot de passe, lien à usage unique, désactivation");
  r = await call({ slug: "boutique-a", scope: "courier", action: "login", secret: pwd });
  check(r.status === 200 && r.json.livreur === "Léa", "connexion par mot de passe généré");
  const sLea = r.json.session;
  r = await call({ slug: "boutique-a", scope: "owner", action: "courier-save", nom: "Temp", mode_acces: "link" }, { token: "tokA" });
  const lien = r.json.secret, tmp = r.json.livreur.id;
  check(lien.length === 40 && r.json.livreur.lien_expire_le, "lien personnel généré avec expiration");
  r = await call({ slug: "boutique-a", scope: "courier", action: "login", secret: lien });
  check(r.status === 200, "premier usage du lien accepté");
  r = await call({ slug: "boutique-a", scope: "courier", action: "login", secret: lien });
  check(r.status === 401, "second usage du même lien refusé (usage unique)");
  r = await call({ slug: "boutique-a", scope: "owner", action: "courier-secret", id: tmp, mode_acces: "link" }, { token: "tokA" });
  const lien2 = r.json.secret;
  table("tenant_couriers").find(c => c.id === tmp).lien_expire_le = new Date(Date.now() - 1000).toISOString();
  r = await call({ slug: "boutique-a", scope: "courier", action: "login", secret: lien2 });
  check(r.status === 401, "lien expiré refusé");
  await call({ slug: "boutique-a", scope: "owner", action: "courier-save", id: lea, nom: "Léa", mode_acces: "password", actif: false }, { token: "tokA" });
  r = await call({ slug: "boutique-a", scope: "courier", action: "tour" }, { token: sLea });
  check(r.status === 401 || r.status === 403, "livreur désactivé : sa session ne fonctionne plus");
  r = await call({ slug: "boutique-a", scope: "courier", action: "login", secret: pwd });
  check(r.status === 401, "livreur désactivé : reconnexion impossible");
  r = await call({ slug: "boutique-a", scope: "owner", action: "courier-delete", id: k }, { token: "tokB" });
  check(r.status === 403, "un autre commerçant ne peut pas supprimer ce livreur");
  r = await call({ slug: "boutique-a", scope: "owner", action: "courier-delete", id: k }, { token: "tokA" });
  check(r.status === 409 && /Désactivez-le/.test(r.json.error), "un livreur avec affectations ou notes est conservé pour préserver l'historique");

  console.log("\n" + ok + " contrôles réussis, " + ko + " échec(s).");
  process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
