#!/usr/bin/env python3
"""V163 : liaison au bot de la plateforme — Telegram n'accepte que [A-Za-z0-9_-] dans la clé du webhook."""
import pathlib, re, sys
s = (pathlib.Path(__file__).resolve().parent.parent / "supabase/functions/telegram-link/index.ts").read_text()
n = 0
def ok(c, m):
    global n
    if not c: print("ECHEC —", m); sys.exit(1)
    n += 1; print("OK —", m)
ok('await sha256("webhook:" + secret)' in s, "empreinte hexadécimale de la clé (caractères acceptés par Telegram)")
ok('!equal(recu, await sha256("webhook:" + secret)) && !equal(recu, secret)' in s
   or (re.search(r'(const )?empreinte = await sha256\("webhook:" \+ secret\);', s) and '!equal(recu, empreinte) && !equal(recu, secret)' in s),
   "l'ancienne forme reste acceptée, toute autre clé est refusée")
ok('return new Response("refusé", { status: 401 })' in s, "contrôle de la clé toujours présent (aucune sécurité retirée)")
ok('if (!equal(recu, await sha256("own:" + propre + ":" + secret))) return new Response("refusé", { status: 401 });' in s,
   "V188 : bot propre accepté seulement avec la clé propre à SA boutique")
print(f"\nTOTAL {n} contrôles OK")
