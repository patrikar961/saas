-- ShopTavitrine V163 — codes de parrainage au nom de la plateforme : « STV-XXXXX » (au lieu de « C69- »).
-- Additif et rejouable. Les anciens codes « C69- » restent acceptés (aucun code existant au moment de la migration).
create or replace function public.tenant_storefront_referral_quote_v124(p_boutique_id uuid, p_code text, p_tel text, p_sous numeric)
returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare
  v_set jsonb; v_code public.tenant_referral_codes%rowtype; v_key text; v_a record;
begin
  if p_boutique_id is null or p_code is null or p_code !~ '^(STV|C69)-[A-Z0-9]{5}$' or coalesce(p_sous, 0) <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'code_unknown');
  end if;
  select donnees into v_set from public.tenant_settings where boutique_id = p_boutique_id;
  select * into v_a from public.tenant_referral_amounts_v124(coalesce(v_set, '{}'::jsonb), p_sous);
  if v_a.ok is not true then return jsonb_build_object('ok', false, 'reason', v_a.reason); end if;
  select * into v_code from public.tenant_referral_codes where boutique_id = p_boutique_id and code = p_code;
  if not found then return jsonb_build_object('ok', false, 'reason', 'code_unknown'); end if;
  v_key := public.tenant_referral_key_v124(p_tel);
  if length(regexp_replace(coalesce(p_tel, ''), '\D', '', 'g')) >= 9 then
    if v_key = v_code.client_key then return jsonb_build_object('ok', false, 'reason', 'self_referral'); end if;
    if exists (select 1 from public.tenant_referral_uses where boutique_id = p_boutique_id and filleul_key = v_key and statut <> 'annulee')
       or exists (select 1 from public.tenant_orders where boutique_id = p_boutique_id and statut <> 'annulee'
                   and public.tenant_referral_key_v124(client->>'tel') = v_key) then
      return jsonb_build_object('ok', false, 'reason', 'referral_not_first');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'remise', v_a.remise);
end;
$$;

create or replace function public.tenant_storefront_referral_mine_v124(p_boutique_id uuid, p_ref text, p_token_hash text)
returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_o public.tenant_orders%rowtype; v_set jsonb; v_key text; v_code text; v_try int := 0; v_st jsonb;
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if p_boutique_id is null or p_ref is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid referral request';
  end if;
  select * into v_o from public.tenant_orders where boutique_id = p_boutique_id and ref = p_ref and suivi_hash = p_token_hash;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select donnees into v_set from public.tenant_settings where boutique_id = p_boutique_id;
  if coalesce((coalesce(v_set, '{}'::jsonb)->'parrainage'->>'actif')::boolean, false) is not true then
    return jsonb_build_object('ok', false, 'reason', 'referral_disabled');
  end if;
  if v_o.statut = 'annulee' then return jsonb_build_object('ok', false, 'reason', 'order_cancelled'); end if;
  v_key := public.tenant_referral_key_v124(v_o.client->>'tel');
  select code into v_code from public.tenant_referral_codes where boutique_id = p_boutique_id and client_key = v_key;
  while v_code is null and v_try < 8 loop
    v_try := v_try + 1;
    v_code := 'STV-' || (select string_agg(substr(v_alpha, 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 5));
    begin
      insert into public.tenant_referral_codes (boutique_id, code, client_key, nom)
      values (p_boutique_id, v_code, v_key, left(coalesce(v_o.client->>'nom', ''), 40));
    exception when unique_violation then
      select code into v_code from public.tenant_referral_codes where boutique_id = p_boutique_id and client_key = v_key;
    end;
  end loop;
  if v_code is null then return jsonb_build_object('ok', false, 'reason', 'code_unavailable'); end if;
  v_st := public.tenant_referral_credit_state_v159(p_boutique_id, v_key);
  return jsonb_build_object('ok', true, 'code', v_code,
    'filleuls', (select count(*) from public.tenant_referral_uses where boutique_id = p_boutique_id and code = v_code and statut = 'acquise'),
    'en_attente', (select count(*) from public.tenant_referral_uses where boutique_id = p_boutique_id and code = v_code and statut = 'en_attente'),
    'gains', coalesce((select sum(recompense) from public.tenant_referral_uses where boutique_id = p_boutique_id and code = v_code and statut = 'acquise'), 0),
    'avoir', (v_st->>'solde')::numeric,
    'avoir_expire_le', v_st->'expire_le',
    'avoir_expirant', (v_st->>'montant_expirant')::numeric);
end;
$$;

revoke all on function public.tenant_storefront_referral_quote_v124(uuid, text, text, numeric),
  public.tenant_storefront_referral_mine_v124(uuid, text, text) from public, anon, authenticated;
grant execute on function public.tenant_storefront_referral_quote_v124(uuid, text, text, numeric),
  public.tenant_storefront_referral_mine_v124(uuid, text, text) to service_role;
-- V163b : la contrainte de format de la table accepte aussi « STV- » (sans elle, la création d'un code échouait).
alter table public.tenant_referral_codes drop constraint if exists tenant_referral_codes_code_check;
alter table public.tenant_referral_codes add constraint tenant_referral_codes_code_check check (code ~ '^(STV|C69)-[A-Z0-9]{5}$');
