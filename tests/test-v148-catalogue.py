import sys
s=open("docs/tenant-central-gestion.js",encoding="utf-8").read()
c=[("plus d'identifiant technique visible (produit)",'type="hidden" id="c46-pid"' in s and "Identifiant (unique" not in s),
("plus d'identifiant technique visible (catégorie)",'type="hidden" id="c46-cid"' in s and 'placeholder="ex. boissons"' not in s),
("identifiant créé depuis le nom","function idUnique" in s and "idUnique(name," in s and "idUnique(categoryName," in s),
("catégorie choisie dans une liste",'<select id="c46-category">' in s),
("produits en cartes avec vignette","c46-prodgrid" in s and "premiereImage" in s),
("aperçu en direct de la fiche produit",'data-live="produit"' in s),
("catégories en cartes avec icônes à toucher","c46-catgrid" in s and "EMOJIS_CATEGORIES" in s),
("plus de jargon storefront/transactionnel","storefront central" not in s and "contrôle transactionnel" not in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
