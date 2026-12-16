# V228 — Plus de son de vidéo en arrière-plan

- La vidéo d'un produit (ou de la bannière) s'arrête quand le client quitte la fiche produit, passe à une autre page de la boutique (panier, commande, suivi…), change d'onglet, verrouille son téléphone ou met l'application en arrière-plan.
- Vidéos envoyées par la boutique : mises en pause. Vidéos YouTube / Vimeo : le lecteur est rechargé, il s'arrête net.

Test : `tests/e2e/e2e-videos-silence-v228.js` (3 contrôles ; échoue sans la correction).
NON VÉRIFIÉ : sur un vrai iPhone avec une vraie vidéo.
