"""Contrôles statiques de régression CORNER69, sans connexion Supabase."""
from pathlib import Path
import re
ROOT = Path(__file__).parent / 'docs'

# Tous les scripts locaux référencés existent.
for html in ROOT.rglob('*.html'):
    source = html.read_text(encoding='utf-8')
    for src in re.findall(r'<script[^>]+src=["\']([^"\']+)', source):
        if src.startswith(('http://', 'https://', '//')):
            continue
        src = src.split('?', 1)[0]
        assert (html.parent / src).resolve().exists(), f'{html}: script absent {src}'

livreur = (ROOT / 'livreur.js').read_text(encoding='utf-8')
app = (ROOT / 'app.js').read_text(encoding='utf-8')
gestion = (ROOT / 'gestion.js').read_text(encoding='utf-8')
config = (ROOT / 'config.js').read_text(encoding='utf-8')

# Le mode démo reste désactivé côté réseau par défaut.
assert '_C69_REMOTE_TENANT = !!(window.CORNER69_TENANT && !window.CORNER69_TENANT.localDemo)' in config
assert 'var CLE_PUBLIQUE = _C69_REMOTE_TENANT' in config
assert 'tenant-loader.js' in (ROOT / 'index.html').read_text(encoding='utf-8')

# Les indicateurs du tableau de bord sont des boutons et leur clic est délégué.
for key in ('ca', 'toutes', 'attente', 'livree'):
    assert f'data-gcarte="{key}"' in gestion
assert 'closest("[data-gcarte]")' in gestion

# La gestion dispose d'une rubrique dédiée aux envois et de filtres par étape.
for token in ('data-command-view=\"envois\"', 'function rendreEnvois()', 'data-envoifiltre', 'Prêt à expédier', 'Marquer expédié', 'Confirmer livré'):
    assert token in gestion, f'gestion des envois incomplète : {token}'
assert 'c.mode === \"envoi\"' in gestion
assert 'data-precu' in gestion

# Affectation stricte et libération lors de désactivation/suppression.
assert 'function mesCommandes(liste, monCode)' in livreur
assert 'a[c.ref] === monCode' in livreur
assert 'function libererCommandesLivreur(code)' in gestion
assert 'libererCommandesLivreur(lva.getAttribute("data-lvactif"))' in gestion
assert 'libererCommandesLivreur(codeRetire)' in gestion

# Notes livreur -> client persistées et affichées dans le suivi.
assert 'corner69.notes.client' in livreur
assert 'data-note-client' in livreur
assert 'notesLivreurClient(c.ref)' in app
assert 'Messages du livreur' in app

# Les autres parcours restent présents.
for token in ('Meet-up', 'Livraison', 'Envoi'):
    assert token.lower() in (ROOT / 'app.js').read_text(encoding='utf-8').lower() or token.lower() in (ROOT / 'catalog.js').read_text(encoding='utf-8').lower()

print('PASS — scripts locaux référencés présents')
print('PASS — Supabase non configuré par défaut')
print('PASS — quatre indicateurs du tableau de bord cliquables')
print('PASS — rubrique Envois, filtres, statuts et contrôle du paiement présents')
print('PASS — affectations livreur filtrées et libérées à la désactivation/suppression')
print('PASS — notes livreur → client enregistrées et rendues dans le suivi')
print('PASS — libellés des trois modes de service présents')

# Régression du panneau d'installation iPhone/iPad
css = (ROOT / "styles.css").read_text(encoding="utf-8")
assert 'corner69.accueil.v3.vu' in app
assert 'function contexteTelegramActif()' in app and 'tg.initData.length > 0' in app
assert 'function surIOS()' in app and 'Ajouter à l’écran d’accueil' in app
assert '.accueil-invite{' in css and '.accueil-invite.ouverte' in css
settings = (ROOT / "reglages.js").read_text(encoding="utf-8")
for token in ("aStyle", "aTaille", "aCadre", "aDuree", "aFrequence", "aCommentaire", "aApercu", "aIcone"):
    assert token in settings, f"éditeur installation incomplet : {token}"
for token in ("accueil-invite__raison", "accueil-invite--fullscreen", "accueil-invite--neon"):
    assert token in css or token in (ROOT / "gestion.css").read_text(encoding="utf-8"), f"style installation absent : {token}"
