/* SHOPTAVITRINE — indicateur non intrusif du mode local.
   Il ne modifie aucune donnée et disparaît si la configuration passe en ligne. */
(function () {
  'use strict';
  function afficherRepereDemo() {
    if (!document.body || window.CORNER69_EN_LIGNE === true) return;
    if (document.querySelector('[data-c69-demo-bar], #bandeau.demo-bande')) return;

    var bandeau = document.createElement('aside');
    bandeau.className = 'c69-demo-bar';
    bandeau.setAttribute('data-c69-demo-bar', '');
    bandeau.setAttribute('role', 'status');
    bandeau.setAttribute('aria-label', 'Mode démonstration locale');

    var label = document.createElement('span');
    label.className = 'c69-demo-bar__label';
    var point = document.createElement('span');
    point.className = 'c69-demo-bar__dot';
    point.setAttribute('aria-hidden', 'true');
    var texte = document.createElement('span');
    texte.className = 'c69-demo-bar__text';
    texte.textContent = 'DÉMO LOCALE — aucun serveur connecté, données sur cet appareil';
    label.append(point, texte);

    var lien = document.createElement('a');
    lien.className = 'c69-demo-bar__link';
    var tenantSlug = window.CORNER69_TENANT && window.CORNER69_TENANT.slug;
    lien.href = 'lancer.html?mode=local&boutique=' + encodeURIComponent(tenantSlug || 'prospect-demo');
    lien.textContent = 'Centre de démo';
    lien.setAttribute('aria-label', 'Retour au centre de démonstration SHOPTAVITRINE');

    bandeau.append(label, lien);
    document.body.insertBefore(bandeau, document.body.firstChild);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', afficherRepereDemo, { once: true });
  } else {
    afficherRepereDemo();
  }
}());
