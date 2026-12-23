#!/usr/bin/env python3
"""V300 : pages d'aperçu des liens de boutique — shoptavitrine.com/b/<slug>/

WhatsApp, Instagram, Messenger, iMessage… ne lisent pas le JavaScript : pour qu'un lien partagé montre le nom,
le texte et la photo de LA boutique (et pas ceux de ShopTavitrine), il faut une petite page HTML par boutique.
Cette page porte les balises d'aperçu, puis envoie aussitôt le visiteur sur la vitrine (index.html?boutique=<slug>).

Usage :  python3 outils-site/generer-apercus.py [--source fichier.json | URL] [--docs docs]
Sans --source : liste publique https://wsvhjliujvgsarjcnuzt.supabase.co/functions/v1/boutique-apercus
Ne réécrit une page que si son contenu change ; supprime les pages des boutiques qui ne sont plus ouvertes.
"""
import argparse, html, json, os, re, shutil, sys, urllib.request

SOURCE = "https://wsvhjliujvgsarjcnuzt.supabase.co/functions/v1/boutique-apercus"
SITE = "https://shoptavitrine.com"
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{1,48}$")
IMAGE_OK = re.compile(r"^https://[a-z0-9.-]+\.supabase\.co/storage/v1/object/public/corner69-tenant-media/[0-9a-f-]{36}/[A-Za-z0-9/_.-]+\.(jpg|jpeg|png|webp)$", re.I)
MARQUE = "<!-- apercu-boutique v300 -->"


def lire(source):
    if os.path.exists(source):
        with open(source, encoding="utf-8") as f:
            return json.load(f)
    req = urllib.request.Request(source, headers={"User-Agent": "shoptavitrine-apercus"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def nettoyer(v, n):
    v = re.sub(r"[\x00-\x1f\x7f]", " ", str(v or ""))
    return re.sub(r"\s+", " ", v).strip()[:n]


def page(b):
    slug = b["slug"]
    nom = nettoyer(b.get("nom"), 70) or slug
    desc = nettoyer(b.get("description"), 200) or ("Découvrez " + nom + " : commandez en ligne et suivez votre commande.")
    image = str(b.get("image") or "")
    if not IMAGE_OK.match(image):
        image = ""
    e = lambda s: html.escape(s, quote=True)
    lien = SITE + "/b/" + slug + "/"
    cible = "../../index.html?boutique=" + slug
    img = ""
    if image:
        img = ('<meta property="og:image" content="' + e(image) + '">\n'
               '<meta property="og:image:alt" content="' + e(nom) + '">\n'
               '<meta name="twitter:image" content="' + e(image) + '">\n')
    return ("<!DOCTYPE html>\n" + MARQUE + "\n"
            '<html lang="fr"><head><meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
            "<title>" + e(nom) + "</title>\n"
            '<meta name="description" content="' + e(desc) + '">\n'
            '<meta property="og:type" content="website">\n'
            '<meta property="og:site_name" content="' + e(nom) + '">\n'
            '<meta property="og:title" content="' + e(nom) + '">\n'
            '<meta property="og:description" content="' + e(desc) + '">\n'
            '<meta property="og:url" content="' + e(lien) + '">\n'
            '<meta property="og:locale" content="fr_FR">\n'
            + img +
            '<meta name="twitter:card" content="' + ("summary_large_image" if image else "summary") + '">\n'
            '<meta name="twitter:title" content="' + e(nom) + '">\n'
            '<meta name="twitter:description" content="' + e(desc) + '">\n'
            '<link rel="canonical" href="' + e(lien) + '">\n'
            '<meta name="robots" content="noindex">\n'
            "<script>location.replace(" + json.dumps(cible) + " + location.search.replace(/^\\?/, \"&\") + location.hash);</script>\n"
            '<style>body{font-family:system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#fff}</style>\n'
            '</head><body><p><a href="' + e(cible) + '">Ouvrir ' + e(nom) + "</a></p></body></html>\n")


def generer(donnees, docs):
    racine = os.path.join(docs, "b")
    os.makedirs(racine, exist_ok=True)
    vues, changes = set(), 0
    for b in (donnees or {}).get("boutiques") or []:
        slug = str((b or {}).get("slug") or "")
        if not SLUG.match(slug) or slug in vues:
            continue
        vues.add(slug)
        contenu = page(b)
        dossier = os.path.join(racine, slug)
        chemin = os.path.join(dossier, "index.html")
        avant = open(chemin, encoding="utf-8").read() if os.path.exists(chemin) else None
        if avant != contenu:
            os.makedirs(dossier, exist_ok=True)
            with open(chemin, "w", encoding="utf-8") as f:
                f.write(contenu)
            changes += 1
    for nom in sorted(os.listdir(racine)):
        chemin = os.path.join(racine, nom)
        if nom in vues or not os.path.isdir(chemin):
            continue
        idx = os.path.join(chemin, "index.html")
        # On ne supprime que nos propres pages d'aperçu, jamais autre chose.
        if os.path.exists(idx) and MARQUE in open(idx, encoding="utf-8").read() and len(os.listdir(chemin)) == 1:
            shutil.rmtree(chemin)
            changes += 1
    return vues, changes


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--source", default=SOURCE)
    a.add_argument("--docs", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs"))
    o = a.parse_args()
    donnees = lire(o.source)
    if not isinstance(donnees, dict) or not isinstance(donnees.get("boutiques"), list):
        print("Liste illisible : aucune page modifiée.")
        return 1
    if not donnees["boutiques"]:
        print("Liste vide : par prudence, aucune page supprimée.")
        return 0
    vues, changes = generer(donnees, o.docs)
    print(f"{len(vues)} boutiques, {changes} page(s) créée(s), modifiée(s) ou retirée(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