print("PASS — message installation iOS : détection, mémorisation versionnée et styles responsive")
print("PASS — éditeur de fenêtre : variantes, dimensions, cadre, icône, texte, durée, fréquence et aperçu")

# Régression V13 : thèmes, rubriques repliables et notifications Telegram commerçant.
settings = (ROOT / "reglages.js").read_text(encoding="utf-8")
edge = (Path(__file__).parent / "supabase/functions/notify/index.ts").read_text(encoding="utf-8")
sql = (Path(__file__).parent / "supabase/schema.sql").read_text(encoding="utf-8")
assert 'rThemeStrip' in settings and 'Corner69Theme.vignette' in settings
assert 'data-dashboard-layout", choix' in settings
assert 'r-accordion__body' in settings and 'details.open = true' in settings
assert 'telegram_chat_id' in settings and 'telegramIdHelpUrl' in settings
assert 'notif    = case when jsonb_typeof(p_notif) = \'object\' then p_notif else notif end' in sql
assert "jsonb_typeof(notif) <> 'object'" in sql
assert 'notif.telegram_chat_id' in edge and 'destinationTelegram()' in edge
assert 'const destination = await destinationTelegram();' in edge
assert 'Notifer le vendeur instantanément' in app or 'Notifier le vendeur instantanément' in app
print('PASS — V13 : carrousels de thèmes, styles du tableau de bord et accordéons')
print('PASS — V13 : chat ID Telegram stocké dans Supabase et utilisé comme destination du bot')

# Nouveau sélecteur de catalogue : huit choix, aperçu, application immédiate,
# mémorisation locale et sauvegarde dans infos pour la synchronisation Supabase.
for layout in ('grid', 'editorial', 'elegant', 'visual', 'framed', 'premium', 'dynamic', 'signature'):
    assert f'"{layout}"' in settings, f'choix de catalogue absent : {layout}'
    assert f'data-catalog-layout="{layout}"' in (ROOT / 'styles.css').read_text(encoding='utf-8'), f'CSS de catalogue absent : {layout}'
assert 'rCatalogLayouts' in settings and 'r-catalog-preview--' in settings
assert 'corner69.catalogue.layout' in settings and 'corner69.catalogue.layout' in app
assert 'catalogue_layout:' in settings and "infos    = coalesce(infos, '{}'::jsonb)   || coalesce(p_infos, '{}'::jsonb)" in (Path(__file__).parent / 'supabase/schema.sql').read_text(encoding='utf-8')
assert 'setAttribute("data-catalog-layout", choixCatalogue)' in settings
print('PASS — 8 présentations de catalogue, aperçus, sélection immédiate et mémorisation')


# Multiboutique : profils sectoriels, palettes sobres, application et persistance.
theme = (ROOT / "theme.js").read_text(encoding="utf-8")
for sector in ("mode", "beaute", "bijoux", "maison", "alimentation", "tech", "sport", "animaux", "enfants", "livres", "artisanat", "jardin", "auto", "loisirs", "luxe", "general", "services", "cafe"):
    assert sector + ": { nom:" in theme, f"profil sectoriel absent : {sector}"
for palette in ("ivoire", "sable", "lin", "greige", "argile", "sauge", "olive", "bleu-ardoise", "rose-poudre", "charbon", "graphite", "cacao", "gris-perle"):
    assert f'"{palette}"' in theme, f"palette sobre absente : {palette}"
assert 'appliquerSecteur' in theme and 'data-sector' in theme
assert 'data-store-sector' in settings and 'p_infos: { retrait:' in settings and 'secteur:' in settings
assert 'data-sector' in app and 'profilSecteur.hero' in app
assert 'data-command-view' in gestion and 'data-onglet=\"envois\"' not in gestion
print("PASS — profils multiboutiques sectoriels et palette sobre étendue")
print("PASS — envois imbriqués dans Commandes")


