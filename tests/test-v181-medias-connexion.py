from pathlib import Path
root = Path(__file__).resolve().parents[1]
ui = (root / "docs/tenant-central-gestion.js").read_text()
media = (root / "supabase/functions/tenant-media-api/index.ts").read_text()
loader = (root / "docs/tenant-loader.js").read_text()
cx = (root / "docs/connexion-commercant.js").read_text()
sql = (root / "supabase/migrations/20261211_corner69_v181_mes_boutiques.sql").read_text()
checks = {
    "photos réduites dans le navigateur avant l'envoi": "function preparerPhoto" in ui and '"image/jpeg", 0.85' in ui,
    "vidéos envoyées directement au stockage, 50 Mo": "function envoyerVideo" in ui and "VIDEO_MAX_OCTETS = 50 * 1024 * 1024" in ui,
    "autorisation d'envoi limitée au dossier de la boutique": 'action === "sign"' in media and "createSignedUploadUrl(path)" in media and "`${boutique.id}/${folder}/" in media,
    "l'autorisation d'envoi garde les contrôles propriétaire": media.index('membership.role !== "owner"') < media.index('action === "sign"'),
    "plus de limite de 4 Mo côté console": "limité à 4 Mo" not in ui,
    "bouton Vider le catalogue avec confirmation écrite": 'data-c46="vider-catalogue"' in ui and '!== "VIDER"' in ui,
    "racine de la plateforme -> page de présentation": 'location.replace("lancer.html")' in loader,
    "gestion sans boutique -> connexion commerçant": "connexion-commercant.js?v=" in loader,
    "connexion : session rangée comme la console": '"corner69.central.owner.session"' in cx and "platform_mes_boutiques_v181" in cx,
    "fonction mes boutiques : uniquement l'utilisateur connecté, pas les visiteurs": "auth.uid()" in sql and "from public, anon" in sql,
    "Prévenir : proposition compacte avec croix": "c46-prev-ico" in ui and 'title="Pas besoin">✕' in ui,
}
bad = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(("PASS" if v else "FAIL") + " — " + k)
if bad: raise SystemExit(1)
