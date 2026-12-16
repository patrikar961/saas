#!/usr/bin/env python3
"""V186 — notifications sur le téléphone (Web Push) : contrôles statiques de sécurité et de branchement."""
import pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
lire = lambda p: (R / p).read_text(encoding="utf-8")
ok = 0
def verifie(cond, msg):
    global ok
    if not cond:
        print("ÉCHEC :", msg); sys.exit(1)
    ok += 1

api = lire("supabase/functions/push-api/index.ts")
wp = lire("supabase/functions/push-api/webpush.ts")
mig = lire("supabase/migrations/20261214_corner69_v186_notifications_push.sql")
sw = lire("docs/sw.js")
np = lire("docs/notif-push.js")
app = lire("docs/app.js")
ges = lire("docs/tenant-central-gestion.js")
loader = lire("docs/tenant-loader.js")

# Serveur : origine contrôlée, secret interne comparé à temps constant, suivi vérifié par jeton haché, rôle propriétaire.
verifie('if (o && o !== origine) return json({ ok: false, error: "Origine non autorisée." }, 403, o);' in api, "contrôle d'origine")
verifie('egal(recu, conf.internal_secret)' in api and 'x-push-secret' in api, "secret interne des événements")
verifie('.eq("suivi_hash", await sha256(jeton))' in api, "abonnement client lié au jeton de suivi")
verifie('m.role !== "owner"' in api and 'db.auth.getUser' in api, "abonnement commerçant réservé au propriétaire connecté")
verifie('>= 5' in api and '>= 20' in api, "limites d'appareils")
verifie('code === 404 || code === 410' in api, "abonnements expirés supprimés")
verifie('private_cipher' in api and '"HKDF"' in api, "clé privée stockée chiffrée")
verifie('PLATFORM_ENCRYPTION_KEY' not in api.split("import")[1], "aucune dépendance à un nouveau réglage")
verifie('aes128gcm' in wp and 'ES256' in wp and 'vapid t=' in wp, "chiffrement RFC 8291 + VAPID")
verifie('npm:' not in wp, "webpush sans bibliothèque externe")

# Base : RLS activée, aucun droit pour les visiteurs, déclencheur sans blocage.
verifie(re.search(r'alter table public\.tenant_push_subscriptions enable row level security', mig, re.I), "RLS abonnements")
verifie(re.search(r'alter table public\.platform_push_config enable row level security', mig, re.I), "RLS configuration")
verifie('exception when others' in mig, "déclencheur qui ne bloque jamais une commande")
verifie(re.search(r'grant\s+[^;]*\bto\s+(anon|authenticated)\b', mig, re.I) is None, "aucun droit anon/authenticated")

# Service worker : affichage et ouverture limitée à nos propres adresses.
verifie('addEventListener("push"' in sw and 'showNotification' in sw, "réception des notifications")
verifie('addEventListener("notificationclick"' in sw and 'u.origin === self.location.origin' in sw, "ouverture limitée au site")
verifie('var VERSION = "stv-' in sw, "version de cache")

# Navigateur : aucune clé secrète, demande d'autorisation seulement au clic, aide iPhone.
verifie('service_role' not in np and 'SERVICE_ROLE' not in np, "aucun secret dans le navigateur")
verifie('Notification.requestPermission' in np and 'userVisibleOnly: true' in np, "abonnement standard")
verifie("Sur l'écran d'accueil" in np or "Sur l’écran d’accueil" in np, "aide iPhone")
verifie('notif-push.js?v=' in loader and loader.count('notif-push.js?v=') == 2, "chargé sur la vitrine et la gestion")

# Boutons : client (commande en cours, boutique en ligne) et commerçant (réglages, démo sans envoi).
verifie('Me prévenir sur ce téléphone' in app and 'function pushSuiviPossible' in app, "bouton client")
verifie('!API.enLigne' in app.split('function pushSuiviPossible')[1][:300], "bouton client seulement en ligne")
verifie('Recevoir les commandes sur ce téléphone' in ges and '<h3>Sur ce téléphone</h3>' in ges  # V222 : titre simplifié, "bouton commerçant")
verifie('aucune notification n’est envoyée depuis la démo' in ges, "démo honnête")
verifie('supabase' not in re.sub(r'<[^>]+>', '', ges.split('function pushView')[1].split('function majPushEtat')[0]).lower(), "aucun jargon à l'écran")
print(f"OK — V186 notifications push : {ok} contrôles")
