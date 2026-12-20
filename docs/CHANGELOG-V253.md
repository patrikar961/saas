# V253 — Protection légère des images de la vitrine

Sur la vitrine (index.html) : plus de menu « Enregistrer l'image » à l'appui long sur iPhone, clic droit bloqué, glisser-déposer bloqué, bouton Télécharger retiré des vidéos.
Les images ne reçoivent plus le toucher (`pointer-events:none`) : le menu d'appui long de Chrome sur iPhone (Enregistrer, Copier, Ouvrir l'image) ne peut plus s'ouvrir sur elles.
Limite : une capture d'écran ou les outils du navigateur restent possibles. L'adresse Supabase des images reste visible dans le code de la page ; la masquer demande un relais sur le domaine de la boutique (non fait, en attente d'accord).
Fichiers : docs/protection-images.js (nouveau), docs/theme.css, docs/tenant-loader.js, docs/index.html, docs/sw.js.
