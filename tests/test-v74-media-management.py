from pathlib import Path

root = Path(__file__).resolve().parents[1]
ui = (root / "docs/tenant-central-gestion.js").read_text()
media_api = (root / "supabase/functions/tenant-media-api/index.ts").read_text()
product_api = (root / "supabase/functions/tenant-business-api/index.ts").read_text()
migration = (root / "supabase/migrations/20261209_corner69_v74_tenant_media_storage.sql").read_text()
local_admin = (root / "docs/gestion.js").read_text()
storefront = (root / "docs/app.js").read_text()
checks = {
    "Gestion centrale propose l'ajout de photos produit": 'id="c46-product-media"' in ui,
    "Gestion centrale propose l'ajout de vidéo produit": 'id="c46-product-video"' in ui,
    "Gestion centrale propose photos et vidéos catalogue": 'id="c46-catalog-media"' in ui and 'id="c46-catalog-video"' in ui,
    "Upload central utilise une requête multipart authentifiée": 'Authorization: "Bearer " + state.token' in ui and 'body: form' in ui,
    "Le type de médiathèque est déterminé avant le contrôle de capacité": ui.index('var scope = (isProductPhoto || isProductVideo) ? "product" : "catalog";') < ui.index('if (scope === "product") {', ui.index('root.addEventListener("change"')),
    "Les médias en attente sont ajoutés à la fiche avant sauvegarde": 'contenu.media_gallery = (Array.isArray(contenu.media_gallery) ? contenu.media_gallery : []).concat(pendingMedia);' in ui,
    "Suppression de média disponible dans l'interface": 'name === "remove-media"' in ui and 'mediaCall("delete"' in ui,
    "Upload vérifie la session Supabase côté serveur": 'db.auth.getUser(authorization.slice(7))' in media_api,
    "Upload vérifie l'appartenance owner et le statut actif": 'membership.role !== "owner"' in media_api and 'membership.statut !== "active"' in media_api,
    "Chemin de stockage dérivé du boutique_id serveur": '`${boutique.id}/${folder}/' in media_api,
    "Types MIME autorisés explicitement": 'extByType' in media_api and 'image/webp' in media_api and 'video/mp4' in media_api,
    "Taille de fichier plafonnée à 4 Mo": '4 * 1024 * 1024' in media_api,
    "Suppression limitée au dossier de la boutique": 'path.startsWith(`${boutique.id}/`)' in media_api,
    "Bucket public sans droits directs anon/authenticated": "  true," in migration and "Pas de policy INSERT/UPDATE/DELETE" in migration,
    "API produit borne la galerie à 30 médias": 'contenu.media_gallery.length > 30' in product_api,
    "API produit vérifie le préfixe du chemin tenant/produit": '`${boutique.id}/products/${productId}/`' in product_api,
    "API reconstruit les URL publiques depuis le chemin stocké": 'getPublicUrl(path)' in product_api,
    "Réglages bornent les médias catalogue à 20": 'body.data.catalogue_medias.length > 20' in product_api,
    "Gestion locale accepte plusieurs visuels de catalogue": 'id="bPhoto" type="file" accept="image/*" multiple' in local_admin,
    "Gestion locale accepte une vidéo de catalogue": 'id="bVideoFichier"' in local_admin,
    "Vitrine locale affiche les médias complémentaires": 'banniere__galerie' in storefront and 'banniere__video' in storefront,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " — " + name)
print(f"\n{len(checks)-len(failed)}/{len(checks)} contrôles V74 réussis")
if failed:
    raise SystemExit(1)
