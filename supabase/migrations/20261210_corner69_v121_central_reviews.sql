-- CORNER69 V121 — avis clients en central. Additif et idempotent.
-- Un avis n'est possible que pour une commande LIVRÉE, authentifiée par son jeton de suivi,
-- une seule fois par commande. Il naît « en_attente » : le commerçant le publie.
create or replace function public.tenant_storefront_review_create_v121(
  p_boutique_id uuid, p_ref text, p_token_hash text, p_note int, p_auteur text, p_texte text
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  o public.tenant_orders%rowtype;
  v_id text;
  v_auteur text := left(trim(coalesce(p_auteur, '')), 40);
  v_texte text := left(trim(coalesce(p_texte, '')), 600);
begin
  if p_boutique_id is null or p_ref is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Invalid payload';
  end if;
  if p_note is null or p_note not between 1 and 5 or length(v_texte) < 5 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_review');
  end if;
  if v_auteur = '' then v_auteur := 'Client'; end if;
  select * into o from public.tenant_orders
   where boutique_id = p_boutique_id and ref = upper(trim(p_ref)) and suivi_hash = p_token_hash for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if o.statut <> 'livree' then return jsonb_build_object('ok', false, 'reason', 'not_delivered'); end if;
  v_id := 'avis-' || replace(o.id::text, '-', '');
  if exists (select 1 from public.tenant_business_records where boutique_id = p_boutique_id and ressource = 'reviews' and id = v_id) then
    return jsonb_build_object('ok', false, 'reason', 'already_reviewed');
  end if;
  insert into public.tenant_business_records (boutique_id, ressource, id, donnees)
  values (p_boutique_id, 'reviews', v_id,
    jsonb_build_object('id', v_id, 'note', p_note, 'auteur', v_auteur, 'texte', v_texte, 'statut', 'en_attente'));
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.tenant_storefront_review_create_v121(uuid,text,text,int,text,text) from public, anon, authenticated;
grant execute on function public.tenant_storefront_review_create_v121(uuid,text,text,int,text,text) to service_role;
