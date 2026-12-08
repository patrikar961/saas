/* Configuration publique du résolveur CENTRAL CORNER69.
   Utiliser uniquement la clé publishable du projet central.
   Ne jamais y placer service_role, clé secrète, token Telegram ou secret webhook. */
window.CORNER69_TENANT_CONFIG = {
  centralUrl: "https://wsyhjliujvgsarjcnuzt.supabase.co",
  centralPublishableKey: "sb_publishable_f6Dj945hR1dFobp65-_T4A_Uk90nj1H",
  resolveFunction: "boutique-resolve",
  // À remplacer par le domaine CORNER69 réellement configuré (DNS + routage).
  // GitHub Pages ne permet pas à lui seul de créer des sous-domaines boutiques.
  platformBaseDomain: "A_CONFIGURER_DOMAINE_CORNER69"
};
