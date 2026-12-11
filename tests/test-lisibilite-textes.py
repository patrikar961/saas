import sys
s=open("docs/styles.css",encoding="utf-8").read()
c=[("texte secondaire rapproché du texte principal (toutes palettes)","--c-doux-txt:color-mix(in srgb,var(--c-doux) 55%,var(--c-texte))" in s),
("textes secondaires de la vitrine passent par la couleur lisible","color:var(--c-doux)" not in s and s.count("var(--c-doux-txt,var(--c-doux))")>=40),
("textes du suivi agrandis",".etape__txt{font-size:14px" in s and ".info-bloc p{font-size:14.5px" in s),
("aides de la carte du suivi lisibles","#positionLivreurClient .r-aide{" in s)]
bad=[n for n,o in c if not o]
for n,o in c: print(("PASS" if o else "FAIL"),n)
sys.exit(1 if bad else 0)