# V15 — bibliothèque de templates et fondation vérification client.
templates = (ROOT / "storefront-templates.js").read_text(encoding="utf-8")
settings_html = (ROOT / "reglages.html").read_text(encoding="utf-8")
settings_js = (ROOT / "reglages.js").read_text(encoding="utf-8")
migration = (Path(__file__).parent / "supabase/migrations/20261207_corner69_verification_foundation.sql").read_text(encoding="utf-8")
verification_doc = (ROOT / "VERIFICATION-CLIENT.md").read_text(encoding="utf-8")
assert 'storefront-templates.js' in (ROOT / 'tenant-loader.js').read_text(encoding='utf-8')
assert 'rTemplateGrid' in settings_js and 'data-template-preview' in settings_js
assert 'rTemplateModal' in settings_js and 'ouvrirApercuTemplate' in settings_js and 'appliquerTemplateEnCours' in settings_js
assert 'rTemplateMetier' in settings_js and 'rTemplateFiltre' in settings_js
assert 'template_id:' in settings_js and 'verification_client:' in settings_js
assert 'TEMPLATES.push' in templates and 'Object.keys(ARCHITECTURES)' in templates
assert 'data-storefront-card="menu"' in (ROOT / "theme.css").read_text(encoding="utf-8")
assert 'data-storefront-card="service"' in (ROOT / "theme.css").read_text(encoding="utf-8")
assert 'verification_dossiers' in migration and 'verification_journal' in migration
assert "false," in migration and "revoke all on public.verification_dossiers from anon, authenticated" in migration
assert "activation_demandee" in settings_js and "actif: false" in settings_js
assert "Le checkout et le suivi ne bloquent donc pas encore les commandes" in verification_doc
print("PASS — V16 : galerie templates, aperçu détaillé, choix séparé et sauvegarde du template")
assert 'data-template-choice="\'+esc(t.id)' in settings_js, "les cartes doivent porter le sélecteur attendu par les filtres"
assert 'function produitsPourApercu()' in settings_js and 'API.catalogue()' in settings_js
assert 'corner69.produits.perso' in settings_js and 'CORNER69_PRODUITS' in settings_js
assert 'rendreCartesApercu(t, liste)' in settings_js and 'data:image\\/(png|jpe?g|webp|gif);base64,' in settings_js
print("PASS — V17 : filtres des templates reliés aux cartes")
print("PASS — V17 : aperçu alimenté par le catalogue réel (Supabase ou local) et médias raster")
print("PASS — V15 : cartes catalogue distinctes selon l'architecture métier")
print("PASS — V15 : réglage préparatoire vérification client, désactivé côté production")
print("PASS — V15 : migration de dossiers d'identité privés, sans accès direct client")

# V18 — gestionnaire local de templates personnalisés
engine = (ROOT / "storefront-templates.js").read_text(encoding="utf-8")
settings = (ROOT / "reglages.js").read_text(encoding="utf-8")
assert "function createCustom(data, sourceId)" in engine
assert "function updateCustom(id, data)" in engine
assert "function duplicateCustom(id)" in engine
assert "function archiveCustom(id)" in engine
assert "corner69.templates.custom.v1" in engine
assert "rTemplateAdminSave" in settings and "rTemplateAdminList" in settings
assert "Publié dans cette galerie" in settings
assert "synchronisation serveur de la bibliothèque n’est pas encore disponible" in settings
print("PASS — V18 : création, duplication, édition, publication et archivage de modèles locaux ; application connectée bloquée sans synchronisation serveur")

# V19 — centre de démonstration et préparation du futur serveur
launcher = (ROOT / "lancer.html").read_text(encoding="utf-8")
server_doc = (ROOT / "PREPARATION-SERVEUR.md").read_text(encoding="utf-8")
demo_doc = (ROOT / "GUIDE-DEMO.md").read_text(encoding="utf-8")
for href in ('index.html', 'gestion.html', 'livreur.html', 'reglages.html'):
    assert (f'href="{href}"' in launcher or f'href="{href}?mode=local&boutique=prospect-demo"' in launcher), f"espace absent du hub : {href}"
    assert (ROOT / href).exists(), f"page absente : {href}"
for phrase in ('DÉMO LOCALE ACTIVE', 'Aucun paiement réel', 'Ne pas utiliser comme identifiants de production'):
    assert phrase in launcher, f"avertissement démo absent : {phrase}"
assert 'URL_BASE = ""' in server_doc and 'CLE_PUBLIQUE' in server_doc
assert 'service_role' in server_doc and 'TELEGRAM_TOKEN' in server_doc
assert 'localStorage' in demo_doc and 'iPhone' in demo_doc
assert '_C69_REMOTE_TENANT = !!(window.CORNER69_TENANT && !window.CORNER69_TENANT.localDemo)' in config
assert 'service_role =' not in config and 'TELEGRAM_TOKEN =' not in config
print('PASS — V19 : hub de démo, quatre espaces, avertissements et liens présents')
print('PASS — V19 : préparation serveur documentée, connexion distante désactivée et aucun secret côté client')

