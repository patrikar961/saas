/* =========================================================
   CORNER69 — ESPACE LIVREUR
   Ce que voit la personne qui livre : sa tournée du jour, les
   commandes à emporter, les adresses, et un bouton par étape.

   Différence avec la gestion : le livreur n'a PAS le mot de
   passe de la boutique. Il a le sien, et il ne peut faire
   qu'une chose : marquer les commandes « en route » ou
   « livrée ». Il ne voit ni les chiffres, ni les clients des
   autres jours, ni les prix d'achat.

   Deux modes :
   - en ligne  : les commandes arrivent de Supabase, et chaque
     étape part en base (le client est prévenu sur Telegram).
   - démo      : les commandes passées dans ce navigateur
     apparaissent, l'avancement reste local.
   ========================================================= */
(function () {
  "use strict";

  var API = window.Corner69API || { enLigne: false };
  var CLE_MDP = "corner69.livreur.mdp";
  var CLE_DEMO = "corner69.commandes.demo";
  var DEMO_CODE = "1234";
  var ETAT = { commandes: [], onglet: "tournee", finies: 0 };

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function euros(n) {
    var v = Number(n);
    if (!isFinite(v)) v = 0;
    return v.toFixed(2).replace(".", ",") + " €";
  }
  function esc(v) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function heure(iso) {
    if (!iso) return "";
    try { return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return ""; }
  }
  function chiffres(s) { return String(s || "").replace(/\D/g, ""); }
  function mdp() {
    try { return sessionStorage.getItem(CLE_MDP) || ""; } catch (e) { return ""; }
  }
  function garderMdp(v) {
    try { v ? sessionStorage.setItem(CLE_MDP, v) : sessionStorage.removeItem(CLE_MDP); } catch (e) {}
  }
  function lire(cle, defaut) {
    try {
      var v = localStorage.getItem(cle);
      return v === null ? defaut : JSON.parse(v);
    } catch (e) { return defaut; }
  }

  function dire(txt, genre) {
    var zone = $("#messagesLivreur");
    var m = document.createElement("div");
    m.className = "msg" + (genre ? " msg--" + genre : "");
    m.textContent = txt;
    zone.appendChild(m);
    setTimeout(function () {
      m.style.transition = "opacity .25s ease";
      m.style.opacity = "0";
      setTimeout(function () { m.remove(); }, 2800);
    }, 2600);
  }

  /* =======================================================
     DONNÉES
     ======================================================= */

  /* --- Mode démo : les commandes de ce navigateur ---------- */
  /* Isolation stricte : aucune commande n'est visible tant
     qu'elle n'a pas été explicitement affectée à ce code livreur. */
  function mesCommandes(liste, monCode) {
    var a = {};
    try { a = JSON.parse(localStorage.getItem("corner69.assignations")) || {}; } catch (e) {}
    return liste.filter(function (c) { return !!a[c.ref] && a[c.ref] === monCode; });
  }

  function commandesDemo() {
    var loc = lire(CLE_DEMO, {}) || {};
    return Object.keys(loc).map(function (ref) {
      var e = loc[ref] || {};
      /* La tournée ne concerne que les livraisons : un retrait
         (meet-up) ou un envoi de colis ne se livre pas. */
      if (e.mode && e.mode !== "livraison") return null;
      /* Une commande de démonstration est écrite en entier par la
         boutique : le livreur y retrouve le client, l'adresse et
         les articles, exactement comme en base. */
      return {
        ref: ref,
        client_nom: e.client_nom || "",
        client_tel: e.client_tel || "",
        contact_canal: e.contact_canal || e.contact || "",
        contact_valeur: e.contact_valeur || "",
        code_postal: e.code_postal || "",
        ville: e.ville || "",
        creneau: e.creneau || "",
        note: e.note || "",
        sous_total: e.sous_total,
        remise_parrainage: e.remise_parrainage,
        articles: e.articles || [],
        paiement: e.paiement || "especes",
        maj_le: e.maj_le || e.cree_le,
        etape: Number(e.etape || 0),
        statut: Number(e.etape || 0) >= 4 ? "livree" : "en_cours",
        adresse: e.adresse || "",
        total: Number(e.total || 0),
        cree_le: e.cree_le,
        demo: true
      };
    }).filter(function (x) { return x !== null; })
      .sort(function (a, b) { return String(b.cree_le).localeCompare(String(a.cree_le)); });
  }

  /* L'ordre de la tournée est celui du commerçant, pas celui des
     dates : il range ses courses comme il veut. */
  function ordonner(liste) {
    var ordre = {};
    try { ordre = JSON.parse(localStorage.getItem("corner69.ordre.tournee")) || {}; } catch (e) {}
    return liste.slice().sort(function (a, b) {
      var ia = ordre[a.ref];
      var ib = ordre[b.ref];
      if (ia === undefined && ib === undefined) return 0;
      if (ia === undefined) return 1;
      if (ib === undefined) return -1;
      return ia - ib;
    });
  }

  function commandesEnLigne() {
    return API.livreurTournee(mdp()).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Accès refusé.");
      return r.commandes || [];
    });
  }

  /* =======================================================
     CONNEXION
     ======================================================= */
  function rendreConnexion() {
    $("#pileLivreur").innerHTML =
      '<div class="g-connexion">' +
        '<p class="g-logo">CORNER<b>69</b></p>' +
        '<h1 class="titre" style="font-size:20px">Espace livreur</h1>' +
        '<p class="plomb">Votre tournée du jour, les adresses et les étapes à valider.</p>' +
        (API.enLigne ? '' :
          '<div class="bandeau bandeau--accent"><b>Mode démonstration.</b> Votre tournée affiche ' +
          'les commandes passées dans ce navigateur. Marquez-les « parti » puis « livrée » : ' +
          'le client le verra dans son suivi.</div>') +
        '<div class="bloc-champ"><label class="etiquette" for="lMdp">Code livreur</label>' +
          '<input class="champ" id="lMdp" type="password" inputmode="numeric" ' +
            'autocomplete="off" placeholder="••••"></div>' +
        '<button class="btn btn--accent btn--large" id="lEntrer" type="button">Entrer</button>' +
        (API.enLigne ? '' :
          '<p class="plomb" style="margin-top:12px;font-size:12px;text-align:center">' +
          'Démonstration : <code>1234</code>.</p>') +
      '</div>';

    var b = $("#lEntrer");
    var c = $("#lMdp");
    if (c) c.addEventListener("keydown", function (e) { if (e.key === "Enter") entrer(); });
    if (b) b.addEventListener("click", entrer);
  }

  function entrer() {
    var v = ($("#lMdp") && $("#lMdp").value) || "";
    if (!API.enLigne) {
      var code = String(v).trim();
      var roster = lire("corner69.livreurs.perso", null) || [
        { code: DEMO_CODE, nom: "Livreur", actif: true }
      ];
      var livreur = roster.filter(function (x) { return x && String(x.code) === code && x.actif !== false; })[0];
      if (!livreur) { dire("Code livreur refusé ou désactivé.", "ko"); return; }
      garderMdp(code);
      charger(true);
      return;
    }
    if (!v) { dire("Entrez votre code.", "ko"); return; }
    var b = $("#lEntrer");
    if (b) { b.disabled = true; b.textContent = "Vérification…"; }
    API.livreurVerifier(v).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Code refusé.");
      garderMdp(v);
      charger(false);
    }).catch(function (e) {
      if (b) { b.disabled = false; b.textContent = "Entrer"; }
      dire(e.message, "ko");
    });
  }

  /* =======================================================
     ÉCRAN
     ======================================================= */
  function charger(demoForce) {
    $("#pileLivreur").innerHTML =
      '<div class="g-tete">' +
        '<div><p class="g-logo">CORNER<b>69</b></p>' +
        '<span class="g-sous">Tournée</span></div>' +
        '<button class="btn btn--fantome btn--mini" id="lQuitter" type="button">Quitter</button>' +
      '</div>' +
      '<div class="g-onglets">' +
        '<button class="g-onglet actif" data-onglet="tournee" type="button">À livrer</button>' +
        '<button class="g-onglet" data-onglet="finies" type="button">Livrées</button>' +
      '</div>' +
      '<div id="gCorpsLivreur"><div class="squelette" style="height:140px"></div></div>';

    $("#lQuitter").addEventListener("click", function () {
      garderMdp("");
      rendreConnexion();
    });

    if (!API.enLigne || demoForce) {
      ETAT.commandes = mesCommandes(commandesDemo(), mdp());
      rendre();
      return;
    }
    commandesEnLigne().then(function (l) {
      ETAT.commandes = mesCommandes(l, mdp());
      rendre();
    }).catch(function (e) {
      if (/mot de passe|code/i.test(e.message)) { garderMdp(""); rendreConnexion(); }
      dire(e.message, "ko");
      ETAT.commandes = [];
      rendre();
    });
  }

  function rendre() {
    var enCours = ordonner(ETAT.commandes.filter(function (c) { return Number(c.etape) < 4; }));
    var finies = ETAT.commandes.filter(function (c) { return Number(c.etape) >= 4; });
    ETAT.finies = finies.length;

    $$(".g-onglet").forEach(function (b) {
      b.classList.toggle("actif", b.getAttribute("data-onglet") === ETAT.onglet);
      if (b.getAttribute("data-onglet") === "tournee") b.textContent = "À livrer (" + enCours.length + ")";
      if (b.getAttribute("data-onglet") === "finies") b.textContent = "Livrées (" + finies.length + ")";
    });

    var liste = ETAT.onglet === "tournee" ? enCours : finies;

    $("#gCorpsLivreur").innerHTML =
      /* Le livreur voit d'abord sa consigne du jour : vehicule et
         nombre d'arrets, comme le commercant les a ranges. */
      bandeauTournee(enCours) +
      (ETAT.onglet === "tournee" && enCours.length && window.Corner69Nav
        ? window.Corner69Nav.tournee(enCours.map(function (c) {
            return [c.adresse, c.code_postal, c.ville].filter(Boolean).join(" ");
          }))
        : "") +
      (liste.length
        ? liste.map(function (c, i) { return carte(c, ETAT.onglet === "tournee" ? i : undefined); }).join("")
        : '<div class="vide"><p class="vide__ico">' + (ETAT.onglet === "tournee" ? "🛵" : "✅") + '</p>' +
          '<p>' + (ETAT.onglet === "tournee" ? "Rien à livrer pour l'instant." : "Aucune livraison terminée.") + '</p></div>');
  }

  /* Le bandeau de tete : vehicule, nombre d'arrets, ordre du jour. */
  function bandeauTournee(enCours) {
    if (ETAT.onglet !== "tournee" || !enCours.length) return "";
    var premier = enCours[0];
    var veh = "";
    try {
      var v = JSON.parse(localStorage.getItem("corner69.vehicule.cmd")) || {};
      veh = v[premier.ref] || "";
    } catch (e) {}
    return '<div class="bandeau bandeau--accent" style="margin-bottom:12px">' +
      '<b>' + enCours.length + ' adresse' + (enCours.length > 1 ? "s" : "") +
      ' dans cet ordre</b>' +
      (veh ? ' · véhicule : ' + esc(veh) : "") +
      '<br><small>Suivez les numéros : le premier de la liste est votre première course.</small>' +
    '</div>';
  }

  /* Canal de contact choisi par le client à la commande.
     Le livreur ne choisit pas un autre canal à sa place. */
  function canalContact(c) {
    return String(c.contact_canal || c.contact || "").toLowerCase();
  }
  function valeurContact(c) {
    return String(c.contact_valeur || (canalContact(c) === "phone" ? c.client_tel : "") || "").trim();
  }
  function lienMessage(c, texte) {
    var canal = canalContact(c), cible = valeurContact(c);
    var msg = encodeURIComponent(texte);
    var numero = cible.replace(/[^\d+]/g, "");
    if (!cible) return "";
    if (canal === "whatsapp" && numero.replace(/\D/g, "").length >= 8) return "https://wa.me/" + numero.replace(/\D/g, "") + "?text=" + msg;
    if (canal === "sms" && numero.replace(/\D/g, "").length >= 8) return "sms:" + numero + "?&body=" + msg;
    if (canal === "phone" && numero.replace(/\D/g, "").length >= 8) return "tel:" + numero;
    if (canal === "telegram" && /^@?[a-zA-Z0-9_]{5,32}$/.test(cible)) return "https://t.me/" + cible.replace(/^@/, "") + "?text=" + msg;
    return "";
  }
  function nomCanal(c) {
    return ({ whatsapp: "WhatsApp", sms: "SMS", phone: "Téléphone", telegram: "Telegram" })[canalContact(c)] || "canal choisi";
  }
  function actionCanal(c) {
    return canalContact(c) === "phone" ? "Appeler le client" : "Ouvrir " + nomCanal(c);
  }

  /* Notes envoyées par le livreur au client — mode démo local.
     Elles sont partagées entre les pages du même navigateur/origine. */
  var CLE_NOTES_CLIENT = "corner69.notes.client";
  function lireNotesClient(ref) {
    var toutes = lire(CLE_NOTES_CLIENT, {}) || {};
    return Array.isArray(toutes[ref]) ? toutes[ref] : [];
  }
  function envoyerNoteClient(ref, texte) {
    texte = String(texte || "").trim().slice(0, 400);
    if (!texte) { dire("Écrivez un message avant de l'envoyer.", "ko"); return; }
    var toutes = lire(CLE_NOTES_CLIENT, {}) || {};
    var liste = Array.isArray(toutes[ref]) ? toutes[ref] : [];
    liste.push({ texte: texte, livreur: "Livreur", date: new Date().toISOString() });
    toutes[ref] = liste.slice(-30);
    try {
      localStorage.setItem(CLE_NOTES_CLIENT, JSON.stringify(toutes));
      dire("Message ajouté au suivi client.", "ok");
      rendre();
    } catch (e) {
      dire("Impossible d'enregistrer le message sur cet appareil.", "ko");
    }
  }

  function carte(c, rang) {
    var i = Number(c.etape || 0);
    var adresse = [c.adresse, c.code_postal, c.ville].filter(Boolean).join(", ");
    return '<article class="g-cmd' + (i >= 4 ? " g-cmd--finie" : "") + '">' +
      '<div class="g-cmd__tete">' +
        '<span>' + (typeof rang === "number" ? '<b class="g-rang">' + (rang + 1) + '</b> ' : "") +
        '<b class="g-cmd__ref">' + esc(c.ref) + '</b>' +
        '<span class="g-cmd__heure">' + heure(c.cree_le) + '</span></span>' +
        '<b class="g-cmd__total">' + euros(c.total) + '</b>' +
      '</div>' +
      '<div class="g-cmd__etat"><span class="g-cmd__puce">' + esc(pastille(i)) + '</span>' +
        '<span class="g-cmd__puce">🛵 Livraison</span>' +
        (c.creneau ? '<span class="g-cmd__heure">' + esc(c.creneau) + '</span>' : "") + '</div>' +
      '<div class="g-cmd__client">' +
        '<b>' + esc(c.client_nom) + '</b>' +
        (chiffres(c.client_tel).length >= 9
          ? ' · <a href="tel:' + esc(c.client_tel) + '">' + esc(c.client_tel) + '</a>'
          : "") +
        '<br>' + esc(adresse) +
        (c.note ? '<br><i>« ' + esc(c.note) + ' »</i>' : "") +
      '</div>' +
      (motDe(c.ref) || vehiculeDe(c.ref)
        ? '<div class="g-consigne">' +
            (vehiculeDe(c.ref) ? '<b>🚗 ' + esc(vehiculeDe(c.ref)) + '</b>' : "") +
            (motDe(c.ref) ? (vehiculeDe(c.ref) ? '<br>' : "") + '📝 ' + esc(motDe(c.ref)) : "") +
          '</div>'
        : "") +
      ((c.articles || []).length
        ? '<div class="g-cmd__articles">' + c.articles.map(function (a) {
            return a.qte + " × " + esc(a.nom);
          }).join("<br>") + '</div>'
        : "") +
      (window.Corner69Nav ? window.Corner69Nav.boutons(c) : "") +
      '<div class="bloc-champ" style="margin-top:11px">' +
        '<label class="etiquette" for="noteClient-' + esc(c.ref) + '">Contacter le client · ' + esc(nomCanal(c)) + '</label>' +
        '<textarea class="champ" id="noteClient-' + esc(c.ref) + '" rows="2" maxlength="400" ' +
          'placeholder="Bonjour, je suis votre livreur…"></textarea>' +
        '<div class="g-cmd__actions">' +
          '<button class="btn btn--fantome btn--mini" type="button" data-contact-client="' + esc(c.ref) + '">' + esc(actionCanal(c)) + '</button>' +
          (!API.enLigne ? '<button class="btn btn--fantome btn--mini" type="button" data-note-client="' + esc(c.ref) + '">Ajouter au suivi démo</button>' : '') +
        '</div>' +
        '<small class="r-aide">Le canal sélectionné par le client est conservé. Le message reste à valider dans l’application de messagerie.</small>' +
      '</div>' +
      '<div class="g-cmd__actions">' +
        (i < 2
          ? '<span class="g-cmd__heure">En attente de préparation par la boutique</span>'
          : (i === 2
            ? '<button class="btn btn--fantome btn--mini" type="button" data-livre="' + esc(c.ref) + '" data-etape="3">Partir</button>'
            : (i === 3
              ? '<button class="btn btn--accent btn--mini" type="button" data-livre="' + esc(c.ref) + '" data-etape="4">Livrée ✓</button>'
              : '<span class="g-cmd__fin">Livrée</span>'))) +
      '</div>' +
    '</article>';
  }

  /* Le mot du commerçant et le véhicule, posés depuis la gestion.
     Ils restent dans le navigateur en démonstration, et viendront
     de la base une fois Supabase branché. */
  function motDe(ref) {
    try {
      var m = JSON.parse(localStorage.getItem("corner69.messages.livreur")) || {};
      return m[ref] || "";
    } catch (e) { return ""; }
  }
  function vehiculeDe(ref) {
    try {
      var v = JSON.parse(localStorage.getItem("corner69.vehicule.cmd")) || {};
      return v[ref] || "";
    } catch (e) { return ""; }
  }

  function pastille(i) {
    var e = ["🧾 Reçue", "📦 Prête", "🛵 En tournée", "🎯 En route", "✅ Livrée"];
    return e[Math.max(0, Math.min(4, i))];
  }

  /* =======================================================
     ACTIONS
     ======================================================= */
  function marquer(ref, etape) {
    var c = null;
    for (var i = 0; i < ETAT.commandes.length; i++) if (ETAT.commandes[i].ref === ref) c = ETAT.commandes[i];
    if (!c) return;
    if (Number(etape) > Number(c.etape || 0) + 1) {
      dire("Cette étape n'est pas encore disponible.", "ko");
      return;
    }
    if (Number(c.etape || 0) < 2 && Number(etape) === 3) {
      dire("La boutique doit d'abord préparer la commande.", "ko");
      return;
    }

    if (c.demo || !API.enLigne) {
      var loc = lire(CLE_DEMO, {}) || {};
      if (loc[ref]) { loc[ref].etape = etape; }
      else { loc[ref] = { etape: etape, cree_le: c.cree_le }; }
      try { localStorage.setItem(CLE_DEMO, JSON.stringify(loc)); } catch (e) {}
      c.etape = etape;
      if (etape >= 4) ETAT.onglet = "finies";
      rendre();
      dire(ref + (etape >= 4 ? " livrée ✓" : " en route"), "ok");
      return;
    }

    API.livreurMarquer(mdp(), ref, etape).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.erreur) || "Refusé.");
      c.etape = Number(r.etape);
      c.statut = r.statut;
      if (c.etape >= 4) ETAT.onglet = "finies";
      rendre();
      dire(ref + (c.etape >= 4 ? " livrée ✓" : " en route"), "ok");
    }).catch(function (e) { dire(e.message, "ko"); });
  }

  /* =======================================================
     ÉVÉNEMENTS + DÉMARRAGE
     ======================================================= */
  document.addEventListener("click", function (e) {
    var ong = e.target.closest("[data-onglet]");
    if (ong) { ETAT.onglet = ong.getAttribute("data-onglet"); rendre(); return; }
    var contactBtn = e.target.closest("[data-contact-client]");
    if (contactBtn) {
      var refContact = contactBtn.getAttribute("data-contact-client");
      var commandeContact = ETAT.commandes.filter(function (x) { return x.ref === refContact; })[0];
      var carteContact = contactBtn.closest(".g-cmd");
      var champContact = carteContact && carteContact.querySelector("textarea");
      var texteContact = champContact ? champContact.value.trim() : "";
      if (!commandeContact) { dire("Commande introuvable.", "ko"); return; }
      if (!texteContact) texteContact = "Bonjour, je suis votre livreur pour la commande " + refContact + ". Je vous contacte au sujet de votre livraison.";
      var urlContact = lienMessage(commandeContact, texteContact);
      if (!urlContact) {
        dire(canalContact(commandeContact) === "telegram"
          ? "Le client a choisi Telegram, mais son identifiant ne permet pas d’ouvrir une conversation directe. Un envoi via le bot connecté doit être configuré."
          : "Aucune coordonnée valide n’est enregistrée pour le canal choisi par le client.", "ko");
        return;
      }
      window.location.href = urlContact;
      return;
    }
    var noteBtn = e.target.closest("[data-note-client]");
    if (noteBtn) {
      var refNote = noteBtn.getAttribute("data-note-client");
      var carteNote = noteBtn.closest(".g-cmd");
      var champNote = carteNote && carteNote.querySelector("textarea");
      envoyerNoteClient(refNote, champNote ? champNote.value : "");
      return;
    }
    var lv = e.target.closest("[data-livre]");
    if (lv) { marquer(lv.getAttribute("data-livre"), Number(lv.getAttribute("data-etape"))); return; }
  });

  function demarrer() {
    if (window.Corner69StoreConfig) {
      window.Corner69StoreConfig.apply();
    } else {
      var theme = (window.CORNER69 && window.CORNER69.identite && window.CORNER69.identite.theme) || "nuit-cafe";
      if (window.Corner69Theme) window.Corner69Theme.appliquer(theme);
    }
    if (API.enLigne && mdp()) charger(false);
    else rendreConnexion();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
