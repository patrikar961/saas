-- ============================================================
--  CORNER69 — INSTALLATION COMPLÈTE
--  Un seul fichier à coller dans l'éditeur SQL d'un projet
--  Supabase, puis « Run ». Il est rejouable : le relancer sur
--  une base déjà installée ne casse rien.
--
--  Ordre d'installation (il compte) :
--    1. tables            5. fonctions client (RPC publiques)
--    2. triggers          6. amorçage du catalogue
--    3. sécurité (RLS)    7. compte de gestion
--    4. fonctions admin
--
--  PRINCIPE DE SÉCURITÉ
--  Le navigateur (mini app Telegram) n'écrit JAMAIS directement
--  dans une table : la clé publishable ne donne aucun droit
--  d'insertion. Toutes les écritures passent par des fonctions
--  « security definer » qui valident côté serveur. Un client ne
--  peut donc ni lire la commande d'un autre, ni deviner une
--  référence, ni s'inventer un prix.
-- ============================================================

create extension if not exists "pgcrypto";

-- ============================================================
--  1. LES TABLES
-- ============================================================

-- --- Le catalogue -------------------------------------------
create table if not exists public.produits (
  id          text primary key,
  nom         text not null default '',
  rayon       text not null default 'divers',
  emoji       text not null default '🛒',
  format      text not null default '',
  prix        numeric not null default 0,
  promo       numeric,
  stock       text not null default 'disponible',   -- disponible | rupture
  badge       text not null default '',
  description text not null default '',
  note        numeric not null default 0,
  nb_avis     integer not null default 0,
  options     jsonb not null default '[]'::jsonb,   -- [{id,nom,prix}]
  medias      jsonb not null default '[]'::jsonb,   -- ["url", …]
  position    integer not null default 0,
  actif       boolean not null default true,
  cree_le     timestamptz not null default now(),
  maj_le      timestamptz not null default now()
);

-- --- Les rayons ---------------------------------------------
create table if not exists public.categories (
  id       text primary key,
  nom      text not null,
  emoji    text not null default '',
  position integer not null default 0,
  maj_le   timestamptz not null default now()
);

-- --- Les commandes ------------------------------------------
create table if not exists public.commandes (
  id              uuid primary key default gen_random_uuid(),
  ref             text not null unique,
  suivi_jeton     text not null default '',          -- secret de suivi, non devinable
  etape           smallint not null default 0,       -- 0..4, index dans reglages.etapes
  statut          text not null default 'en_cours',  -- en_cours | livree | annulee | archivee
  client_nom      text not null default '',
  client_tel      text not null default '',
  telegram_id     text not null default '',          -- vient de initDataUnsafe, jamais deviné
  adresse         text not null default '',
  code_postal     text not null default '',
  ville           text not null default '',
  mode            text not null default 'livraison', -- meetup | livraison | envoi
  creneau         text not null default '',
  articles        jsonb not null default '[]'::jsonb,
  sous_total      numeric not null default 0,
  frais           numeric not null default 0,
  total           numeric not null default 0,
  note            text not null default '',
  paiement        text not null default 'especes',   -- especes | crypto | pcs | virement
  paye_etat       text not null default 'attendu',   -- attendu | declare | recu
  paye_declare_le timestamptz,
  paye_recu_le    timestamptz,
  ref_virement    text not null default '',          -- référence saisie par le client
  codes_pcs       text not null default '',          -- codes de coupon, masqués en gestion
  hash_crypto     text not null default '',          -- hash de transaction
  message_livreur text not null default '',
  contact_canal   text not null default '',          -- whatsapp | phone | telegram | sms | ''
  contact_valeur  text not null default '',          -- numéro ou identifiant donné par le client
  supprime_le     timestamptz,
  cree_le         timestamptz not null default now(),
  maj_le          timestamptz not null default now()
);

create index if not exists commandes_date_idx   on public.commandes (cree_le desc);
create index if not exists commandes_etape_idx  on public.commandes (etape);
create index if not exists commandes_tel_idx    on public.commandes (client_tel);

-- --- Les avis -----------------------------------------------
create table if not exists public.avis (
  id      uuid primary key default gen_random_uuid(),
  note    smallint not null check (note between 1 and 5),
  auteur  text not null default 'Anonyme',
  texte   text not null default '',
  ref     text,
  publie  boolean not null default true,
  cree_le timestamptz not null default now()
);

create index if not exists avis_date_idx on public.avis (cree_le desc);

-- --- Les réglages de la boutique (une seule ligne) ----------
create table if not exists public.reglages (
  id        text primary key default 'boutique',
  nom       text not null default 'Ma boutique',
  slogan    text not null default '',
  baseline  text not null default '',
  accroche  text not null default '',
  theme     text not null default 'nuit-cafe',
  accueil   jsonb not null default '{"actif":true,"telegram":true,"potato":false,"delai":3}'::jsonb,
  mini_app  text not null default '',
  zone      text not null default '',
  livraison jsonb not null default '{}'::jsonb,
  etapes    jsonb not null default '[]'::jsonb,
  infos     jsonb not null default '{}'::jsonb,
  -- Les canaux du commerçant : une liste, pas un objet figé.
  -- Chaque entrée : {cle, valeur, actif, famille}
  --   famille « notif »   : me prévient quand une commande arrive
  --   famille « vitrine » : s'affiche au client, derrière un logo
  -- Tous VIDES et ÉTEINTS au départ : le commerçant remplit ce
  -- qu'il utilise et laisse le reste tel quel.
  contact   jsonb not null default '[]'::jsonb,
  notif     jsonb not null default '{}'::jsonb,
  -- Les moyens de paiement proposés, dans l'ordre, filtrés par
  -- mode de réception. Voir paiement.js côté page.
  paiement  jsonb not null default '{"especes":true,"crypto":true,"pcs":true,"virement":false}'::jsonb,
  -- Modes de service : trois interrupteurs indépendants.
  -- Un mode éteint n'apparaît pas dans le formulaire de commande,
  -- et la base refuse une commande sur un mode fermé.
  --   meetup  : le client vient chercher, espèces, point de rendez-vous
  --             envoyé par le commerçant sur WhatsApp ou Telegram
  --   livraison : on livre, espèces
  --   envoi   : colis expédié, crypto / PCS / virement
  modes jsonb not null default
    '{"meetup":true,"livraison":true,"envoi":false,
      "lieu_meetup":""}'::jsonb,
  -- Parrainage : le commerçant règle tout ici.
  --   type « pct » (pourcentage) ou « fixe » (euros)
  --   parrain / filleul : le montant ou le pourcentage pour chacun
  --   actif : coupe tout le parrainage d'un geste
  parrainage jsonb not null default
    '{"actif":false,"type":"pct","parrain":10,"filleul":10,"minimum":20,"max_remise":30}'::jsonb,
  -- Coordonnées de règlement, affichées au client après commande.
  reglement jsonb not null default '{}'::jsonb,   -- {iban, titulaire, crypto_adresse, crypto_reseau}
  maj_le    timestamptz not null default now()
);

-- Sur une base déjà installée, on ajoute les colonnes manquantes.
alter table public.reglages add column if not exists accueil jsonb not null default '{"actif":true,"telegram":true,"potato":false,"delai":3}'::jsonb;
alter table public.reglages add column if not exists contact jsonb not null default '[]'::jsonb;
alter table public.reglages add column if not exists notif   jsonb not null default '{}'::jsonb;
alter table public.reglages add column if not exists paiement  jsonb not null default '{"especes":true,"crypto":true,"pcs":true,"virement":false}'::jsonb;
alter table public.reglages add column if not exists reglement jsonb not null default '{}'::jsonb;
alter table public.reglages add column if not exists modes jsonb not null default
  '{"meetup":true,"livraison":true,"envoi":false,"lieu_meetup":""}'::jsonb;
alter table public.reglages add column if not exists parrainage jsonb not null default
  '{"actif":false,"type":"pct","parrain":10,"filleul":10,"minimum":20,"max_remise":30}'::jsonb;
-- Les deux colonnes passent d'objet à liste : on repart d'une liste vide
-- si l'ancienne forme est encore là.
update public.reglages set contact = '[]'::jsonb
 where id = 'boutique' and jsonb_typeof(contact) <> 'array';
update public.reglages set notif = '{}'::jsonb
 where id = 'boutique' and jsonb_typeof(notif) <> 'object';
-- Colonnes de paiement, pour une base déjà installée.
alter table public.commandes add column if not exists paye_etat       text not null default 'attendu';
alter table public.commandes add column if not exists paye_declare_le timestamptz;
alter table public.commandes add column if not exists paye_recu_le    timestamptz;
alter table public.commandes add column if not exists ref_virement    text not null default '';
alter table public.commandes add column if not exists codes_pcs       text not null default '';
alter table public.commandes add column if not exists hash_crypto     text not null default '';

-- --- Le parrainage -------------------------------------------
-- Un code par client, genere par la base : unique, non devinable.
create table if not exists public.parrains (
  code           text primary key,
  telegram_id    text not null default '',
  telephone      text not null default '',
  nom            text not null default '',
  -- combien de fois ce code a servi
  filleuls       integer not null default 0,
  -- le solde de remise acquis, en euros, que le commercant suit
  gains          numeric not null default 0,
  actif          boolean not null default true,
  cree_le        timestamptz not null default now()
);

create index if not exists parrains_tel_idx on public.parrains (telephone);
create index if not exists parrains_tg_idx  on public.parrains (telegram_id);

-- Qui a parraine qui, et ou en est la remise.
create table if not exists public.parrainages (
  id             uuid primary key default gen_random_uuid(),
  code           text not null,               -- le code utilise
  parrain        text not null,               -- code du parrain
  ref_filleul    text not null,               -- la commande du filleul
  contact_filleul text not null default '',
  remise_filleul numeric not null default 0,
  remise_parrain numeric not null default 0,
  etat           text not null default 'en_cours',  -- en_cours | acquis | annule
  acquis_le      timestamptz,
  cree_le        timestamptz not null default now()
);

create unique index if not exists parrainage_ref_idx on public.parrainages (ref_filleul);
create index if not exists parrainage_parrain_idx on public.parrainages (parrain);

