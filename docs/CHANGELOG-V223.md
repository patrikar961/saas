# V223 — Offre de lancement : Complète à 149 € de mise en route (au lieu de 450 €) jusqu'au 31 janvier 2027

Choix du propriétaire : 149 € de mise en route, valable jusqu'au 31 janvier 2027, et l'Essentielle retirée de la page.

**Serveur de paiement (`platform-billing`)**
- La mise en route de la Complète coûte 14 900 centimes pour tout paiement jusqu'au 31 janvier 2027 à 23 h 59 (heure de Paris), puis de nouveau 45 000 centimes dès le 1er février, sans rien changer à la main.
- Sur la page de paiement, la ligne s'appelle « ShopTavitrine Complète — mise en route, offre de lancement ».
- L'état renvoie `complete_installation` (le prix du moment), `complete_installation_normal` (450) et `lancement_fin`.
- La mensualité (50 €), le passage Essentielle → Complète (100 €) et la maintenance de l'Essentielle (50 €) ne changent pas.
- Une boutique déjà en Essentielle garde son offre et ses conditions.

**Page de présentation**
- Une seule offre, « Complète », avec l'ancien prix barré : ~~450 €~~ **149 €** + 50 €/mois. Un encadré indique « Mise en route à 149 € pour toute boutique ouverte jusqu'au 31 janvier 2027 inclus. Ensuite : 450 €. », et le bouton dit « Profiter de l'offre de lancement ».
- La FAQ dit maintenant « Combien ça coûte ? ». Les questions sur l'Essentielle sont retirées. Accroche et description mises à jour.
- Après le 31 janvier 2027, la page affiche d'elle-même 450 €, à la même date que le serveur.

**Inscription et espace commerçant**
- Seule la Complète est proposée, avec le prix de lancement. Le bouton dit « Payer 149 € + 50 €/mois ». Un ancien lien `?offre=essentielle` mène à la Complète.
- Dans l'espace commerçant, une boutique pas encore réglée ne voit plus que la Complète, avec la mention de l'offre de lancement.
- CGU : l'offre de lancement y est ajoutée. Les conditions de l'Essentielle restent écrites pour les boutiques qui l'ont déjà.

Tests : `tests/test-abonnements-v176.mjs` (vrai code serveur : 149 € jusqu'au 31/01 23 h 59, 450 € dès le 1er février), `tests/e2e/e2e-abonnements-v176.js` (parcours d'inscription en Complète), `tests/test-v187-offres.py`, `tests/test-v185-pwa-lancer.py`.

Version de cache : `?v=219` / `stv-219`.
