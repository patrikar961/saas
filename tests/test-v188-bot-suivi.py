#!/usr/bin/env python3
"""V188 — bot de suivi des commandes et messages réglables : contrôles statiques (sécurité, isolation, interface)."""
import pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
lire = lambda p: (R / p).read_text(encoding="utf-8")
n = 0
def v(c, m):
    global n
    if not c: print("ÉCHEC :", m); sys.exit(1)
    n += 1
tl = lire("supabase/functions/telegram-link/index.ts")
v('if (!equal(recu, await sha256("own:" + propre + ":" + secret))) return new Response("refusé", { status: 401 });' in tl, "bot propre : clé propre à SA boutique")
v('q.eq("id", c.propre).eq("telegram_mode", "own")' in tl, "bot propre : une seule boutique")
v('.eq("telegram_chat_id", c.chat)' in tl, "boutiques du chat relues en base")
v(tl.count('.in("boutique_id", boutiques.map((b) => b.id))') >= 3, "chaque requête limitée aux boutiques du commerçant")
v('if (propre) q = q.eq("boutique_id", propre);' in tl, "code de liaison d'une autre boutique refusé par un bot propre")
v('if (cq.message?.chat?.type !== "private" || String(cq.from?.id) !== chat) return ok();' in tl, "boutons seulement en conversation privée")
v('offre === "complete"' in tl, "gestion par le bot réservée à la Complète")
v("esc(perso)" in tl, "texte du commerçant échappé")
for libelle in ("📋 Commandes", "🆕 Nouvelles", "📊 Aujourd'hui", "🔎 Chercher", "⏩", "↩️ Revenir à", "🗺️ Itinéraire", "⬅️ Retour à la liste", "🏠"):
    v(libelle in tl, "bouton " + libelle)
ba = lire("supabase/functions/tenant-business-api/index.ts")
v('brancherBotPropre(token, boutique.id)' in ba and 'secret_token: await sha256hex("own:" + boutiqueId + ":" + secret)' in ba, "bot propre branché avec sa clé à l'enregistrement")
v('pourBotPropre && !(b.telegram_mode === "own" && b.telegram_token_cipher)' in ba, "code de liaison du bot propre seulement avec un token enregistré")
for f in ("tenant-business-api", "tenant-courier-api"):
    v("messagePerso(" in lire(f"supabase/functions/{f}/index.ts"), f"messages réglés appliqués ({f})")
v("bot.muets" in lire("supabase/functions/push-api/index.ts"), "notifications : étape en silence respectée")
g = lire("docs/tenant-central-gestion.js")
v("<h3>Notifications — messages du bot</h3>" in g and "collecterMessagesBot(d);" in g, "réglage des messages dans la gestion")
v('data-c46="tg-link-own"' in g, "liaison du bot propre en un geste")
v("verrouComplete(\"Les messages de suivi" in g, "Essentielle : verrou")
v("supabase" not in re.sub(r"<[^>]+>", "", g[g.index("function messagesBotView"):g.index("function collecterMessagesBot")]).lower(), "aucun jargon")
print(f"OK — V188 bot de suivi : {n} contrôles")
