-- CORNER69 V48 — stockage métier isolé pour les modules historiques.
-- Migration additive : ne modifie aucune table historique ni les tables V42.
begin;

create table if not exists public.tenant_business_records (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  ressource text not null check (ressource in
    ('drivers','payments','reviews','referrals','notifications')),
  id text not null,
  donnees jsonb not null default '{}'::jsonb check (jsonb_typeof(donnees) = 'object'),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  primary key (boutique_id, ressource, id)
);
create index if not exists tenant_business_records_recent_idx
  on public.tenant_business_records (boutique_id, ressource, maj_le desc);

alter table public.tenant_business_records enable row level security;
alter table public.tenant_business_records force row level security;
revoke all on public.tenant_business_records from anon, authenticated;
grant all on public.tenant_business_records to service_role;

comment on table public.tenant_business_records is
  'V48 stockage métier tenant-aware. Accès exclusif via tenant-business-api après vérification membership.';

commit;
