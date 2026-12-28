/* =========================================================
   SHOPTAVITRINE — SERVEUR SIMULÉ DE LA DÉMONSTRATION LOCALE
   La démo utilise la VRAIE console commerçant du produit
   (tenant-central-gestion.js). Ce fichier répond à sa place aux
   appels serveur, dans le navigateur, avec les données de la
   démonstration (les mêmes que la vitrine et la page livreur).

   Règles :
   - ne s'active QUE dans la démo locale (CORNER69_TENANT.localDemo) ;
   - aucun appel réseau, aucun secret, aucune donnée ne quitte l'appareil ;
   - ce qui enverrait un vrai message (Telegram) est refusé avec une
     explication : la démo ne prétend jamais avoir envoyé quelque chose.
   ========================================================= */
(function () {
  "use strict";
  var T = window.CORNER69_TENANT || {};
  if (!T.localDemo) return;

  var BASE = "https://demo.shoptavitrine.local";
  window.CORNER69_TENANT_CONFIG = Object.assign({}, window.CORNER69_TENANT_CONFIG || {}, { centralUrl: BASE, centralPublishableKey: "demo" });
  window.STV_DEMO = { actif: true };

  var K = {
    commandes: "corner69.commandes.demo", produits: "corner69.produits.perso", categories: "corner69.categories.perso",
    reglages: "corner69.reglages.demo", livreurs: "corner69.livreurs.perso", assign: "corner69.assignations",
    ordre: "corner69.ordre.tournee", notes: "corner69.notes.client", avis: "corner69.avis.demo",
    avisAttente: "corner69.avis.attente", records: "corner69.demo.records.", telegram: "corner69.demo.telegram",
    mdp: "corner69.gestion.mdp", rdv: "corner69.rdv.demo", verifies: "corner69.clients.verifies", theme: "corner69.theme", layout: "corner69.catalogue.layout", dash: "corner69.dashboard.layout"
  };
  /* Nom affiché dans la console : celui des Réglages de la démo, sinon celui du catalogue de démo. */
  function nomDemo() {
    var r = null; try { r = JSON.parse(localStorage.getItem("corner69.reglages.demo")); } catch (e) {}
    return (r && typeof r.nom === "string" && r.nom.trim()) || (window.CORNER69_REGLAGES && window.CORNER69_REGLAGES.nom) || T.nom;
  }
  T.nom = nomDemo();
  function lire(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function maintenant() { return new Date().toISOString(); }
  function rep(corps, statut) {
    return Promise.resolve(new Response(JSON.stringify(corps), { status: statut || 200, headers: { "Content-Type": "application/json" } }));
  }
  function refus(texte, statut) { return rep({ ok: false, error: texte }, statut || 409); }

  /* ---------- Commandes : format démo ⇄ format produit ---------- */
  var ETAPE = { en_cours: 0, confirmee: 1, preparee: 2, expediee: 3, livree: 4 };
  function versProduit(ref, e) {
    /* L'étape (0 à 4) est la référence commune de la vitrine et de la page livreur de démo. */
    var statut = e.statut === "annulee" || e.statut === "archivee" ? e.statut
      : ["en_cours", "confirmee", "preparee", "expediee", "livree"][Math.max(0, Math.min(4, Number(e.etape || 0)))];
    return {
      id: ref, ref: ref, statut: statut, cree_le: e.cree_le, maj_le: e.maj_le || e.cree_le,
      client: {
        nom: e.client_nom || "", tel: e.client_tel || "", adresse: e.mode === "meetup" ? "Retrait sur place" : (e.adresse || ""),
        code_postal: e.code_postal || "", ville: e.ville || "", mode: e.mode || "livraison", creneau: e.creneau || "", note: e.note || "",
        contact_canal: e.contact_canal || e.contact || "", contact_valeur: e.contact_valeur || "",
        paiement: e.paiement || "especes", paye_etat: e.paye_etat || "attendu",
        codes_pcs_declares: !!e.codes_pcs, hash_crypto: e.hash_crypto || "", ref_virement: e.ref_virement || "",
        metier: e.metier && typeof e.metier === "object" ? e.metier : undefined,
        verification: e.verification || undefined
      },
      lignes: (e.articles || []).map(function (a) { return { id: a.id, nom: a.nom, option_nom: a.option || "", prix: Number(a.prix) || 0, qte: Number(a.qte) || 1 }; }),
      totaux: { sous_total: Number(e.sous_total) || 0, frais: Number(e.frais) || 0, remise: Number(e.remise_parrainage) || 0, total: Number(e.total) || 0 }
    };
  }
  /* Mêmes transitions que le serveur réel (tenant_business_order_set_status_atomic_v99). */
  function transitionPermise(de, vers) {
    if (de === vers) return true;
    var ok = { en_cours: ["confirmee", "annulee"], confirmee: ["preparee", "annulee"], preparee: ["expediee", "annulee"],
      expediee: ["livree", "annulee"], livree: ["archivee"], annulee: ["archivee"] };
    return (ok[de] || []).indexOf(vers) !== -1;
  }

  /* ---------- Catalogue : format démo ⇄ format produit ---------- */
  function produitsDemo() {
    var perso = lire(K.produits, null);
    /* V181 : un catalogue vidé par le commerçant reste vide (null = jamais modifié → catalogue de démo). */
    return (Array.isArray(perso) ? perso : (window.CORNER69_PRODUITS || [])).slice();
  }
  function produitVersProduit(p) {
    return {
      id: p.id, nom: p.nom, rayon: p.rayon || "divers", prix: Number(p.prix) || 0, actif: p.actif !== false,
      stock: { etat: p.stock === "rupture" ? "rupture" : "disponible" },
      contenu: { description: p.description || "", emoji: p.emoji || "", format: p.format || "", badge: p.badge && p.badge !== "Nouveau" ? p.badge : "", nouveau: p.badge === "Nouveau" ? true : undefined, marque: p.marque || "", arrivage_date: p.arrivage || p.arrivage_date || "",
        options_label: p.options_label || undefined, /* V295 : le nom de la variante était perdu dans la démo */
        options: (p.options || []).map(function (o) { return { id: String(o.id), nom: o.nom, prix: Number(o.prix) || 0 }; }),
        media_gallery: (p.medias || p.media_gallery || []).filter(function (m) { return m && m.url; }),
        rdv: p.rdv && p.rdv.actif === true ? { actif: true, duree: Number(p.rdv.duree) || 30 } : undefined },
      cree_le: p.cree_le || "", maj_le: p.maj_le || ""
    };
  }
  function produitVersDemo(d, ancien) {
    var c = d.contenu || {}, s = d.stock || {};
    return Object.assign({}, ancien || {}, {
      id: d.id, nom: d.nom, rayon: d.rayon || "divers", prix: Number(d.prix) || 0, actif: d.actif !== false,
      stock: s.etat === "rupture" ? "rupture" : "disponible",
      description: c.description || "", emoji: c.emoji || (ancien && ancien.emoji) || "🛒", format: c.format || "", /* V314 : case « Nouveau » de la gestion */ badge: c.nouveau === true ? "Nouveau" : (c.badge && c.badge !== "Nouveau" ? c.badge : ""), marque: c.marque || "", arrivage: c.arrivage_date || "",
      options_label: c.options_label ? String(c.options_label).slice(0, 40) : undefined,
      options: (c.options || []).map(function (o) { return { id: String(o.id), nom: o.nom, prix: Number(o.prix) || 0 }; }),
      medias: c.media_gallery || [], maj_le: maintenant(),
      rdv: c.rdv && c.rdv.actif === true ? { actif: true, duree: Math.min(480, Math.max(5, Number(c.rdv.duree) || 30)) } : undefined
    });
  }
  function categoriesDemo() {
    var perso = lire(K.categories, null);
    return (Array.isArray(perso) ? perso : (window.CORNER69_CATEGORIES || [])).slice();
  }

  /* ---------- Réglages : mêmes clés que le produit, plus les raccourcis lus par la vitrine de démo ---------- */
  function reglagesDemo() {
    var r = lire(K.reglages, null);
    /* V181 : ancien nom de démonstration resté sur certains téléphones, remplacé par le nom actuel. */
    if (r && /^\s*corner\s*69\s*$/i.test(String(r.nom || ""))) { r.nom = "ShopTavitrine"; ecrire(K.reglages, r); }
    if (r) return r;
    var base = (window.CORNER69 && window.CORNER69.identite) || window.CORNER69_REGLAGES || {};
    return JSON.parse(JSON.stringify({ nom: base.nom || "", slogan: base.slogan || "", baseline: base.baseline || "", accroche: base.accroche || "",
      theme: lire(K.theme, base.theme || ""), livraison: base.livraison || {}, infos: base.infos || {}, contact: base.contact || [],
      modes: base.modes || { meetup: true, livraison: true }, parrainage: base.parrainage || { actif: false } }));
  }
  function enregistrerReglages(d) {
    d = JSON.parse(JSON.stringify(d || {}));
    d.infos = d.infos || {};
    if (d.catalogue_layout) { d.infos.catalogue_layout = d.catalogue_layout; ecrire(K.layout, d.catalogue_layout); }
    if (d.dashboard_layout) { d.infos.dashboard_layout = d.dashboard_layout; ecrire(K.dash, d.dashboard_layout); }
    if (d.theme) ecrire(K.theme, d.theme);
    ecrire(K.reglages, d);
    T.nom = nomDemo();
    /* Studio visuel : la vitrine de démo lit le design de chaque modèle dans sa mémoire, comme le
       ferait la vitrine en ligne après lecture des réglages (un design retiré disparaît aussi). */
    try {
      var designs = d.infos.template_designs && typeof d.infos.template_designs === "object" ? d.infos.template_designs : {};
      Object.keys(designs).forEach(function (id) { if (id && designs[id] && typeof designs[id] === "object") localStorage.setItem("corner69.template.design.v1." + id, JSON.stringify(designs[id])); });
      var tid = d.infos.template_id;
      if (tid && !designs[tid]) localStorage.removeItem("corner69.template.design.v1." + tid);
    } catch (e) {}
    /* Préchargeur : la vitrine de démo le lit dans sa mémoire (comme une visite suivante). */
    try {
      var cle = "stv.prechargeur." + (new URLSearchParams(location.search).get("boutique") || T.slug || "").toLowerCase();
      var p = d.prechargeur;
      if (p && p.actif === true && window.STVPrechargeur) {
        var cfg = window.STVPrechargeur.normaliser(Object.assign({}, p, { image: p.image && p.image.url ? p.image.url : "" }));
        localStorage.setItem(cle, JSON.stringify({ cfg: cfg, nom: d.nom || T.nom || "" }));
      } else localStorage.removeItem(cle);
    } catch (e) {}
    return d;
  }

  /* ---------- Livreurs : la page livreur de démo se connecte avec le code ---------- */
  function livreursDemo() {
    var l = lire(K.livreurs, null);
    return l && l.length ? l : [{ code: "1234", nom: "Livreur", actif: true, vehicule: "Scooter", voir_montants: true, voir_articles: true }];
  }
  function idLivreur(l) { return l.id || ("demo-" + l.code); }
  function livreurPublic(l) {
    return { id: idLivreur(l), nom: l.nom, vehicule: l.vehicule || "", mode_acces: "code", actif: l.actif !== false,
      voir_montants: l.voir_montants === true, voir_articles: l.voir_articles === true, lien_expire_le: null, lien_utilise_le: null };
  }
  function nouveauCode(liste) {
    var pris = liste.map(function (x) { return String(x.code); }), c;
    do { c = String(Math.floor(100000 + Math.random() * 900000)); } while (pris.indexOf(c) !== -1);
    return c;
  }

  /* ---------- Avis : publiés (vitrine) et en attente de relecture ---------- */
  function avisListe() {
    var pub = lire(K.avis, []) || [], att = lire(K.avisAttente, []) || [];
    function item(a, statut, i) {
      var id = a.id || ((statut === "publie" ? "p" : "a") + "-" + i + "-" + String(a.cree_le || "").replace(/\D/g, "").slice(-8));
      return { id: id, donnees: { auteur: a.auteur || "Client", note: Number(a.note) || 5, texte: a.texte || "", statut: statut, ref: a.ref || "" }, cree_le: a.cree_le, maj_le: a.cree_le };
    }
    return pub.map(function (a, i) { return item(a, "publie", i); }).concat(att.map(function (a, i) { return item(a, "en_attente", i); }));
  }

  /* ---------- Fonctions métier ---------- */
  function business(b) {
    var res = b.resource, act = b.action, d = b.data || {};
    if (res === "orders") {
      var loc = lire(K.commandes, {}) || {};
      if (act === "list") {
        var items = Object.keys(loc).map(function (r) { return versProduit(r, loc[r] || {}); })
          .sort(function (a, b2) { return String(b2.cree_le).localeCompare(String(a.cree_le)); });
        return rep({ items: items });
      }
      /* V280 : statistiques (sans données personnelles) et sauvegarde complète, comme le serveur. */
      if (act === "stats" || act === "export") {
        var toutes = Object.keys(loc).map(function (r) { return versProduit(r, loc[r] || {}); })
          .sort(function (a, b2) { return String(b2.cree_le).localeCompare(String(a.cree_le)); });
        if (act === "export") return rep({ boutique: { slug: "demo", nom: (reglagesDemo() || {}).nom || "" }, exporte_le: maintenant(), commandes: toutes,
          produits: produitsDemo().map(produitVersProduit), categories: categoriesDemo(), reglages: reglagesDemo(), complet: true });
        var jours = Math.min(800, Math.max(1, Math.floor(Number(d.jours) || 30))), depuis = Date.now() - jours * 86400000;
        return rep({ jours: jours, complet: true, items: toutes.filter(function (o) { return Date.parse(o.cree_le) >= depuis; }).map(function (o) {
          var c = o.client || {}, t = o.totaux || {}, cle = String(c.tel || c.nom || "").toLowerCase().replace(/\s/g, "");
          var h = 0; for (var k = 0; k < cle.length; k++) h = (h * 31 + cle.charCodeAt(k)) >>> 0;
          return { ref: o.ref, statut: o.statut, cree_le: o.cree_le, mode: String(c.mode || ""), total: Number(t.total) || 0, client: cle ? ("d" + h.toString(16)) : "",
            lignes: (o.lignes || []).map(function (l) { return { nom: l.nom || "", qte: Number(l.qte || l.quantite) || 1, prix: Number(l.prix) || 0 }; }) };
        }) });
      }
      var e = loc[b.id];
      if (!e) return refus("Commande introuvable dans cette boutique.", 404);
      var actuel = versProduit(b.id, e);
      if (act === "set-status") {
        var vers = String(d.statut || "");
        if (!transitionPermise(actuel.statut, vers)) return refus("Transition refusée : " + actuel.statut + " → " + vers + ". Suivez les étapes de traitement dans l'ordre.");
        if (vers === "expediee" && e.mode === "envoi" && e.paye_etat !== "recu") return refus("Paiement non reçu : validez d'abord la réception des fonds avant d'expédier un envoi.");
        if (e.verification === "a_faire" && ["annulee", "archivee", "en_cours"].indexOf(vers) === -1) return refus("Nouveau client : vérifiez d'abord son identité (pièce d'identité et selfie vidéo) avant de confirmer.");
        e.statut = vers; if (ETAPE[vers] !== undefined) e.etape = ETAPE[vers]; e.maj_le = maintenant();
        loc[b.id] = e; ecrire(K.commandes, loc);
        return rep({ item: { id: b.id, ref: b.id, statut: vers, maj_le: e.maj_le } });
      }
      if (act === "set-payment") {
        if (e.mode !== "envoi") return refus("Seules les commandes d'envoi se valident ainsi.");
        e.paye_etat = d.recu === true ? "recu" : "declare"; e.maj_le = maintenant(); loc[b.id] = e; ecrire(K.commandes, loc);
        return rep({ paye_etat: e.paye_etat });
      }
      if (act === "pcs-codes") return e.codes_pcs ? rep({ codes: String(e.codes_pcs) }) : refus("Aucun coupon PCS pour cette commande.", 404);
      /* V172 : même règle que le serveur — le client vérifié est mémorisé (par numéro) pour cette boutique. */
      if (act === "verif-client") {
        if (e.verification !== "a_faire") return refus("Cette commande n'attend pas de vérification. Actualisez la liste.");
        e.verification = d.verifie === true ? "verifiee" : "refusee"; e.maj_le = maintenant();
        if (d.verifie === true) {
          var verifies = lire(K.verifies, []) || [], cle = String(e.client_tel || "").replace(/\D/g, "").slice(-9);
          if (cle.length === 9 && verifies.indexOf(cle) === -1) { verifies.push(cle); ecrire(K.verifies, verifies); }
        } else { e.statut = "annulee"; }
        loc[b.id] = e; ecrire(K.commandes, loc);
        return rep({ verification: e.verification });
      }
    }
    if (res === "products") {
      var liste = produitsDemo();
      if (act === "list") return rep({ items: liste.map(produitVersProduit) });
      if (act === "save") {
        var pid = b.id || d.id, i = liste.findIndex(function (p) { return p.id === pid; });
        if (!pid || !d.nom || !(Number(d.prix) >= 0)) return refus("Produit invalide : identifiant, nom et prix requis.", 400);
        var nv = produitVersDemo(Object.assign({}, d, { id: pid }), i >= 0 ? liste[i] : null);
        if (i >= 0) liste[i] = nv; else liste.push(nv);
        ecrire(K.produits, liste);
        return rep({ item: produitVersProduit(nv) });
      }
      if (act === "delete") { ecrire(K.produits, liste.filter(function (p) { return p.id !== b.id; })); return rep({ deleted: true }); }
    }
    if (res === "categories") {
      var cats = categoriesDemo();
      if (act === "list") return rep({ items: cats.map(function (c) { return { id: c.id, nom: c.nom, emoji: c.emoji || "", position: Number(c.position) || 0 }; }) });
      if (act === "save") {
        var cid = b.id || d.id, j = cats.findIndex(function (c) { return c.id === cid; });
        if (!cid || !d.nom) return refus("Catégorie invalide : identifiant et nom requis.", 400);
        var cat = { id: cid, nom: d.nom, emoji: d.emoji || "", position: Number(d.position) || 0 };
        if (j >= 0) cats[j] = cat; else cats.push(cat);
        ecrire(K.categories, cats); return rep({ item: cat });
      }
      if (act === "delete") { ecrire(K.categories, cats.filter(function (c) { return c.id !== b.id; })); return rep({ deleted: true }); }
    }
    if (res === "settings") {
      if (act === "get") return rep({ settings: { donnees: reglagesDemo(), version: 1, maj_le: null } });
      if (act === "save") return rep({ settings: { donnees: enregistrerReglages(d), version: 1, maj_le: maintenant() } });
    }
    if (res === "reviews") {
      if (act === "list") return rep({ items: avisListe() });
      var tous = avisListe(), cible = tous.filter(function (x) { return x.id === b.id; })[0];
      if (!cible) return refus("Enregistrement introuvable dans cette boutique.", 404);
      var reste = tous.filter(function (x) { return x.id !== b.id; });
      if (act === "save") reste.push({ id: cible.id, donnees: Object.assign({}, cible.donnees, d), cree_le: cible.cree_le });
      function brut(x) { return { id: x.id, auteur: x.donnees.auteur, note: x.donnees.note, texte: x.donnees.texte, ref: x.donnees.ref, cree_le: x.cree_le }; }
      ecrire(K.avis, reste.filter(function (x) { return x.donnees.statut === "publie"; }).map(brut));
      ecrire(K.avisAttente, reste.filter(function (x) { return x.donnees.statut !== "publie"; }).map(brut));
      return act === "save" ? rep({ item: { id: cible.id, donnees: Object.assign({}, cible.donnees, d) } }) : rep({ deleted: true });
    }
    if (res === "referrals") return rep({ items: [] });
    /* V171 : rendez-vous de démonstration (mêmes transitions que la base). */
    if (res === "bookings") {
      var rdvs = lire(K.rdv, []) || [];
      if (act === "list") return rep({ items: rdvs.slice().sort(function (a, b) { return String(a.debut).localeCompare(String(b.debut)); }) });
      if (act === "set-status") {
        var cibleR = rdvs.filter(function (x) { return x.id === b.id; })[0], st = d.statut;
        if (!cibleR) return refus("Rendez-vous introuvable dans cette boutique.", 404);
        var permis = (cibleR.statut === "demande" && ["confirmee", "annulee"].indexOf(st) !== -1) || (cibleR.statut === "confirmee" && ["terminee", "absent", "annulee"].indexOf(st) !== -1);
        if (!permis) return refus("Changement impossible depuis l'état actuel. Actualisez l'agenda.", 409);
        cibleR.statut = st; cibleR.maj_le = maintenant();
        if (st === "annulee") cibleR.client = Object.assign({}, cibleR.client, { annule_par: "boutique" });
        ecrire(K.rdv, rdvs); return rep({ item: cibleR });
      }
    }
    if (["drivers", "payments", "notifications"].indexOf(res) !== -1) {
      var recs = lire(K.records + res, []) || [];
      if (act === "list") return rep({ items: recs });
      var rid = b.id || d.id;
      if (act === "delete") { ecrire(K.records + res, recs.filter(function (x) { return x.id !== rid; })); return rep({ deleted: true }); }
      var it = { id: rid, donnees: d, cree_le: maintenant(), maj_le: maintenant() };
      ecrire(K.records + res, recs.filter(function (x) { return x.id !== rid; }).concat([it])); return rep({ item: it });
    }
    if (res === "telegram") {
      var tg = lire(K.telegram, { mode: "off", chat_id: "" });
      var vue = { mode: tg.mode, chat_id: tg.chat_id || "", token_enregistre: false, bot_username: "", partage_disponible: true, partage_bot: "Shopetavitrinebot", demo: true, garde: (tg && tg.garde) || {} };
      if (act === "get") return rep({ telegram: vue });
      if (act === "save") {
        if (d.bot_token) return refus("Démonstration : aucun token n’est enregistré ici. Dans votre vraie boutique, le token est chiffré sur le serveur.", 400);
        var chat = String(d.chat_id || "").trim().slice(0, 20);
        if (["off", "own", "shared"].indexOf(d.mode) === -1) return refus("Mode de notification invalide.", 400);
        /* Même règle que le vrai serveur : pas de nettoyage silencieux. */
        if (chat && !/^-?[0-9]{5,20}$/.test(chat)) return refus("L'identifiant de chat est un nombre (négatif pour un groupe).", 400);
        tg = { mode: d.mode, chat_id: chat, garde: d.garde && typeof d.garde === "object" ? { captcha: d.garde.captcha === true, canal: String(d.garde.canal || "").slice(0, 40), lien: String(d.garde.lien || "").slice(0, 100) } : (tg.garde || {}) };
        ecrire(K.telegram, tg); return rep({ telegram: Object.assign(vue, tg) });
      }
      if (act === "link-code") return refus("Démonstration : la liaison Telegram demande votre vraie boutique. En vrai, Telegram s’ouvre, vous touchez « Démarrer » et l’identifiant se remplit tout seul.");
      if (act === "test") return refus("Simulation : rien n’a été envoyé. Dans votre vraie boutique, ce bouton vous envoie un message de test sur Telegram.");
    }
    return refus("Action non disponible dans la démonstration.", 400);
  }

  function livreurs(b) {
    var act = b.action, liste = livreursDemo(), a = lire(K.assign, {}) || {}, ordre = lire(K.ordre, {}) || {};
    function trouver(id) { return liste.findIndex(function (l) { return idLivreur(l) === id; }); }
    if (act === "couriers-list") return rep({ ok: true, livreurs: liste.map(livreurPublic) });
    if (act === "courier-save" || act === "courier-secret") {
      var i = b.id ? trouver(b.id) : -1, code = "";
      if (b.id && i < 0) return refus("Livreur introuvable dans cette boutique.", 404);
      var l = i >= 0 ? liste[i] : { actif: true };
      if (act === "courier-save") {
        if (!String(b.nom || "").trim()) return refus("Indiquez un nom.", 400);
        Object.assign(l, { nom: String(b.nom).trim().slice(0, 80), vehicule: String(b.vehicule || "").slice(0, 60),
          voir_montants: b.voir_montants === true, voir_articles: b.voir_articles === true, actif: b.actif !== false });
        if (l.actif === false && i >= 0) Object.keys(a).forEach(function (r) { if (String(a[r]) === String(l.code)) delete a[r]; });
      }
      if (act === "courier-secret" || i < 0 || b.regenerer === true) {
        var voulu = String(b.code || "").trim();
        if (voulu && !/^\d{4,12}$/.test(voulu)) return refus("Le code livreur doit contenir 4 à 12 chiffres.", 400);
        if (voulu && liste.some(function (x, k) { return k !== i && String(x.code) === voulu; })) return refus("Ce code est déjà utilisé.", 409);
        code = voulu || nouveauCode(liste);
        if (i >= 0) Object.keys(a).forEach(function (r) { if (String(a[r]) === String(l.code)) a[r] = code; });
        l.code = code; l.id = l.id || ("demo-" + Date.now().toString(36));
      }
      if (i >= 0) liste[i] = l; else liste.push(l);
      ecrire(K.livreurs, liste); ecrire(K.assign, a);
      return rep({ ok: true, livreur: livreurPublic(l), secret: code || undefined });
    }
    if (act === "courier-delete") {
      var k = trouver(b.id); if (k < 0) return refus("Livreur introuvable.", 404);
      var codeL = String(liste[k].code);
      if (Object.keys(a).some(function (r) { return String(a[r]) === codeL; })) return refus("Ce livreur possède un historique. Désactivez-le plutôt que de le supprimer.", 409);
      liste.splice(k, 1); ecrire(K.livreurs, liste); return rep({ ok: true });
    }
    if (act === "tour-list") {
      var parCode = {}; liste.forEach(function (l) { parCode[String(l.code)] = idLivreur(l); });
      return rep({ ok: true, affectations: Object.keys(a).filter(function (r) { return parCode[String(a[r])]; })
        .map(function (r) { return { ref: r, courier_id: parCode[String(a[r])], position: Number(ordre[r]) + 1 || 1 }; }) });
    }
    if (act === "tour-set") {
      var loc = lire(K.commandes, {}) || {};
      for (var n = 0; n < (b.items || []).length; n++) {
        var it = b.items[n] || {}, ref = String(it.ref || "").toUpperCase();
        var refReel = Object.keys(loc).filter(function (r) { return r.toUpperCase() === ref; })[0];
        if (!refReel) return refus("Commande introuvable dans cette boutique : " + ref, 404);
        if (!it.courier_id) { delete a[refReel]; delete ordre[refReel]; continue; }
        var li = trouver(it.courier_id); if (li < 0 || liste[li].actif === false) return refus("Livreur inconnu dans cette boutique.", 404);
        if ((loc[refReel].mode || "livraison") !== "livraison") return refus("Seules les livraisons à domicile se mettent en tournée : " + refReel, 409);
        a[refReel] = String(liste[li].code); ordre[refReel] = Math.max(0, (Number(it.position) || 1) - 1);
      }
      ecrire(K.assign, a); ecrire(K.ordre, ordre);
      return rep({ ok: true, enregistres: (b.items || []).length, retires: 0 });
    }
    if (act === "notes-list") {
      var notes = (lire(K.notes, {}) || {})[b.ref] || [];
      return rep({ ok: true, notes: notes.map(function (x) { return { texte: x.texte, date: x.date, livreur: x.livreur || "Livreur" }; }) });
    }
    return refus("Action non disponible dans la démonstration.", 400);
  }

  function medias(form) {
    var action = form.get("action"), file = form.get("file");
    if (action === "delete") return rep({ deleted: true });
    if (!file || !file.type || !/^image\//.test(file.type)) return refus("Démonstration : seules les photos sont acceptées ici (les vidéos le sont dans votre vraie boutique).", 400);
    if (file.size > 1500000) return refus("Démonstration : photo limitée à 1,5 Mo sur cet appareil (sans limite gênante dans votre vraie boutique : les photos y sont réduites automatiquement).", 413);
    return new Promise(function (ok) {
      var fr = new FileReader();
      fr.onload = function () {
        ok(rep({ media: { type: "image", url: String(fr.result), path: "demo/" + Date.now().toString(36) + "/" + (file.name || "image"), name: file.name || "image" } }));
      };
      fr.onerror = function () { ok(refus("Lecture de la photo impossible.", 400)); };
      fr.readAsDataURL(file);
    });
  }

  function auth(chemin, corps) {
    if (chemin.indexOf("/auth/v1/token") === 0) {
      var mdp = String(corps.password || "").trim().toLowerCase();
      var perso = String(lire(K.mdp, "") || "").toLowerCase();
      if (mdp === "shoptavitrine" || mdp === "corner69" || (perso && mdp === perso)) {
        return rep({ access_token: "demo-" + Date.now().toString(36), token_type: "bearer", user: { id: "demo-commercant", email: corps.email || "demo@shoptavitrine.fr" } });
      }
      return rep({ error_code: "invalid_credentials", msg: "Invalid login credentials" }, 400);
    }
    if (chemin.indexOf("/auth/v1/recover") === 0) return rep({ error_code: "demo", msg: "Démonstration : aucun e-mail n'est envoyé. Le mot de passe de démonstration est « shoptavitrine »." }, 400);
    return rep({}, 200);
  }

  /* V187 : offre simulée — la démo montre la formule Complète (toutes les fonctions) ; aucun paiement possible en démo. */
  function abonnementDemo(corps) {
    if (corps.action === "etat") {
      var fin = new Date(Date.now() + 30 * 86400000).toISOString();
      return rep({ ok: true, offre: "complete", historique: false,
        abonnement: { statut: "active", offre_choisie: "complete", essai_fin: null, periode_fin: fin, installation_payee: true, client: false },
        reprise_sans_installation: false, ouverte: true, demandes: [],
        prix: { essentielle: 350, complete_installation: 450, complete_mois: 50, passage: 100, maintenance: 50 }, paiement_disponible: true });
    }
    return refus("Démonstration : aucun paiement n’est encaissé. Sur votre vraie boutique, ce bouton ouvre le paiement sécurisé.", 409);
  }
  var vraiFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (url, opts) {
    var u = String(url && url.url ? url.url : url);
    if (u.indexOf(BASE) !== 0) return vraiFetch(url, opts);
    opts = opts || {};
    var chemin = u.slice(BASE.length);
    try {
      if (chemin.indexOf("/functions/v1/tenant-media-api") === 0) return medias(opts.body);
      var corps = opts.body ? JSON.parse(opts.body) : {};
      if (chemin.indexOf("/auth/v1/") === 0) return auth(chemin, corps);
      if (chemin.indexOf("/functions/v1/tenant-owner-accept") === 0) return rep({ ok: true, accepted: 0 });
      if (chemin.indexOf("/functions/v1/tenant-business-api") === 0) return business(corps);
      if (chemin.indexOf("/functions/v1/tenant-courier-api") === 0) return livreurs(corps);
      if (chemin.indexOf("/functions/v1/platform-billing") === 0) return abonnementDemo(corps);
    } catch (e) { return refus("Démonstration : " + (e && e.message ? e.message : "erreur"), 500); }
    return refus("Service non disponible dans la démonstration.", 404);
  };
}());
