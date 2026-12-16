# V221 — Le client qui revient n'a plus rien à retaper

Les coordonnées étaient déjà gardées sur le téléphone du client, mais le formulaire complet s'affichait quand même à chaque fois. Désormais :
- **Carte « 👋 Re-bonjour Léa ! » :** elle résume le nom, le téléphone, l'adresse (en livraison) et la note. Le formulaire est replié, et un seul appui sur « Confirmer la commande » suffit.
- **Mode de réception retenu :** le client retrouve son dernier choix (retrait, livraison ou envoi). Son moyen de contact était déjà retenu.
- **« Modifier »** rouvre le formulaire, déjà rempli.
- **« Ce n'est pas moi »** efface les coordonnées de ce téléphone (pratique sur un téléphone partagé) et repart d'un formulaire vide.
- La carte n'apparaît que d'après les coordonnées **enregistrées** lors d'une commande précédente, jamais pendant la première saisie. Si le client passe en livraison sans adresse connue, le formulaire s'ouvre.
- Rien n'est envoyé en ligne : tout reste sur le téléphone du client.

Test : `tests/e2e/e2e-client-habitue-v221.js` (7 contrôles). Il échoue sur l'ancienne version.

Version de cache : `?v=217` / `stv-217`.
