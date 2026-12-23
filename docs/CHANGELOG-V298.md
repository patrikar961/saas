# V298 — Vérification d'identité : la photo et la vidéo prises arrivent bien

Problème : sur téléphone, l'appareil photo s'ouvrait mais la photo / vidéo prise ne partait pas.
Cause probable (NON VÉRIFIÉ sur un vrai téléphone) : pendant que la caméra était ouverte, la page se rechargeait
(mise à jour automatique de l'application installée) ou était redessinée, et le fichier pris était perdu.

- Pendant la prise et l'envoi d'une photo ou d'une vidéo, la page ne se recharge plus toute seule.
- Le fichier pris est envoyé même si la page a été redessinée entre-temps (une seule fois).
- Sous chaque tuile : « ou choisir une photo dans ma galerie » / « ou choisir une vidéo déjà filmée »
  (solution de repli si filmer depuis la page ne marche pas sur un téléphone).
- Test : `tests/e2e/e2e-verif-camera-v298.js`.
