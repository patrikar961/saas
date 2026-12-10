# NOTE DE PASSATION V128
- Seuils dans `tenant-storefront-api/index.ts` (appels `limite(...)`). Clé IP = sha256 tronqué de `cf-connecting-ip` ou `x-forwarded-for`.
- Limiteur « fail-open » volontaire. Purge aléatoire (2 %) des lignes de plus d'1 jour.
- Aperçu du studio : maquette dessinée depuis les valeurs du formulaire (`majApercuStudio`), pas un iframe de la vraie vitrine.
- Reste : interrupteur `telegram_shared_allowed` dans la console admin, avoir automatique du gain parrain, activation WhatsApp Cloud API (préparée, inactive).
