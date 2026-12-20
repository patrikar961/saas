begin;

alter table public.tenant_categories
  add column if not exists icon_url text,
  add column if not exists icon_path text;

comment on column public.tenant_categories.icon_url is
  'URL publique de l’icône personnalisée de la catégorie, calculée côté serveur.';
comment on column public.tenant_categories.icon_path is
  'Chemin de l’icône personnalisée dans corner69-tenant-media, limité à la boutique et à la catégorie.';

commit;
