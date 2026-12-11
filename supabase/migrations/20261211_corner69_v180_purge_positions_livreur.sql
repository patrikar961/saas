-- V180 : effacement automatique des positions GPS des livreurs.
-- La fonction corner69_purge_stale_courier_positions() existait mais rien ne l'appelait
-- (pas de pg_cron sur le projet). Un déclencheur au niveau de l'instruction l'appelle
-- à chaque écriture de position : les positions de plus de 2 minutes disparaissent.
-- Additive et rejouable.

create or replace function public.corner69_purge_positions_trigger_v180()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog'
as $$
begin
  perform public.corner69_purge_stale_courier_positions();
  return null;
end;
$$;

revoke all on function public.corner69_purge_positions_trigger_v180() from public, anon, authenticated;

drop trigger if exists corner69_purge_positions_v180 on public.tenant_courier_live_positions;
create trigger corner69_purge_positions_v180
  after insert or update on public.tenant_courier_live_positions
  for each statement
  execute function public.corner69_purge_positions_trigger_v180();
