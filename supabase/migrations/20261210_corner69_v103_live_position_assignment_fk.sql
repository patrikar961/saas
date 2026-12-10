-- CORNER69 V103 — garantit que le livreur d'une position GPS est celui affecté.
-- La migration bloque sans toucher aux données si des positions historiques
-- ne correspondent à aucune affectation identique (boutique, commande, livreur).
-- La suppression d'une affectation purge désormais aussi sa position live.
begin;

do $$
begin
  if exists (
    select 1
    from public.tenant_courier_live_positions p
    where not exists (
      select 1
      from public.tenant_order_assignments a
      where a.boutique_id = p.boutique_id
        and a.order_id = p.order_id
        and a.courier_id = p.courier_id
    )
  ) then
    raise exception using
      errcode = '23503',
      message = 'V103 blocked: live GPS positions without a matching current courier assignment; inspect mismatched or orphan rows before retrying';
  end if;
end;
$$;

-- La PK (boutique_id, order_id) ne peut pas servir directement de cible à
-- une FK incluant courier_id : cet index unique expose la clé relationnelle.
create unique index if not exists tenant_order_assignments_store_order_courier_uidx
  on public.tenant_order_assignments (boutique_id, order_id, courier_id);

alter table public.tenant_courier_live_positions
  add constraint tenant_courier_live_positions_assignment_v103_fk
  foreign key (boutique_id, order_id, courier_id)
  references public.tenant_order_assignments (boutique_id, order_id, courier_id)
  on delete cascade
  not valid;

alter table public.tenant_courier_live_positions
  validate constraint tenant_courier_live_positions_assignment_v103_fk;

comment on constraint tenant_courier_live_positions_assignment_v103_fk
  on public.tenant_courier_live_positions is
  'CORNER69 V103: une position GPS live ne peut appartenir qu’au livreur actuellement affecté à la commande; suppression de l’affectation = purge GPS.';

commit;
