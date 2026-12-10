-- CORNER69 V63 — stockage distinct de la position GPS en direct du livreur.
-- Additif, non exécuté : à appliquer par le propriétaire de la plateforme
-- uniquement après revue et recette. Aucune policy navigateur : Edge Function
-- tenant-courier-api exclusivement, service_role côté serveur.
begin;

create table if not exists public.tenant_courier_live_positions (
  boutique_id uuid not null,
  order_id uuid not null,
  courier_id uuid not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  precision_m double precision check (precision_m is null or (precision_m between 0 and 5000)),
  maj_le timestamptz not null default now(),
  primary key (boutique_id, order_id),
  foreign key (boutique_id, order_id)
    references public.tenant_orders(boutique_id, id) on delete cascade,
  foreign key (boutique_id, courier_id)
    references public.tenant_couriers(boutique_id, id) on delete cascade
);

create index if not exists tenant_courier_live_positions_fresh_idx
  on public.tenant_courier_live_positions (boutique_id, maj_le desc);

alter table public.tenant_courier_live_positions enable row level security;
alter table public.tenant_courier_live_positions force row level security;
revoke all on public.tenant_courier_live_positions from anon, authenticated;
grant all on public.tenant_courier_live_positions to service_role;

comment on table public.tenant_courier_live_positions is
  'V63 position GPS live séparée du géocodage des adresses. Lecture/écriture Edge Function uniquement. Lecture client conditionnée au réglage opt-in du commerçant et à une position récente.';

commit;
