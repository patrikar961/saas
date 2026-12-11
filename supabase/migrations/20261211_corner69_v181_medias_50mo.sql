-- V181 : vidéos de téléphone jusqu'à 50 Mo dans le catalogue.
-- Le dossier de médias passe de 4 Mo à 50 Mo par fichier. Les formats autorisés ne changent pas.
-- Les photos sont réduites dans le navigateur avant l'envoi et restent plafonnées à 8 Mo par la fonction.
-- Rejouable.
update storage.buckets
   set file_size_limit = 52428800
 where id = 'corner69-tenant-media';
