# V246 — garde d'entrée du bot Telegram propre (captcha + canal à rejoindre)

Pour chaque boutique en mode « Mon propre bot » (token), la gestion propose une « Protection d'entrée » :
- **Captcha** : un calcul simple à 4 boutons. 3 erreurs = pause de 10 min. Un défi vaut 5 min. Une fois réussi, acquis pour ce client.
- **Canal à rejoindre** : bouton « Rejoindre le canal » (lien public ou lien d'invitation) puis « J'ai rejoint », vérifié par Telegram. Revérifié au plus une fois par 24 h.
- Les deux se cumulent : captcha puis canal, puis la vitrine de la boutique (menu d'accueil).
- Le commerçant n'est jamais soumis à sa propre garde (pour l'essayer : un autre compte Telegram).
- Si Telegram ne permet pas de vérifier le canal (bot retiré de l'administration…), le client n'est pas bloqué.

## Fichiers
- `supabase/migrations/20261220_corner69_v246_garde_bot.sql` : colonne `platform_boutiques.telegram_garde` + table `platform_telegram_garde` (RLS, accès serveur uniquement).
- `supabase/functions/telegram-link/garde.ts` (logique), `index.ts` (branchement), `garde.test.mjs` (8 scénarios).
- `supabase/functions/tenant-business-api/garde.ts` (copie de la logique de validation) et `index.ts` (lecture/enregistrement, vérifie que le bot est administrateur du canal).
- `docs/tenant-central-gestion.js` (bloc « Protection d'entrée »), `docs/demo-serveur.js` (démo), `docs/tenant-loader.js` (cache).

## Ordre de mise en ligne
1. Appliquer la migration. 2. Déployer `telegram-link` puis `tenant-business-api`. 3. Publier `docs/`.
Rien n'est déployé par ce paquet.

## Contrôles effectués
- 8 scénarios de la logique (captcha, erreurs, pause, expiration, canal, captcha + canal, vérification impossible, validation des réglages) avec un Telegram simulé : tous réussis.
- Vérification de syntaxe des fichiers TypeScript modifiés ; rendu du bloc dans la gestion (démo locale), valeurs lues par le formulaire correctes.
- NON testé : un vrai bot Telegram, un vrai canal, la migration sur la base, l'exécution Deno.
