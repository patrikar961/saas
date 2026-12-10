-- CORNER69 V74 — stockage durable des médias par boutique.
-- À appliquer manuellement par le propriétaire sur Supabase central après revue.
-- Aucun accès direct au stockage n'est accordé au navigateur : tenant-media-api
-- vérifie la session, l'appartenance owner et le slug avant chaque opération.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'corner69-tenant-media',
  'corner69-tenant-media',
  true,
  4194304,
  array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Pas de policy INSERT/UPDATE/DELETE pour anon ou authenticated.
-- Les écritures et suppressions passent exclusivement par l'Edge Function
-- utilisant service_role après vérification de l'appartenance à la boutique.
commit;
