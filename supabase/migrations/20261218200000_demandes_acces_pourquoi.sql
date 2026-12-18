-- Demandes d'accès : dire à l'employé POURQUOI le compte ne s'est pas relié tout
-- seul, et lui montrer le dossier proposé (lots, propriétés, documents, courriel).
--
-- JM, 2026-12-18, après les trois demandes du 17 et du 18 décembre : « c'est pas
-- facile de dire ben oui, c'est le bon client ou non [...] pourquoi que le client
-- n'a pas été associé », puis « check Pierre Lachance de Saint-Jean d'Orléans
-- versus Lachance, Pierre de Saint-Jean de l'île d'Orléans ».
--
-- Ce qui s'est passé (lu le 2026-12-18) :
--   - Pierre Lachance (demande 18) s'inscrit avec une adresse @me.com. Son dossier
--     (2596) porte le MÊME nom avant le @, mais chez icloud.com. La liaison
--     automatique (20261009160000_liaison_par_courriel.sql) ne connaît que le
--     courriel EXACT : elle n'a rien fait, et l'écran ne disait pas pourquoi. Le
--     dossier était pourtant proposé (lot 6 282 067, numéro 27557 et nom
--     identiques) ; l'employée l'a ouvert, puis l'a laissé sans le relier. Le nom
--     et la municipalité (« St-Jean-d'Orléans » au lieu de
--     « Saint-Jean-de-l'Île-d'Orléans ») n'empêchent jamais la liaison
--     automatique : seul le courriel compte. La municipalité, elle, ne comptait
--     pas comme indice (« St » contre « Saint »).
--   - Jean-François Légaré (17) : @nrcan-rncan.gc.ca au compte, même nom avant le
--     @ chez canada.ca au dossier. Son lot 1 160 990 est dans DEUX dossiers
--     (LEGARE JEAN-FRANCOIS et GAUVIN JOHANNE, 12,16 ha chacun) ; l'écran ne le
--     disait pas. Municipalité « Québec, Lac-St-Charles » contre « Québec » : pas
--     comptée non plus.
--   - Marcel Côté (16) : courriel tout autre au dossier. Son numéro
--     « COTM4335-4035 » ne comptait pas contre « COTM43354035 » (le tiret).
--
-- Changements :
--   1. producteurs_courriels : local_hash (empreinte SHA-256 de la partie avant le
--      @) et domaine (la partie après le @), remplis par sync-courriels. L'adresse
--      entière n'est toujours pas recopiée en clair. Tant que la synchro ne les a
--      pas remplis, le dossier dit seulement « un autre courriel ».
--   2. mots_municipalite : une municipalité comparée par ses mots, St = Saint,
--      Ste = Sainte ; l'une contenue dans l'autre suffit
--      (« Québec, Lac-St-Charles » et « Québec »). L'ancienne comparaison (le texte
--      de la demande contenu dans celui du dossier) reste.
--   3. portail_demandes_acces (même forme, des champs EN PLUS : la version en
--      ligne du site les ignore) :
--      - indice « courriel » : même nom avant le @, autre domaine. Vaut 40 : seul,
--        il ne suffit pas à proposer un dossier (« pierre@ » chez deux
--        fournisseurs). Jamais pour un nom générique (info@, admin@...) ni de
--        moins de 4 caractères.
--      - numéro de producteur comparé sans tirets, espaces ni zéros de tête ;
--      - chaque demande : courriel_dossiers (le courriel du compte est déjà celui
--        d'un dossier : la synchro le reliera d'ici 15 min) et lots_demande (chaque
--        lot nommé, et les dossiers qui l'ont) ;
--      - chaque suggestion : courriel (meme_nom, autre ou aucun) et ses domaines,
--        ses lots (ceux de la demande marqués), ses municipalités, sa superficie,
--        son nombre de documents.
--
-- Ordre de mise en place : cette migration, PUIS la nouvelle sync-courriels (qui
-- écrit local_hash et domaine : avant ces colonnes, son upsert échouerait).
-- Pour défaire : réappliquer portail_demandes_acces de
-- 20261009160000_liaison_par_courriel.sql ; les colonnes et mots_municipalite
-- peut rester (personne d'autre ne la lit).

-- ---------------------------------------------------------------- colonnes
alter table public.producteurs_courriels
  add column if not exists local_hash text check (local_hash is null or local_hash ~ '^[0-9a-f]{64}$'),
  add column if not exists domaine text;
create index if not exists producteurs_courriels_local on public.producteurs_courriels (local_hash);
comment on column public.producteurs_courriels.local_hash is
  'Empreinte SHA-256 de la partie avant le @ (minuscules), pour dire à l''employé qu''un dossier a le même nom de courriel chez un autre fournisseur. Jamais une liaison automatique.';
comment on column public.producteurs_courriels.domaine is
  'Partie après le @ du courriel au dossier (ex. icloud.com), montrée à l''employé seulement.';

-- ---------------------------------------------------------------- briques
-- Les mots d'un nom de municipalité : sans accents, St = Saint, Ste = Sainte,
-- sans les petits mots (de, l', d', les, sur...). Deux noms désignent la même
-- municipalité quand les mots de l'un sont tous dans l'autre et que le plus court a
-- un mot autre que « saint » ou « sainte » (comparaison dans portail_demandes_acces).
-- Mesuré le 2026-12-18 : 0,3 ms l'appel, mais 8 ms quand une autre fonction SQL
-- l'appelait (la première version comparait par une fonction meme_municipalite :
-- 21 s pour 11 demandes). D'où la comparaison écrite en ligne et les mots des
-- municipalités calculés une seule fois par appel (CTE munis).
create or replace function public.mots_municipalite(t text)
returns text[]
language sql
immutable
as $function$
  select coalesce(array_agg(distinct case w when 'st' then 'saint' when 'ste' then 'sainte' else w end), '{}')
  from unnest(regexp_split_to_array(public.sans_accents(t), '[^a-z0-9]+')) as w
  where w in ('st', 'ste')
     or (length(w) >= 3 and w not in ('les', 'des', 'sur', 'aux', 'une'));
$function$;

-- ---------------------------------------------------------------- vue employé
-- Demandes en attente, chacune avec les dossiers qui lui ressemblent, pourquoi, et
-- de quoi trancher sans quitter l'écran.
-- Score : lot possédé 100, numéro de producteur identique 100, tous les mots du nom
-- 60 (un seul 25), courriel au même nom avant le @ 40, une propriété dans la
-- municipalité 30 ; proposé à partir de 55. Un dossier qui n'a que des indices
-- faibles (une partie du nom, la municipalité) n'est proposé que si aucun autre n'a
-- un indice fort (lot, numéro, nom entier, courriel) : sans cette règle, la demande
-- de Légaré (« Québec, Lac-St-Charles ») proposait aussi trois « François » de
-- Québec. Les dossiers de démonstration (900000 et plus) ne sont jamais suggérés.
create or replace function public.portail_demandes_acces()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  -- Les mots de chaque municipalité des propriétés, une fois pour toutes les demandes.
  with munis as materialized (
    select x.municipalite, public.mots_municipalite(x.municipalite) as mots
      from (select distinct pr.municipalite from public.proprietes pr where pr.municipalite is not null) as x
  )
  select coalesce(jsonb_agg(d order by d.cree_le), '[]'::jsonb)
  from (
    select r.id, r.courriel, r.nom, r.municipalite, r.telephone, r.no_producteur, r.lots, r.cree_le,
      -- Le courriel du compte est-il déjà celui d'un dossier ? Alors la synchro des
      -- courriels relie le compte et ferme la demande d'elle-même (15 min au plus).
      (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom) order by p.nom), '[]'::jsonb)
         from public.producteurs p
        where p.id < 900000
          and exists (select 1 from public.producteurs_courriels pc
                       where pc.producteur_id = p.id
                         and pc.courriel_hash = public.courriel_empreinte(r.courriel))) as courriel_dossiers,
      -- Chaque lot que le client a nommé, et les dossiers qui l'ont (un lot dans deux
      -- dossiers : une vente, ou un doublon à régler dans PlaniLogix).
      (select coalesce(jsonb_agg(jsonb_build_object('lot', t.lot, 'dossiers', (
                 select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom) order by p.nom), '[]'::jsonb)
                   from public.producteurs p
                  where p.id < 900000
                    and exists (select 1 from public.proprietes pr join public.lots l on l.propriete_id = pr.id
                                 where pr.producteur_id = p.id
                                   and regexp_replace(l.no_lot, '\D', '', 'g') = t.lot)))
               order by t.lot), '[]'::jsonb)
         from unnest(m.lots) as t(lot)) as lots_demande,
      (select coalesce(jsonb_agg(jsonb_build_object(
                'id', s.id, 'nom', s.nom, 'no_prod', s.no_prod, 'municipalite', s.municipalite,
                'a_compte', s.a_compte, 'score', s.score, 'indices', s.indices,
                'courriel', case when s.courriel_meme_nom then 'meme_nom'
                                 when exists (select 1 from public.producteurs_courriels pc where pc.producteur_id = s.id) then 'autre'
                                 else 'aucun' end,
                'courriel_domaines', (select coalesce(jsonb_agg(distinct pc.domaine), '[]'::jsonb)
                                        from public.producteurs_courriels pc
                                       where pc.producteur_id = s.id and pc.domaine is not null),
                'lots_dossier', (select coalesce(jsonb_agg(jsonb_build_object('lot', x.no_lot, 'demande', x.demande)
                                                           order by x.demande desc, x.no_lot), '[]'::jsonb)
                                   from (select distinct regexp_replace(l.no_lot, '\D', '', 'g') as no_lot,
                                                regexp_replace(l.no_lot, '\D', '', 'g') = any(m.lots) as demande
                                           from public.lots l join public.proprietes pr on pr.id = l.propriete_id
                                          where pr.producteur_id = s.id) as x),
                'municipalites', (select coalesce(jsonb_agg(distinct pr.municipalite), '[]'::jsonb)
                                    from public.proprietes pr
                                   where pr.producteur_id = s.id and pr.municipalite is not null),
                'superficie', (select sum(pr.superficie_totale) from public.proprietes pr where pr.producteur_id = s.id),
                'nb_documents', (select count(*) from public.documents dd where dd.producteur_id = s.id))
              order by s.score desc, s.nom), '[]'::jsonb) from (
         select p.id, p.nom, p.no_prod, i.courriel as courriel_meme_nom,
                (select min(pr.municipalite) from public.proprietes pr where pr.producteur_id = p.id) as municipalite,
                public.dossier_a_compte(p.id) as a_compte,
                  (case when i.lot then 100 else 0 end)
                + (case when i.no_prod then 100 else 0 end)
                + (case when i.nom_complet then 60 when i.nom_partiel then 25 else 0 end)
                + (case when i.courriel then 40 else 0 end)
                + (case when i.municipalite then 30 else 0 end) as score,
                array_remove(array[
                  case when i.lot then 'lot' end,
                  case when i.no_prod then 'no_producteur' end,
                  case when i.nom_complet then 'nom' when i.nom_partiel then 'nom_partiel' end,
                  case when i.courriel then 'courriel' end,
                  case when i.municipalite then 'municipalite' end], null) as indices,
                (i.lot or i.no_prod or i.nom_complet or i.courriel) as fort,
                bool_or(i.lot or i.no_prod or i.nom_complet or i.courriel) over () as un_fort
         from public.producteurs p
         cross join lateral (
           select
             p.id = any(m2.prods_lot) as lot,
             m.no_prod <> ''
               and ltrim(regexp_replace(public.sans_accents(p.no_prod), '[^a-z0-9]', '', 'g'), '0') = m.no_prod as no_prod,
             cardinality(m.mots) > 0
               and not exists (select 1 from unnest(m.mots) t where public.sans_accents(p.nom) not like '%' || t || '%') as nom_complet,
             exists (select 1 from unnest(m.mots) t where public.sans_accents(p.nom) like '%' || t || '%') as nom_partiel,
             p.id = any(m2.prods_courriel) as courriel,
             exists (select 1 from public.proprietes pr where pr.producteur_id = p.id
                       and pr.municipalite = any(m2.munis_ok)) as municipalite
         ) i
         where p.id < 900000
         order by 7 desc, p.nom
         limit 5
       ) s where s.score >= 55 and (s.fort or not s.un_fort)) as suggestions
    from public.demandes_acces r
    cross join lateral (
      select coalesce((select array_agg(w) from unnest(regexp_split_to_array(public.sans_accents(r.nom), '[^a-z0-9]+')) w
                        where length(w) >= 3), '{}') as mots,
             public.lots_normalises(r.lots) as lots,
             ltrim(regexp_replace(public.sans_accents(r.no_producteur), '[^a-z0-9]', '', 'g'), '0') as no_prod,
             public.mots_municipalite(r.municipalite) as mots_muni,
             -- La partie avant le @, seulement si elle désigne une personne : pas
             -- info@, admin@..., ni un nom de moins de 4 caractères.
             case when length(split_part(lower(trim(r.courriel)), '@', 1)) >= 4
                   and split_part(lower(trim(r.courriel)), '@', 1) !~
                       '^(info|admin|administration|contact|bureau|office|compta|comptabilite|facturation|vente|ventes|sales|reception|accueil|direction|ferme|erabliere|courriel|email|mail|noreply|no-reply)$'
                  then encode(sha256(convert_to(split_part(lower(trim(r.courriel)), '@', 1), 'UTF8')), 'hex')
             end as local_hash
      offset 0) m
    -- Calculé une fois par demande, pas une fois par dossier. « offset 0 » empêche
    -- PostgreSQL d'aplatir ces sous-requêtes, ce qui recopiait chaque calcul dans
    -- la boucle des dossiers : 45 s pour 11 demandes à l'essai du 2026-12-18.
    cross join lateral (
      select
        (select coalesce(array_agg(distinct pr.producteur_id), '{}')
           from public.lots l join public.proprietes pr on pr.id = l.propriete_id
          where regexp_replace(l.no_lot, '\D', '', 'g') = any(m.lots)) as prods_lot,
        (select coalesce(array_agg(distinct pc.producteur_id), '{}')
           from public.producteurs_courriels pc
          where pc.local_hash = m.local_hash) as prods_courriel,
        (select coalesce(array_agg(u.municipalite), '{}')
           from munis u
          where public.sans_accents(u.municipalite) like '%' || public.sans_accents(r.municipalite) || '%'
             or (cardinality(u.mots) > 0 and cardinality(m.mots_muni) > 0
                 and (u.mots <@ m.mots_muni or m.mots_muni <@ u.mots)
                 and exists (select 1
                               from unnest(case when cardinality(u.mots) <= cardinality(m.mots_muni)
                                                then u.mots else m.mots_muni end) as w
                              where w not in ('saint', 'sainte')))) as munis_ok
      offset 0) m2
    where r.statut = 'en_attente' and public.est_employe_cfrq()
  ) d;
$function$;

-- ---------------------------------------------------------------- droits
-- Briques internes, appelées seulement depuis des fonctions SECURITY DEFINER.
revoke execute on function public.mots_municipalite(text) from public, anon, authenticated;
