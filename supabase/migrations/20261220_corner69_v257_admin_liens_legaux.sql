-- ShopTavitrine V257 : visibilité indépendante des trois liens légaux par boutique.
-- Par défaut, les trois liens restent visibles pour toutes les boutiques existantes.
alter table public.platform_boutiques
  add column if not exists liens_legaux jsonb not null
  default '{"mentions":true,"cgv":true,"confidentialite":true}'::jsonb;

comment on column public.platform_boutiques.liens_legaux is
  'Visibilité des liens Mentions légales, CGV et Confidentialité, réglable uniquement depuis la console administrateur plateforme.';
