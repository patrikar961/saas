# V199 — Création de boutique en 3 étapes

- Le formulaire unique devient 3 étapes avec barre de progression : **Votre commerce** (nom, activité), **Votre offre**, **Votre compte** (e-mail, mot de passe, conditions).
- L'adresse de la boutique se déduit du nom et s'affiche en une ligne (« Votre lien : … · Modifier ») ; le champ ne s'ouvre que si on veut la changer ou si elle est déjà prise.
- L'activité se choisit avec 11 tuiles à pictogramme (la liste d'origine reste dans la page, invisible, pour l'accessibilité et la compatibilité).
- Impossible de passer à l'étape suivante avec un nom vide ou une adresse prise ; récapitulatif (boutique · activité · offre) avant la création.
- Aucun changement côté serveur : mêmes champs, mêmes vérifications, même envoi.
- Cache : v=196, service worker stv-196.
