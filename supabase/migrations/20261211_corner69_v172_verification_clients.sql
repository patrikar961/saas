-- V172 — Vérification d'identité des nouveaux clients d'une boutique. Additive et rejouable.
-- Les pièces d'identité et selfies vidéo vont directement du client au commerçant (WhatsApp / Telegram) :
-- la plateforme ne garde que « ce numéro est vérifié dans cette boutique », sous forme d'empreinte du numéro
-- (même clé que le parrainage : sha256 des 9 derniers chiffres, tenant_referral_key_v124).
-- La commande d'un nouveau client porte client.verification = 'a_faire' ; le commerçant la passe à 'verifiee'
-- (le client est alors mémorisé) ou 'refusee' (la commande est ensuite annulée par la transition habituelle).

create table if not exists public.tenant_verified_customers (
  boutique_id uuid not null references public.platform_boutiques(id) on delete cascade,
  tel_key text not null,
  verifie_le timestamptz not null default now(),
  order_ref text not null default '',
  constraint tenant_verified_customers_pkey primary key (boutique_id, tel_key),
  constraint tenant_verified_customers_key_check check (tel_key ~ '^[0-9a-f]{64}$')
);
alter table public.tenant_verified_customers enable row level security;
revoke all on table public.tenant_verified_customers from anon, authenticated;

create or replace function public.tenant_customer_is_verified_v172(p_boutique_id uuid, p_tel text)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
  select exists (
    select 1 from public.tenant_verified_customers v
     where v.boutique_id = p_boutique_id
       and v.tel_key = public.tenant_referral_key_v124(p_tel)
       and length(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g')) >= 9
  );
$$;

-- Décision du commerçant sur une commande en attente de vérification.
-- Même verrou boutique que les transitions de commande (V99) : pas de course avec une confirmation.
create or replace function public.tenant_order_verify_client_v172(p_boutique_id uuid, p_order_id uuid, p_verifie boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $$
declare
  v_o record;
begin
  if p_boutique_id is null or p_order_id is null or p_verifie is null then
    raise exception using errcode = '22023', message = 'Invalid verification payload';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_boutique_id::text, 70070));
  select o.ref, o.statut, o.client into v_o from public.tenant_orders o
   where o.boutique_id = p_boutique_id and o.id = p_order_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if coalesce(v_o.client->>'verification', '') <> 'a_faire' then
    return jsonb_build_object('ok', false, 'reason', 'not_pending');
  end if;
  update public.tenant_orders
     set client = client || jsonb_build_object('verification', case when p_verifie then 'verifiee' else 'refusee' end,
                                               'verification_le', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
         maj_le = now()
   where boutique_id = p_boutique_id and id = p_order_id;
  if p_verifie and length(regexp_replace(coalesce(v_o.client->>'tel', ''), '\D', '', 'g')) >= 9 then
    insert into public.tenant_verified_customers (boutique_id, tel_key, order_ref)
    values (p_boutique_id, public.tenant_referral_key_v124(v_o.client->>'tel'), v_o.ref)
    on conflict (boutique_id, tel_key) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'verification', case when p_verifie then 'verifiee' else 'refusee' end, 'statut', v_o.statut, 'ref', v_o.ref);
end;
$$;

revoke all on function public.tenant_customer_is_verified_v172(uuid, text) from public, anon, authenticated;
revoke all on function public.tenant_order_verify_client_v172(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.tenant_customer_is_verified_v172(uuid, text) to service_role;
grant execute on function public.tenant_order_verify_client_v172(uuid, uuid, boolean) to service_role;
