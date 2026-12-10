-- CORNER69 V69 — purge périodique des positions GPS live périmées.
-- À appliquer après 20261209_corner69_v63_live_courier_gps.sql.
-- N'expose aucune donnée au navigateur. Le job cron est installé uniquement
-- si l'extension pg_cron est déjà disponible dans le projet Supabase.
begin;

create or replace function public.corner69_purge_stale_courier_positions()
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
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

-- En environnement Supabase avec pg_cron, remplace le job nommé de manière
-- idempotente. Sans pg_cron, la fonction reste disponible pour un appel serveur
-- planifié ultérieurement ; aucune extension n'est installée automatiquement.
do $$
declare
  v_unused boolean;
  v_job_id bigint;
begin
  if to_regclass('cron.job') is not null
     and to_regprocedure('cron.schedule(text,text,text)') is not null
     and to_regprocedure('cron.unschedule(bigint)') is not null then
    execute 'select cron.unschedule(jobid) from cron.job where jobname = $1' into v_unused
      using 'corner69-gps-live-position-cleanup';
    execute 'select cron.schedule($1,$2,$3)' into v_job_id
      using 'corner69-gps-live-position-cleanup', '*/5 * * * *',
            'select public.corner69_purge_stale_courier_positions();';
  end if;
exception
  when undefined_table or undefined_function then
    -- pg_cron absent ou non exposé : ne pas bloquer les autres migrations.
    null;
end;
$$;

comment on function public.corner69_purge_stale_courier_positions() is
  'CORNER69 V69 : supprime les positions GPS livreur de plus de deux minutes. Exécution serveur uniquement.';

commit;
