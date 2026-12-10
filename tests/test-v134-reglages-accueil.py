"""V134 : réglages sans JSON visible, titre d'accueil modifiable, pré-chargeur limité à la démo, OPTIONS sans corps 204."""
import re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
g = (R/"docs/tenant-central-gestion.js").read_text(encoding="utf-8")
a = (R/"docs/app.js").read_text(encoding="utf-8")
css = (R/"docs/styles.css").read_text(encoding="utf-8")
ok = 0
def check(c, m):
    global ok
    assert c, "ÉCHEC : " + m
    ok += 1
check("Données de réglage (JSON)" not in g and 'id="c46-settings"' not in g, "plus de zone JSON dans les réglages commerçant")
check("JSON.parse(JSON.stringify(state.settings" in g, "l'enregistrement repart des réglages chargés")
check("c46-r-hero-titre" in g and "c46-r-hero-accent" in g, "champs titre d'accueil")
check("infos.hero_titre" in g and "infos.hero_accent" in g, "titre d'accueil collecté")
check("r.infos.hero_titre" in a and "r.infos.hero_accent" in a, "titre d'accueil appliqué à la vitrine")
check('html:not([data-corner69-mode="local"]) .charge-ecran__logo' in css, "logo de chargement réservé à la démo")
for f in ["tenant-storefront-api","tenant-courier-api","tenant-business-api","tenant-media-api","tenant-owner-accept"]:
    t = (R/f"supabase/functions/{f}/index.ts").read_text(encoding="utf-8")
    check(not re.search(r'new Response\("ok",\s*\{[^}]*204', t), f + " : pas de corps avec le statut 204")
check("API.central" in a and "catalogue_medias" in a, "le bandeau central vient des médias du catalogue de la boutique")
check("SHOPTAVITRINE · À LA UNE" not in a, "plus de marque plateforme dans le bandeau d'une boutique")
check("'<p>Mini app : '" not in a and "'<p>Boutique : ' + (API.enLigne" not in a, "plus de vocabulaire technique dans la page Infos")
check("if (API.central) { $(\"#bandeau\").innerHTML = \"\"" in a, "pas de bandeau Démo sur une vraie boutique")
e = (R/"supabase/functions/tenant-storefront-api/index.ts").read_text(encoding="utf-8")
check("lieu_meetup" in e and "modes_publics: lieu" in e, "le lieu de rendez-vous est transmis au client")
gl = (R/"docs/gestion.js").read_text(encoding="utf-8"); rl = (R/"docs/reglages.js").read_text(encoding="utf-8")
check("gestion_changer_mot_de_passe" not in gl, "le nom d'une fonction SQL n'est plus affiché au commerçant")
check("<code>corner69</code>" not in gl and "<code>corner69</code>" not in rl, "plus de mot de passe de démo « corner69 » affiché")
check('"shoptavitrine"' in gl and '"shoptavitrine"' in rl, "mot de passe de démo ShopTavitrine accepté")
check("\"c46-r-pa\" + k" in g and "infos.pastilles" in g, "pastilles d'accueil saisissables et enregistrées")
check("r.infos.pastilles" in a and "Paiement en espèces à la remise." in a, "pastilles appliquées et texte de paiement précis")
print("TOTAL", ok, "contrôles OK")
