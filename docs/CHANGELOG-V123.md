# CHANGELOG V123 — WhatsApp Cloud API préparé (inactif)
- Ajout de `supabase/prepared/whatsapp-cloud-api.ts` (envoi de modèles Meta, normalisation des numéros) : NON branché, NON déployé.
- Ajout de `supabase/prepared/20261210_corner69_v123_whatsapp_modes_PREPAREE.sql` : NON appliquée, hors du dossier `migrations`.
- Guide d'activation : `docs/PREPARATION-WHATSAPP-V123.md`.
- Le site garde le lien WhatsApp pré-rempli (wa.me). Aucun changement de comportement, aucune fonction redéployée, aucune base modifiée, cache `?v=122` inchangé.
- Test statique `tests/test-v123-whatsapp-prepare.py` (6 contrôles) : le module n'est référencé par aucune fonction, aucune migration WhatsApp appliquée, wa.me toujours en place.
