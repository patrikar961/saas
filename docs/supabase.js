/* =========================================================
   SHOPTAVITRINE — COUCHE SUPABASE
   Écrit à la main, sans bibliothèque : trois requêtes REST et
   un appel RPC suffisent, et la page reste légère pour un
   WebView Telegram.

   Principe de confiance :
   - le catalogue et les réglages sont en LECTURE PUBLIQUE
     (RLS "select" sur les lignes actives seulement) ;
   - tout le reste (créer une commande, avancer une étape,
     lire une commande, laisser un avis) passe par des
     fonctions RPC SECURITY DEFINER. Le navigateur n'écrit
     jamais directement dans une table.
   ========================================================= */
(function () {
  "use strict";

  var racine = "" + (String(URL_BASE).replace(/\/+$/, ""));
  var cle = "" + CLE_PUBLIQUE;
  /* V113 : C doit être CORNER69 (le code lit C.db.rpc et C.db.tables). Avec CORNER69.db,
     tout appel en ligne levait « Cannot read properties of undefined (reading 'rpc') ». */
  var C = CORNER69;
  var DEBUT_ESSAI = 30000;

  function vif(v) { return v !== null && v !== undefined && String(v).length > 0; }

  function entetes() {
    var h = { apikey: cle, "Content-Type": "application/json" };
    /* les anciennes clés « anon » sont des JWT et doivent
       aussi partir en Authorization ; les clés sb_publishable_
       n'en ont pas besoin. */
    if (cle.indexOf("eyJ") === 0) h.Authorization = "Bearer " + cle;
    return h;
  }

  function chrono() {
    var stop = window.AbortController ? new AbortController() : null;
    var minuteur = stop ? setTimeout(function () { stop.abort(); }, DEBUT_ESSAI) : null;
    return { stop: stop, finir: function () { if (minuteur) clearTimeout(minuteur); } };
  }

  function message(payload, statut) {
    if (payload && (payload.message || payload.hint || payload.details)) {
      return payload.message || payload.hint || payload.details;
    }
    if (statut === 401 || statut === 403) return "Accès refusé par la base (clé ou règles de sécurité).";
    if (statut === 404) return "Fonction ou table introuvable : le schéma SQL a-t-il été installé ?";
    return "Erreur " + statut;
  }

  function envoyer(methode, chemin, corps) {
    var c = chrono();
    return fetch(racine + chemin, {
      method: methode,
      headers: entetes(),
      body: corps === undefined ? undefined : JSON.stringify(corps),
      signal: c.stop ? c.stop.signal : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        c.finir();
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) {
          var err = new Error(message(d, r.status));
          err.statut = r.status;
          throw err;
        }
        return d;
      });
    }, function () {
      c.finir();
      throw new Error("Pas de réseau. Vérifiez la connexion, puis réessayez.");
    });
  }

  function table(nom, requete) {
    return envoyer("GET", "/rest/v1/" + nom + "?" + requete);
  }

  function rpc(nom, parametres) {
    return envoyer("POST", "/rest/v1/rpc/" + nom, parametres || {});
  }

  /* Réponse d'une RPC qui renvoie une ligne unique :
     PostgREST peut rendre un objet ou un tableau d'un objet. */
  function objet(d) {
    if (Array.isArray(d)) return d[0] || null;
    return d || null;
  }
  function tableau(d) {
    if (Array.isArray(d)) return d;
    return d ? [d] : [];
  }

  /* ---------------------------------------------------------
     Un identifiant public pour nos propres commandes.
     Sert de clé de suivi en mode démo, et à la boutique pour
     ne rien exposer de devinable.
     --------------------------------------------------------- */
  function jeton(n) {
    n = n || 16;
    var octets = new Uint8Array(n);
    if (!window.crypto || typeof window.crypto.getRandomValues !== "function") {
      throw new Error("Ce navigateur ne permet pas de générer un jeton de suivi sécurisé. Utilisez une connexion HTTPS à jour puis réessayez.");
    }
    window.crypto.getRandomValues(octets);
    var s = "", j;
    for (j = 0; j < octets.length; j++) s += ("0" + octets[j].toString(16)).slice(-2);
    return s;
  }

  var API = {
    enLigne: CORNER69_EN_LIGNE,
    jeton: jeton,

    /* --- Lecture du catalogue --------------------------------- */
    catalogue: function () {
      return table(C.db.tables.produits,
        "select=*&actif=eq.true&order=position.asc,id.asc"
      ).then(function (lignes) { return tableau(lignes); });
    },

    categories: function () {
      return table(C.db.tables.categories, "select=*&order=position.asc");
    },

    reglages: function () {
      return table(C.db.tables.reglages, "select=*&id=eq.boutique&limit=1")
        .then(function (lignes) { return objet(lignes); });
    },

    avis: function () {
      if (vif(C.db.rpc.avisListe)) {
        return rpc(C.db.rpc.avisListe, {}).then(tableau).then(function (l) {
          return l.length ? l : table(C.db.tables.avis, "select=*&publie=eq.true&order=cree_le.desc&limit=20").then(tableau);
        });
      }
      return table(C.db.tables.avis, "select=*&publie=eq.true&order=cree_le.desc&limit=20").then(tableau);
    },

    /* --- Écritures (toujours par RPC) ------------------------- */
    creerCommande: function (c) {
      var p = {
        p_articles: c.articles,
        p_client_nom: c.nom,
        p_client_tel: c.telephone,
        p_adresse: c.adresse,
        p_code_postal: c.codePostal || "",
        p_ville: c.ville || "",
        p_mode: c.mode,
        p_creneau: c.creneau || "",
        p_note: c.note || "",
        p_sous_total: c.sousTotal,
        p_frais: c.frais,
        p_total: c.total,
        p_paiement: c.paiement || "especes",
        p_code_parrain: c.codeParrain || "",
        p_contact_canal: c.contact || "",
        p_contact_valeur: c.contactValeur || ""
      };
      /* le client Telegram est envoyé par le WebView, jamais
         deviné par le serveur */
      if (c.telegram) p.p_telegram = c.telegram;
      return rpc(C.db.rpc.creerCommande, p).then(objet);
    },

    suivre: function (ref, contact) {
      return rpc(C.db.rpc.suivre, {
        p_ref: ref,
        p_contact: String(contact || "").trim()
      }).then(objet);
    },

    completer: function (ref, jetonSuivi, complement) {
      return rpc(C.db.rpc.completer, {
        p_ref: ref, p_jeton: jetonSuivi, p_complement: complement
      }).then(objet);
    },

    laisserAvis: function (note, auteur, texte, ref) {
      var p = { p_note: note, p_auteur: auteur, p_texte: texte };
      if (ref) p.p_ref = ref;
      return rpc(C.db.rpc.laisserAvis, p).then(objet);
    },

    etat: function () {
      return rpc(C.db.rpc.etat, {}).then(objet);
    },

    /* --- Gestion de la boutique (mot de passe vérifié en base) -- */
    gestionVerifier: function (mdp) {
      return rpc(C.db.rpc.gestionVerifier, { p_mot_de_passe: mdp }).then(objet);
    },

    gestionCommandes: function (mdp, filtre) {
      return rpc(C.db.rpc.gestionCommandes, {
        p_mot_de_passe: mdp, p_filtre: filtre || "toutes"
      }).then(objet);
    },

    gestionAvancer: function (mdp, ref, sens) {
      return rpc(C.db.rpc.gestionAvancer, {
        p_mot_de_passe: mdp, p_ref: ref, p_sens: sens || 1
      }).then(objet);
    },

    gestionEtape: function (mdp, ref, etape) {
      return rpc(C.db.rpc.gestionEtape, {
        p_mot_de_passe: mdp, p_ref: ref, p_etape: etape
      }).then(objet);
    },

    gestionStatut: function (mdp, ref, statut) {
      return rpc(C.db.rpc.gestionStatut, {
        p_mot_de_passe: mdp, p_ref: ref, p_statut: statut
      }).then(objet);
    },

    gestionRecap: function (mdp) {
      return rpc(C.db.rpc.gestionRecap, { p_mot_de_passe: mdp }).then(objet);
    },

    gestionAvis: function (mdp, id, publie) {
      return rpc(C.db.rpc.gestionAvis, {
        p_mot_de_passe: mdp, p_id: id, p_publie: publie
      }).then(objet);
    },

    gestionSupprimerCommande: function (mdp, ref) {
      return rpc(C.db.rpc.gestionSupprimerCommande, {
        p_mot_de_passe: mdp, p_ref: ref
      }).then(objet);
    },

    gestionProduitActif: function (mdp, id, actif) {
      return rpc(C.db.rpc.gestionProduitActif, {
        p_mot_de_passe: mdp, p_id: id, p_actif: actif
      }).then(objet);
    },

    gestionProduitStock: function (mdp, id, stock) {
      return rpc(C.db.rpc.gestionProduitStock, {
        p_mot_de_passe: mdp, p_id: id, p_stock: stock
      }).then(objet);
    },

    /* --- Espace livreur (code de tournée, jamais celui de la boutique) -- */
    livreurVerifier: function (code) {
      return rpc(C.db.rpc.livreurVerifier, { p_code: code }).then(objet);
    },

    livreurTournee: function (code) {
      return rpc(C.db.rpc.livreurTournee, { p_code: code }).then(objet);
    },

    livreurMarquer: function (code, ref, etape) {
      return rpc(C.db.rpc.livreurMarquer, {
        p_code: code, p_ref: ref, p_etape: etape
      }).then(objet);
    },

    /* --- Réglages du commerçant ------------------------------- */
    reglagesGestion: function (mdp) {
      return rpc(C.db.rpc.reglagesGestion, { p_mot_de_passe: mdp }).then(objet);
    },

    reglagesEcrire: function (c) {
      return rpc(C.db.rpc.reglagesEcrire, {
        p_mot_de_passe: c.p_mot_de_passe,
        p_reglages:  c.p_reglages  || {},
        p_contact:   c.p_contact   || {},
        p_notif:     c.p_notif     || {},
        p_livraison: c.p_livraison || {},
        p_infos:     c.p_infos     || {}
      }).then(objet);
    },

    changerMotDePasse: function (ancien, nouveau) {
      return rpc(C.db.rpc.changerMdp, {
        p_ancien: ancien, p_nouveau: nouveau
      }).then(objet);
    },

    /* --- Notifications ------------------------------------------
       Prêtes à brancher : appelées seulement quand la boutique est
       reliée à Supabase. En démonstration, app.js les contourne et
       ouvre WhatsApp ou Telegram directement. */
    notifierCommande: function (commande, texte) {
      if (!vif(C.db.rpc.notifierCommande)) return Promise.resolve(null);
      return rpc(C.db.rpc.notifierCommande, {
        p_ref: commande.ref,
        p_texte: texte || ""
      }).then(objet);
    },

    notifierClient: function (commande, cible, texte, canal) {
      if (!vif(C.db.rpc.notifierClient)) return Promise.resolve(null);
      return rpc(C.db.rpc.notifierClient, {
        p_ref: commande.ref,
        p_cible: cible || "",
        p_texte: texte || "",
        p_canal: canal || ""
      }).then(objet);
    },

    /* --- Modes de service --------------------------------------- */
    modesService: function () {
      return rpc(C.db.rpc.modesService, {}).then(objet);
    },

    gestionModesEcrire: function (mdp, m) {
      return rpc(C.db.rpc.gestionModesEcrire, {
        p_mot_de_passe: mdp,
        p_meetup: !!m.meetup,
        p_livraison: !!m.livraison,
        p_envoi: !!m.envoi,
        p_lieu_meetup: m.lieu_meetup || ""
      }).then(objet);
    },

    /* --- Parrainage -------------------------------------------- */
    monCodeParrain: function (telegram, telephone, nom) {
      return rpc(C.db.rpc.monCodeParrain, {
        p_telegram: telegram || "", p_telephone: telephone || "", p_nom: nom || ""
      }).then(objet);
    },

    verifierCodeParrain: function (code, contact, sousTotal) {
      return rpc(C.db.rpc.verifierCodeParrain, {
        p_code: code || "", p_contact: contact || "", p_sous_total: sousTotal || 0
      }).then(objet);
    },

    gestionParrainage: function (mdp) {
      return rpc(C.db.rpc.gestionParrainage, { p_mot_de_passe: mdp }).then(objet);
    },

    gestionParrainageEcrire: function (mdp, r) {
      return rpc(C.db.rpc.gestionParrainageEcrire, {
        p_mot_de_passe: mdp,
        p_actif: !!r.actif,
        p_type: r.type || "pct",
        p_parrain: Number(r.parrain) || 0,
        p_filleul: Number(r.filleul) || 0,
        p_minimum: Number(r.minimum) || 0,
        p_max_remise: Number(r.max_remise) || 0
      }).then(objet);
    },

    gestionParrainActif: function (mdp, code, actif) {
      return rpc(C.db.rpc.gestionParrainActif, {
        p_mot_de_passe: mdp, p_code: code, p_actif: actif
      }).then(objet);
    },

    /* --- Paiements -------------------------------------------- */
    declarerPaiement: function (ref, jeton, moyen, valeur) {
      return rpc(C.db.rpc.declarerPaiement, {
        p_ref: ref, p_jeton: jeton, p_moyen: moyen || "", p_valeur: valeur || ""
      }).then(objet);
    },

    validerPaiement: function (mdp, ref, recu) {
      return rpc(C.db.rpc.validerPaiement, {
        p_mot_de_passe: mdp, p_ref: ref, p_recu: recu !== false
      }).then(objet);
    },

    gestionPaiements: function (mdp) {
      return rpc(C.db.rpc.gestionPaiements, { p_mot_de_passe: mdp }).then(objet);
    },

    gestionCodesPcs: function (mdp, ref) {
      return rpc(C.db.rpc.gestionCodesPcs, {
        p_mot_de_passe: mdp, p_ref: ref
      }).then(objet);
    },

    notifierTest: function (mdp, whatsapp, telegram, email) {
      return rpc(C.db.rpc.notifierTest, {
        p_mot_de_passe: mdp,
        p_whatsapp: whatsapp || "",
        p_telegram: telegram || "",
        p_email: email || ""
      }).then(objet);
    }
  };

  window.Corner69API = API;
})();
