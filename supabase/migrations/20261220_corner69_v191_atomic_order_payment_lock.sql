-- CORNER69 V191 — synchronise la confirmation de paiement avec les transitions de commande.
-- Le verrou boutique est partagé avec le statut, la tournée et le GPS.
begin;

create or replace function public.tenant_business_order_set_payment_v120(
  p_boutique_id uuid,
  p_order_id uuid,
  p_recu boolean
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  o public.tenant_orders%rowtype;
begin
  if p_boutique_id is null or p_order_id is null or p_recu is null then
    raise exception using errcode = '22023', message = 'Invalid payment payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));

  select * into o
  from public.tenant_orders
  where boutique_id = p_boutique_id and id = p_order_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if o.client->>'mode' <> 'envoi' then
    return jsonb_build_object('ok', false, 'reason', 'not_declarative');
  end if;
  if o.statut in ('annulee','archivee') then
    return jsonb_build_object('ok', false, 'reason', 'order_closed');
  end if;
  if p_recu is not true and o.statut in ('expediee','livree') then
    return jsonb_build_object('ok', false, 'reason', 'already_shipped');
  end if;

  update public.tenant_orders
     set client = case when p_recu
           then client || jsonb_build_object('paye_etat', 'recu', 'paye_recu_le', now())
           else (client - 'paye_recu_le') || jsonb_build_object('paye_etat', case when client ? 'paye_declare_le' then 'declare' else 'attendu' end)
         end,
         maj_le = now()
   where boutique_id = o.boutique_id and id = o.id
   returning * into o;

  return jsonb_build_object('ok', true, 'paye_etat', o.client->>'paye_etat');
end;
$function$;

commit;
