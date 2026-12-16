/* =====================================================
   ShopTavitrine — pages légales de la vitrine (V175)
   Mentions légales, conditions générales de vente et
   confidentialité, rédigées à partir des « Informations
   légales » saisies par le commerçant dans ses Réglages.
   Le vendeur est le commerçant ; ShopTavitrine est le
   prestataire technique qui héberge la boutique.
   Modèles à faire relire par un juriste avant usage réel.
   ===================================================== */
(function () {
  "use strict";

  /* Identité de la plateforme (prestataire technique / hébergeur de la vitrine).
     À compléter par le propriétaire de ShopTavitrine : un champ vide n'est pas affiché. */
  var PLATEFORME = {
    nom: "ShopTavitrine",
    editeur: "",   /* dénomination ou nom de l'exploitant, si différent du nom commercial */
    adresse: "8 rue Cade, 13014 Marseille",
    email: "contact@shoptavitrine.fr",
    telephone: ""
  };

  var CHAMPS = ["statut", "nom", "forme", "siret", "rcs", "capital", "adresse", "email", "telephone",
    "tva", "franchise_tva", "directeur", "mediateur_nom", "mediateur_site"];
  var LIMITES = { nom: 120, forme: 60, siret: 20, rcs: 80, capital: 30, adresse: 200, email: 120, telephone: 30,
    tva: 20, directeur: 120, mediateur_nom: 120, mediateur_site: 200 };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function txt(v, n) { return typeof v === "string" ? v.trim().slice(0, n) : ""; }

  /* Normalise les informations légales (mêmes règles que le serveur). */
  function nettoyer(v) {
    var o = v && typeof v === "object" ? v : {};
    var m = { statut: o.statut === "societe" ? "societe" : "entrepreneur", franchise_tva: o.franchise_tva === true };
    Object.keys(LIMITES).forEach(function (k) { m[k] = txt(o[k], LIMITES[k]); });
    m.siret = m.siret.replace(/[^\d ]/g, "").trim();
    if (m.mediateur_site && !/^https?:\/\//i.test(m.mediateur_site)) m.mediateur_site = "";
    return m;
  }

  /* Champs indispensables encore vides (libellés lisibles par le commerçant). */
  function manquants(v) {
    var m = nettoyer(v), out = [];
    if (!m.nom) out.push(m.statut === "societe" ? "dénomination sociale" : "nom et prénom");
    if (!m.siret) out.push("SIRET");
    if (!m.adresse) out.push("adresse");
    if (!m.email) out.push("e-mail");
    if (m.statut === "societe" && !m.forme) out.push("forme juridique");
    if (!m.franchise_tva && !m.tva) out.push("numéro de TVA (ou cocher la franchise en base de TVA)");
    if (!m.mediateur_nom) out.push("médiateur de la consommation");
    return out;
  }

  function ligne(lib, val) { return val ? "<p><b>" + esc(lib) + " :</b> " + esc(val) + "</p>" : ""; }
  function nomBoutique(r) { return txt(r && r.nom, 120) || "la boutique"; }
  function vendeur(m) { return m.nom || "le vendeur"; }

  function blocPlateforme() {
    var p = PLATEFORME;
    return "<p><b>Hébergement de la boutique :</b> " + esc(p.nom) +
      (p.editeur ? " (" + esc(p.editeur) + ")" : "") + ", prestataire technique de la boutique en ligne." +
      (p.adresse ? " " + esc(p.adresse) + "." : "") +
      (p.email ? " Contact : " + esc(p.email) + "." : "") +
      (p.telephone ? " Tél. : " + esc(p.telephone) + "." : "") + "</p>";
  }

  function mentions(v, r) {
    var m = nettoyer(v);
    return "<h2>Mentions légales</h2>" +
      "<p>Le site de " + esc(nomBoutique(r)) + " est édité par :</p>" +
      ligne(m.statut === "societe" ? "Dénomination sociale" : "Nom", m.nom) +
      ligne("Forme juridique", m.forme) +
      ligne("Capital social", m.statut === "societe" ? m.capital : "") +
      ligne("SIRET", m.siret) +
      ligne("Immatriculation", m.rcs) +
      ligne("Adresse", m.adresse) +
      ligne("E-mail", m.email) +
      ligne("Téléphone", m.telephone) +
      (m.franchise_tva ? "<p>TVA non applicable, article 293 B du Code général des impôts.</p>" : ligne("N° de TVA intracommunautaire", m.tva)) +
      ligne("Responsable de la publication", m.directeur || m.nom) +
      blocPlateforme();
  }

  function cgv(v, r) {
    var m = nettoyer(v), reg = r || {}, l = reg.livraison || {}, i = reg.infos || {};
    var euros = function (n) { return (Math.round(Number(n) * 100) / 100).toFixed(2).replace(".", ",") + " €"; };
    var livraison = [];
    if (l.zone) livraison.push("Zone de livraison : " + l.zone + ".");
    if (typeof l.frais === "number" && l.frais > 0) livraison.push("Frais de livraison : " + euros(l.frais) + (l.gratuiteAPartirDe > 0 ? ", offerts dès " + euros(l.gratuiteAPartirDe) + " d'achat" : "") + ".");
    if (typeof l.minimum === "number" && l.minimum > 0) livraison.push("Minimum de commande : " + euros(l.minimum) + ".");
    var rdv = reg.rendez_vous && reg.rendez_vous.actif === true ? reg.rendez_vous : null;
    var n = 0, art = function (titre) { n++; return "<h3>Article " + n + " — " + esc(titre) + "</h3>"; };
    return "<h2>Conditions générales de vente</h2>" +
      art("Objet") +
      "<p>Les présentes conditions régissent les ventes conclues sur la boutique en ligne de " + esc(nomBoutique(r)) +
        " entre " + esc(vendeur(m)) + " (le « vendeur ») et toute personne qui passe commande (le « client »). Toute commande vaut acceptation de ces conditions.</p>" +
      art("Produits et prix") +
      "<p>Les produits et prestations sont décrits sur leur fiche. Les prix sont indiqués en euros, toutes taxes comprises" +
        (m.franchise_tva ? " (TVA non applicable, article 293 B du CGI)" : "") +
        ". Les éventuels frais de livraison sont indiqués avant la confirmation de la commande.</p>" +
      art("Commande") +
      "<p>Le client choisit ses produits, renseigne ses coordonnées et confirme sa commande. Un récapitulatif et une référence de suivi lui sont alors donnés. " +
        "Le vendeur peut refuser ou annuler une commande en cas de motif légitime (indisponibilité, informations incomplètes, vérification d'identité non aboutie) ; le client en est informé.</p>" +
      art("Paiement") +
      "<p>Les moyens de paiement acceptés sont indiqués au moment de la commande. " + esc(txt(i.paiement, 300)) + "</p>" +
      art("Livraison et retrait") +
      "<p>Selon les modes proposés par la boutique : retrait, livraison locale ou envoi. " + esc(livraison.join(" ")) +
        " Le délai ou le créneau convenu est indiqué lors de la commande ; en cas de retard, le vendeur prévient le client par le canal choisi.</p>" +
      (rdv ? art("Rendez-vous") +
        "<p>Les prestations sur rendez-vous sont réservées pour un créneau précis." +
        (rdv.annulation_client !== false ? " Le client peut annuler en ligne jusqu'à " + esc(String(Math.max(0, Math.trunc(Number(rdv.annulation_heures) || 0)))) + " heure(s) avant le rendez-vous ; au-delà, il contacte la boutique." : " Pour annuler, le client contacte la boutique.") +
        "</p>" : "") +
      art("Droit de rétractation") +
      "<p>Pour un achat à distance, le client dispose de 14 jours à compter de la réception du bien pour se rétracter, sans avoir à se justifier (articles L221-18 et suivants du Code de la consommation), " +
        "en le signalant au vendeur par écrit (" + esc(m.email || "e-mail de la boutique") + "). Le vendeur rembourse au plus tard 14 jours après la rétractation, les frais de retour restant à la charge du client sauf indication contraire.</p>" +
      "<p>Le droit de rétractation ne s'applique pas notamment aux biens susceptibles de se détériorer ou de se périmer rapidement, aux biens confectionnés selon les spécifications du client ou nettement personnalisés, " +
        "aux biens descellés qui ne peuvent être renvoyés pour des raisons d'hygiène, ni aux prestations de services datées ou pleinement exécutées avant la fin du délai avec l'accord du client (article L221-28).</p>" +
      (i.retour ? "<p><b>Politique de la boutique :</b> " + esc(txt(i.retour, 400)) + "</p>" : "") +
      art("Garanties") +
      "<p>Les biens vendus bénéficient de la garantie légale de conformité (articles L217-3 et suivants du Code de la consommation) et de la garantie des vices cachés (articles 1641 et suivants du Code civil). " +
        "Le client peut agir pendant deux ans à compter de la délivrance du bien pour la garantie de conformité.</p>" +
      art("Données personnelles") +
      "<p>Les données nécessaires à la commande sont traitées comme indiqué dans la politique de confidentialité de la boutique.</p>" +
      art("Médiation et litiges") +
      "<p>En cas de difficulté, le client contacte d'abord le vendeur (" + esc(m.email || "coordonnées de la boutique") + "). " +
        (m.mediateur_nom ? "À défaut d'accord, il peut recourir gratuitement au médiateur de la consommation : " + esc(m.mediateur_nom) + (m.mediateur_site ? " (" + esc(m.mediateur_site) + ")" : "") + ". " : "") +
        "Les présentes conditions sont soumises au droit français.</p>";
  }

  function confidentialite(v, r) {
    var m = nettoyer(v), reg = r || {};
    var verif = reg.verification_clients && reg.verification_clients.actif === true;
    var rdv = reg.rendez_vous && reg.rendez_vous.actif === true;
    return "<h2>Confidentialité</h2>" +
      "<p><b>Responsable du traitement :</b> " + esc(vendeur(m)) + (m.adresse ? ", " + esc(m.adresse) : "") + (m.email ? " — " + esc(m.email) : "") + ".</p>" +
      "<h3>Données collectées</h3>" +
      "<p>Pour traiter une commande" + (rdv ? " ou un rendez-vous" : "") + " : nom, téléphone, adresse (si livraison), canal de contact choisi, contenu de la commande, réponses aux questions de la boutique (allergies, message pour un cadeau…) et éventuelle note.</p>" +
      (verif ? "<p><b>Vérification d'identité des nouveaux clients :</b> à la première commande, la photo de la pièce d'identité et le selfie vidéo sont déposés depuis la page de la commande, à la seule fin de prévenir la fraude. " +
        "Ils sont placés dans un espace privé, sans adresse publique, que seule la boutique peut consulter par des liens temporaires. Ils sont effacés dès que la boutique a pris sa décision, et au plus tard 7 jours après leur dépôt. " +
        "Si l'envoi depuis la page échoue, ils peuvent être envoyés directement à la boutique par WhatsApp ou Telegram. Le site conserve ensuite seulement une empreinte chiffrée du numéro de téléphone pour ne pas redemander la vérification.</p>" : "") +
      "<h3>Utilisation</h3>" +
      "<p>Ces données servent uniquement à préparer, livrer et suivre la commande, à vous recontacter à son sujet et à respecter les obligations comptables. Base légale : l'exécution du contrat" +
        (verif ? " et, pour la vérification d'identité, l'intérêt légitime de la boutique à prévenir la fraude" : "") + ". Elles ne sont ni vendues ni utilisées pour de la publicité.</p>" +
      "<h3>Destinataires</h3>" +
      "<p>La boutique et, pour une livraison, le livreur qu'elle désigne (qui voit l'adresse et le téléphone le temps de la tournée). " + esc(PLATEFORME.nom) + " héberge la boutique en tant que prestataire technique et n'utilise pas ces données pour son propre compte.</p>" +
      "<h3>Durée de conservation</h3>" +
      "<p>Le temps nécessaire au traitement de la commande et au service après-vente, puis la durée imposée par les obligations comptables (jusqu'à 10 ans pour les pièces comptables). La position du livreur sert uniquement au suivi de la livraison en cours.</p>" +
      "<h3>Sur votre appareil</h3>" +
      "<p>Le site enregistre dans votre navigateur votre panier, vos coordonnées pour la prochaine commande et vos références de suivi. Il n'utilise aucun traceur publicitaire ni outil de mesure d'audience.</p>" +
      "<h3>Services tiers</h3>" +
      "<p>Pour fonctionner, la page fait appel à quelques services publics : la Base Adresse Nationale (api-adresse.data.gouv.fr) pour compléter l'adresse que vous tapez, " +
        "OpenStreetMap et cdnjs (Cloudflare) pour afficher la carte du suivi de livraison, et Telegram pour ouvrir la boutique dans son application. Ils reçoivent l'adresse technique (IP) de votre appareil lors de ces appels.</p>" +
      "<h3>Vos droits</h3>" +
      "<p>Vous pouvez demander l'accès, la rectification, l'effacement ou la limitation de vos données, et vous opposer à leur traitement, en écrivant à " + esc(m.email || "la boutique") + ". " +
        "Vous pouvez aussi adresser une réclamation à la CNIL (www.cnil.fr).</p>";
  }

  window.STVLegal = { PLATEFORME: PLATEFORME, CHAMPS: CHAMPS, nettoyer: nettoyer, manquants: manquants,
    mentions: mentions, cgv: cgv, confidentialite: confidentialite };
})();
