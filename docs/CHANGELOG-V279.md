# V279 — Modèle de vitrine « Néon »

Nouveau modèle inspiré du style des vitrines « néon » (noir profond, vert acide, titres condensés inclinés),
dessiné de zéro : aucun logo, aucune photo ni aucun texte d'une autre marque. Le commerçant y met les siens.

- Proposé pour chaque activité : c69-61 à c69-70 (« Signature · Néon » dans le choix du modèle).
- Grande photo pleine largeur en haut (la bannière de la boutique), titre en néon.
- Deux gros boutons de contact sous la photo (les deux premiers canaux allumés dans Contacts : Telegram, WhatsApp…).
- Titre géant en deux lignes (« Nous sommes de / RETOUR ! »), accroche avec barre verte ; les **mots entre deux étoiles** sont surlignés.
- Bloc incliné « Nous contacter sur Telegram @… » + lien vers le deuxième canal.
- Menu Accueil / Catalogue / Suivi / Compte en capitales, catalogue en cartes carrées.

Sans impact sur les autres boutiques : tout le style est rangé sous `data-template-style="neon"`, posé seulement
par ce modèle ; les blocs ajoutés ne sont créés qu'avec lui (vérifié par test sur Streetwear c69-51 et un modèle classique).

Serveur : migration `corner69_v279_modele_neon` (accepte c69-61 à c69-70, activité = numéro − 61) — testée dans une
transaction annulée puis appliquée ; `admin-boutiques` redéployée (v43) avec le même intervalle.
Tests : `e2e-modele-neon-v279.js` (9) ; `e2e-modeles-vitrine-v189.js` compte désormais 70 modèles.
Non vérifié sur un vrai téléphone.
