/* Configuration du panneau plateforme CORNER69.
   Copier ce fichier en admin-config.js puis renseigner le PROJET CENTRAL
   Supabase réservé à l'administration (pas le projet d'une boutique client).
   La clé utilisée ici doit être une clé publishable/anon, jamais service_role. */
window.CORNER69_ADMIN_CONFIG = {
  supabaseUrl: "https://VOTRE-PROJET-CENTRAL.supabase.co",
  publishableKey: "VOTRE_CLE_PUBLISHABLE",
  functionName: "admin-boutiques"
};