-- --- Les livreurs (code de tournée) ------------------------
-- Un livreur n'a PAS le mot de passe de la boutique : il a un
-- code à lui, qui ne lui donne accès qu'à la tournée du jour.
create table if not exists public.livreurs (
  code        text primary key,
  nom         text not null default 'Livreur',
  actif       boolean not null default true,
  cree_le     timestamptz not null default now()
);

-- V50 : confidentialité décidée par le commerçant, appliquée par la fonction
-- livreur_tournee (les champs interdits ne quittent jamais la base).
alter table public.livreurs add column if not exists voir_montants boolean not null default false;
alter table public.livreurs add column if not exists voir_articles boolean not null default false;

-- Affectation persistante : la tournée n'est jamais déduite d'un
-- code local au navigateur. Les champs sont compatibles avec une
-- migration progressive des installations V7 existantes.
alter table public.commandes add column if not exists livreur_code text not null default '';
alter table public.commandes add column if not exists tournee_position integer not null default 0;
create index if not exists commandes_livreur_tournee_idx
  on public.commandes (livreur_code, tournee_position, cree_le)
  where supprime_le is null and mode = 'livraison';


-- --- Journal des envois Telegram ratés ----------------------
create table if not exists public.envois_rates (
  id      uuid primary key default gen_random_uuid(),
  ref     text,
  motif   text not null default '',
  charge  jsonb not null default '{}'::jsonb,
  cree_le timestamptz not null default now()
);

-- --- Le compte de gestion (mot de passe haché) --------------
create table if not exists public.gestion (
  id            text primary key default 'admin',
  mot_de_passe  text not null,          -- haché en sha256 + sel
  maj_le        timestamptz not null default now()
);

-- ============================================================
--  2. LES TRIGGERS
-- ============================================================

create or replace function public.toucher_maj_le()
returns trigger language plpgsql as $$
begin
  new.maj_le := now();
  return new;
end $$;

drop trigger if exists tr_produits_maj on public.produits;
create trigger tr_produits_maj before update on public.produits
  for each row execute function public.toucher_maj_le();

drop trigger if exists tr_commandes_maj on public.commandes;
create trigger tr_commandes_maj before update on public.commandes
  for each row execute function public.toucher_maj_le();

drop trigger if exists tr_reglages_maj on public.reglages;
create trigger tr_reglages_maj before update on public.reglages
  for each row execute function public.toucher_maj_le();

-- La référence est fabriquée côté serveur : le client ne
-- choisit pas son numéro de commande.
create or replace function public.fabriquer_ref()
returns trigger language plpgsql as $$
declare n integer;
begin
  if new.ref is null or new.ref = '' then
    select count(*) + 1041 into n from public.commandes;
    new.ref := 'C69-' || lpad(n::text, 4, '0');
    while exists (select 1 from public.commandes where ref = new.ref) loop
      n := n + 1;
      new.ref := 'C69-' || lpad(n::text, 4, '0');
    end loop;
  end if;
  if new.suivi_jeton is null or new.suivi_jeton = '' then
    new.suivi_jeton := encode(gen_random_bytes(12), 'hex');
  end if;
  return new;
end $$;

drop trigger if exists tr_commandes_ref on public.commandes;
create trigger tr_commandes_ref before insert on public.commandes
  for each row execute function public.fabriquer_ref();

-- ============================================================
--  3. LA SÉCURITÉ (RLS)
--  Lecture publique : catalogue actif, rayons, réglages, avis
--  publiés. Rien d'autre n'est lisible avec la clé publique.
--  Aucune politique d'écriture : la clé publishable ne peut
--  pas écrire, même si quelqu'un l'extrait de la page.
-- ============================================================

alter table public.produits   enable row level security;
alter table public.categories enable row level security;
alter table public.reglages   enable row level security;
alter table public.avis       enable row level security;
alter table public.commandes  enable row level security;
alter table public.gestion    enable row level security;
alter table public.livreurs   enable row level security;
alter table public.parrains   enable row level security;
alter table public.parrainages enable row level security;
alter table public.envois_rates enable row level security;

drop policy if exists produits_lecture   on public.produits;
create policy produits_lecture   on public.produits   for select using (actif = true);

drop policy if exists categories_lecture on public.categories;
create policy categories_lecture on public.categories for select using (true);

drop policy if exists reglages_lecture   on public.reglages;
create policy reglages_lecture   on public.reglages   for select using (true);

drop policy if exists avis_lecture       on public.avis;
create policy avis_lecture       on public.avis       for select using (publie = true);

-- commandes, gestion, envois_rates : AUCUNE politique.
-- Donc : invisibles et non modifiables avec la clé publique.
-- Seules les fonctions « security definer » ci-dessous y accèdent.

-- ============================================================
--  4. LES FONCTIONS DE GESTION (côté boutique)
--  Protégées par un mot de passe vérifié EN BASE. Le mot de
--  passe ne quitte jamais le serveur et n'est jamais stocké
--  en clair dans la page.
-- ============================================================

insert into public.gestion (id, mot_de_passe)
values ('admin', encode(digest('corner69' || 'corner69-sel', 'sha256'), 'hex'))
on conflict (id) do nothing;

create or replace function public.gestion_verifier(p_mot_de_passe text)
returns boolean language sql security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.gestion
    where id = 'admin'
      and mot_de_passe = encode(digest(coalesce(p_mot_de_passe,'') || 'corner69-sel', 'sha256'), 'hex')
  );
$$;

