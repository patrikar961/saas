-- CORNER69 V107 — durcit le search_path de la purge GPS SECURITY DEFINER.
-- La V69 utilisait `public, pg_temp`. Toutes les tables étant qualifiées,
-- on peut placer pg_catalog avant public et retirer pg_temp du chemin actif.
-- Aucun changement de rétention, de cadence cron ou de données.
begin;

create or replace function public.corner69_purge_stale_courier_positions()
returns bigint
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_deleted bigint := 0;
begin
  delete from public.tenant_courier_live_positions
  where maj_le < now() - interval '2 minutes';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.corner69_purge_stale_courier_positions() from public;
revoke all on function public.corner69_purge_stale_courier_positions() from anon, authenticated;
grant execute on function public.corner69_purge_stale_courier_positions() to service_role;

comment on function public.corner69_purge_stale_courier_positions() is
  'CORNER69 V107 : purge serveur des positions GPS de plus de deux minutes ; search_path durci à pg_catalog, public.';

commit;
