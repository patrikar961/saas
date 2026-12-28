/* =========================================================
   SHOPTAVITRINE V118 — VITRINE CENTRALE
   Remplace Corner69API (supabase.js, RPC historiques globales) par un client de
   l'Edge Function tenant-storefront-api, pour une boutique résolue en mode central.
   - Aucun boutique_id, prix, frais ni total n'est envoyé comme valeur de confiance :
     le serveur relit le catalogue, recalcule et décrémente le stock en SQL.
   - Une clé d'idempotence est conservée pendant la tentative : un double clic ou un
     timeout suivi d'un nouvel essai ne crée jamais deux commandes.
   - Le jeton de suivi (renvoyé une seule fois) reste dans ce navigateur ; le serveur
     n'en garde que le hash.
   Chargé AVANT app.js. Sans effet en démo locale.
   ========================================================= */
(function () {
  "use strict";
  var T = window.CORNER69_TENANT;
  var cfg = window.CORNER69_TENANT_CONFIG || {};
  if (!T || T.localDemo || !T.slug) return;
  var base = String(window.URL_BASE || cfg.centralUrl || "").replace(/\/+$/, "");
  var cle = String(window.CLE_PUBLIQUE || cfg.centralPublishableKey || "");
  if (!base || !cle) return;

  var CLE_JETONS = "corner69.central.suivi." + T.slug;
  var CLE_IDEM = "corner69.central.idem." + T.slug;

  function stockage(type) { try { return window[type]; } catch (e) { return null; } }
  function lireJson(s, k, defaut) { try { var v = s && s.getItem(k); return v ? JSON.parse(v) : defaut; } catch (e) { return defaut; } }
  function ecrireJson(s, k, v) { try { s.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function aleatoire(n) {
    var o = new Uint8Array(n);
    if (!window.crypto || typeof window.crypto.getRandomValues !== "function") {
      throw new Error("Ce navigateur ne permet pas de générer une clé de commande sécurisée. Utilisez un navigateur à jour en HTTPS.");
    }
    window.crypto.getRandomValues(o);
    var s = "";
    for (var i = 0; i < o.length; i++) s += ("0" + o[i].toString(16)).slice(-2);
    return s;
  }

  /* V190 : boutique d'exemple ShopTavitrine — on peut tout parcourir, mais rien n'est commandé ni réservé.
     Le serveur bloque aussi ces écritures (garde en base). */
  var EXEMPLE = T.exemple === true;
  var ACTIONS_EXEMPLE = ["create-order", "create-booking", "declare-payment", "leave-review"];
  function bandeauExemple() {
    if (!EXEMPLE || document.getElementById("stv-exemple")) return;
    var b = document.createElement("div");
    b.id = "stv-exemple"; b.setAttribute("role", "note");
    b.style.cssText = "position:sticky;top:0;z-index:9999;display:flex;align-items:center;justify-content:center;gap:10px;padding:6px 12px;background:#111;color:#fff;font:600 12.5px/1.25 system-ui,-apple-system,sans-serif;white-space:nowrap";
    b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>' +
      '<span style="overflow:hidden;text-overflow:ellipsis">Boutique d’exemple</span>' +
      '<a href="lancer.html#abonnement" title="Rien n’est vendu ici : créez votre propre boutique" target="_top" style="flex:none;color:#111;background:#b8ff45;border-radius:999px;padding:4px 11px;text-decoration:none;font-weight:800">Créer la mienne →</a>';
    document.body.insertBefore(b, document.body.firstChild);
  }
  if (EXEMPLE) { if (document.body) bandeauExemple(); else document.addEventListener("DOMContentLoaded", bandeauExemple); }

  function appeler(action, extra, essaisMax) {
    if (EXEMPLE && ACTIONS_EXEMPLE.indexOf(action) >= 0) {
      var ex = new Error("👀 Boutique d’exemple : rien n’est vendu ici. Créez votre propre boutique sur ShopTavitrine pour recevoir de vraies commandes.");
      ex.statut = 403; ex.raison = "exemple";
      return Promise.reject(ex);
    }
    var corps = { slug: T.slug, action: action };
    Object.keys(extra || {}).forEach(function (k) { corps[k] = extra[k]; });
    var essais = 0;
    function tenter() {
      var stop = window.AbortController ? new AbortController() : null;
      var minuteur = stop ? setTimeout(function () { stop.abort(); }, 20000) : null;
      return fetch(base + "/functions/v1/tenant-storefront-api", {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: cle },
        body: JSON.stringify(corps),
        signal: stop ? stop.signal : undefined
      }).then(function (r) {
        if (minuteur) clearTimeout(minuteur);
        return r.text().then(function (t) {
          var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {}
          if (r.status >= 500 && essais < essaisMax) { essais++; return pause(700 * essais).then(tenter); }
          if (!r.ok || !d || d.ok === false) {
            var err = new Error((d && d.error) || ("Erreur " + r.status));
            err.statut = r.status; err.raison = d && d.reason;
            throw err;
          }
          return d;
        });
      }, function () {
        if (minuteur) clearTimeout(minuteur);
        if (essais < essaisMax) { essais++; return pause(700 * essais).then(tenter); }
        var e = new Error("Connexion impossible. Vérifiez votre réseau puis réessayez.");
        e.reseau = true;
        throw e;
      });
    }
    return tenter();
  }

  /* ---------- Catalogue + réglages : une seule requête partagée ---------- */
  var cache = null;
  function charger(forcer) {
    if (cache && !forcer) return cache;
    cache = appeler("catalogue", {}, 2).then(function (d) {
      var cats = (d.categories || []).map(function (c) { return { id: c.id, nom: c.nom, emoji: c.emoji || "🛒", icon_url: c.icon_url || "", bg_color: c.bg_color || "#28221d" }; });
      /* La liste des rayons vient de la boutique, jamais du catalogue de démonstration. */
      window.CORNER69_CATEGORIES = cats;
      return d;
    });
    cache.catch(function () { cache = null; });
    return cache;
  }

  function produit(p, i) {
    var c = p.contenu || {};
    var toutes = Array.isArray(c.options) ? c.options : [];
    /* Conserver toutes les variantes : les variantes épuisées restent visibles
       dans la fiche et sont désactivées par app.js. */
    var options = toutes.filter(function (o) { return o && o.id !== undefined && o.id !== null; })
      .map(function (o) {
        return { id: String(o.id), nom: String(o.nom || ""), prix: Number(o.prix) || 0,
          stock: o.stock === "rupture" ? "rupture" : "disponible" };
      });
    var galerie = Array.isArray(c.media_gallery) ? c.media_gallery : [];
    return {
      id: p.id, nom: p.nom, rayon: p.rayon || "divers",
      emoji: c.emoji || "", format: c.format || "",
      prix: Number(p.prix) || 0,
      promo: null, /* le serveur facture le prix catalogue : aucune promo non portée côté serveur */
      stock: (p.stock === "rupture" || (toutes.length && !options.length)) ? "rupture" : "disponible",
      description: c.description || "",
      marque: String(c.marque || "").trim().slice(0, 40),
      /* V314 : case « Nouveau » cochée par le commerçant dans la fiche produit → badge « Nouveau » sur la carte
         et carrousel « Les nouveautés » (modèles Enseigne). */
      badge: c.nouveau === true ? "Nouveau" : "",
      arrivage: /^\d{4}-\d{2}-\d{2}$/.test(String(c.arrivage_date || "")) ? String(c.arrivage_date) : "",
      options_label: c.options_label || "Variante",
      options: options,
      medias: galerie.filter(function (m) { return m && m.type === "image" && typeof m.url === "string"; }).map(function (m) { return m.url; }),
      /* V239 : variante illustrée par chaque photo (même ordre que « medias »), vide si photo générale. */
      mediasOption: galerie.filter(function (m) { return m && m.type === "image" && typeof m.url === "string"; }).map(function (m) { return typeof m.option === "string" ? m.option : ""; }),
      video: (galerie.filter(function (m) { return m && m.type === "video" && typeof m.url === "string"; })[0] || {}).url || "",
      /* V171 : prestation sur rendez-vous */
      rdv: c.rdv && c.rdv.actif === true ? { actif: true, duree: Number(c.rdv.duree) || 30 } : null,
      position: i
    };
  }

  /* ---------- Suivi : jetons conservés localement ---------- */
  function jetons() { return lireJson(stockage("localStorage"), CLE_JETONS, {}) || {}; }
  function garderJeton(ref, jeton) {
    var j = jetons(); j[ref] = jeton;
    var refs = Object.keys(j);
    if (refs.length > 30) delete j[refs[0]];
    ecrireJson(stockage("localStorage"), CLE_JETONS, j);
  }

  function commandeVue(o, jeton) {
    var cl = o.client || {};
    var tot = o.totaux || {};
    return {
      ok: true, ref: o.ref, jeton: jeton, statut: o.statut, etape: Number(o.etape || 0),
      mode: cl.mode || "livraison", adresse: cl.adresse || "", code_postal: cl.code_postal || "", ville: cl.ville || "",
      creneau: cl.creneau || "", note: cl.note || "",
      paiement: cl.paiement || "especes", paye_etat: cl.paye_etat || "attendu",
      hash_crypto: cl.hash_crypto || "", ref_virement: cl.ref_virement || "", codes_pcs: cl.codes_pcs_declares ? "déclarés" : "",
      client_nom: cl.nom || "", client_tel: cl.tel || "", verification: cl.verification || "",
      contact_canal: cl.contact_canal || "", contact_valeur: cl.contact_valeur || "", contact: cl.contact_canal || "",
      sous_total: Number(tot.sous_total || 0), frais: Number(tot.frais || 0), total: Number(tot.total || 0),
      remise_parrainage: Number(tot.remise_parrainage || 0), remise_avoir: Number(tot.remise_avoir || 0),
      articles: (o.lignes || []).map(function (l) {
        return { id: l.id, nom: l.nom, option: l.option_nom || "", option_id: l.option || "", prix: Number(l.prix) || 0, qte: Number(l.qte) || 0 };
      }),
      cree_le: o.cree_le, maj_le: o.maj_le
    };
  }

  /* ---------- Idempotence : même panier + mêmes coordonnées = même clé ---------- */
  function cleIdempotence(signature) {
    var s = stockage("sessionStorage");
    var memo = lireJson(s, CLE_IDEM, null);
    if (memo && memo.sig === signature && Date.now() - memo.t < 15 * 60 * 1000) return memo.cle;
    var cleNeuve = "c69" + aleatoire(16);
    ecrireJson(s, CLE_IDEM, { sig: signature, cle: cleNeuve, t: Date.now() });
    return cleNeuve;
  }
  function oublierIdempotence() { try { stockage("sessionStorage").removeItem(CLE_IDEM); } catch (e) {} }

  var API = {
    enLigne: true,
    central: true,
    jeton: function (n) { return aleatoire(Math.max(8, n || 16)).slice(0, (n || 16) * 2); },

    catalogue: function () {
      return charger().then(function (d) { return (d.produits || []).map(produit); });
    },
    categories: function () { return charger().then(function (d) { return d.categories || []; }); },
    reglages: function () {
      return charger().then(function (d) {
        var r = Object.assign({}, d.reglages || {});
        /* V120 : le tableau de bord central enregistre la présentation du catalogue au premier niveau,
           la vitrine la lit dans infos : on aligne les deux. */
        if (typeof r.catalogue_layout === "string" && r.catalogue_layout) {
          r.infos = Object.assign({}, r.infos || {}, { catalogue_layout: r.catalogue_layout });
        }
        /* V120 : coordonnées de règlement des envois, lues par l'écran de paiement sous « reglement ». */
        r.reglement = { crypto_adresse: r.crypto_adresse || "", crypto_reseau: r.crypto_reseau || "", iban: r.iban || "", titulaire: r.titulaire || "" };
        return r;
      });
    },
    avis: function () { return charger().then(function (d) { return d.avis || []; }); },
    /* V121 : un avis se rattache à une commande LIVRÉE de cet appareil (jeton de suivi). */
    laisserAvis: function (note, auteur, texte) {
      var j = jetons(), refs = Object.keys(j).reverse().slice(0, 10), derniere = null;
      if (!refs.length) return Promise.reject(new Error("Vous pourrez donner votre avis une fois votre commande livrée."));
      function essai(i) {
        if (i >= refs.length) return Promise.reject(derniere || new Error("Vous pourrez donner votre avis une fois votre commande livrée."));
        return appeler("leave-review", { ref: refs[i], token: j[refs[i]], note: note, auteur: auteur, texte: texte }, 0).then(function (d) {
          cache = null; return { ok: true, message: d.message };
        }).catch(function (e) {
          if (e && (e.raison === "not_delivered" || e.raison === "already_reviewed" || e.raison === "not_found")) { if (!derniere || e.raison !== "not_delivered") derniere = e; return essai(i + 1); }
          throw e;
        });
      }
      return essai(0);
    },

    creerCommande: function (c) {
      var articles = (c.articles || []).map(function (a) {
        var opt = a.option_id && a.option_id !== "std" ? String(a.option_id) : "";
        return { id: a.id, option: opt, qte: Number(a.qte) };
      });
      var corps = {
        articles: articles, nom: c.nom, telephone: c.telephone, adresse: c.adresse,
        codePostal: c.codePostal || "", ville: c.ville || "", mode: c.mode,
        creneau: c.creneau || "", note: c.note || "", paiement: c.paiement || "especes",
        contact: c.contact || "", contactValeur: c.contactValeur || "",
        codeParrain: c.codeParrain || ""
      };
      /* Parcours par métier : réponses aux questions de la boutique (offrir, date, allergies, personnalisation). */
      if (c.metier && typeof c.metier === "object") corps.metier = c.metier;
      corps.idem_key = cleIdempotence(JSON.stringify(corps));
      /* Pas de nouvelle tentative automatique sur 5xx : le serveur est idempotent,
         mais l'utilisateur garde la main et la même clé en cas de nouvel essai. */
      return appeler("create-order", corps, 0).then(function (d) {
        garderJeton(d.ref, d.jeton);
        oublierIdempotence();
        cache = null; /* le stock a bougé */
        return { ref: d.ref, jeton: d.jeton, suivi_jeton: d.jeton, etape: 0, statut: d.statut,
                 total: d.total, frais: d.frais, sous_total: d.sous_total, remise_parrainage: Number(d.remise || 0), remise_avoir: Number(d.remise_avoir || 0), cree_le: new Date().toISOString(),
                 verification: d.verification === "a_faire" ? "a_faire" : undefined /* V230 : avant, l’indication était perdue ici */ };
      });
    },

    suivre: function (ref, contact) {
      var jeton = jetons()[String(ref || "").toUpperCase()] || jetons()[ref];
      if (!jeton) {
        /* V126 : autre appareil : référence + téléphone de la commande, lecture seule (pas d'avis ni de déclaration de paiement). */
        var R = String(ref || "").toUpperCase(), CLE_TEL = "corner69.central.suivi.tel." + T.slug;
        var memo = lireJson(stockage("localStorage"), CLE_TEL, {}) || {};
        var tel = memo[R] || contact || "";
        if (!tel) return Promise.resolve(null);
        return appeler("track-by-phone", { ref: R, telephone: tel }, 1).then(function (d) {
          memo[R] = tel; ecrireJson(stockage("localStorage"), CLE_TEL, memo);
          var v = commandeVue(d.commande, ""); v.lecture_seule = true; return v;
        }).catch(function (e) { if (e && (e.statut === 404 || e.statut === 400)) return null; throw e; });
      }
      return appeler("track", { ref: String(ref).toUpperCase(), token: jeton }, 2).then(function (d) {
        return commandeVue(d.commande, jeton);
      }).catch(function (e) { if (e && e.statut === 404) return null; throw e; });
    },

    /* V120 : déclaration du règlement d'un envoi (hash crypto, codes PCS, référence de virement). */
    declarerPaiement: function (ref, jeton, moyen, valeur) {
      var t = jeton || jetons()[String(ref || "").toUpperCase()] || "";
      return appeler("declare-payment", { ref: String(ref || "").toUpperCase(), token: t, moyen: moyen || "", valeur: valeur || "" }, 0)
        .then(function (d) { return { ok: true, etat: d.etat, message: d.message }; });
    },
    /* V124 : le code se crée côté serveur à partir d'une commande de cet appareil (référence + jeton). */
    monCodeParrain: function () {
      var j = jetons(), refs = Object.keys(j).reverse().slice(0, 5);
      var attente = { ok: true, code: "À VENIR", filleuls: 0, gains: 0, attente: true };
      function essai(i) {
        if (i >= refs.length) return Promise.resolve(attente);
        return appeler("my-referral", { ref: refs[i], token: j[refs[i]] }, 0).then(function (d) {
          return { ok: true, code: d.code, filleuls: d.filleuls, en_attente: d.en_attente, gains: d.gains, avoir: Number(d.avoir || 0), avoir_expire_le: d.avoir_expire_le || null, avoir_expirant: Number(d.avoir_expirant || 0) };
        }).catch(function () { return essai(i + 1); });
      }
      return essai(0);
    },
    verifierCodeParrain: function (code, tel, total) {
      return appeler("verify-referral", { code: code, telephone: tel || "", sous_total: Number(total) || 0 }, 0).then(function (d) {
        return d && d.ok ? { ok: true, remise: d.remise } : { ok: false, erreur: (d && d.erreur) || "Code refusé." };
      }).catch(function (e) { return { ok: false, erreur: (e && e.message) || "Vérification impossible." }; });
    },
    /* V171 : rendez-vous (créneaux, réservation idempotente, suivi et annulation par référence + jeton). */
    creneaux: function (prestationId, jour) {
      return appeler("booking-slots", { prestation: prestationId, jour: jour }, 1);
    },
    reserver: function (c) {
      var corps = { prestation: c.prestation, jour: c.jour, heure: c.heure, nom: c.nom, telephone: c.telephone,
        contact: c.contact || "", contactValeur: c.contactValeur || "", note: c.note || "" };
      corps.idem_key = cleIdempotence("rdv:" + JSON.stringify(corps));
      return appeler("create-booking", corps, 0).then(function (d) { oublierIdempotence(); return d; });
    },
    suivreRdv: function (ref, jeton) { return appeler("track-booking", { ref: ref, token: jeton }, 1); },
    annulerRdv: function (ref, jeton) { return appeler("cancel-booking", { ref: ref, token: jeton }, 0); },
    notifierCommande: function () { return Promise.resolve(null); },
    notifierClient: function () { return Promise.resolve(null); }
  };

  window.Corner69API = API;
})();