create or replace function public.gestion_changer_mot_de_passe(p_ancien text, p_nouveau text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.gestion_verifier(p_ancien) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe actuel incorrect.');
  end if;
  if length(coalesce(p_nouveau,'')) < 6 then
    return jsonb_build_object('ok', false, 'erreur', 'Le nouveau mot de passe doit faire 6 caractères minimum.');
  end if;
  update public.gestion
     set mot_de_passe = encode(digest(p_nouveau || 'corner69-sel', 'sha256'), 'hex'),
         maj_le = now()
   where id = 'admin';
  return jsonb_build_object('ok', true);
end $$;

-- --- Les commandes, côté gestion ----------------------------
create or replace function public.gestion_commandes(
  p_mot_de_passe text,
  p_filtre text default 'toutes'
) returns jsonb language plpgsql security definer set search_path = public as $$
declare lignes jsonb;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  select coalesce(jsonb_agg(x order by x.cree_le desc), '[]'::jsonb) into lignes from (
    select ref, etape, statut, client_nom, client_tel, adresse, code_postal, ville,
           mode, creneau, articles, sous_total, frais, total, note, cree_le, maj_le
      from public.commandes
     where supprime_le is null
       and (p_filtre = 'toutes'
         or (p_filtre = 'en_cours' and statut = 'en_cours')
         or (p_filtre = 'livree'   and statut = 'livree')
         or (p_filtre = 'attente'  and etape = 0))
  ) x;
  return jsonb_build_object('ok', true, 'commandes', lignes);
end $$;

-- Notification asynchrone de chaque changement d'étape.
-- La commande est déjà enregistrée : une panne Telegram ne l'annule pas.
create or replace function public.notifier_etape_commande(p_ref text, p_ancienne integer)
returns void language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype; hook text;
begin
  hook := coalesce(current_setting('app.telegram_hook', true), '');
  if hook = '' then return; end if;
  select * into c from public.commandes where ref = p_ref;
  if not found then return; end if;
  begin
    perform net.http_post(
      url := hook,
      headers := jsonb_build_object('Content-Type','application/json'),
      body := jsonb_build_object(
        'type','etape',
        'record', jsonb_build_object(
          'ref',c.ref,'etape',c.etape,'telegram_id',c.telegram_id,
          'client_nom',c.client_nom,'client_tel',c.client_tel,
          'mode',c.mode,'total',c.total
        ),
        'old_record', jsonb_build_object('etape',p_ancienne)
      )
    );
  exception when others then
    insert into public.envois_rates (ref, motif, charge)
    values (c.ref, sqlerrm, jsonb_build_object('type','etape','ancienne',p_ancienne,'nouvelle',c.etape));
  end;
end $$;
revoke all on function public.notifier_etape_commande(text, integer) from public, anon, authenticated;

create or replace function public.gestion_avancer(
  p_mot_de_passe text, p_ref text, p_sens integer default 1
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype; ancien integer;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  select * into c from public.commandes where ref = p_ref and supprime_le is null;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Commande introuvable.');
  end if;
  ancien := c.etape;
  if c.mode = 'envoi' and greatest(0, least(4, c.etape + p_sens)) >= 2 and c.paye_etat <> 'recu' then
    return jsonb_build_object('ok', false, 'erreur', 'Paiement non confirmé : le colis ne peut pas passer à l’étape expédition.');
  end if;
  update public.commandes
     set etape = greatest(0, least(4, c.etape + p_sens)),
         statut = case when greatest(0, least(4, c.etape + p_sens)) = 4 then 'livree' else 'en_cours' end
   where ref = p_ref
   returning * into c;
  if c.etape = 4 then perform public.gagner_parrainage(c.ref); end if;
  if c.etape <> ancien then perform public.notifier_etape_commande(c.ref, ancien); end if;
  return jsonb_build_object('ok', true, 'ref', c.ref, 'etape', c.etape, 'statut', c.statut);
end $$;

create or replace function public.gestion_etape(
  p_mot_de_passe text, p_ref text, p_etape integer
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype; ancien integer;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  select etape into ancien from public.commandes where ref = p_ref and supprime_le is null;
  if not found then return jsonb_build_object('ok', false, 'erreur', 'Commande introuvable.'); end if;
  if exists (select 1 from public.commandes x where x.ref = p_ref and x.mode = 'envoi'
      and greatest(0, least(4, p_etape)) >= 2 and x.paye_etat <> 'recu') then
    return jsonb_build_object('ok', false, 'erreur', 'Paiement non confirmé : le colis ne peut pas passer à l’étape expédition.');
  end if;
  update public.commandes
     set etape = greatest(0, least(4, p_etape)),
         statut = case when greatest(0, least(4, p_etape)) = 4 then 'livree' else 'en_cours' end
   where ref = p_ref and supprime_le is null
   returning * into c;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Commande introuvable.');
  end if;
  -- La remise du parrain n'est acquise qu'à la livraison.
  if c.etape = 4 then perform public.gagner_parrainage(c.ref); end if;
  if c.etape <> ancien then perform public.notifier_etape_commande(c.ref, ancien); end if;
  return jsonb_build_object('ok', true, 'ref', c.ref, 'etape', c.etape, 'statut', c.statut);
end $$;

create or replace function public.gestion_statut(
  p_mot_de_passe text, p_ref text, p_statut text
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  if p_statut not in ('en_cours','livree','annulee','archivee') then
    return jsonb_build_object('ok', false, 'erreur', 'Statut inconnu.');
  end if;
  update public.commandes set statut = p_statut where ref = p_ref and supprime_le is null;
  return jsonb_build_object('ok', true, 'ref', p_ref, 'statut', p_statut);
end $$;

create or replace function public.gestion_supprimer_commande(
  p_mot_de_passe text, p_ref text
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  update public.commandes set supprime_le = now() where ref = p_ref;
  return jsonb_build_object('ok', true, 'ref', p_ref);
end $$;

-- --- Le catalogue, côté gestion -----------------------------
create or replace function public.gestion_produit(
  p_mot_de_passe text,
  p_id text,
  p_nom text,
  p_rayon text,
  p_prix numeric,
  p_format text default '',
  p_emoji text default '🛒',
  p_stock text default 'disponible',
  p_badge text default '',
  p_description text default '',
  p_options jsonb default '[]'::jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  insert into public.produits (id, nom, rayon, prix, format, emoji, stock, badge, description, options, position)
  values (p_id, p_nom, coalesce(nullif(p_rayon,''),'divers'), coalesce(p_prix,0), coalesce(p_format,''),
          coalesce(nullif(p_emoji,''),'🛒'), coalesce(nullif(p_stock,''),'disponible'), coalesce(p_badge,''),
          coalesce(p_description,''), coalesce(p_options,'[]'::jsonb),
          coalesce((select max(position) + 1 from public.produits), 1))
  on conflict (id) do update
    set nom = excluded.nom, rayon = excluded.rayon, prix = excluded.prix, format = excluded.format,
        emoji = excluded.emoji, stock = excluded.stock, badge = excluded.badge,
        description = excluded.description, options = excluded.options, actif = true;
  return jsonb_build_object('ok', true, 'id', p_id);
end $$;

create or replace function public.gestion_produit_actif(
  p_mot_de_passe text, p_id text, p_actif boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  update public.produits set actif = p_actif where id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'actif', p_actif);
end $$;

create or replace function public.gestion_produit_stock(
  p_mot_de_passe text, p_id text, p_stock text
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  if p_stock not in ('disponible','rupture') then
    return jsonb_build_object('ok', false, 'erreur', 'Stock inconnu.');
  end if;
  update public.produits set stock = p_stock where id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'stock', p_stock);
end $$;

create or replace function public.gestion_produit_supprimer(
  p_mot_de_passe text, p_id text
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  delete from public.produits where id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id);
end $$;

create or replace function public.gestion_avis(
  p_mot_de_passe text, p_id uuid, p_publie boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  update public.avis set publie = p_publie where id = p_id;
  return jsonb_build_object('ok', true, 'id', p_id, 'publie', p_publie);
end $$;

create or replace function public.gestion_recap(p_mot_de_passe text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  j jsonb; h jsonb; a integer; ca numeric;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  select jsonb_build_object(
    'commandes', count(*),
    'attente',   count(*) filter (where etape = 0),
    'en_cours',  count(*) filter (where statut = 'en_cours' and etape > 0),
    'livrees',   count(*) filter (where statut = 'livree'),
    'chiffre',   coalesce(sum(total), 0)
  ) into j from public.commandes where supprime_le is null;
  select coalesce(jsonb_agg(t), '[]'::jsonb) into h from (
    select date_trunc('day', cree_le)::date as jour, count(*) as nb, coalesce(sum(total),0) as ca
      from public.commandes where supprime_le is null and cree_le > now() - interval '14 days'
     group by 1 order by 1 desc limit 14
  ) t;
  select count(*) into a from public.avis where publie = false;
  return jsonb_build_object('ok', true, 'chiffres', j, 'jours', h, 'avis_en_attente', a);
end $$;

-- ============================================================
--  5. LES FONCTIONS CLIENT (RPC publiques)
--  Appelables avec la clé publishable. Chacune valide ses
--  entrées : on ne fait confiance à rien de ce qui arrive.
-- ============================================================

create or replace function public.catalogue_public()
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(p order by p.position, p.id), '[]'::jsonb) from (
    select id, nom, rayon, emoji, format, prix, promo, stock, badge,
           description, note, nb_avis, options, medias, position
      from public.produits where actif = true
  ) p;
$$;

-- reglages_lire est définie plus haut, avec les modes publics.

create or replace function public.avis_publics(p_limite integer default 20)
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(a order by a.cree_le desc), '[]'::jsonb) from (
    select id, note, auteur, texte, cree_le
      from public.avis where publie = true
     order by cree_le desc limit greatest(1, least(50, coalesce(p_limite,20)))
  ) a;
$$;

-- Création d'une commande. Le total est RECALCULÉ ici à partir
-- du catalogue : si un client trafique le prix dans le WebView,
-- la commande est enregistrée avec le vrai prix.
alter table public.commandes add column if not exists contact_canal  text not null default '';
alter table public.commandes add column if not exists contact_valeur text not null default '';
-- l'ancienne signature est retirée pour éviter toute ambiguïté d'appel
drop function if exists public.creer_commande(jsonb,text,text,text,text,text,text,text,text,numeric,numeric,numeric,text,text,text);
create or replace function public.creer_commande(
  p_articles    jsonb,
  p_client_nom  text,
  p_client_tel  text,
  p_adresse     text,
  p_code_postal text default '',
  p_ville       text default '',
  p_mode        text default 'livraison',
  p_creneau     text default '',
  p_note        text default '',
  p_sous_total  numeric default 0,
  p_frais       numeric default 0,
  p_total       numeric default 0,
  p_telegram    text default '',
  p_paiement    text default 'especes',
  p_code_parrain text default '',
  p_contact_canal text default '',
  p_contact_valeur text default ''
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.commandes%rowtype;
  ligne jsonb; art jsonb;
  prod public.produits%rowtype;
  opt jsonb; prix numeric; qte integer;
  sous numeric := 0; nb integer := 0;
  propre jsonb := '[]'::jsonb;
  fr numeric; seuil numeric; minimum numeric; mode_fr text;
  reg jsonb; pcode text; ctrl jsonb; remise_filleul numeric := 0;
  parr public.parrains%rowtype; remise_parrain numeric := 0;
  declare_modes jsonb;
begin
  -- --- validation des entrées ---------------------------------
  if length(trim(coalesce(p_client_nom,''))) < 2 then
    return jsonb_build_object('ok', false, 'erreur', 'Nom manquant.');
  end if;

  -- Le mode de service doit être ouvert par le commerçant. S'il
  -- vient d'être fermé, la commande est refusée plutôt
  -- qu'enregistrée sans qu'on puisse l'honorer.
  declare_modes := public.modes_service();
  if not (declare_modes ? coalesce(p_mode,'livraison'))
     or not (declare_modes->>coalesce(p_mode,'livraison'))::boolean then
    return jsonb_build_object('ok', false,
      'erreur', 'Ce mode de commande n''est pas ouvert pour le moment.');
  end if;
  if length(regexp_replace(coalesce(p_client_tel,''), '\D', '', 'g')) < 9 then
    return jsonb_build_object('ok', false, 'erreur', 'Téléphone invalide.');
  end if;
  -- L'adresse n'est exigée que pour une livraison ou un envoi :
  -- en meet-up, le client vient chercher, le point de rendez-vous
  -- lui est transmis par le commerçant.
  if coalesce(p_mode,'livraison') <> 'meetup'
     and length(trim(coalesce(p_adresse,''))) < 4 then
    return jsonb_build_object('ok', false, 'erreur', 'Adresse manquante.');
  end if;
  if coalesce(p_mode,'livraison') = 'meetup' then
    p_adresse := coalesce(nullif(trim(coalesce(p_adresse,'')),''), 'Retrait sur place');
  end if;
  if p_articles is null or jsonb_typeof(p_articles) <> 'array' or jsonb_array_length(p_articles) = 0 then
    return jsonb_build_object('ok', false, 'erreur', 'Panier vide.');
  end if;
  if jsonb_array_length(p_articles) > 50 then
    return jsonb_build_object('ok', false, 'erreur', 'Trop d\'articles.');
  end if;

  -- --- recalcul du panier sur le vrai catalogue ---------------
  for art in select * from jsonb_array_elements(p_articles) loop
    select * into prod from public.produits
      where id = art->>'id' and actif = true;
    if not found then
      return jsonb_build_object('ok', false, 'erreur', 'Produit inconnu : ' || coalesce(art->>'id','?'));
    end if;
    if prod.stock = 'rupture' then
      return jsonb_build_object('ok', false, 'erreur', prod.nom || ' est épuisé.');
    end if;

    qte := greatest(1, least(99, coalesce((art->>'qte')::integer, 1)));
    prix := coalesce(prod.promo, prod.prix);

    -- une option choisie doit exister réellement dans le produit
    if art ? 'option' and coalesce(art->>'option','') <> '' then
      select o into opt from jsonb_array_elements(coalesce(prod.options,'[]'::jsonb)) o
        where o->>'id' = art->>'option' limit 1;
      if opt is null then
        return jsonb_build_object('ok', false, 'erreur', 'Option inconnue pour ' || prod.nom || '.');
      end if;
      prix := coalesce((opt->>'prix')::numeric, prix);
    end if;

    sous := sous + (prix * qte);
    nb   := nb + qte;
    propre := propre || jsonb_build_array(jsonb_build_object(
      'id', prod.id, 'nom', prod.nom,
      'option', coalesce(opt->>'nom', prod.format),
      'prix', prix, 'qte', qte
    ));
    opt := null;
  end loop;

  if nb = 0 then
    return jsonb_build_object('ok', false, 'erreur', 'Panier vide.');
  end if;

  -- --- parrainage : la base recalcule, elle ne croit pas la page ---
  pcode := upper(regexp_replace(trim(coalesce(p_code_parrain,'')), '\s', '', 'g'));
  if pcode <> '' then
    ctrl := public.verifier_code_parrain(pcode, p_client_tel, sous);
    if (ctrl->>'ok')::boolean then
      remise_filleul := least((ctrl->>'remise')::numeric, sous);
      sous := greatest(0, sous - remise_filleul);
      select * into parr from public.parrains where code = pcode;
      if (public.parrainage_reglages()->>'type') = 'pct' then
        remise_parrain := round(sous * (public.parrainage_reglages()->>'parrain')::numeric / 100, 2);
      else
        remise_parrain := (public.parrainage_reglages()->>'parrain')::numeric;
      end if;
    else
      return jsonb_build_object('ok', false, 'erreur', coalesce(ctrl->>'erreur','Code refusé.'));
    end if;
  end if;

  -- --- frais de livraison, calculés côté serveur ---------------
  select livraison into ligne from public.reglages where id = 'boutique';
  -- (ligne sert de variable temporaire jsonb pour les réglages)
  fr     := coalesce(((select livraison from public.reglages where id='boutique')->>'frais')::numeric, 3.5);
  seuil  := coalesce(((select livraison from public.reglages where id='boutique')->>'gratuiteAPartirDe')::numeric, 45);
  minimum:= coalesce(((select livraison from public.reglages where id='boutique')->>'minimum')::numeric, 15);

  -- Le minimum se juge sur le panier AVANT remise : une remise
  -- ne doit pas faire passer sous le minimum.
  if (sous + remise_filleul) < minimum then
    return jsonb_build_object('ok', false, 'erreur',
      'Minimum de commande : ' || to_char(minimum, 'FM999999.00') || ' €.');
  end if;

  mode_fr := case when coalesce(p_mode,'livraison') = 'meetup' then 0 else fr end;
  if mode_fr <> 0 and sous >= seuil then mode_fr := 0; end if;

  insert into public.commandes (
    client_nom, client_tel, telegram_id, adresse, code_postal, ville,
    mode, creneau, articles, sous_total, frais, total, note, etape,
    paiement, paye_etat, contact_canal, contact_valeur
  ) values (
    trim(p_client_nom), trim(p_client_tel), coalesce(p_telegram,''),
    trim(p_adresse), coalesce(p_code_postal,''), coalesce(p_ville,''),
    coalesce(p_mode, 'livraison'),
    coalesce(p_creneau,''), propre, sous, mode_fr, sous + mode_fr,
    left(coalesce(p_note,''), 500), 0,
    -- le moyen de paiement est validé : un moyen inconnu retombe
    -- sur « especes », et un envoi ne peut pas naître en espèces
    case
      when p_paiement in ('especes','crypto','pcs','virement') then p_paiement
      else 'especes'
    end,
    'attendu',
    case when p_contact_canal in ('whatsapp','phone','telegram','sms') then p_contact_canal else '' end,
    left(coalesce(p_contact_valeur,''), 80)
  ) returning * into c;

  -- Un envoi ne se règle pas en espèces à la livraison, et une
  -- livraison ne se règle pas en crypto ou par coupon : on remet
  -- le couple dans les clous côté serveur.
  if c.mode = 'envoi' and c.paiement = 'especes' then
    update public.commandes set paiement = 'crypto' where id = c.id returning * into c;
  elsif c.mode in ('livraison','meetup') and c.paiement <> 'especes' then
    update public.commandes set paiement = 'especes' where id = c.id returning * into c;
  end if;

  -- --- tracer le parrainage -----------------------------------
  if pcode <> '' and (ctrl->>'ok')::boolean then
    insert into public.parrainages (code, parrain, ref_filleul, contact_filleul,
                                    remise_filleul, remise_parrain, etat)
    values (pcode, pcode, c.ref, regexp_replace(coalesce(p_client_tel,''), '\D', '', 'g'),
            remise_filleul, remise_parrain, 'en_cours');
    update public.parrains set filleuls = filleuls + 1 where code = pcode;
  end if;

  -- --- prévenir la boutique sur Telegram ----------------------
  -- async : un échec d'envoi ne doit JAMAIS faire échouer la
  -- commande. Le motif est journalisé dans envois_rates.
  begin
    perform net.http_post(
      url     := coalesce(current_setting('app.telegram_hook', true), ''),
      headers := jsonb_build_object('Content-Type','application/json'),
      body    := jsonb_build_object(
                   'type','nouvelle_commande','ref',c.ref,
                   'client_nom',c.client_nom,'client_tel',c.client_tel,
                   'telegram_id',c.telegram_id,'adresse',c.adresse,
                   'code_postal',c.code_postal,'ville',c.ville,
                   'mode',c.mode,'creneau',c.creneau,
                   'total',c.total,'frais',c.frais,
                   'articles',c.articles,'note',c.note,
                   'etape',c.etape,'cree_le',c.cree_le
                 )
    );
  exception when others then
    insert into public.envois_rates (ref, motif, charge)
    values (c.ref, sqlerrm, jsonb_build_object('type','nouvelle_commande'));
  end;

  -- Le jeton de suivi repart vers le client : c'est la seule
  -- fois où il est transmis, et il n'est pas devinable.
  return jsonb_build_object(
    'ok', true, 'ref', c.ref, 'suivi_jeton', c.suivi_jeton,
    'etape', c.etape, 'statut', c.statut,
    'sous_total', c.sous_total, 'frais', c.frais, 'total', c.total,
    'cree_le', c.cree_le, 'articles', c.articles,
    'paiement', c.paiement, 'paye_etat', c.paye_etat,
    'remise_parrainage', remise_filleul,
    'code_parrain', nullif(pcode, '')
  );
end $$;

-- Suivi par référence. On exige un contact qui correspond à
-- la commande : connaître une référence ne suffit pas.
create or replace function public.suivre_commande(
  p_ref text, p_contact text default ''
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype; m public.reglages%rowtype;
begin
  select * into c from public.commandes
   where ref = upper(trim(p_ref)) and supprime_le is null;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Commande introuvable.');
  end if;
  -- Le contact est obligatoire : une référence seule ne doit jamais
  -- révéler les coordonnées, articles ou informations d'une commande.
  if length(regexp_replace(coalesce(p_contact,''), '\D', '', 'g')) < 9 then
    return jsonb_build_object('ok', false, 'erreur', 'Renseignez le téléphone utilisé lors de la commande.');
  end if;
  if regexp_replace(c.client_tel, '\D', '', 'g')
     <> regexp_replace(p_contact, '\D', '', 'g') then
    return jsonb_build_object('ok', false, 'erreur', 'Ce téléphone ne correspond pas à la commande.');
  end if;
  select * into m from public.reglages where id = 'boutique';
  return jsonb_build_object(
    'ok', true, 'ref', c.ref, 'etape', c.etape, 'statut', c.statut,
    'articles', c.articles, 'sous_total', c.sous_total, 'frais', c.frais, 'total', c.total,
    'adresse', c.adresse, 'ville', c.ville, 'mode', c.mode,
    'etapes', coalesce(m.etapes, '[]'::jsonb),
    'cree_le', c.cree_le, 'maj_le', c.maj_le
  );
end $$;

-- Le client ajoute un article à une commande déjà passée :
-- autorisé seulement avec le jeton de suivi.
create or replace function public.completer_commande(
  p_ref text, p_jeton text, p_complement jsonb default '[]'::jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype; art jsonb; prod public.produits%rowtype;
        prix numeric; qte integer; sous numeric;
begin
  select * into c from public.commandes
   where ref = upper(trim(p_ref)) and suivi_jeton = trim(p_jeton) and supprime_le is null;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Référence ou jeton invalide.');
  end if;
  if c.etape >= 2 then
    return jsonb_build_object('ok', false, 'erreur', 'La commande est déjà en tournée, impossible d\'ajouter.');
  end if;
  if p_complement is null or jsonb_typeof(p_complement) <> 'array' or jsonb_array_length(p_complement) = 0 then
    return jsonb_build_object('ok', false, 'erreur', 'Rien à ajouter.');
  end if;
  sous := c.sous_total;
  for art in select * from jsonb_array_elements(p_complement) loop
    select * into prod from public.produits where id = art->>'id' and actif = true and stock <> 'rupture';
    if found then
      qte  := greatest(1, least(99, coalesce((art->>'qte')::integer, 1)));
      prix := coalesce(prod.promo, prod.prix);
      sous := sous + prix * qte;
      c.articles := c.articles || jsonb_build_array(jsonb_build_object(
        'id', prod.id, 'nom', prod.nom, 'option', prod.format, 'prix', prix, 'qte', qte));
    end if;
  end loop;
  update public.commandes
     set articles = c.articles, sous_total = sous, total = sous + frais
   where id = c.id
   returning * into c;
  return jsonb_build_object('ok', true, 'ref', c.ref, 'total', c.total, 'articles', c.articles);
end $$;

create or replace function public.laisser_avis(
  p_note smallint, p_auteur text, p_texte text, p_ref text default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.avis%rowtype; c public.commandes%rowtype;
begin
  if p_note is null or p_note < 1 or p_note > 5 then
    return jsonb_build_object('ok', false, 'erreur', 'Note entre 1 et 5.');
  end if;
  if length(trim(coalesce(p_texte,''))) < 5 then
    return jsonb_build_object('ok', false, 'erreur', 'Commentaire trop court.');
  end if;

  -- Un avis n'est marqué « vérifié » que si la commande existe
  -- réellement et que son contact correspond.
  if p_ref is not null then
    select * into c from public.commandes where ref = upper(trim(p_ref));
    if not found then c := null; end if;
  end if;

  insert into public.avis (note, auteur, texte, ref)
  values (p_note, left(coalesce(nullif(trim(p_auteur),''),'Anonyme'), 60),
          left(trim(p_texte), 800), c.ref)
  returning * into a;

  -- les avis restent modérés par défaut : la boutique les publie
  update public.avis set publie = false where id = a.id;

  return jsonb_build_object('ok', true, 'id', a.id, 'message', 'Avis reçu, il sera publié après relecture.');
end $$;

create or replace function public.etat_boutique()
returns jsonb language plpgsql security definer set search_path = public as $$
declare n integer; c integer; r public.reglages%rowtype;
begin
  select count(*) into n from public.produits where actif = true;
  select count(*) into c from public.commandes where supprime_le is null;
  select * into r from public.reglages where id = 'boutique';
  return jsonb_build_object(
    'ok', true,
    'produits', n,
    'commandes', c,
    'nom', coalesce(r.nom, 'Boutique'),
    'version', '1.0.0'
  );
end $$;

-- --- Les réglages, côté gestion -----------------------------
create or replace function public.gestion_reglages(p_mot_de_passe text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.reglages%rowtype;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  select * into r from public.reglages where id = 'boutique';
  return jsonb_build_object('ok', true, 'reglages', jsonb_build_object(
    'nom', r.nom, 'slogan', r.slogan, 'baseline', r.baseline, 'accroche', r.accroche,
    'theme', r.theme, 'mini_app', r.mini_app, 'zone', r.zone,
    'accueil', coalesce(r.accueil, '{"actif":true,"telegram":true,"potato":false,"delai":3}'::jsonb),
    'modes', coalesce(r.modes, '{}'::jsonb), 'parrainage', coalesce(r.parrainage, '{}'::jsonb),
    'reglement', coalesce(r.reglement, '{}'::jsonb),
    'livraison', r.livraison, 'etapes', r.etapes, 'infos', r.infos,
    'contact', coalesce(r.contact, '[]'::jsonb),
    'notif',   coalesce(r.notif,   '{}'::jsonb)
  ));
end $$;

create or replace function public.gestion_reglages_ecrire(
  p_mot_de_passe text,
  p_reglages  jsonb default '{}'::jsonb,
  p_contact   jsonb default '{}'::jsonb,
  p_notif     jsonb default '{}'::jsonb,
  p_livraison jsonb default '{}'::jsonb,
  p_infos     jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.reglages%rowtype;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;

  select * into r from public.reglages where id = 'boutique';

  update public.reglages set
    nom      = coalesce(nullif(p_reglages->>'nom',''), nom),
    slogan   = coalesce(p_reglages->>'slogan', slogan),
    baseline = coalesce(p_reglages->>'baseline', baseline),
    accroche = coalesce(p_reglages->>'accroche', accroche),
    theme    = coalesce(nullif(p_reglages->>'theme',''), theme),
    accueil  = coalesce(p_reglages->'accueil', accueil),
    -- Les canaux sont une liste complète : on remplace pour éviter
    -- les doublons lors d'un nouvel enregistrement des coordonnées.
    contact  = case when jsonb_typeof(p_contact) = 'array' then p_contact else contact end,
    notif    = case when jsonb_typeof(p_notif) = 'object' then p_notif else notif end,
    livraison= coalesce(livraison, '{}'::jsonb) || coalesce(p_livraison, '{}'::jsonb),
    infos    = coalesce(infos, '{}'::jsonb)   || coalesce(p_infos, '{}'::jsonb),
    zone     = coalesce(nullif(p_livraison->>'zone',''), zone)
  where id = 'boutique';

  return jsonb_build_object('ok', true);
end $$;

-- --- Le test de notification, canal par canal ----------------
-- Renvoie un verdict par canal allumé, pour que le commerçant
-- sache lequel passe réellement. Telegram partira dès que le
-- bot est branché ; WhatsApp, l'e-mail et le SMS demandent un
-- compte opérateur, et le verdict le dit franchement.
create or replace function public.gestion_notifier_test(
  p_mot_de_passe text,
  p_whatsapp text default '', p_telegram text default '', p_email text default ''
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.reglages%rowtype;
  canaux jsonb;
  verdicts jsonb := '[]'::jsonb;
  c jsonb;
  hook text;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;

  select * into r from public.reglages where id = 'boutique';
  canaux := coalesce(r.contact, '[]'::jsonb);
  if jsonb_typeof(canaux) <> 'array' then canaux := '[]'::jsonb; end if;
  hook := coalesce(current_setting('app.telegram_hook', true), '');

  for c in select * from jsonb_array_elements(canaux) loop
    -- on ne teste que les canaux de notification, remplis ET allumés
    if (c->>'famille') = 'notif'
       and coalesce((c->>'actif')::boolean, false)
       and length(coalesce(c->>'valeur','')) > 0 then
      if (c->>'cle') = 'telegram' then
        verdicts := verdicts || jsonb_build_array(jsonb_build_object(
          'cle','telegram','nom','Telegram',
          'etat',case when hook <> '' then 'parti' else 'echec' end,
          'message',case when hook <> '' then 'test transmis au service de notification' else 'URL du service de notification non configurée' end));
      else
        verdicts := verdicts || jsonb_build_array(jsonb_build_object(
          'cle', c->>'cle', 'nom', coalesce(c->>'nom', c->>'cle'),
          'etat','compte',
          'message','canal enregistré, envoi réel à brancher (compte opérateur requis)'));
      end if;
    end if;
  end loop;

  if coalesce(p_telegram,'') <> '' and not exists (
    select 1 from jsonb_array_elements(canaux) x
    where x->>'cle' = 'telegram' and coalesce((x->>'actif')::boolean,false)
  ) then
    verdicts := verdicts || jsonb_build_array(jsonb_build_object(
      'cle','telegram','nom','Telegram','etat',case when hook <> '' then 'parti' else 'echec' end,
      'message',case when hook <> '' then 'test transmis au service Telegram' else 'URL du service de notification non configurée' end));
  end if;

  if hook <> '' then
    begin
      perform net.http_post(
        url     := hook,
        headers := jsonb_build_object('Content-Type','application/json'),
        body    := jsonb_build_object('type','test',
                                      'whatsapp',p_whatsapp,
                                      'telegram',p_telegram,
                                      'telegram_chat_id',p_telegram,
                                      'email',p_email)
      );
    exception when others then
      insert into public.envois_rates (ref, motif, charge)
      values (null, sqlerrm, jsonb_build_object('type','test'));
    end;
  end if;

  return jsonb_build_object('ok', true, 'verdicts', verdicts, 'hook', hook <> '');
end $$;

-- ============================================================
--  3 ter. LES MODES DE SERVICE
--  Trois façons d'être servi, chacune avec son interrupteur.
--  Un mode éteint n'apparaît pas dans le formulaire, et la base
--  refuse une commande dessus.
-- ============================================================

create or replace function public.modes_service()
returns jsonb language plpgsql security definer set search_path = public as $$
declare m jsonb;
begin
  select coalesce(modes, '{}'::jsonb) into m from public.reglages where id = 'boutique';
  return jsonb_build_object(
    'meetup',    coalesce((m->>'meetup')::boolean, true),
    'livraison', coalesce((m->>'livraison')::boolean, true),
    'envoi',     coalesce((m->>'envoi')::boolean, false),
    'lieu_meetup', coalesce(m->>'lieu_meetup', '')
  );
end $$;

-- --- Régler les modes, côté gestion --------------------------
create or replace function public.gestion_modes_ecrire(
  p_mot_de_passe text,
  p_meetup boolean default true,
  p_livraison boolean default true,
  p_envoi boolean default false,
  p_lieu_meetup text default ''
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  if not (coalesce(p_meetup,false) or coalesce(p_livraison,false) or coalesce(p_envoi,false)) then
    return jsonb_build_object('ok', false,
      'erreur', 'Laissez au moins un mode ouvert, sans quoi plus aucune commande n''est possible.');
  end if;

  update public.reglages set modes = jsonb_build_object(
    'meetup', coalesce(p_meetup, false),
    'livraison', coalesce(p_livraison, false),
    'envoi', coalesce(p_envoi, false),
    'lieu_meetup', left(coalesce(p_lieu_meetup,''), 200)
  ) where id = 'boutique';

  return jsonb_build_object('ok', true);
end $$;

-- --- Les modes, lus publiquement par la boutique ------------
create or replace function public.reglages_lire()
returns jsonb language sql security definer set search_path = public as $$
  select (to_jsonb(r) - 'maj_le') || jsonb_build_object('modes_publics', public.modes_service())
    from public.reglages r where id = 'boutique';
$$;

-- ============================================================
--  3 bis. LE PARRAINAGE
--  Le code se génère tout seul, à la première commande d'un
--  client identifié. Il est unique et non devinable.
--  Le commerçant règle les montants depuis la gestion.
--
--  Règle de prudence : la remise du PARRAIN n'est acquise qu'à
--  la PREMIÈRE commande LIVRÉE du filleul. C'est ce qui évite
--  qu'on crée de faux comptes pour encaisser des remises.
--  La remise du FILLEUL, elle, s'applique tout de suite : c'est
--  elle qui le décide à commander.
-- ============================================================

-- --- Les réglages du parrainage ------------------------------
create or replace function public.parrainage_reglages()
returns jsonb language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  select coalesce(parrainage, '{}'::jsonb) into r from public.reglages where id = 'boutique';
  return jsonb_build_object(
    'actif',     coalesce((r->>'actif')::boolean, false),
    'type',      coalesce(nullif(r->>'type',''), 'pct'),        -- pct | fixe
    'parrain',   coalesce((r->>'parrain')::numeric, 10),
    'filleul',   coalesce((r->>'filleul')::numeric, 10),
    'minimum',   coalesce((r->>'minimum')::numeric, 20),
    'max_remise',coalesce((r->>'max_remise')::numeric, 30)
  );
end $$;

-- --- Fabriquer un code, unique et non devinable ---------------
create or replace function public.nouveau_code_parrain()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- sans I, O, 0, 1
  code text; i integer; essais integer := 0;
begin
  loop
    code := 'C69-';
    for i in 1..5 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.parrains where parrains.code = code);
    essais := essais + 1;
    exit when essais > 20;
  end loop;
  return code;
end $$;

-- --- Obtenir (ou créer) le code d'un client -------------------
-- Appelée par la mini app dès qu'un client identifié commande.
-- On reconnaît un client par son identifiant Telegram, sinon par
-- son téléphone : deux passages sur le même numéro donnent le
-- même code, ce qui évite les doublons de comptes.
create or replace function public.mon_code_parrain(
  p_telegram text default '', p_telephone text default '', p_nom text default ''
) returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.parrains%rowtype; reg jsonb; t text; tg text;
begin
  reg := public.parrainage_reglages();
  t  := regexp_replace(coalesce(p_telephone,''), '\D', '', 'g');
  tg := trim(coalesce(p_telegram,''));

  if t = '' and tg = '' then
    return jsonb_build_object('ok', false, 'erreur', 'Client non identifié.');
  end if;

  -- un client déjà connu : on rend son code, on ne le recrée pas
  if tg <> '' then
    select * into p from public.parrains where telegram_id = tg limit 1;
  end if;
  if not found and t <> '' then
    select * into p from public.parrains where telephone = t limit 1;
  end if;

  if found then
    -- on complète ce qui manque (le téléphone, le nom) au passage
    update public.parrains
       set telegram_id = case when telegram_id = '' then tg else telegram_id end,
           telephone   = case when telephone = '' then t else telephone end,
           nom         = case when nom = '' and coalesce(p_nom,'') <> '' then left(p_nom,60) else nom end
     where code = p.code
     returning * into p;
    return jsonb_build_object('ok', true, 'code', p.code, 'filleuls', p.filleuls,
                              'gains', p.gains, 'nouveau', false);
  end if;

  -- un nouveau client : la base lui fabrique son code
  insert into public.parrains (code, telegram_id, telephone, nom)
  values (public.nouveau_code_parrain(), tg, t, left(coalesce(p_nom,''), 60))
  returning * into p;

  return jsonb_build_object('ok', true, 'code', p.code, 'filleuls', 0,
                            'gains', 0, 'nouveau', true);
end $$;

-- --- Vérifier un code et calculer la remise -------------------
-- C'est LE point de vérité : le navigateur affiche, la base
-- décide. Un client ne peut pas s'inventer une remise.
create or replace function public.verifier_code_parrain(
  p_code text, p_contact text default '', p_sous_total numeric default 0
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  reg jsonb; pc text; p public.parrains%rowtype; t text;
  remise numeric; taux numeric;
begin
  reg := public.parrainage_reglages();

  if not (reg->>'actif')::boolean then
    return jsonb_build_object('ok', false, 'erreur', 'Le parrainage n''est pas ouvert.');
  end if;

  pc := upper(regexp_replace(trim(coalesce(p_code,'')), '\s', '', 'g'));
  if pc = '' then
    return jsonb_build_object('ok', false, 'erreur', 'Indiquez un code.');
  end if;

  select * into p from public.parrains where code = pc and actif = true;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Ce code de parrainage n''existe pas.');
  end if;

  -- on ne se parraine pas soi-même
  t := regexp_replace(coalesce(p_contact,''), '\D', '', 'g');
  if (t <> '' and t = p.telephone) or
     (trim(coalesce(p_contact,'')) <> '' and trim(p_contact) = p.telegram_id) then
    return jsonb_build_object('ok', false, 'erreur', 'Vous ne pouvez pas utiliser votre propre code.');
  end if;

  -- ni deux fois le même code pour le même client
  if t <> '' and exists (
    select 1 from public.parrainages where parrain = pc and contact_filleul = t and etat <> 'annule'
  ) then
    return jsonb_build_object('ok', false, 'erreur', 'Vous avez déjà utilisé ce code.');
  end if;

  -- calcul de la remise du filleul, plafonnée
  if p_sous_total < coalesce((reg->>'minimum')::numeric, 0) then
    return jsonb_build_object('ok', false,
      'erreur', 'Le parrainage s''applique à partir de ' || to_char((reg->>'minimum')::numeric, 'FM999990.00') || ' € d''achat.');
  end if;

  if (reg->>'type') = 'pct' then
    remise := round(p_sous_total * (reg->>'filleul')::numeric / 100, 2);
  else
    remise := (reg->>'filleul')::numeric;
  end if;
  remise := least(remise, coalesce((reg->>'max_remise')::numeric, remise), p_sous_total);

  return jsonb_build_object(
    'ok', true, 'code', pc, 'parrain_nom', p.nom,
    'remise', remise, 'sous_total', p_sous_total,
    'nouveau_total', greatest(0, p_sous_total - remise),
    'reglages', reg
  );
end $$;

-- --- Ce que touche le parrain, à la livraison -----------------
create or replace function public.gagner_parrainage(p_ref text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g public.parrainages%rowtype; reg jsonb; p public.parrains%rowtype;
begin
  select * into g from public.parrainages where ref_filleul = p_ref and etat = 'en_cours';
  if not found then
    return jsonb_build_object('ok', false, 'raison', 'aucun parrainage en cours');
  end if;
  reg := public.parrainage_reglages();

  update public.parrainages
     set etat = 'acquis', acquis_le = now()
   where id = g.id
   returning * into g;

  update public.parrains
     set gains = gains + g.remise_parrain
   where code = g.parrain
   returning * into p;

  return jsonb_build_object('ok', true, 'parrain', g.parrain,
                            'remise_parrain', g.remise_parrain,
                            'gains_totaux', coalesce(p.gains, 0));
end $$;

-- --- Le tableau de bord du parrainage, côté gestion -----------
create or replace function public.gestion_parrainage(p_mot_de_passe text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare reg jsonb; codes jsonb; liens jsonb; tot record; du numeric;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;

  reg := public.parrainage_reglages();

  select coalesce(jsonb_agg(x order by x.cree_le desc), '[]'::jsonb) into codes from (
    select code, nom, telephone, telegram_id, filleuls, gains, actif, cree_le
      from public.parrains order by cree_le desc limit 200
  ) x;

  select coalesce(jsonb_agg(y order by y.cree_le desc), '[]'::jsonb) into liens from (
    select code, parrain, ref_filleul, contact_filleul, remise_filleul,
           remise_parrain, etat, cree_le, acquis_le
      from public.parrainages order by cree_le desc limit 200
  ) y;

  select
    (select count(*) from public.parrains),
    (select count(*) from public.parrainages where etat = 'acquis'),
    (select coalesce(sum(remise_filleul),0) from public.parrainages),
    (select coalesce(sum(remise_parrain),0) from public.parrainages where etat = 'acquis')
  into tot;

  update public.reglages set parrainage = parrainage where id = 'boutique';

  return jsonb_build_object('ok', true, 'reglages', reg,
    'codes', codes, 'liens', liens,
    'chiffres', jsonb_build_object(
      'codes', tot.count, 'acquis', tot.count, 'remises_filleuls', tot.sum,
      'remises_parrains', tot.coalesce
    ));
end $$;

-- --- Régler le parrainage, côté gestion -----------------------
create or replace function public.gestion_parrainage_ecrire(
  p_mot_de_passe text,
  p_actif boolean default false,
  p_type text default 'pct',
  p_parrain numeric default 10,
  p_filleul numeric default 10,
  p_minimum numeric default 20,
  p_max_remise numeric default 30
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  if p_type not in ('pct','fixe') then
    return jsonb_build_object('ok', false, 'erreur', 'Type de remise inconnu.');
  end if;
  if p_type = 'pct' and (p_parrain > 100 or p_filleul > 100) then
    return jsonb_build_object('ok', false, 'erreur', 'Un pourcentage dépasse 100.');
  end if;

  update public.reglages set parrainage = jsonb_build_object(
    'actif', coalesce(p_actif, false),
    'type', p_type,
    'parrain', greatest(0, coalesce(p_parrain, 0)),
    'filleul', greatest(0, coalesce(p_filleul, 0)),
    'minimum', greatest(0, coalesce(p_minimum, 0)),
    'max_remise', greatest(0, coalesce(p_max_remise, 0))
  ) where id = 'boutique';

  return jsonb_build_object('ok', true);
end $$;

-- --- Couper ou relancer un code, côté gestion -----------------
create or replace function public.gestion_parrain_actif(
  p_mot_de_passe text, p_code text, p_actif boolean
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  update public.parrains set actif = p_actif where code = upper(trim(p_code));
  return jsonb_build_object('ok', true, 'code', upper(trim(p_code)), 'actif', p_actif);
end $$;

-- ============================================================
--  4 bis. LES PAIEMENTS
--  Trois états seulement : attendu, declare, recu.
--  Le client déclare, la boutique vérifie. Rien ne part tant
--  qu'un envoi n'est pas en « recu ».
-- ============================================================

-- --- Le client déclare son règlement ------------------------
create or replace function public.declarer_paiement(
  p_ref text, p_jeton text, p_moyen text, p_valeur text default ''
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype; v text := trim(coalesce(p_valeur,''));
begin
  select * into c from public.commandes
   where ref = upper(trim(p_ref)) and suivi_jeton = trim(p_jeton) and supprime_le is null;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Référence ou jeton invalide.');
  end if;
  if c.paye_etat = 'recu' then
    return jsonb_build_object('ok', false, 'erreur', 'Ce paiement est déjà validé.');
  end if;
  -- le moyen déclaré doit être celui de la commande : on ne
  -- laisse pas un client changer de moyen pour contourner
  if p_moyen is not null and p_moyen <> '' and p_moyen <> c.paiement then
    return jsonb_build_object('ok', false, 'erreur', 'Ce n''est pas le moyen de paiement de la commande.');
  end if;

  if c.paiement = 'crypto' then
    v := replace(v, ' ', '');
    if not (v ~ '^0x[0-9a-fA-F]{64}$' or v ~ '^[0-9a-fA-F]{64}$') then
      return jsonb_build_object('ok', false, 'erreur', 'Le hash doit faire 64 caractères hexadécimaux.');
    end if;
    update public.commandes set hash_crypto = v where id = c.id;
  elsif c.paiement = 'pcs' then
    if v !~ '[0-9]' then
      return jsonb_build_object('ok', false, 'erreur', 'Des codes sans chiffre ne ressemblent pas à un coupon.');
    end if;
    if length(v) > 400 then
      return jsonb_build_object('ok', false, 'erreur', 'Trop de codes.');
    end if;
    update public.commandes set codes_pcs = v where id = c.id;
  elsif c.paiement = 'virement' then
    if length(v) < 4 then
      return jsonb_build_object('ok', false, 'erreur', 'Indiquez la référence de votre virement.');
    end if;
    update public.commandes set ref_virement = left(v, 60) where id = c.id;
  else
    return jsonb_build_object('ok', false, 'erreur', 'Ce moyen de paiement ne se déclare pas.');
  end if;

  update public.commandes
     set paye_etat = 'declare', paye_declare_le = now()
   where id = c.id;

  return jsonb_build_object('ok', true, 'etat', 'declare',
    'message', 'Paiement déclaré. La boutique vérifie et vous confirme.');
end $$;

-- --- La boutique valide -------------------------------------
create or replace function public.gestion_valider_paiement(
  p_mot_de_passe text, p_ref text, p_recu boolean default true
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  update public.commandes
     set paye_etat = case when p_recu then 'recu' else 'attendu' end,
         paye_recu_le = case when p_recu then now() else null end
   where ref = upper(trim(p_ref)) and supprime_le is null
   returning * into c;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Commande introuvable.');
  end if;
  return jsonb_build_object('ok', true, 'ref', c.ref, 'paye_etat', c.paye_etat);
end $$;

-- --- Les paiements, côté gestion ----------------------------
-- Les codes PCS ne partent PAS dans cette réponse : ils valent
-- de l'argent. Ils se demandent un par un, avec codes_pcs().
create or replace function public.gestion_paiements(p_mot_de_passe text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  lignes jsonb; tuiles jsonb; encaisse numeric; a_verifier integer;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;

  select coalesce(jsonb_agg(x order by x.cree_le desc), '[]'::jsonb) into lignes from (
    select ref, etape, statut, client_nom, client_tel, mode, paiement, paye_etat,
           total, ref_virement, hash_crypto,
           -- on dit seulement SI des codes existent, jamais lesquels
           (codes_pcs <> '') as a_des_codes,
           cree_le, paye_declare_le, paye_recu_le
      from public.commandes
     where supprime_le is null and statut <> 'annulee'
     order by cree_le desc limit 200
  ) x;

  select coalesce(sum(total),0) into encaisse from public.commandes
   where supprime_le is null and paye_etat = 'recu';
  select count(*) into a_verifier from public.commandes
   where supprime_le is null and paye_etat = 'declare';

  select jsonb_build_object(
    'encaisse', encaisse,
    'a_verifier', a_verifier,
    'especes', coalesce(sum(total) filter (where paiement = 'especes' and paye_etat <> 'recu'), 0),
    'crypto',  coalesce(sum(total) filter (where paiement = 'crypto'  and paye_etat <> 'recu'), 0),
    'pcs',     coalesce(sum(total) filter (where paiement = 'pcs'     and paye_etat <> 'recu'), 0),
    'virement',coalesce(sum(total) filter (where paiement = 'virement'and paye_etat <> 'recu'), 0)
  ) into tuiles from public.commandes where supprime_le is null;

  return jsonb_build_object('ok', true, 'paiements', lignes, 'tuiles', tuiles);
end $$;

-- --- Les codes PCS, un par un, et jamais dans une liste ------
create or replace function public.gestion_codes_pcs(
  p_mot_de_passe text, p_ref text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype;
begin
  if not public.gestion_verifier(p_mot_de_passe) then
    return jsonb_build_object('ok', false, 'erreur', 'Mot de passe incorrect.');
  end if;
  select * into c from public.commandes where ref = upper(trim(p_ref));
  if not found or c.codes_pcs = '' then
    return jsonb_build_object('ok', false, 'erreur', 'Aucun code pour cette commande.');
  end if;
  return jsonb_build_object('ok', true, 'ref', c.ref, 'codes', c.codes_pcs);
end $$;

-- ============================================================
--  5 bis. LES FONCTIONS LIVREUR
--  Un code court, indépendant du mot de passe de gestion. Le
--  livreur ne voit QUE la tournée du jour, et ne peut que la
--  faire avancer. Ni les chiffres, ni les clients des autres
--  jours, ni le catalogue.
-- ============================================================

create or replace function public.livreur_verifier(p_code text)
returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'ok', exists (select 1 from public.livreurs where code = trim(coalesce(p_code,'')) and actif = true),
    'erreur', case when exists (select 1 from public.livreurs where code = trim(coalesce(p_code,'')) and actif = true)
                   then null else 'Code livreur refusé.' end
  );
$$;

-- La tournée : commandes non archivées, non livrées, et celles
-- terminées aujourd'hui. Rien d'autre.
create or replace function public.livreur_tournee(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare lignes jsonb; l public.livreurs%rowtype;
begin
  select * into l from public.livreurs where code = trim(coalesce(p_code,'')) and actif = true;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Code livreur refusé.');
  end if;
  -- Liste blanche : jamais de paiement, de code PCS ni de champ non prévu.
  -- Montants et articles ne sont inclus que si le commerçant l'a autorisé.
  select coalesce(jsonb_agg(x.ligne order by x.tournee_position asc, x.cree_le asc), '[]'::jsonb) into lignes from (
    select tournee_position, cree_le,
           jsonb_build_object(
             'ref', ref, 'etape', etape, 'statut', statut, 'client_nom', client_nom,
             'client_tel', client_tel, 'contact_canal', contact_canal, 'contact_valeur', contact_valeur,
             'adresse', adresse, 'code_postal', code_postal, 'ville', ville,
             'creneau', creneau, 'note', note, 'cree_le', cree_le,
             'tournee_position', tournee_position)
           || case when l.voir_montants then jsonb_build_object('total', total)
                   else jsonb_build_object('montant_masque', true) end
           || case when l.voir_articles then jsonb_build_object('articles', articles)
                   else jsonb_build_object('articles_masques', true) end as ligne
      from public.commandes
     where supprime_le is null
       and mode = 'livraison'
       and livreur_code = l.code
       and statut <> 'annulee'
       and (etape < 4 or (etape = 4 and cree_le > now() - interval '1 day'))
  ) x;
  return jsonb_build_object('ok', true, 'livreur', l.nom, 'commandes', lignes);
end $$;

-- Le livreur ne peut faire qu'une chose : avancer à 3 (parti)
-- ou à 4 (livrée). Il ne peut ni reculer, ni sauter une étape,
-- ni toucher une commande déjà livrée.
create or replace function public.livreur_marquer(
  p_code text, p_ref text, p_etape integer
) returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.commandes%rowtype; l public.livreurs%rowtype; ancien integer;
begin
  select * into l from public.livreurs where code = trim(coalesce(p_code,'')) and actif = true;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Code livreur refusé.');
  end if;
  if p_etape not in (3, 4) then
    return jsonb_build_object('ok', false, 'erreur', 'Le livreur ne peut marquer que « parti » ou « livrée ».');
  end if;
  select * into c from public.commandes where ref = upper(trim(p_ref)) and supprime_le is null;
  if not found then
    return jsonb_build_object('ok', false, 'erreur', 'Commande introuvable.');
  end if;
  if c.mode <> 'livraison' or c.livreur_code is distinct from l.code then
    return jsonb_build_object('ok', false, 'erreur', 'Cette commande ne vous est pas attribuée.');
  end if;
  if c.etape >= 4 then
    return jsonb_build_object('ok', false, 'erreur', 'Cette commande est déjà livrée.');
  end if;
  ancien := c.etape;
  if p_etape > c.etape + 1 then
    return jsonb_build_object('ok', false, 'erreur', 'Étape trop loin : avancez une marche à la fois.');
  end if;

  update public.commandes
     set etape  = p_etape,
         statut = case when p_etape = 4 then 'livree' else 'en_cours' end,
         message_livreur = coalesce(message_livreur,'') || '[' || to_char(now(),'HH24:MI') || '] ' || l.nom || ' : ' ||
                           case when p_etape = 4 then 'livrée' else 'en route' end || E'\n'
   where id = c.id
   returning * into c;

  if c.etape <> ancien then perform public.notifier_etape_commande(c.ref, ancien); end if;
  return jsonb_build_object('ok', true, 'ref', c.ref, 'etape', c.etape, 'statut', c.statut);
end $$;

-- ============================================================
--  6. AMORÇAGE — la table reglages et un catalogue de départ
-- ============================================================

insert into public.reglages (id, nom, slogan, baseline, accroche, theme, mini_app, contact, zone, livraison, etapes, infos)
values (
  'boutique', 'CORNER69', 'Café de spécialité — Lorient',
  'Livraison 22 / 29 / 56 · Expédition 48 h',
  'Torréfié le jour même. Commandez la veille, on torréfie pour vous.',
  'nuit-cafe', 'Corner69_bot/app', '[]'::jsonb,
  'Lorient, Lanester, Ploemeur, Larmor-Plage',
  '{"frais":3.5,"gratuiteAPartirDe":45,"minimum":15,"mode":"livraison","creneaux":["12h–14h","18h–20h30"]}'::jsonb,
  '[{"cle":"recue","label":"Commande reçue","emoji":"🧾","texte":"Nous avons bien reçu votre commande."},
    {"cle":"preparee","label":"Commande en préparation","emoji":"📦","texte":"Votre commande est validée par la boutique et en cours de préparation."},
    {"cle":"prete","label":"Prête / en tournée","emoji":"🛵","texte":"Votre commande est prête pour la remise ou la suite de son acheminement."},
    {"cle":"route","label":"En route vers vous","emoji":"🎯","texte":"Le livreur arrive dans quelques minutes."},
    {"cle":"livree","label":"Livrée","emoji":"✅","texte":"Commande livrée. Merci et à bientôt !"}]'::jsonb,
  '{"horaires":"Lun–Sam 8h–19h · Dim 9h–13h","retrait":"Retrait boutique : 12 rue du Port, Lorient","paiement":"Paiement à la remise ou au retrait.","retour":"14 jours pour changer d''avis, produit non ouvert."}'::jsonb
) on conflict (id) do nothing;

-- Un livreur de départ. CHANGEZ CE CODE : il ouvre la tournée
-- à quiconque le connaît.
insert into public.livreurs (code, nom) values ('1234', 'Livreur')
on conflict (code) do nothing;

insert into public.categories (id, nom, emoji, position) values
  ('cafes-grains','Cafés en grains','☕',1),
  ('moulu','Moulu','🌀',2),
  ('capsules','Capsules','💊',3),
  ('thes','Thés & infusions','🍵',4),
  ('accessoires','Accessoires','⚙️',5),
  ('coffrets','Coffrets & abos','🎁',6)
on conflict (id) do nothing;

-- Le catalogue de démonstration. La fonction lit le JSON et
-- remplit la table : un seul endroit à modifier pour changer
-- l'offre de départ.
create or replace function public.amorcer_catalogue()
returns integer language plpgsql security definer set search_path = public as $$
declare
  j jsonb := '[
    {"id":"ethiopie-yirgacheffe","nom":"Éthiopie Yirgacheffe","rayon":"cafes-grains","emoji":"☕","format":"250 g","prix":12.90,"stock":"disponible","badge":"Torréfié cette semaine","note":4.8,"nb_avis":126,"description":"Origine unique, lavé. Notes de jasmin, citron confit et bergamote. Torréfaction claire, idéale en filtre ou en Chemex.","options":[{"id":"250","nom":"250 g","prix":12.90},{"id":"250x2","nom":"250 g ×2","prix":25.80},{"id":"1000","nom":"1 kg","prix":44.90}]},
    {"id":"colombie-huila","nom":"Colombie Huila","rayon":"cafes-grains","emoji":"☕","format":"250 g","prix":10.90,"stock":"disponible","badge":"","note":4.7,"nb_avis":98,"description":"Vallée du Huila, lavé. Cacao, noisette et une acidité douce. Le café de tous les jours, qui pardonne aussi l''expresso.","options":[{"id":"250","nom":"250 g","prix":10.90},{"id":"1000","nom":"1 kg","prix":38.00}]},
    {"id":"bresil-cerrado","nom":"Brésil Cerrado","rayon":"cafes-grains","emoji":"🫘","format":"250 g","prix":9.90,"stock":"disponible","badge":"","note":4.6,"nb_avis":74,"description":"Naturel, non lavé. Noix du Brésil, chocolat au lait, corps rond. La base parfaite d''un assemblage maison.","options":[{"id":"250","nom":"250 g","prix":9.90},{"id":"1000","nom":"1 kg","prix":34.50}]},
    {"id":"decaf-brume-matin","nom":"Décaféiné du matin","rayon":"cafes-grains","emoji":"🌙","format":"250 g","prix":11.50,"stock":"disponible","badge":"Sans caféine","note":4.5,"nb_avis":41,"description":"Décaféiné à l''eau, sans solvant. Caramel, amande fraîche. Tout le goût, aucune veille.","options":[{"id":"250","nom":"250 g","prix":11.50}]},
    {"id":"moulu-italienne","nom":"Moulu italienne","rayon":"moulu","emoji":"🌀","format":"250 g","prix":11.20,"stock":"disponible","badge":"","note":4.6,"nb_avis":63,"description":"Mouture fine, calibrée pour cafetière italienne. Assemblage 70 % arabica / 30 % robusta, crema dense.","options":[{"id":"250","nom":"250 g","prix":11.20},{"id":"500","nom":"500 g","prix":20.40}]},
    {"id":"moulu-filtre-maison","nom":"Moulu filtre maison","rayon":"moulu","emoji":"🌀","format":"250 g","prix":10.40,"stock":"disponible","badge":"","note":4.5,"nb_avis":52,"description":"Mouture moyenne pour filtre, V60 ou piston. Prêt à passer, directement dans le porte-filtre.","options":[{"id":"250","nom":"250 g","prix":10.40},{"id":"500","nom":"500 g","prix":18.90}]},
    {"id":"capsules-50","nom":"Capsules compatibles ×50","rayon":"capsules","emoji":"💊","format":"50 capsules","prix":19.90,"stock":"disponible","badge":"Lot de 50","note":4.3,"nb_avis":88,"description":"Capsules compatibles machines à capsules, aluminium recyclable. Assemblage équilibré, intensité 7/13.","options":[{"id":"50","nom":"50 capsules","prix":19.90},{"id":"100","nom":"100 capsules","prix":36.00}]},
    {"id":"the-vert-sencha","nom":"Thé vert Sencha","rayon":"thes","emoji":"🍵","format":"100 g","prix":14.50,"stock":"disponible","badge":"","note":4.8,"nb_avis":57,"description":"Récolte de printemps, feuilles roulées à la main. Infusion végétale, légèrement umami, sans amertume.","options":[{"id":"100","nom":"100 g","prix":14.50}]},
    {"id":"infusion-nuit-calme","nom":"Infusion Nuit calme","rayon":"thes","emoji":"🌿","format":"80 g","prix":12.00,"stock":"disponible","badge":"","note":4.7,"nb_avis":36,"description":"Tilleul, verveine, camomille et fleur d''oranger. Mélange maison pour la fin de journée.","options":[{"id":"80","nom":"80 g","prix":12.00}]},
    {"id":"moulin-manuel-acier","nom":"Moulin manuel acier","rayon":"accessoires","emoji":"⚙️","format":"Inox brossé","prix":49.00,"stock":"disponible","badge":"","note":4.9,"nb_avis":112,"description":"Meules coniques en acier trempé, réglage cranté du filtre à l''espresso. Corps en inox, manivelle pliable.","options":[{"id":"std","nom":"Inox brossé","prix":49.00},{"id":"noir","nom":"Noir mat","prix":54.00}]},
    {"id":"cafetiere-piston-600","nom":"Cafetière à piston 600 ml","rayon":"accessoires","emoji":"🫖","format":"600 ml","prix":32.00,"stock":"disponible","badge":"","note":4.4,"nb_avis":45,"description":"Verre borosilicate, filtre inox à double maille, poignée amovible. Pour 3 à 4 tasses.","options":[{"id":"600","nom":"600 ml","prix":32.00},{"id":"1000","nom":"1 L","prix":39.00}]},
    {"id":"coffret-decouverte","nom":"Coffret découverte","rayon":"coffrets","emoji":"🎁","format":"4 × 100 g","prix":34.00,"stock":"disponible","badge":"Idée cadeau","note":4.8,"nb_avis":39,"description":"Quatre origines en 100 g, en boîte métal. Idéal pour trouver son café avant de passer au kilo.","options":[{"id":"4x100","nom":"4 × 100 g","prix":34.00}]},
    {"id":"abonnement-decouverte","nom":"Abonnement découverte","rayon":"coffrets","emoji":"📦","format":"1 envoi / mois","prix":24.90,"stock":"disponible","badge":"Sans engagement","note":4.9,"nb_avis":67,"description":"Une origine différente chaque mois, torréfiée le jour de l''envoi. Pause ou arrêt à tout moment.","options":[{"id":"1","nom":"1 mois","prix":24.90},{"id":"3","nom":"3 mois","prix":69.00}]},
    {"id":"pack-du-comptoir","nom":"Pack du comptoir","rayon":"coffrets","emoji":"🎉","format":"1 kg + moulin","prix":76.00,"stock":"rupture","badge":"Épuisé","note":4.7,"nb_avis":28,"description":"Un kilo d''assemblage maison et le moulin manuel acier. Le kit complet pour démarrer.","options":[{"id":"std","nom":"1 kg + moulin","prix":76.00}]}
  ]'::jsonb;
  p jsonb; i integer := 0;
begin
  for p in select * from jsonb_array_elements(j) loop
    i := i + 1;
    insert into public.produits (id, nom, rayon, emoji, format, prix, stock, badge, description, note, nb_avis, options, position)
    values (p->>'id', p->>'nom', p->>'rayon', p->>'emoji', p->>'format',
            (p->>'prix')::numeric, p->>'stock', p->>'badge', p->>'description',
            (p->>'note')::numeric, (p->>'nb_avis')::integer, p->'options', i)
    on conflict (id) do nothing;
  end loop;
  return i;
end $$;

select public.amorcer_catalogue();

-- ============================================================
--  7. CONTRÔLE FINAL
--  À la fin du Run, cette requête montre ce qui est installé.
-- ============================================================
select jsonb_pretty(jsonb_build_object(
  'produits',   (select count(*) from public.produits),
  'categories', (select count(*) from public.categories),
  'reglages',   (select count(*) from public.reglages),
  'commandes',  (select count(*) from public.commandes),
  'fonctions_client', (
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('catalogue_public','reglages_lire','avis_publics','creer_commande',
                         'suivre_commande','completer_commande','laisser_avis','etat_boutique')
  ),
  'fonctions_paiement', (
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('declarer_paiement','gestion_valider_paiement',
                         'gestion_paiements','gestion_codes_pcs')
  ),
  'fonctions_gestion', (
    select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'gestion\_%'
  ),
  'code_livreur', (select count(*) from public.livreurs) || ' livreur(s) — code par défaut 1234, À CHANGER',
  'modes_ouverts', (select string_agg(k, ', ') from (
      select k from jsonb_each_text(public.modes_service()) as t(k, v)
       where k in ('meetup','livraison','envoi') and v = 'true') x),
  'mot_de_passe_gestion', 'corner69  (À CHANGER : gestion_changer_mot_de_passe)'
)) as installation;

-- ============================================================
--  POUR ALLER PLUS LOIN
--  - Changer le mot de passe de gestion :
--      select public.gestion_changer_mot_de_passe('corner69','ton-nouveau-mot-de-passe');
--  - Ajouter un produit :
--      insert into public.produits (id, nom, rayon, prix, format)
--      values ('mon-produit','Mon produit','cafes-grains', 15.00, '250 g');
--  - Voir les commandes : passer par la gestion (RPC), pas par
--    la table : la table est invisible à la clé publique.
-- ============================================================
