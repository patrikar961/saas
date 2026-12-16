# V226 — Fenêtre « Suivez votre commande » repensée, emoji et icônes de la boutique

- Fenêtre « Dernière étape » (juste après la commande) refaite : logo de la boutique ou **emoji choisi par le commerçant**, nom de la boutique, « ✅ Commande … reçue », titre « Suivez votre commande en direct », frise des étapes (reçue → confirmée → prête → en route → livrée), un seul gros bouton, Telegram en second choix avec son icône, « Plus tard » discret. Feuille en bas d'écran sur téléphone, aux couleurs de la boutique.
- Gestion → Réglages → Prévenir mes clients → « Comment vos clients sont prévenus » : **« Votre emoji sur la fenêtre de suivi »** (10 emojis en un appui, ou le sien ; « Logo » pour revenir au logo). Enregistré dans les réglages publics de la fenêtre d'accueil (aucun changement serveur).
- **Icônes personnelles** : un fichier déposé dans `docs/icones/` (`cloche.png`, `telegram.png`, `whatsapp.png`, `sms.png`, `phone.png`) remplace le pictogramme du même nom sur la vitrine et dans la gestion. Sans fichier, rien ne change. Voir `docs/icones/LISEZMOI.md`.

Tests : `tests/e2e/e2e-suivi-feuille-v226.js` (8) ; v219, v220, v221 inchangés et verts.
NON VÉRIFIÉ : rendu sur un vrai iPhone.
