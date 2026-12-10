-- CORNER69 V102 — aligne la contrainte SQL des positions de tournée sur le RPC V93.
-- Le RPC accepte uniquement les positions 1..9999 ; le schéma historique
-- acceptait 0 et avait un défaut à 0. Précontrôle bloquant pour ne jamais
-- réordonner silencieusement des tournées déjà enregistrées.
begin;

do $$
begin
  if exists (
    select 1
    from public.tenant_order_assignments
    where position < 1 or position > 9999
  ) then
    raise exception using
      errcode = '23514',
      message = 'V102 blocked: tenant_order_assignments contains positions outside 1..9999; inspect and repair existing tour data before retrying';
  end if;
end;
$$;

alter table public.tenant_order_assignments
  alter column position set default 1;

alter table public.tenant_order_assignments
  add constraint tenant_order_assignments_position_v102_check
  check (position between 1 and 9999) not valid;

alter table public.tenant_order_assignments
  validate constraint tenant_order_assignments_position_v102_check;

comment on constraint tenant_order_assignments_position_v102_check
  on public.tenant_order_assignments is
  'CORNER69 V102: positions de tournée comprises entre 1 et 9999, alignées sur tenant_courier_tour_replace V93.';

commit;
