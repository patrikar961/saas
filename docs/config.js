/* =========================================================
   CORNER69 — CONFIGURATION
   Le seul fichier à ouvrir pour brancher la boutique.

   Deux modes, automatiques :
   - url + cle vides  ->  DÉMO LOCALE. Tout vit dans le
     navigateur (localStorage), commandes et suivi compris.
     C'est ce que voit un visiteur qui ouvre la page sans rien
     configurer. Rien ne casse, rien n'est envoyé.
   - runtime central validé -> MODE RÉEL. Le catalogue, les commandes,
     avis et le suivi utiliseront les RPC tenant-aware du projet central.

   ---------------------------------------------------------
   CE QUI VA ICI ET CE QUI N'Y VA JAMAIS
   La clé « publishable » (sb_publishable_…) est PUBLIQUE par
   nature : elle est faite pour vivre dans une page web, et
   les règles de sécurité (RLS + RPC) décident de ce qu'elle
   peut faire. Elle est donc à sa place ici.
   N'y mettez JAMAIS la clé « secret » / « service_role », ni
   le jeton du bot Telegram : ils contournent toutes les
   règles. Le jeton Telegram reste dans les secrets Supabase,
   côté Edge Function.
   ---------------------------------------------------------
   ========================================================= */

var _C69_CENTRAL = window.CORNER69_TENANT_CONFIG || {};
var _C69_REMOTE_TENANT = !!(window.CORNER69_TENANT && !window.CORNER69_TENANT.localDemo);
var URL_BASE = _C69_REMOTE_TENANT ? (_C69_CENTRAL.centralUrl || "") : ""; /* projet central unique */
var CLE_PUBLIQUE = _C69_REMOTE_TENANT ? (_C69_CENTRAL.centralPublishableKey || "") : ""; /* clé publishable centrale uniquement */

var CORNER69 = {

  /* Identité affichée. Ces valeurs ne servent qu'au premier
     lancement : ensuite elles viennent de la table reglages. */
  identite: CORNER69_REGLAGES,

  /* Lien d’aide ouvert par « Trouver mon identifiant » dans les réglages.
     Remplaçable par ton propre bot d’aide si tu en crées un. */
  telegramIdHelpUrl: "https://t.me/userinfobot",

  /* Tables et fonctions attendues dans Supabase.
     Les noms des colonnes historiques viennent de supabase/schema.sql ;
   les RPC doivent être migrées tenant-aware avant toute activation multi-boutique. */
  db: {
    tables: {
      produits:   "produits",
      categories: "categories",
      commandes:  "commandes",
      avis:       "avis",
      reglages:   "reglages"
    },
    rpc: {
      catalogue:        "catalogue_public",
      reglages:         "reglages_lire",
      avisListe:        "avis_publics",
      laisserAvis:      "laisser_avis",
      creerCommande:    "creer_commande",
      suivre:           "suivre_commande",
      completer:        "completer_commande",
      etat:             "etat_boutique",
      /* gestion — réservées à l'espace gestion (mot de passe) */
      gestionVerifier:         "gestion_verifier",
      gestionCommandes:        "gestion_commandes",
      gestionAvancer:          "gestion_avancer",
      gestionEtape:            "gestion_etape",
      gestionStatut:           "gestion_statut",
      gestionRecap:            "gestion_recap",
      gestionAvis:             "gestion_avis",
      gestionSupprimerCommande:"gestion_supprimer_commande",
      gestionProduitActif:     "gestion_produit_actif",
      gestionProduitStock:     "gestion_produit_stock",
      /* livreur — accès limité à la tournée du jour */
      livreurVerifier:         "livreur_verifier",
      livreurTournee:          "livreur_tournee",
      livreurMarquer:          "livreur_marquer",
      /* réglages du commerçant */
      reglagesGestion:         "gestion_reglages",
      reglagesEcrire:          "gestion_reglages_ecrire",
      changerMdp:              "gestion_changer_mot_de_passe",
      notifierTest:            "gestion_notifier_test",
      /* paiements */
      declarerPaiement:        "declarer_paiement",
      validerPaiement:         "gestion_valider_paiement",
      gestionPaiements:        "gestion_paiements",
      gestionCodesPcs:         "gestion_codes_pcs",
      /* parrainage */
      monCodeParrain:          "mon_code_parrain",
      verifierCodeParrain:     "verifier_code_parrain",
      gestionParrainage:       "gestion_parrainage",
      gestionParrainageEcrire: "gestion_parrainage_ecrire",
      gestionParrainActif:     "gestion_parrain_actif",
      /* modes de service */
      modesService:            "modes_service",
      gestionModesEcrire:      "gestion_modes_ecrire",
      /* notifications — à brancher avec la boutique */
      notifierCommande:        "notifier_commande",
      notifierClient:          "notifier_client"
    }
  },

  /* Paniers enregistrés côté navigateur */
  stockage: {
    panier: "corner69.panier.v1",
    mesRefs: "corner69.mesRefs.v1",
    profil: "corner69.profil.v1"
  },

  devises: "EUR"
};

/* Drapeau lu partout ailleurs : vrai si la boutique est branchée. */
var CORNER69_EN_LIGNE = !!(String(URL_BASE).replace(/\/+$/, "") && String(CLE_PUBLIQUE));
