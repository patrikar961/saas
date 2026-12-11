/* ShopTavitrine — rendez-vous côté vitrine (V171).
   - Outils d'affichage communs (jours proposés, dates en français, fichier agenda .ics).
   - Mode démonstration : créneaux, réservation, suivi et annulation calculés sur l'appareil, avec les mêmes
     règles que le serveur (horaires par jour, pause, pas, durée, délais, capacité, confirmation, annulation).
   En ligne, la vérité est côté serveur (tenant-storefront-api → fonctions SQL v171) : ce module n'y décide rien. */
(function () {
  "use strict";
  var CLE_RDV = "corner69.rdv.demo", CLE_MES = "corner69.rdv.mes";
  function lire(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function ent(v, min, max, def) { var n = Number(v); return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : def; }

  /* Mêmes valeurs par défaut et bornes que tenant_rdv_conf_v171. */
  function conf(reglages) {
    var r = reglages && reglages.rendez_vous && typeof reglages.rendez_vous === "object" ? reglages.rendez_vous : {};
    return {
      actif: r.actif === true,
      confirmation: r.confirmation === "manuelle" ? "manuelle" : "auto",
      capacite: ent(r.capacite, 1, 20, 1),
      pas: [10, 15, 20, 30, 60].indexOf(Number(r.pas)) !== -1 ? Number(r.pas) : 30,
      delai_max_jours: ent(r.delai_max_jours, 1, 180, 30),
      delai_min_heures: ent(r.delai_min_heures, 0, 72, 2),
      annulation_client: r.annulation_client !== false,
      annulation_heures: ent(r.annulation_heures, 0, 168, 24),
      horaires: r.horaires && typeof r.horaires === "object" ? r.horaires : {}
    };
  }
  function iso(d) { var m = d.getMonth() + 1, j = d.getDate(); return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (j < 10 ? "0" : "") + j; }
  function jourDe(isoJour) { var p = isoJour.split("-"); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }
  function dowIso(d) { var x = d.getDay(); return String(x === 0 ? 7 : x); }
  function plages(c, isoJour) {
    var l = c.horaires[dowIso(jourDe(isoJour))];
    return (Array.isArray(l) ? l : []).filter(function (p) {
      return p && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(p.debut || "") && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(p.fin || "");
    });
  }
  /* Jours proposés au client (aujourd'hui → délai maximal), avec l'indication « fermé ». */
  function jours(c, maintenant) {
    var base = maintenant ? new Date(maintenant) : new Date(), out = [];
    for (var k = 0; k <= c.delai_max_jours && k < 60; k++) {
      var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + k), i = iso(d);
      out.push({ jour: i, ouvert: plages(c, i).length > 0, libelle: k === 0 ? "Aujourd’hui" : k === 1 ? "Demain" : d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) });
    }
    return out;
  }
  function mn(h) { return Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)); }
  function hhmm(m) { var h = Math.floor(m / 60), r = m % 60; return (h < 10 ? "0" : "") + h + ":" + (r < 10 ? "0" : "") + r; }
  /* Créneaux libres (démo) : miroir de tenant_booking_slots_v171. */
  function creneauxLocaux(c, duree, isoJour, reservations, maintenant) {
    var now = maintenant ? new Date(maintenant).getTime() : Date.now(), out = [];
    var auj = iso(new Date(now)), max = iso(new Date(jourDe(auj).getTime() + c.delai_max_jours * 86400000));
    if (isoJour < auj || isoJour > max) return out;
    plages(c, isoJour).forEach(function (p) {
      for (var m = mn(p.debut); m + duree <= mn(p.fin); m += c.pas) {
        var d = jourDe(isoJour); d.setMinutes(m);
        var debut = d.getTime(), fin = debut + duree * 60000;
        if (debut < now + c.delai_min_heures * 3600000) continue;
        var pris = (reservations || []).filter(function (b) {
          return (b.statut === "demande" || b.statut === "confirmee") && new Date(b.debut).getTime() < fin && new Date(b.fin).getTime() > debut;
        }).length;
        if (pris < c.capacite) out.push(hhmm(m));
      }
    });
    return out;
  }
  function quand(isoDate) {
    try { return new Date(isoDate).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; }
  }
  function libDuree(m) { m = Number(m) || 0; var h = Math.floor(m / 60), r = m % 60; return h ? h + " h" + (r ? " " + (r < 10 ? "0" : "") + r : "") : m + " min"; }
  /* Fichier agenda (.ics) pour ajouter le rendez-vous au calendrier du téléphone. */
  function ics(rdv, nomBoutique) {
    var f = function (x) { return new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); };
    var t = function (s) { return String(s || "").replace(/([,;\\])/g, "\\$1").replace(/\n/g, " "); };
    return "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//ShopTavitrine//RDV//FR\r\nBEGIN:VEVENT\r\nUID:" + t(rdv.ref) + "@shoptavitrine\r\nDTSTAMP:" + f(Date.now()) +
      "\r\nDTSTART:" + f(rdv.debut) + "\r\nDTEND:" + f(rdv.fin) + "\r\nSUMMARY:" + t((rdv.prestation && rdv.prestation.nom) || "Rendez-vous") + (nomBoutique ? " — " + t(nomBoutique) : "") +
      "\r\nDESCRIPTION:Référence " + t(rdv.ref) + "\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
  }
  /* Rendez-vous de ce téléphone (référence + jeton de suivi). */
  function mes() { var l = lire(CLE_MES, []); return Array.isArray(l) ? l : []; }
  function garder(ref, jeton) { var l = mes().filter(function (x) { return x.ref !== ref; }); l.unshift({ ref: ref, jeton: jeton }); ecrire(CLE_MES, l.slice(0, 20)); }
  function annulable(c, rdv, maintenant) {
    if (!rdv || (rdv.statut !== "demande" && rdv.statut !== "confirmee") || !c.annulation_client) return false;
    return new Date(rdv.debut).getTime() - (maintenant || Date.now()) >= c.annulation_heures * 3600000;
  }

  /* ---------- API de démonstration (même forme que l'API en ligne) ---------- */
  function refAlea() { var a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = ""; for (var i = 0; i < 10; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
  function demo(reglages, prestation) { return { c: conf(reglages), p: prestation }; }
  var DEMO = {
    creneaux: function (reglages, prestation, jour) {
      var c = conf(reglages);
      if (!c.actif) return Promise.reject(new Error("Les rendez-vous ne sont pas ouverts dans cette boutique."));
      if (!prestation || !prestation.rdv) return Promise.reject(new Error("Cette prestation n'est pas réservable."));
      return Promise.resolve({ ok: true, creneaux: creneauxLocaux(c, prestation.rdv.duree, jour, lire(CLE_RDV, [])), duree: prestation.rdv.duree });
    },
    reserver: function (reglages, prestation, jour, heure, client) {
      var c = conf(reglages), liste = lire(CLE_RDV, []) || [];
      if (!c.actif) return Promise.reject(new Error("Les rendez-vous ne sont pas ouverts dans cette boutique."));
      if (creneauxLocaux(c, prestation.rdv.duree, jour, liste).indexOf(heure) === -1) return Promise.reject(new Error("Ce créneau vient d'être pris. Choisissez-en un autre."));
      var d = jourDe(jour); d.setMinutes(mn(heure));
      var jeton = refAlea() + refAlea() + refAlea();
      var rdv = { id: "demo-" + Date.now(), ref: refAlea(), jeton: jeton, statut: c.confirmation === "manuelle" ? "demande" : "confirmee",
        debut: d.toISOString(), fin: new Date(d.getTime() + prestation.rdv.duree * 60000).toISOString(), prestation_id: prestation.id,
        prestation: { nom: prestation.nom, duree: prestation.rdv.duree, prix: prestation.prix }, client: client, cree_le: new Date().toISOString(), maj_le: new Date().toISOString() };
      liste.push(rdv); ecrire(CLE_RDV, liste);
      return Promise.resolve({ ok: true, ref: rdv.ref, jeton: jeton, statut: rdv.statut, debut: rdv.debut, fin: rdv.fin, prestation: rdv.prestation });
    },
    suivre: function (ref, jeton) {
      var b = (lire(CLE_RDV, []) || []).filter(function (x) { return x.ref === ref && x.jeton === jeton; })[0];
      return b ? Promise.resolve({ ok: true, rdv: { ref: b.ref, statut: b.statut, debut: b.debut, fin: b.fin, prestation: b.prestation } }) : Promise.reject(new Error("Rendez-vous introuvable."));
    },
    annuler: function (reglages, ref, jeton) {
      var c = conf(reglages), liste = lire(CLE_RDV, []) || [], b = liste.filter(function (x) { return x.ref === ref && x.jeton === jeton; })[0];
      if (!b) return Promise.reject(new Error("Rendez-vous introuvable."));
      if (b.statut !== "demande" && b.statut !== "confirmee") return Promise.reject(new Error("Ce rendez-vous ne peut plus être annulé."));
      if (!c.annulation_client) return Promise.reject(new Error("L'annulation en ligne n'est pas proposée : contactez la boutique."));
      if (!annulable(c, b)) return Promise.reject(new Error("Il est trop tard pour annuler en ligne : contactez la boutique."));
      b.statut = "annulee"; b.maj_le = new Date().toISOString(); b.client = Object.assign({}, b.client, { annule_par: "client" });
      ecrire(CLE_RDV, liste);
      return Promise.resolve({ ok: true, statut: "annulee" });
    }
  };
  window.STVRendezVous = { conf: conf, jours: jours, creneauxLocaux: creneauxLocaux, quand: quand, libDuree: libDuree, ics: ics,
    mes: mes, garder: garder, annulable: annulable, DEMO: DEMO, _demo: demo };
})();
