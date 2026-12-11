-- V181 : « Espace commerçant » sans lien de boutique.
-- Après connexion, le commerçant retrouve la ou les boutiques dont il est propriétaire.
-- Ne renvoie que les boutiques de l'utilisateur connecté (auth.uid()), jamais celles des autres.
-- Additive et rejouable.
create or replace function public.platform_mes_boutiques_v181()
returns table (slug text, nom text, statut text)
language sql
stable
security definer
set search_path to 'pg_catalog'
as $$
  select b.slug::text, b.nom::text, b.statut::text
    from public.platform_boutique_memberships m
    join public.platform_boutiques b on b.id = m.boutique_id
   where m.user_id = auth.uid()
     and m.role = 'owner'
     and m.statut = 'active'
   order by b.nom;
$$;

revoke all on function public.platform_mes_boutiques_v181() from public, anon;
grant execute on function public.platform_mes_boutiques_v181() to authenticated;
