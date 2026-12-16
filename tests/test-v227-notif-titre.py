# V227 : notification de suivi client = la commande en titre, l'étape dans le texte (iOS ajoute « from <app> » sous le titre).
import pathlib, sys
src = pathlib.Path(__file__).resolve().parent.parent.joinpath("supabase/functions/push-api/index.ts").read_text(encoding="utf-8")
ok = 0
def verifie(c, t):
    global ok
    if not c: print("ÉCHEC —", t); sys.exit(1)
    ok += 1; print("OK —", t)
verifie('titre: `Commande ${cmd.ref}`, corps: `${texte}${' in src, "titre = « Commande <réf> », texte = l'étape")
verifie('\\nCommande ${cmd.ref}' not in src, "la référence n'est plus répétée dans le texte")
verifie('titre: "🧾 Nouvelle commande"' in src, "notification du commerçant inchangée")
print(f"\n{ok}/3 contrôles V227")
