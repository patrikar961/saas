# V300 — Aperçu des liens de boutique (WhatsApp, Instagram, SMS…)

Avant : un lien de boutique partagé montrait l'image et le texte de ShopTavitrine.
Les messageries ne lisent pas le JavaScript : elles voyaient la page commune.

- Nouveau lien court par boutique : `shoptavitrine.com/b/<boutique>/`. Son aperçu montre le nom, le texte et la photo
  de LA boutique, puis ouvre aussitôt la vitrine.
- Gestion → Réglages → Apparence → « Lien de votre boutique » : le lien, un bouton Partager, un aperçu,
  le texte sous le lien et le choix de la photo (bannière, logo ou photo d'un produit).
- Les pages `docs/b/` sont mises à jour toutes les 15 minutes par `.github/workflows/apercus-liens.yml`
  (`outils-site/generer-apercus.py`), à partir de la liste publique `boutique-apercus` (fonction déployée, v1).
- Boutique toute neuve : son lien marche tout de suite (`404.html` ouvre la boutique) ; l'aperçu arrive au passage suivant.
- Les anciens liens `index.html?boutique=…` marchent toujours mais gardent l'aperçu ShopTavitrine
  (impossible autrement sur cet hébergement).
- Tests : `tests/test-apercus-liens-v300.py`, `tests/test-boutique-apercus-v300.mjs`, `tests/e2e/e2e-apercus-liens-v300.js`.
