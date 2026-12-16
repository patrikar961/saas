/* ShopTavitrine V176 → V187 — inscription autonome d'un commerçant.
   1. Le commerçant choisit son offre (Essentielle ou Complète), le nom, l'adresse et le métier de sa boutique, puis crée son compte.
   2. Il confirme son e-mail (lien reçu), revient ici : la boutique est créée, fermée jusqu'au paiement.
   3. Il paie son offre (page sécurisée Stripe) et arrive dans son espace commerçant, vitrine ouverte.
   Le navigateur n'envoie que le jeton de connexion : le serveur retrouve le compte et vérifie l'e-mail confirmé. */
(function () {
  "use strict";
  var cfg = window.CORNER69_TENANT_CONFIG || {};
  var BASE = String(cfg.centralUrl || "").replace(/\/+$/, "");
  var CLE = cfg.centralPublishableKey || "";
  var EN_ATTENTE = "stv.inscription.attente";
  var SESSION_GESTION = "corner69.central.owner.session";
  var $ = function (id) { return document.getElementById(id); };

  var CGU = [
    ["Objet", "ShopTavitrine fournit au commerçant un service en ligne pour présenter ses produits, recevoir et suivre ses commandes, réservations et livraisons. Le commerçant reste seul vendeur vis-à-vis de ses clients."],
    ["Offres et prix", "Offre Complète : 450 € TTC de mise en route, ramenés à 149 € TTC (offre de lancement) pour toute boutique dont l'offre est réglée jusqu'au 31 janvier 2027 inclus (heure de Paris), puis 50 € TTC par mois. L'offre Essentielle n'est plus proposée à la souscription ; les boutiques qui l'ont déjà souscrite en gardent les conditions : Offre Essentielle : 350 € TTC payés une seule fois. La mini-application (vitrine, commandes, livraisons) est livrée et reste ouverte sans abonnement. Elle n'inclut ni le bot Telegram, ni les notifications de suivi, ni la maintenance : chaque intervention de maintenance demandée est facturée 50 € TTC. Offre Complète : 450 € TTC d'installation puis 50 € TTC par mois, comprenant toutes les fonctionnalités (bot Telegram, notifications de suivi), la maintenance et les mises à jour. Le passage de l'offre Essentielle à l'offre Complète coûte 100 € TTC (la différence d'installation) puis 50 € TTC par mois. Paiement par carte via notre prestataire de paiement. Tant que le paiement en ligne n'est pas ouvert, le règlement se fait directement auprès de ShopTavitrine, par un moyen convenu avec le commerçant ; la boutique est alors ouverte pour la durée réglée, sans renouvellement automatique."],
    ["Hébergement", "La boutique est hébergée par ShopTavitrine, sans frais supplémentaires, tant que le service ShopTavitrine est en activité. En cas d'arrêt du service, le commerçant en est prévenu à l'avance."],
    ["Maintenance de l'offre Complète", "La maintenance comprend la correction des anomalies, les mises à jour et les petits ajustements de la boutique (textes, photos, réglages), avec une réponse sous 48 heures ouvrées. L'équipe ShopTavitrine n'intervient dans l'espace commerçant qu'avec l'autorisation du commerçant, donnée depuis ses réglages pour une durée limitée et révocable à tout moment, sans jamais lui demander ses identifiants ; chaque intervention est inscrite dans un journal visible par le commerçant. Les développements et créations sur mesure (fonction propre au commerçant, design spécifique) font l'objet d'un devis préalable."],
    ["Mensualité de l'offre Complète", "La mensualité se renouvelle automatiquement et peut être résiliée à tout moment depuis l'espace commerçant ; la résiliation prend effet à la fin du mois payé. La vitrine reste alors ouverte avec les fonctions de l'offre Essentielle. La boutique ouvre dès le paiement de l'offre choisie ; avant ce paiement, elle reste fermée et ses données sont conservées."],
    ["Obligations du commerçant", "Le commerçant renseigne des informations exactes (dont ses informations légales), vend des produits et services licites, respecte le droit de la consommation et répond à ses clients. Il est responsable du contenu publié sur sa vitrine."],
    ["Données personnelles", "Pour les données des clients de la boutique, le commerçant est responsable du traitement et ShopTavitrine agit comme sous-traitant : elle les héberge et les traite uniquement pour fournir le service, sans les utiliser pour son propre compte."],
    ["Disponibilité et responsabilité", "ShopTavitrine fait ses meilleurs efforts pour assurer la disponibilité du service, sans garantie d'absence d'interruption. Sa responsabilité est limitée aux sommes payées au titre des douze derniers mois."],
    ["Droit applicable", "Les présentes conditions sont soumises au droit français. Contact : contact@shoptavitrine.fr — ShopTavitrine, 8 rue Cade, 13014 Marseille."]
  ];

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function montrer(id) { ["etapeFormulaire", "etapeEmail", "etapeCreation", "etapeOk"].forEach(function (x) { $(x).hidden = x !== id; }); }
  function erreur(t) { var e = $("erreur"); e.textContent = t || ""; e.hidden = !t; }
  function lire(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function slugDe(nom) {
    return String(nom || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-").slice(0, 49).replace(/-+$/, "");
  }
  function slugValide(s) { return /^[a-z0-9][a-z0-9-]{1,48}$/.test(s) && s.indexOf("--") < 0 && s.slice(-1) !== "-"; }
  function racine() { return location.origin + location.pathname.replace(/[^/]*$/, ""); }

  function authFr(d, status) {
    var code = String((d && (d.error_code || d.code)) || "").toLowerCase(), raw = String((d && (d.msg || d.message || d.error_description)) || "").toLowerCase();
    if (code === "user_already_exists" || raw.indexOf("already registered") >= 0) return "existe";
    if (code === "weak_password" || raw.indexOf("password should") >= 0) return "Mot de passe trop faible : 8 caractères minimum, avec lettres et chiffres.";
    if (code === "email_address_invalid" || raw.indexOf("invalid") >= 0 && raw.indexOf("email") >= 0) return "Adresse e-mail invalide.";
    if (status === 429 || raw.indexOf("rate limit") >= 0) return "Trop de tentatives. Patientez quelques minutes puis réessayez.";
    if (code === "invalid_credentials") return "Ce compte existe déjà avec un autre mot de passe. Connectez-vous depuis l'espace commerçant.";
    if (code === "email_not_confirmed") return "confirmer";
    return "Inscription impossible pour le moment. Réessayez dans un instant.";
  }
  function auth(chemin, corps, jeton) {
    var h = { apikey: CLE, "Content-Type": "application/json" };
    if (jeton) h.Authorization = "Bearer " + jeton;
    return fetch(BASE + "/auth/v1/" + chemin, { method: corps ? "POST" : "GET", headers: h, body: corps ? JSON.stringify(corps) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); });
  }
  function fonction(nom, corps, jeton) {
    var h = { apikey: CLE, "Content-Type": "application/json" };
    if (jeton) h.Authorization = "Bearer " + jeton;
    return fetch(BASE + "/functions/v1/" + nom, { method: "POST", headers: h, body: JSON.stringify(corps) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.status = r.status; return d; }); });
  }

  /* ---------- Disponibilité de l'adresse ---------- */
  var minuteur = null, dernier = "";
  function verifierSlug() {
    var s = $("iSlug").value.trim(), e = $("slugEtat");
    majLien();
    if (!slugValide(s)) { e.textContent = "Lettres minuscules, chiffres et tirets (2 à 49 caractères)."; e.removeAttribute("data-etat"); return; }
    clearTimeout(minuteur);
    minuteur = setTimeout(function () {
      dernier = s;
      fonction("platform-signup", { action: "disponible", slug: s }).then(function (d) {
        if (dernier !== s) return;
        if (d.ok && d.disponible) { e.textContent = "✓ Adresse disponible"; e.setAttribute("data-etat", "ok"); }
        else { e.textContent = "Cette adresse est déjà prise : essayez une variante."; e.setAttribute("data-etat", "ko"); montrerSlug(); }
      }).catch(function () { e.textContent = ""; e.removeAttribute("data-etat"); });
    }, 350);
  }
  var slugTouche = false;
  $("iNom").addEventListener("input", function () { if (!slugTouche) { $("iSlug").value = slugDe(this.value); verifierSlug(); } });
  $("iSlug").addEventListener("input", function () { slugTouche = true; var v = this.value.toLowerCase().replace(/[^a-z0-9-]/g, ""); if (v !== this.value) this.value = v; verifierSlug(); });

  /* ---------- Création de la boutique (compte confirmé) ---------- */
  function creer(jeton, user, infos) {
    montrer("etapeCreation");
    return fonction("platform-signup", { action: "creer", slug: infos.slug, nom: infos.nom, secteur: infos.secteur, offre: infos.offre, cgu: true }, jeton).then(function (d) {
      if (!d.ok) {
        montrer("etapeFormulaire");
        if (d.reason === "already_owner") { erreur(d.error); return; }
        if (d.reason === "slug_taken") { slugTouche = true; $("iNom").value = infos.nom; $("iSlug").value = infos.slug; montrerSlug(); verifierSlug(); allerPas(1); }
        erreur(d.error || "Création impossible.");
        return;
      }
      try { localStorage.removeItem(EN_ATTENTE); } catch (e) {}
      /* Arrivée directe et connectée dans l'espace commerçant (même session que la page de connexion). */
      try { sessionStorage.setItem(SESSION_GESTION, JSON.stringify({ access_token: jeton, user: user })); } catch (e) {}
      var g = racine() + "gestion.html?boutique=" + encodeURIComponent(d.slug), v = racine() + "index.html?boutique=" + encodeURIComponent(d.slug);
      $("lienGestion").href = g; $("lienVitrine").href = v; $("lienVitrine").textContent = v;
      preparerPaiement(jeton, d.offre || infos.offre, g);
      montrer("etapeOk");
    }).catch(function () { montrer("etapeFormulaire"); erreur("Connexion impossible. Vérifiez votre réseau puis réessayez."); });
  }

  /* ---------- V187 : paiement de l'offre juste après la création ---------- */
  function preparerPaiement(jeton, offre, retour) {
    var b = $("btnPayer"), e = $("erreurPaiement");
    /* V229 : paiement en ligne pas encore ouvert → règlement direct avec ShopTavitrine (la boutique est déjà créée).
       Dès que le paiement en ligne est branché, le bouton « Payer » revient tout seul. */
    fonction("platform-billing", { action: "etat" }, jeton).then(function (d) {
      if (!d || !d.ok || d.paiement_disponible !== false) return;
      b.hidden = true; b.style.display = "none"; /* la classe du bouton impose un affichage : on le masque explicitement */
      var slug = (new URL($("lienVitrine").href, location.href)).searchParams.get("boutique") || "";
      $("texteOk").innerHTML = "Dernière étape : le règlement de votre offre. Écrivez-nous à <a href=\"mailto:contact@shoptavitrine.fr?subject=" +
        encodeURIComponent("Paiement de ma boutique " + slug) + "\">contact@shoptavitrine.fr</a> en indiquant l’adresse de votre boutique (<b>" +
        slug.replace(/[^a-z0-9-]/g, "") + "</b>) : nous vous répondons sous 24 h pour convenir du règlement. Votre vitrine s’ouvre dès réception. " +
        "En attendant, préparez vos produits depuis votre espace commerçant.";
    }).catch(function () {});
    b.textContent = offre === "essentielle" ? "Payer 350 € et ouvrir ma boutique" : "Payer " + (enLancement() ? "149" : "450") + " € + 50 €/mois et ouvrir ma boutique";
    b.onclick = function () {
      b.disabled = true; e.hidden = true;
      fonction("platform-billing", { action: "payer", offre: offre, retour: retour }, jeton).then(function (d) {
        if (d.ok && d.url && /^https:\/\/checkout\.stripe\.com\//.test(d.url)) { location.href = d.url; return; }
        e.textContent = (d && d.error) || "Le paiement ne répond pas. Vous pourrez payer depuis votre espace commerçant.";
        e.hidden = false; b.disabled = false;
      }).catch(function () { e.textContent = "Connexion impossible. Vous pourrez payer depuis votre espace commerçant."; e.hidden = false; b.disabled = false; });
    };
  }

  /* V223 : offre de lancement (149 € au lieu de 450 €) jusqu'au 31 janvier 2027 inclus, heure de Paris — même date que le serveur de paiement. */
  function enLancement() { return Date.now() < Date.parse("2027-02-01T00:00:00+01:00"); }
  (function () {
    var apres = !enLancement();
    document.querySelectorAll("[data-lancement]").forEach(function (e) { e.hidden = apres; });
    document.querySelectorAll("[data-apres-lancement]").forEach(function (e) { e.hidden = !apres; });
  })();
  /* Offre présélectionnée depuis la page de présentation (?offre=essentielle|complete). */
  (function () {
    var o = new URLSearchParams(location.search).get("offre");
    var r = o && document.querySelector('input[name="offre"][value="' + (o === "essentielle" ? "essentielle" : "complete") + '"]');
    if (r) r.checked = true;
  })();


  /* ---------- V199 : création en 3 étapes (commerce, offre, compte) ---------- */
  var pas = 1, TITRES = { 1: "Votre commerce", 2: "Votre offre", 3: "Votre compte" };
  function majLien() {
    var s = $("iSlug").value.trim(), a = $("lienApercu");
    if (!a) return;
    a.querySelector(".ins__lien-base").textContent = racine().replace(/^https?:\/\//, "") + "?boutique=";
    $("lienSlug").textContent = s;
    a.hidden = !s || !$("blocSlug").hidden;
  }
  function montrerSlug() { $("blocSlug").hidden = false; $("lienApercu").hidden = true; }
  function erreurPas1() {
    var nom = $("iNom").value.trim(), slug = $("iSlug").value.trim();
    if (nom.length < 2) return "Indiquez le nom de votre boutique.";
    if (!slugValide(slug)) { montrerSlug(); return "Choisissez une adresse de boutique valide."; }
    if ($("slugEtat").getAttribute("data-etat") === "ko") { montrerSlug(); return "Cette adresse de boutique est déjà prise."; }
    return "";
  }
  function recap() {
    var choix = document.querySelector('input[name="offre"]:checked'), t = document.querySelector('.ins__tuile[aria-pressed="true"] span');
    $("recap").innerHTML = "<b>" + esc($("iNom").value.trim()) + "</b> · " + esc(t ? t.textContent : "Autre") + " · offre <b>" +
      (choix && choix.value === "essentielle" ? "Essentielle" : "Complète") + "</b>";
  }
  function allerPas(n) {
    pas = n;
    document.querySelectorAll(".ins__pas").forEach(function (d) { d.hidden = Number(d.getAttribute("data-pas")) !== n; });
    document.querySelectorAll(".ins__prog i").forEach(function (i, k) { i.classList.toggle("on", k < n); });
    $("etapeNum").textContent = "Étape " + n + " sur 3 · " + TITRES[n];
    if (n === 3) recap();
    var f = $("formInscription"); if (f.getBoundingClientRect().top < 0) f.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  document.querySelectorAll("[data-suivant]").forEach(function (b) { b.addEventListener("click", function () {
    erreur("");
    if (pas === 1) { var e1 = erreurPas1(); if (e1) return erreur(e1); }
    allerPas(Math.min(3, pas + 1));
    var champ = pas === 3 ? $("iEmail") : null; if (champ) try { champ.focus({ preventScroll: true }); } catch (e) {}
  }); });
  document.querySelectorAll("[data-precedent]").forEach(function (b) { b.addEventListener("click", function () { erreur(""); allerPas(Math.max(1, pas - 1)); }); });
  $("iNom").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); document.querySelector('[data-pas="1"] [data-suivant]').click(); } });
  $("modifierSlug").addEventListener("click", function () { montrerSlug(); $("iSlug").focus(); });
  /* Tuiles d'activité, synchronisées avec la liste (conservée pour l'accessibilité et la compatibilité). */
  (function () {
    var sel = $("iSecteur");
    function marquer() { document.querySelectorAll(".ins__tuile").forEach(function (t) { t.setAttribute("aria-pressed", String(t.getAttribute("data-secteur") === sel.value)); }); }
    document.querySelectorAll(".ins__tuile").forEach(function (t) { t.addEventListener("click", function () {
      sel.value = t.getAttribute("data-secteur"); sel.dispatchEvent(new Event("change", { bubbles: true })); }); });
    sel.addEventListener("change", marquer); marquer();
  })();

  /* ---------- Envoi du formulaire ---------- */
  $("formInscription").addEventListener("submit", function (ev) {
    ev.preventDefault(); erreur("");
    var choix = document.querySelector('input[name="offre"]:checked');
    var infos = { nom: $("iNom").value.trim(), slug: $("iSlug").value.trim(), secteur: $("iSecteur").value, offre: choix ? choix.value : "complete" };
    var email = $("iEmail").value.trim().toLowerCase(), mdp = $("iMdp").value;
    var e1 = erreurPas1(); if (e1) { allerPas(1); return erreur(e1); }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erreur("Indiquez une adresse e-mail valide.");
    if (mdp.length < 8 || !/[a-zA-Z]/.test(mdp) || !/\d/.test(mdp)) return erreur("Mot de passe trop faible : 8 caractères minimum, avec lettres et chiffres.");
    if (!$("iCgu").checked) return erreur("Acceptez les conditions d'utilisation pour continuer.");
    var btn = $("btnCreer"); btn.disabled = true;
    try { localStorage.setItem(EN_ATTENTE, JSON.stringify(infos)); } catch (e) {}
    auth("signup?redirect_to=" + encodeURIComponent(racine() + "inscription.html"), { email: email, password: mdp, data: { stv_nom: infos.nom, stv_slug: infos.slug, stv_secteur: infos.secteur, stv_offre: infos.offre } })
      .then(function (r) {
        if (r.ok && r.d.access_token && r.d.user) return creer(r.d.access_token, r.d.user, infos);   /* confirmation désactivée */
        if (r.ok) { $("emailEnvoye").textContent = email; montrer("etapeEmail"); return; }
        var m = authFr(r.d, r.status);
        if (m !== "existe") return erreur(m);
        /* Compte déjà existant : on tente la connexion avec ce mot de passe, puis la création. */
        return auth("token?grant_type=password", { email: email, password: mdp }).then(function (c) {
          if (c.ok && c.d.access_token) return creer(c.d.access_token, c.d.user, infos);
          var m2 = authFr(c.d, c.status);
          erreur(m2 === "confirmer" ? "Votre adresse e-mail n'est pas encore confirmée : ouvrez le lien reçu par e-mail." : m2);
        });
      })
      .catch(function () { erreur("Connexion impossible. Vérifiez votre réseau puis réessayez."); })
      .then(function () { btn.disabled = false; });
  });

  /* ---------- Retour depuis le lien de confirmation ---------- */
  function retourConfirmation() {
    var h = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
    if (h.get("error_description")) { erreur("Ce lien n'est plus valide. Recommencez l'inscription ou connectez-vous."); return false; }
    var jeton = h.get("access_token");
    if (!jeton) return false;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    montrer("etapeCreation");
    auth("user", null, jeton).then(function (r) {
      if (!r.ok || !r.d || !r.d.id) { montrer("etapeFormulaire"); erreur("Ce lien a expiré. Connectez-vous depuis l'espace commerçant."); return; }
      var md = r.d.user_metadata || {}, local = lire(EN_ATTENTE) || {};
      var infos = { nom: md.stv_nom || local.nom || "", slug: md.stv_slug || local.slug || "", secteur: md.stv_secteur || local.secteur || "general",
        offre: md.stv_offre || local.offre || "complete" };
      if (!infos.slug || !infos.nom) { montrer("etapeFormulaire"); erreur("Indiquez le nom et l'adresse de votre boutique, puis validez."); return; }
      creer(jeton, r.d, infos);
    }).catch(function () { montrer("etapeFormulaire"); erreur("Connexion impossible. Vérifiez votre réseau puis réessayez."); });
    return true;
  }

  $("texteCgu").innerHTML =     CGU.map(function (c) { return "<h3>" + esc(c[0]) + "</h3><p>" + esc(c[1]) + "</p>"; }).join("");
  $("lienCgu").addEventListener("click", function (e) { e.preventDefault(); $("cgu").open = true; $("cgu").scrollIntoView({ behavior: "smooth" }); });
  var pref = document.querySelector(".ins__prefixe"); if (pref) pref.textContent = racine().replace(/^https?:\/\//, "") + "?boutique=";
  if (!retourConfirmation()) montrer("etapeFormulaire");

  /* V190 : lien vers la boutique d'exemple de l'activité choisie. */
  (function () {
    var sel = document.getElementById("iSecteur"), lien = document.getElementById("iExemple");
    if (!sel || !lien) return;
    var EX = { cafe: "exemple-cafe", restaurant: "exemple-restaurant", alimentation: "exemple-epicerie", fleuriste: "exemple-fleuriste", mode: "exemple-streetwear", beaute: "exemple-beaute", bijoux: "exemple-mode", artisanat: "exemple-artisan", maison: "exemple-maison", tech: "exemple-tech", sport: "exemple-sport" };
    function maj() { var s = EX[sel.value]; lien.href = s ? "index.html?boutique=" + s : "lancer.html#accueil"; lien.textContent = s ? "Voir une boutique d’exemple ↗" : "Voir les boutiques d’exemple ↗"; }
    sel.addEventListener("change", maj); maj();
  })();
})();