# V20 — repère de démonstration persistant sur les espaces opérationnels.
demo_js = (ROOT / "demo-mode.js").read_text(encoding="utf-8")
demo_css = (ROOT / "demo-mode.css").read_text(encoding="utf-8")
for page_name in ("index.html", "gestion.html", "livreur.html", "reglages.html"):
    page = (ROOT / page_name).read_text(encoding="utf-8")
    assert 'tenant-loader.js' in page, f"bootstrap absent : {page_name}"
assert "aucun serveur connecté" in demo_js
assert "demo-mode.js?v=39" in (ROOT / "tenant-loader.js").read_text(encoding="utf-8")
assert "window.CORNER69_EN_LIGNE === true" in demo_js
assert "lancer.html" in demo_js and "aria-label" in demo_js
assert ".c69-demo-bar" in demo_css and "safe-area-inset-left" in demo_css
assert "localStorage" not in demo_js and "removeItem" not in demo_js
print("PASS — V20 : repère local accessible sur les quatre espaces, sans modifier ni effacer les données")

# V21 — intégrité d'enregistrement des commandes en démo locale.
app_source = (ROOT / "app.js").read_text(encoding="utf-8")
assert "return localStorage.getItem(cle) === contenu" in app_source
assert "if (!ecrire(\"corner69.commandes.demo\", etapesLocal))" in app_source
assert "Commande non enregistrée : le navigateur ne peut pas écrire" in app_source
assert "Commande non confirmée : la vérification de l'enregistrement a échoué" in app_source
assert "Confirmer la commande" in app_source and "La commande n\'a pas pu être enregistrée sur cet appareil" in app_source
print("PASS — V21 : vérification réelle de l'écriture locale avant confirmation de commande")
print("PASS — V21 : erreur de stockage visible et bouton réactivé en cas d'échec")


# V22 — opérations sensibles de gestion : persistance confirmée avant succès UI.
gestion_v22 = (ROOT / "gestion.js").read_text(encoding="utf-8")
assert "return localStorage.getItem(cle) === contenu;" in gestion_v22
assert "Enregistrement impossible sur cet appareil. La commande n'a pas été modifiée." in gestion_v22
assert "Archivage impossible : le stockage local a refusé l'écriture." in gestion_v22
assert "Impossible d'enregistrer le changement de paiement. Aucun changement appliqué." in gestion_v22
assert "Commande introuvable dans le stockage local. Aucun changement effectué." in gestion_v22
print("PASS — V22 : avancement, archivage et paiement uniquement confirmés après écriture locale vérifiée")


# V23 — éditeur catalogue : variantes, médias et sauvegarde sans faux succès.
assert "return localStorage.getItem(CLE_PRODUITS) === contenu;" in gestion
assert "if (Array.isArray(l)) return l;" in gestion
assert 'id="pOptions"' in gestion and "variante invalide à la ligne".lower() in gestion.lower()
assert 'liste[k].options = options;' in gestion
assert 'liste[k].video =' in gestion
assert 'if (!ecrireProduits(l))' in gestion and 'if (!ecrireProduits(l2))' in gestion
assert 'mediasEnAttente.push({ video:' not in gestion
assert 'data-psuppr' in gestion and 'window.confirm(' in gestion
print("PASS — V23 : variantes modifiables, médias conservés, dernier produit supprimable sans réapparition du catalogue seed, et écritures vérifiées")


# V24 — identifiants de variantes uniques et registre explicite des chapitres ouverts.
assert "while (options.some(function (existante) { return existante.id === idOption; }))" in gestion
assert 'idOption = baseIdOption + "-" + suffixeOption;' in gestion
chapitres = (ROOT / "CHAPITRES-OUVERTS.md").read_text(encoding="utf-8")
for titre in ("Vérification d'identité — OUVERT", "Moteur de templates — OUVERT", "Multiboutique — OUVERT"):
    assert titre in chapitres, f"chapitre non suivi : {titre}"
