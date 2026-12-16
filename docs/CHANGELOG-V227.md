# V227 — Notifications de suivi plus claires

- Notification au client : la commande en titre (« Commande BD9WKZPMA3 »), l'étape dans le texte (« 🚚 Votre commande est en route. »). Le nom de la boutique n'est plus répété.
- Le « from <nom de l'app> » visible sur iPhone est ajouté par iOS lui-même ; depuis iOS 18.5 il reste en anglais quel que soit la langue du téléphone et ne peut être ni traduit ni retiré par un site (bug Apple).
- push-api déployée (v7) ; démarrage vérifié, la clé des notifications est inchangée (aucun téléphone à réabonner).

Test : `tests/test-v227-notif-titre.py` (3).
NON VÉRIFIÉ : rendu sur l'iPhone d'un client.
