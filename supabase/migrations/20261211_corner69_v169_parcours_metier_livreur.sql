-- V169 — Parcours par métier : le livreur voit à qui remettre une commande « pour offrir » et la date souhaitée.
-- Additive et rejouable : enveloppe tenant_courier_tour_read_v96 (inchangée, mêmes contrôles de session)
-- et ajoute seulement trois champs bornés lus dans client.metier. Le message de la carte n'est jamais transmis au livreur.
create or replace function public.tenant_courier_tour_read_v169(p_boutique_id uuid, p_courier_id uuid, p_session_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v jsonb;
  v_cmds jsonb;
begin
  v := public.tenant_courier_tour_read_v96(p_boutique_id, p_courier_id, p_session_token_hash);
  if v is null or jsonb_typeof(v->'commandes') is distinct from 'array' then
    return v;
  end if;
  select coalesce(jsonb_agg(
           e.c || jsonb_strip_nulls(jsonb_build_object(
             'destinataire', nullif(left(coalesce(o.client #>> '{metier,offrir,destinataire}', ''), 80), ''),
             'destinataire_tel', nullif(left(coalesce(o.client #>> '{metier,offrir,tel}', ''), 30), ''),
             'date_souhaitee', case when coalesce(o.client #>> '{metier,date}', '') ~ '^\d{4}-\d{2}-\d{2}$'
                                    then o.client #>> '{metier,date}' end
           ))
           order by e.ord), '[]'::jsonb)
    into v_cmds
    from jsonb_array_elements(v->'commandes') with ordinality as e(c, ord)
    left join public.tenant_orders o
      on o.boutique_id = p_boutique_id and o.ref = e.c->>'ref';
  return jsonb_set(v, '{commandes}', v_cmds);
end;
$$;

revoke all on function public.tenant_courier_tour_read_v169(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.tenant_courier_tour_read_v169(uuid, uuid, text) to service_role;