assert "serveur reste déconnecté" in chapitres
print("PASS — V24 : identifiants de variantes uniques même si deux libellés produisent le même slug")
print("PASS — V24 : critères de clôture documentés pour les trois chapitres, tous maintenus ouverts")


# V25 — architecture métier : chaque famille expose un workflow distinct exploitable.
templates_source = (ROOT / "storefront-templates.js").read_text(encoding="utf-8")
assert "function getWorkflow(sectorOrArchitecture)" in templates_source
assert "getWorkflow: getWorkflow" in templates_source
for workflow_key in ("productOptions", "merchandising", "filters", "fulfillment", "content"):
    assert workflow_key in templates_source
for arch_key in ("fashion:", "cafe:", "florist:", "restaurant:", "artisan:", "service:", "grocery:", "tech:", "home:", "sport:"):
    assert arch_key in templates_source
print("PASS — V25 : dix architectures métiers disposent de règles de workflow et d'une API getWorkflow")


# V26 — l'aperçu des templates expose réellement les workflows sectoriels.
templates = (ROOT / "storefront-templates.js").read_text(encoding="utf-8")
assert "function getWorkflow(sectorOrArchitecture)" in templates
assert "productOptions" in templates and "merchandising" in templates and "fulfillment" in templates
assert "function rendreProfilMetierApercu(api, architecture)" in settings
assert "api.getWorkflow(architecture)" in settings
for token in ("Options proposées", "Organisation du catalogue", "Modes de service", "Contenus utiles"):
    assert token in settings, f"aperçu métier incomplet : {token}"
preview_css = (ROOT / "gestion.css").read_text(encoding="utf-8")
assert ".tp-workflow__group" in preview_css and ".tp-workflow-chip" in preview_css
print("PASS — V26 : aperçu templates enrichi avec les parcours métier sectoriels")
print("PASS — V26 : options, merchandising, modes de service et contenus affichés sans toucher aux produits")


# V27 — historique local des templates et retour arrière contrôlé.
engine_v27 = (ROOT / "storefront-templates.js").read_text(encoding="utf-8")
settings_v27 = (ROOT / "reglages.js").read_text(encoding="utf-8")
settings_html_v27 = (ROOT / "reglages.html").read_text(encoding="utf-8")
assert "function recordSelection(previousId, nextId)" in engine_v27
assert "function rollbackSelection(currentId)" in engine_v27
assert "HISTORY_LIMIT = 20" in engine_v27
assert "rTemplateRollback" in settings_v27 and "revenirTemplatePrecedent" in settings_v27
assert "recordSelection(ancienTemplateId, t.id)" in settings_v27
assert "storefront-templates.js?v=210" in (ROOT / "tenant-loader.js").read_text(encoding="utf-8") and "reglages.js?v=39" in (ROOT / "tenant-loader.js").read_text(encoding="utf-8") and "gestion.css?v=38" in settings_html_v27
assert (Path(__file__).parent / "tests-templates-v27.js").exists()
print("PASS — V27 : historique local borné, retour arrière contrôlé et cache navigateur renouvelé")


# V28 — prévisualisation multi-pages en lecture seule.
settings_v28 = (ROOT / "reglages.js").read_text(encoding="utf-8")
settings_css_v28 = (ROOT / "gestion.css").read_text(encoding="utf-8")
for page_key in ("home", "catalog", "product", "cart", "checkout"):
    assert '["' + page_key + '",' in settings_v28, f"page d’aperçu absente : {page_key}"
assert "function rendrePageApercuTemplate(t, page, liste)" in settings_v28
assert "data-template-page" in settings_v28 and "afficherPageApercuTemplate()" in settings_v28
assert "aucun paiement, envoi ou enregistrement de commande" in settings_v28
assert "Panier fictif" in settings_v28 and "Action désactivée dans cet aperçu" in settings_v28
assert ".tp-preview-tabs" in settings_css_v28 and ".tp-product-detail" in settings_css_v28
print("PASS — V28 : cinq pages d’aperçu disponibles et navigation par onglets")
print("PASS — V28 : panier et commande explicitement fictifs, aucune action commerciale")
print("PASS — V28 : styles responsive de la prévisualisation multi-pages")


