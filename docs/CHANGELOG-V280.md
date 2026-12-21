# V280 — Statistiques et sauvegarde des données du commerçant

## 📊 Statistiques (gestion → Plus → Statistiques ; onglet sur ordinateur)
- Période : 7 jours, 30 jours ou 12 mois, comparée à la période précédente (+/− %).
- Ventes, commandes, panier moyen, clients (dont revenus plusieurs fois). Les annulées ne comptent pas (signalées à part).
- Ventes par jour (7 / 30 jours) ou par mois (12 mois), produits les plus vendus (chiffre d'affaires et quantité),
  moments forts (heure et jour de la semaine), répartition livraison / retrait / envoi.
- Le serveur n'envoie que le nécessaire : ni nom, ni téléphone, ni adresse (le client est remplacé par une empreinte
  pour compter les clients). Jusqu'à 20 000 commandes (avant : les 200 dernières seulement pour l'accueil).

## 💾 Sauvegarder mes données (en bas de Statistiques)
- Mes commandes, Mes clients (regroupés par numéro, total dépensé), Mes produits : tableaux qui s'ouvrent dans
  Excel, Numbers ou Google Sheets (séparateur « ; », virgule décimale, accents conservés).
- Sauvegarde complète : un fichier avec commandes, produits, catégories et réglages.
- Sécurité : réservé au commerçant (l'assistance ShopTavitrine ne peut pas télécharger) ; codes PCS jamais inclus ;
  aucune cellule ne peut lancer de formule à l'ouverture (=, +, -, @ neutralisés).

Serveur : `tenant-business-api` v54 (actions `orders/stats` et `orders/export`), vérifiée identique au dépôt.
Démo locale : mêmes actions simulées.
Tests : `tests/test-stats-sauvegarde-v280.mjs` (8, vrai code serveur) ; `tests/e2e/e2e-stats-sauvegarde-v280.js` (13).
Non vérifié sur un vrai téléphone ni sur une vraie boutique.
