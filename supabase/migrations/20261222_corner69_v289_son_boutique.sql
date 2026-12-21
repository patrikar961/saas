-- ShopTavitrine V289 — son de la boutique : le dossier des médias des boutiques accepte aussi les fichiers audio
-- (MP3, M4A/AAC, OGG, WAV, WebM). Additif et rejouable : les formats déjà autorisés sont gardés, la taille
-- maximale du dossier (50 Mo) ne change pas. La limite propre aux sons (10 Mo) est appliquée par tenant-media-api.
begin;
update storage.buckets b
   set allowed_mime_types = (
     select array_agg(distinct t order by t)
       from unnest(coalesce(b.allowed_mime_types, array[]::text[]) ||
                   array['audio/mpeg','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/wav','audio/x-wav','audio/webm']) as t)
 where b.id = 'corner69-tenant-media';
commit;