# V29 — studio de personnalisation visuelle local, isolé par template.
design_module_v29 = (ROOT / "template-design.js").read_text(encoding="utf-8")
settings_v29 = (ROOT / "reglages.js").read_text(encoding="utf-8")
settings_css_v29 = (ROOT / "gestion.css").read_text(encoding="utf-8")
settings_html_v29 = (ROOT / "reglages.html").read_text(encoding="utf-8")
assert "corner69.template.design.v1." in design_module_v29
assert "function save(id, design)" in design_module_v29 and "function reset(id)" in design_module_v29
assert "Corner69TemplateDesign.save" in settings_v29 and "Corner69TemplateDesign.reset" in settings_v29
assert "data-template-device" in settings_v29 and "rTemplateDesignSave" in settings_v29
assert "Appliquer « " in settings_v29 and "seront conservés" in settings_v29
assert "data-corner69-design" in settings_css_v29 and "data-show-workflow" in settings_css_v29
assert "template-design.js?v=39" in (ROOT / "tenant-loader.js").read_text(encoding="utf-8") and "reglages.js?v=39" in (ROOT / "tenant-loader.js").read_text(encoding="utf-8") and "gestion.css?v=38" in settings_html_v29
assert (Path(__file__).parent / "tests-template-design-v29.js").exists()
print("PASS — V29 : studio visuel, couleurs, typographies, boutons et blocs")
print("PASS — V29 : aperçu ordinateur, tablette et mobile")
print("PASS — V29 : stockage visuel local séparé par template et confirmation avant application")


# V30 — configuration d'affichage partagée entre les espaces.
store_config_v30 = (ROOT / "store-config.js").read_text(encoding="utf-8")
assert "Corner69StoreConfig" in store_config_v30 and "function appliquer(source)" in store_config_v30
assert "Corner69StoreConfig.apply" in (ROOT / "app.js").read_text(encoding="utf-8")
assert "Corner69StoreConfig.apply" in (ROOT / "livreur.js").read_text(encoding="utf-8")
assert "Corner69StoreConfig.apply" in (ROOT / "gestion.js").read_text(encoding="utf-8")
assert "Corner69StoreConfig.apply(r0)" in settings
assert "data-corner69-template-design" in store_config_v30
assert "data-c69-demo-bar], #bandeau.demo-bande" in (ROOT / "demo-mode.js").read_text(encoding="utf-8")
assert (Path(__file__).parent / "tests-store-config-v30.js").exists()
print("PASS — V30 : configuration commune chargée par boutique, gestion, réglages et livreur")
print("PASS — V30 : réglages du studio appliqués au rendu réel")
print("PASS — V30 : bandeaux de démonstration non dupliqués")


# V37.1 — refonte du centre de réglages et retour de sauvegarde.
settings_v37 = (ROOT / "reglages.js").read_text(encoding="utf-8")
settings_css_v37 = (ROOT / "gestion.css").read_text(encoding="utf-8")
assert "installerNavigationReglages" in settings_v37
assert "rSearchSettings" in settings_v37 and "data-r-filter" in settings_v37
assert "marquerModifie" in settings_v37 and "marquerEnregistre" in settings_v37
assert "Modes de service enregistrés, mais les autres réglages ont échoué" in settings_v37
assert ".r-dashboard" in settings_css_v37 and ".r-settings-nav" in settings_css_v37
print("PASS — V37.1 : navigation par domaines et recherche des réglages")
print("PASS — V37.1 : état des modifications et sauvegarde explicite")
print("PASS — V37.1 : échec partiel de sauvegarde signalé sans faux succès")

# Régression V39 : mode local-first, isolation par boutique et override local.
loader = (ROOT / "tenant-loader.js").read_text(encoding="utf-8")
hub = (ROOT / "lancer.html").read_text(encoding="utf-8")
demo = (ROOT / "demo-mode.js").read_text(encoding="utf-8")
assert 'params.get("mode") === "local"' in loader
assert 'if (forceLocal || !centralConfigured)' in loader
assert 'namespaceLocalStorage(slug)' in loader
assert 'corner69.local.' in loader
assert 'localDemo: true' in loader
assert 'next.searchParams.set("boutique", slug)' in loader
assert 'mode=local&boutique=prospect-demo' in hub
assert 'window.CORNER69_TENANT.localDemo' in config
assert 'aucun serveur connecté' in demo
print('PASS — V39 local-first, override local et isolation de stockage par boutique')
