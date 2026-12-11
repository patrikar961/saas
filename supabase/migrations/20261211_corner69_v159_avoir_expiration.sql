-- ShopTavitrine V159 — durée de validité des avoirs de parrainage, choisie par le commerçant. Additif et idempotent.
--  * réglage : parrainage.avoir_jours (entier, 0 ou absent = sans expiration, comportement d'avant) ;
--  * chaque gain reçoit sa date d'expiration AU MOMENT où il est crédité (changer le réglage ne touche pas les gains déjà acquis) ;
--  * les gains existants (expire_le nul) n'expirent jamais ;
--  * le solde consomme les gains valides les plus proches de l'expiration d'abord ;
--  * une commande annulée dont l'avoir a été restitué est neutre (usage + remboursement ignorés).
alter table public.tenant_referral_credit_ledger add column if not exists expire_le timestamptz;

create or replace function public.tenant_referral_avoir_jours_v159(p_set jsonb) returns int
language sql immutable
set search_path = pg_catalog, public
as $$
  select case when coalesce(p_set->'parrainage'->>'avoir_jours', '') ~ '^\d{1,4}$'
              then least((p_set->'parrainage'->>'avoir_jours')::int, 3650) else 0 end
$$;

-- État détaillé de l'avoir d'un client : solde valide maintenant, prochaine expiration et montant concerné.
create or replace function public.tenant_referral_credit_state_v159(p_boutique_id uuid, p_key text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare
  r record; v_amt numeric[] := '{}'; v_exp timestamptz[] := '{}';
  v_need numeric; v_take numeric; v_best int; j int; v_n int;
  v_solde numeric := 0; v_next timestamptz; v_next_amt numeric := 0;
begin
  for r in
    select l.type, l.montant, l.cree_le, l.expire_le
      from public.tenant_referral_credit_ledger l
     where l.boutique_id = p_boutique_id and l.client_key = p_key
       and not (l.type in ('usage', 'remboursement') and exists (
             select 1 from public.tenant_referral_credit_ledger x
              where x.boutique_id = l.boutique_id and x.order_id = l.order_id
                and x.type = case when l.type = 'usage' then 'remboursement' else 'usage' end))
     order by l.cree_le, l.id
  loop
    if r.type = 'usage' then
      v_need := -r.montant;
      loop
        exit when v_need <= 0;
        v_best := null; v_n := coalesce(array_length(v_amt, 1), 0);
        for j in 1 .. v_n loop
          if v_amt[j] > 0 and (v_exp[j] is null or v_exp[j] > r.cree_le) then
            if v_best is null
               or (v_exp[j] is not null and (v_exp[v_best] is null or v_exp[j] < v_exp[v_best])) then
              v_best := j;
            end if;
          end if;
        end loop;
        exit when v_best is null;
        v_take := least(v_amt[v_best], v_need);
        v_amt[v_best] := v_amt[v_best] - v_take;
        v_need := v_need - v_take;
      end loop;
    else
      v_amt := v_amt || r.montant;
      v_exp := v_exp || r.expire_le;
    end if;
  end loop;
  v_n := coalesce(array_length(v_amt, 1), 0);
  for j in 1 .. v_n loop
    if v_amt[j] > 0 and (v_exp[j] is null or v_exp[j] > now()) then
      v_solde := v_solde + v_amt[j];
      if v_exp[j] is not null and (v_next is null or v_exp[j] < v_next) then v_next := v_exp[j]; end if;
    end if;
  end loop;
  if v_next is not null then
    for j in 1 .. v_n loop
      if v_amt[j] > 0 and v_exp[j] is not null and v_exp[j] > now()
         and (v_exp[j] at time zone 'Europe/Paris')::date = (v_next at time zone 'Europe/Paris')::date then
        v_next_amt := v_next_amt + v_amt[j];
      end if;
    end loop;
  end if;
  return jsonb_build_object('solde', round(greatest(v_solde, 0), 2),
    'expire_le', v_next, 'montant_expirant', round(v_next_amt, 2));
end;
$$;

-- Même signature qu'en V130 : toutes les fonctions qui l'appellent (création de commande, « mon code ») suivent automatiquement.
create or replace function public.tenant_referral_credit_balance_v130(p_boutique_id uuid, p_key text) returns numeric
language sql stable security definer
set search_path = pg_catalog, public
as $$ select (public.tenant_referral_credit_state_v159(p_boutique_id, p_key)->>'solde')::numeric $$;

-- Règlement V124/V130 repris : seul ajout, la date d'expiration du gain selon le réglage du moment.
create or replace function public.tenant_referral_settle_v124() returns trigger
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_u record; v_use numeric; v_jours int; v_exp timestamptz;
begin
  if new.statut is distinct from old.statut then
    if new.statut = 'livree' then
      select public.tenant_referral_avoir_jours_v159(coalesce(donnees, '{}'::jsonb)) into v_jours
        from public.tenant_settings where boutique_id = new.boutique_id;
      v_exp := case when coalesce(v_jours, 0) > 0 then now() + make_interval(days => v_jours) else null end;
      for v_u in
        update public.tenant_referral_uses set statut = 'acquise', maj_le = now()
         where boutique_id = new.boutique_id and order_id = new.id and statut = 'en_attente'
        returning code, recompense
      loop
        if v_u.recompense > 0 then
          insert into public.tenant_referral_credit_ledger (boutique_id, client_key, order_id, type, montant, expire_le)
          select new.boutique_id, c.client_key, new.id, 'gain', v_u.recompense, v_exp
            from public.tenant_referral_codes c where c.boutique_id = new.boutique_id and c.code = v_u.code
          on conflict (boutique_id, order_id, type) do nothing;
        end if;
      end loop;
    elsif new.statut = 'annulee' then
      update public.tenant_referral_uses set statut = 'annulee', maj_le = now()
       where boutique_id = new.boutique_id and order_id = new.id and statut = 'en_attente';
      select -montant into v_use from public.tenant_referral_credit_ledger
       where boutique_id = new.boutique_id and order_id = new.id and type = 'usage';
      if coalesce(v_use, 0) > 0 then
        insert into public.tenant_referral_credit_ledger (boutique_id, client_key, order_id, type, montant)
        select boutique_id, client_key, order_id, 'remboursement', v_use
          from public.tenant_referral_credit_ledger where boutique_id = new.boutique_id and order_id = new.id and type = 'usage'
        on conflict (boutique_id, order_id, type) do nothing;
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- « Mon code » V130 repris : ajoute la prochaine expiration de l'avoir (champs supplémentaires, rien de retiré).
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
    v_code := 'C69-' || (select string_agg(substr(v_alpha, 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 5));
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

revoke all on function public.tenant_referral_avoir_jours_v159(jsonb),
  public.tenant_referral_credit_state_v159(uuid, text),
  public.tenant_referral_credit_balance_v130(uuid, text),
  public.tenant_storefront_referral_mine_v124(uuid, text, text),
  public.tenant_referral_settle_v124() from public, anon, authenticated;
grant execute on function public.tenant_referral_avoir_jours_v159(jsonb),
  public.tenant_referral_credit_state_v159(uuid, text),
  public.tenant_referral_credit_balance_v130(uuid, text),
  public.tenant_storefront_referral_mine_v124(uuid, text, text) to service_role;
