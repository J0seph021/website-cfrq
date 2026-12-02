# Bilan de fin d'année 2026 : corrections après la vérification de Simon et Cédric

Mandat préparé le 2026-12-02 par une session infonuagique, pour la session qui tourne sur le PC de
Joseph (le générateur n'est pas accessible du nuage). **Décision de Joseph, le 2026-12-02 : « Les
corrections que tu proposes sont bonnes. »** Les chiffres ci-dessous ont été vérifiés le 2026-12-02 dans
la base PlaniLogix (Supabase, projet `bpxzznykbikbqbvraqxj`, lecture seule).

## Pour démarrer (Joseph)

Ouvre Claude Code sur ton PC dans le dossier `Website-CFRQ` (la mémoire du bilan,
`project-bilan-fin-annee-2026.md`, y est chargée) et écris :

> Récupère le mandat du bilan : `git fetch origin ccr-5885b2d0-tqvmme` puis
> `git show FETCH_HEAD:BILAN_2026_corrections_2026-12-02.md`. Applique-le dans
> `Marketing\Bilan 2026`.

## Ce qu'il faut savoir avant de commencer

- Le générateur : `C:\Users\info\OneDrive\Documents\Travail\CFRQ\Marketing\Bilan 2026\bilan.py` ; la
  vérification : `verification.py` (graine 20261201, tirage dans `verification_tirage.csv`) ; segments :
  `segments_2026-12-01.csv`. Fait par la session « Stratégie carte de Noël 2024 » (déconnectée, contexte
  presque plein : ne pas la reprendre).
- Les réponses : Simon Proulx, 2026-12-01 15 h 42 (« RE: Bilan de fin d'année : 5 courriels à vérifier
  pour la Rive-Nord ») ; Cédric Maheu, 2026-12-02 7 h 08 (« ... pour les Appalaches et les Bois-Francs »).
  Camay Boisvert (Chaudière), 2026-12-02 9 h 27 : comparée à la base dans la section « Réponse de
  Camay ».
- **Rien ne part aux clients.** Rien ne part aux ingénieurs sans Joseph. On n'écrit pas dans la base
  PlaniLogix : ce sont les ingénieurs qui remplissent leurs fiches (voir « Technicien »).
- Aucun tiret long dans les textes du courriel ; accents partout.

## Les 15 clients tirés (rappel)

| Ingénieur | 1 Travaux 2026 | 2 À venir | 3 Érablière | 4 Statut | 5 Relation |
|---|---|---|---|---|---|
| Simon | 2000 Benard François | 3291 Drouin Hugo | 3896 Dusablon Yves | 2944 Dufour Emmanuel | 3374 Bourque Melissa et Germain Martin |
| Cédric | 3329 Roy Mario | 3550 Roy Alain | 3890 Fruitoca S.E.N.C. | 1023 Bégin Paul-André, Poulin Martine | 3217 Hardy Yves |
| Camay | 3242 Martin Susan | 1317 Nadeau Mathieu | (aucun) | 1667 Sansfaçon Antoine | 3990 Desrochers Guy et 1765 Langis Denis |

## Les corrections

### 1. L'aide au dollar près, plus à la centaine

- **Défaut** : l'aide est arrondie à la centaine. Benard (2000) : 2 182,80 $ (7752) + 6,00 $ (7700) =
  2 188,80 $, affiché « 2 200 $ » (Simon : « généreusement arrondie »). Mario Roy (3329) : 2 945,25 $
  (7638) + 2 227,20 $ (7516) = 5 172,45 $, affiché « 5 200 $ ».
- **Règle** : arrondir au dollar, écrit à la française (espace insécable) : « 2 189 $ ».
- **Attendu** : 2000 → 2 189 $ ; 3329 → 5 172 $.

### 2. La quantité suit l'unité du code, pas toujours des hectares

- **Défaut** : `suivi_travaux.superficie` est dans l'unité du code SIGGA (`sigga.travaux.unite`), pas
  toujours en hectares. Le 7638 est en « mille plants reboisés » : Mario Roy (3329) a 3,85 au suivi
  (rapport 26061), affiché « 3,9 hectares ». Cédric : « Nous avons reboisé 3 900 plants et non 3,9
  hectares. 1,9 hectare pour 3 900 plants. »
- **Ampleur en 2026** (lignes avec rapport, hors `$$`, PRTF, RTF) : 457 lignes en hectares ; **79 lignes
  (60 prescriptions) en mille plants reboisés** ; 64 lignes en « unités ».
- **Règle** : lire l'unité par `code_pr` dans `sigga.travaux` et la normaliser (variantes vues :
  « hectare », « Hectare », « hecrate » ; « mille plants reboisés », « mille plants », « mile plants »,
  « Mplants » ; « mille plants transportés » ; « kilomètre » ; « unités », « unité » ; « mille
  microsites »).
  - hectares : « 1,9 hectare » ;
  - milliers de plants : quantité × 1 000, « 3 850 plants » ;
  - kilomètres : « 1,2 km » ;
  - autres : nommer le traitement, sans quantité.
  - Jamais additionner des unités différentes dans un total d'hectares : vérifier chaque total du
    courriel, de la carte et de l'en-tête.
- **Attendu 3329** : plantation « 3 850 plants », préparation du terrain « 1,9 hectare » (7516 : 1,92).
  La base dit 3 850, Cédric écrit 3 900 : la question lui est posée (brouillon de Joseph). Écrire ce que
  la base dit.

### 3. Les prescriptions se rattachent au client en deux temps

- **Défaut** : Alain Roy (3550) a trois prescriptions de 2026 ; le courriel n'en montre qu'une.
  - montrée : 1231680260062 (8986, 8,34 ha), reliée par `prescription.propriete_id` (27446) ;
  - oubliée : 1231680260079 (8988, 0,89 ha), l'éclaircie que Cédric signale ;
  - oubliée : 1231680260031 (T10CC, chemin, 0,488 ha).
  - Les deux oubliées n'ont pas de `propriete_id` ; elles sont reliées à 3550 par
    `centre_doc_fichier.producteur_id` seulement.
- **Règle** : le même rattachement que `website-cfrq/scripts/export-bilans.mjs` : d'abord
  `prescription.propriete_id` → `propriete_client.producteur_id`, sinon `centre_doc_fichier.producteur_id`
  quand une seule fiche y est rattachée. Pour tous les types (travaux, à venir, historique, territoire).
- **Décision** : le chemin s'ajoute (Cédric demandait « on l'ajoute ? » : oui, il est prescrit).
- **Attendu 3550** : les deux éclaircies (8,34 ha et 0,89 ha) et le chemin forestier.

### 4. Le technicien dans tous les courriels

- **Défaut** : les types érablière, statut et relation ne présentent que l'ingénieur. Cédric : « Dossier
  de Victor donc le proprio ne sait pas vraiment je suis qui, possiblement ajouter le technicien aussi ?
  Dans ce cas-ci c'était Franko » (3890) ; « 1023 et 3217 : ok mais ajouter le technicien serait une bonne
  idée ». Simon (2944) : « S'assurer que seuls les employés de CFRQ sont notés comme associé au dossier. »
- **Règle** : technicien = `producteur.technicien` de la fiche ; sinon `prepare_par` de la dernière
  prescription du client ; seulement un employé actuel de CFRQ. Présenté dans les cinq types, avec son
  poste, à côté de l'ingénieur.
- **Données** : la case est vide pour 9 des 10 clients de Simon et Cédric. Simon a rempli 2944
  (technicien Christian Dumont, ingénieur Simon Proulx : vérifié en base le 2026-12-02). Cédric est invité
  à remplir 3890 (Frank-Olivier), 1023 et 3217 : relire les fiches avant de régénérer.
- **Attendu 2944** : Christian Dumont et Simon Proulx.

### 5. Toujours un nom, même sans nom de salutation

- **Défaut** : environ une fiche sur quatre n'a pas de nom de salutation. 3374 (relation) : ni nom ni
  municipalité, Simon : « Le message est très générique. » 1023 (statut) : le titre devient « Votre statut
  de producteur forestier est échu », sans nom.
- **Règle** :
  - tirer le nom de `producteur.nom_prod` (ou `representant`) : « BOURQUE MELISSA ET GERMAIN MARTIN » →
    « Melissa Bourque et Martin Germain » ; « BEGIN PAUL-ANDRE, POULIN MARTINE » → « Paul-André Bégin et
    Martine Poulin » ;
  - les fiches sont en majuscules sans accents : proposer les accents courants (André, Bégin, Mélissa...)
    et **produire un CSV de tous les noms tirés** (fiche, nom de la fiche, nom proposé, accent deviné
    oui ou non) que Joseph relit avant tout envoi ;
  - une personne morale (inc., S.E.N.C., société) : le nom du représentant, sinon la salutation
    actuelle ;
  - ajouter la municipalité de la terre aux types relation et statut quand on la connaît.
- **Attendu** : 3374 « Melissa Bourque et Martin Germain » (accent de Mélissa à confirmer) ; 1023
  « Paul-André Bégin et Martine Poulin ».

### 6. Statut : ne plus affirmer que le plan doit être refait

- **Défaut** : « Pour le retrouver, votre plan d'aménagement forestier doit être renouvelé et signé par un
  ingénieur forestier. » Simon (2944) : « C'est faux. La date d'expiration du PAF est en 2029 et la date
  de fin d'enregistrement est en 2024. Le PAF doit uniquement être réactivé. » PlaniLogix n'a aucun PAF
  pour 2944 : le générateur ne pouvait pas le savoir.
- **Règle** :
  - date d'échéance du PAF connue et à venir (`paf.date_echeance` du client) : « Votre plan
    d'aménagement forestier est valide jusqu'en 2029 : il suffit de le réactiver. On s'en occupe avec
    vous. » ;
  - sinon, une phrase neutre : « Pour le retrouver, on regarde avec vous la date de votre plan
    d'aménagement forestier : selon le cas, il suffit de le réactiver ou il faut le renouveler. On s'en
    occupe avec vous. » ;
  - même logique pour le statut qui « arrive à échéance » (Benard, 2000 : « Pour le garder, votre plan
    d'aménagement forestier doit être renouvelé... »).
- **Attendu 2944** : la phrase neutre (aucun PAF en base).

### 7. Travaux en retard : pas de courriel « à venir »

- **Défaut** : Hugo Drouin (3291).
  - 0331281250020 : préparation et plantation (7517, 7638), 3,8 ha, prescrite en 2025, prévue en 2025
    au suivi, aucun rapport, statut « en préparation » ;
  - 0331281250021 : chemin (T10AC), 1 ha.
  - Le courriel dit « Cette année, notre équipe a préparé la prescription de vos prochains travaux »
    (faux, c'est 2025), ne montre que le chemin, le classe sous la légende « Éclaircies et coupes
    partielles (prévu) », et oublie la plantation.
  - Simon : « Le client s'attendait à ce qu'on exécute les travaux » ; « Un peu gênant de le relancer
    avec ça. »
- **Règle** (décision de Joseph) :
  - des travaux prescrits dont l'année prévue est avant 2026 et qui n'ont pas de rapport : le client
    reçoit le courriel « relation » au lieu de « à venir » ;
  - **CSV de ces clients par ingénieur** (fiche, client, prescription, traitements, année prévue), pour
    que chacun fasse le suivi ;
  - « Cette année, notre équipe a préparé la prescription » seulement pour une prescription de 2026 ;
  - les chemins (codes T10...) dans leur propre catégorie (« Chemin forestier »), jamais sous
    « Éclaircies et coupes partielles ».
- **Attendu 3291** : type relation ; il figure au CSV de Simon.

### 8. Le territoire ne se déduit plus de l'adresse postale

- **Défaut** : Yves Dusablon (3896) n'a ni terre ni prescription dans PlaniLogix ; le territoire vient de
  son adresse postale (Sainte-Brigitte-de-Laval, Rive-Nord), d'où Simon. Simon : « La propriété est à
  Saint-Adalbert, son adresse postale est à Sainte-Brigitte-de-Laval. L'ingénieur forestier qui a signé
  est Sébastien. Le dossier date de 2021 ! » Saint-Adalbert (L'Islet) est aux Appalaches (agence 122),
  donc Cédric selon la règle des territoires du 2026-12-01.
- **Règle** (décision de Joseph) :
  - retirer le dernier recours « municipalité où habite le client » ;
  - avant, chercher la municipalité de la terre dans les documents du client au centre documentaire
    (plan d'érablière : lots, municipalité) ;
  - sinon, courriel signé « L'équipe CFRQ », sans ingénieur ni technicien ;
  - recompter les clients concernés (ils étaient sous les 939 répartis le 2026-12-01).
- **Attendu 3896** : Cédric si la terre de Saint-Adalbert se retrouve, sinon « L'équipe CFRQ ».

### 9. Historique et travaux de l'année : seulement ce qui a un rapport d'exécution

- **Défaut probable** : Emmanuel Dufour (2944).
  - Le courriel montre « 2024 : martelage » et « 2024 : coupe de récupération (4,3 hectares) ». Ces
    lignes (7901, 7978, prescription 0431180230007, statut « demande ») n'ont **aucun rapport
    d'exécution**.
  - Son seul travail avec un rapport : 2022 (8971 et 0371, 17,6 ha, rapport 22121), absent du courriel.
- **Règle** : n'afficher dans l'historique, et dans « travaux en 2026 », que les lignes de
  `suivi_travaux` qui ont un `no_rapport`. Compter les lignes de 2026 écartées par cette règle.
- La question est posée à Simon (brouillon de Joseph) : si ces travaux ont été faits, c'est le rapport qui
  manque dans PlaniLogix, pas une raison de les montrer.

## Les clients de Camay, vérifiés d'avance (2026-12-02)

Camay n'avait pas répondu. Joseph a demandé de passer ses 5 clients au même crible. Les règles 1 à 9
les corrigent en grande partie ; trois défauts nouveaux s'y ajoutent (règles 10 à 12).

| Fiche | Ce que dit le courriel | Ce que dit la base | Règle |
|---|---|---|---|
| 3242 Susan Martin (travaux) | « Martin Susan, voici votre forêt » | fiche « MARTIN SUSAN » : l'ordre prénom-nom est inversé (Martin est aussi un prénom) | 5 (au CSV des noms à relire) |
| 3242 | plantation « 4,0 hectares » | 7638 : 1,43 + 2,53 milliers de plants ; la ligne de 1,43 (programme 52, 920,92 $) n'a pas de rapport | 2 et 9 : « 2 530 plants » |
| 3242 | « 1,3 hectare : le dégagement de vos jeunes plantations » | 7518 = débroussaillement (SIGGA), série 75xx de la préparation de terrain, 1,29 ha, rapport 26071 | 11 |
| 3242 | préparation « 3,4 hectares » | 7504 déchiquetage : le suivi dit 3,38 ha, mais le rapport 26091 porte DEUX lignes de 1,69 ha (programme 01 sans qualité ni chèque, programme 52 complète) ; Camay : 1,69 ha | doublon probable (voir « Réponse de Camay ») |
| 3242 | aide « 10 000 $ » | 9 958,32 $ en tout, dont 920,92 $ sans rapport et 3 134,95 $ du doublon probable ; sans eux : 1 935,45 + 832,05 + 3 134,95 = 5 902,45 $ | 1 et 9 : « 5 902 $ » une fois le doublon corrigé |
| 3242 | Ann-Renée Rhéaume et Camay | Ann-Renée a préparé les prescriptions de 2024 et 2026 | juste |
| 1317 Mathieu Nadeau (à venir) | « Cette année, notre équipe a préparé la prescription » ; seul un chemin, sous « Éclaircies et coupes partielles (prévu) » | la seule prescription non faite est 1231480250061 (T10CC, chemin, 0,17 ha), de 2025 ; ses trois autres de 2025 sont facturées | 7 : courriel relation, au CSV de Camay |
| 1667 Antoine Sansfaçon (statut) | titre sans nom ; « votre plan doit être renouvelé » | fiche « SANSFACON, ANTOINE » ; échu depuis le 2023-01-16 ; aucune prescription, aucun PAF, aucune propriété dans PlaniLogix | 5 et 6 |
| 3990 Guy Desrochers (relation) | aucun nom ; signé par Camay ; « Comme producteur forestier reconnu, vous pouvez... » | aucun dossier : ni numéro de producteur, ni statut, ni prescription, ni propriété ; Chaudière vient de l'adresse postale (Lotbinière) | 5, 8 et 10 ; demander à Camay si c'est bien un client |
| 1765 Denis Langis (relation) | terre de Sainte-Croix, Camay, pas de technicien | propriété 01 à Sainte-Croix ; statut valide jusqu'en 2032 ; la seule prescription (2022) a été préparée par Yan Tremblay, qui n'est plus chez CFRQ | juste ; Camay a commenté un autre client (voir plus bas) |

### 10. « Comme producteur forestier reconnu » : seulement s'il l'est

- **Défaut** : le bloc « Le saviez-vous ? Comme producteur forestier reconnu, vous pouvez vous faire
  rembourser une partie de vos taxes foncières » part à des clients qui n'ont aucun statut. 3990 (Camay),
  et aussi 3374 (Simon) et 3217 (Cédric) : les trois n'ont ni numéro de producteur ni date de statut.
  Ni Simon ni Cédric ne l'ont relevé.
- **Règle** : statut valide (`producteur.date_statut` à venir) : le texte actuel. Sinon : « En devenant
  producteur forestier reconnu, vous pourriez vous faire rembourser une partie de vos taxes foncières
  grâce à vos travaux d'aménagement. Notre calculateur vous en donne une idée. » Compter les clients
  touchés.
- **Attendu** : 3990, 3374 et 3217 reçoivent la seconde version ; 1765 garde la première.

### 11. La catégorie d'un traitement suit le code SIGGA

- **Défaut** : 7518 (débroussaillement, série 75xx de la préparation de terrain) est présenté comme « le
  dégagement de vos jeunes plantations : on a coupé les arbustes et les feuillus qui leur faisaient de
  l'ombre ». Ce n'est pas le même travail.
- **Règle** : classer par la série du code et sa description dans `sigga.travaux` (75xx : préparation de
  terrain ; 76xx : plantation ; dégagement : 7751 à 7753, 7761 à 7763, etc.), jamais par un mot de la
  description. Sortir pour Joseph le tableau code → catégorie de tous les codes de 2026, avec la
  description SIGGA, pour relecture.
- **Attendu 3242** : déchiquetage 3,4 ha et débroussaillement 1,3 ha, tous deux sous la préparation du
  terrain.

### 12. Programme 52 : vérifier ce qu'il est avant de dire « mise en valeur »

- **Constat** : 9 lignes de 2026 sont au programme « 52 » (agences 041, 091, 121, 122, 171 l'ont pour le
  7638 dans `sigga.taux`). Le courriel attribue toute l'aide au « programme d'aide à la mise en valeur
  des forêts privées ». La ligne de 3242 au programme 52 n'a pas de rapport (règle 9), mais d'autres en
  ont peut-être un.
- **À faire** : trouver le nom du programme 52 (référentiel SIGGA `sigga.programme`) et, s'il n'est pas la
  mise en valeur, nommer le bon programme dans la phrase. Ne pas deviner.

## Réponse de Camay (2026-12-02, 9 h 27), comparée à la base

Objet « RE: Bilan de fin d'année : 5 courriels à vérifier pour la Chaudière ». Vérifié le 2026-12-02.

| Courriel | Camay dit | La base dit | Suite |
|---|---|---|---|
| 1 Susan Martin | la carte montre des travaux de l'an prochain (plantation de 7,8 ha) : seulement les rapports, pas les prescriptions | la prescription 1231480260029 (7504, 7638, 7,6 ha) a sa plantation à venir | règle 13 |
| 1 | « Plantation : 2,53 ha » | **non** : le rapport 26071 dit 2 530 plants livrés (`rapport_execution_reboisement.qte_livree`), densité 2 100 plants à l'hectare ; 2,53 est en milliers de plants (unité SIGGA du 7638), sur environ 1,2 ha (rapport : 1,29 ha) | règle 2 maintenue : « 2 530 plants » ; Camay se trompe d'unité |
| 1 | préparation (déchiquetage et débroussaillement) = 2,98 ha | 1,69 + 1,29 = 2,98 : juste si le déchiquetage est de 1,69 ha | confirme la règle 11 |
| 1 | aide « environ 5 000 $ » : 765 × 2,53 + 1 160 × 1,69 + 645 × 1,29 = 4 727,90 $ | 765 $ et 645 $ sont les taux de SIGGA 2026 (agence 121). Pour le 7504, SIGGA dit **1 855 $/ha** (1 628 exécution + 227 technique), pas 1 160 $ : 1 855 × 1,69 = 3 134,95 $, total 5 902,45 $ | demander à Camay d'où vient 1 160 $ ; ne pas reprendre son chiffre |
| 2 Mathieu Nadeau | écrire Mathieu Nadeau ET Stéphanie Bozzo | fiche « NADEAU MATHIEU, BOZZO STEPHANIE » | règle 14 |
| 2 | « Ce n'est pas moi l'ingénieure responsable, mais Cédric » | Saint-Gilles (Lotbinière, agence 121) est à la Chaudière, donc Camay selon la règle des territoires de Joseph (2026-12-01) ; Cédric a signé les trois prescriptions de 2025 | **divergence : Joseph tranche** (point 15) |
| 2 | « ce ne sont pas des éclaircies, mais de la construction de chemin pour les taxes » | T10CC, chemin au crédit de taxes | confirme la règle 7 (catégorie des chemins) |
| 3 Sansfaçon | sans nom, difficile de dire si le statut est échu | SIGGA (agence 121) : reconnu le 2018-01-16, échu le **2023-01-16** : le courriel dit vrai | règle 5 |
| 4 Desrochers | aucun bilan des travaux, aucun nom, de simples vœux | aucun dossier : ni numéro, ni statut, ni prescription, ni propriété | règles 5, 8, 10 ; lui demander si c'est un client |
| 5 « Langis Thibault » | deux PAF à Armagh (propriétés 01 et 03), éclaircie de 1,22 ha sur la 02, technicienne Gabrielle, Cédric s'occupera des prescriptions | **Camay a commenté un autre client** : le courriel 5 est pour Denis Langis (fiche 1765, terre de Sainte-Croix) ; « THIBAULT LANGIS » est la fiche 120 (Armagh, propriétés 01, 02, 03, statut jusqu'en 2036) | lui demander de revoir Denis Langis ; ses remarques sur la fiche 120 restent utiles |

### 13. La carte des travaux de l'année : seulement ce qui a un rapport

- **Défaut** (Camay, 3242) : la carte du courriel « travaux en 2026 » montre aussi les secteurs prescrits et
  pas encore faits (plantation de la prescription 1231480260029).
- **Règle** : la carte de ce type ne dessine que les secteurs des travaux qui ont un rapport d'exécution
  dans l'année. Les secteurs prévus vont au courriel « à venir », jamais à celui de l'année.

### 14. Nommer tous les propriétaires (recommandé ; Camay le demande)

- Le courriel ne nomme que le représentant quand la fiche a deux propriétaires : « Mathieu Nadeau »
  (fiche « NADEAU MATHIEU, BOZZO STEPHANIE »), « Hugo Drouin » (fiche « DROUIN HUGO ET RODRIGUE FRANCE »),
  « Emmanuel Dufour » (fiche « DUFOUR EMMANUEL ET LEVESQUE VALERIE »). Camay : « Il serait important
  d'écrire Mathieu Nadeau et Stéphanie Bozzo sur la carte. »
- **Règle**, si Joseph l'accepte : tous les propriétaires de la fiche, tirés comme à la règle 5, au CSV des
  noms à relire.

### 15. L'ingénieur du territoire ou celui du dossier : à trancher par Joseph

- Règle de Joseph du 2026-12-01 : l'ingénieur du territoire, pas le dernier signataire. Camay la
  contredit pour Mathieu Nadeau (Cédric, qui a signé ses prescriptions de 2025), mais la soutient pour la
  fiche 120 (« c'est Cédric qui s'occupera de la plupart des prescriptions comme il est dans
  Appalaches »).
- Option possible : garder le territoire, sauf si une prescription encore ouverte du client a été signée
  par un autre ingénieur actuel de CFRQ. **Ne rien changer sans la décision de Joseph.**

### Hors du bilan : un doublon probable dans PlaniLogix, déjà facturé à l'agence

- Rapport 26091 (Susan Martin, prescription 1231480260029) : deux lignes 7504 de 1,69 ha, l'une au
  programme 01 sans qualité ni chèque, l'autre au programme 52 complète. Le suivi en fait 3,38 ha et
  6 269,90 $, et le rapport est sur la facture **2026802109** (agence 121), pas encore payée.
- Camay dit 1,69 ha. Si la facture envoyée à l'agence porte les deux lignes, elle réclame 1,69 ha de
  trop (3 134,95 $). **À vérifier dans le fichier envoyé** (lots .dbf de la facture) avant le paiement, et
  à corriger dans PlaniLogix si c'est un doublon. Ne rien écrire en base sans Joseph.

### Réponse à Camay, à créer en brouillon après la décision du point 15

> Salut Camay,
>
> Merci pour la vérification, c'est très utile. Voici ce qu'on corrige et deux ou trois questions :
>
> 1. **Susan Martin** : la carte ne montrera que les travaux qui ont un rapport. Pour la plantation, le
>    rapport 26071 indique 2 530 plants livrés à 2 100 plants à l'hectare : le 2,53 est en milliers de
>    plants, pas en hectares, donc on écrira « 2 530 plants ». Pour le déchiquetage, le rapport 26091 a
>    deux lignes de 1,69 ha (une au programme 01, sans qualité, et une au programme 52), d'où 3,38 ha au
>    suivi et sur la facture 2026802109 : est-ce un doublon ? Et ton taux de 1 160 $/ha, d'où vient-il ?
>    SIGGA donne 1 855 $/ha pour le 7504 en 2026 à l'agence 121.
> 2. **Mathieu Nadeau** : on nommera Mathieu Nadeau et Stéphanie Bozzo, et le chemin sera présenté comme
>    un chemin. [Ingénieur : selon la décision de Joseph.]
> 3. **Antoine Sansfaçon** : le nom sera ajouté. SIGGA confirme que son statut est échu depuis le
>    16 janvier 2023.
> 4. **Guy Desrochers** : le nom sera ajouté. On n'a aucun dossier pour lui dans PlaniLogix (ni numéro de
>    producteur, ni prescription) : est-ce bien un client ?
> 5. **Courriel 5** : il était pour Denis Langis (terre de Sainte-Croix), pas pour Langis Thibault
>    (Armagh). Peux-tu revoir celui de Denis Langis ? Je garde tes remarques sur Langis Thibault.
>
> Merci

## Après les corrections

1. Relancer `verification.py` sur les **mêmes 15 clients** (graine 20261201) et vérifier chaque
   « Attendu » ci-dessus ; montrer à Joseph l'avant et l'après des 15 courriels.
2. Donner à Joseph le nombre de clients touchés par chaque règle (sur les 939), le CSV des clients en
   retard par ingénieur (règle 7), le CSV des noms à relire (règle 5) et le tableau des codes (règle 11).
3. Demander à Joseph sa décision sur les points 14 et 15, puis appliquer.
4. Créer les trois brouillons de réponse (Simon et Cédric plus bas, Camay plus haut).
5. Mettre à jour la mémoire `project-bilan-fin-annee-2026.md`.
6. Ne rien envoyer. Joseph décide du renvoi aux ingénieurs et de l'envoi aux clients.

## Déjà fait par la session infonuagique (2026-12-02)

- Vérification en base de chaque point (chiffres ci-dessus), y compris les 5 clients de Camay avant sa
  réponse.
- Les deux réponses ci-dessous sont rédigées, mais pas en brouillon : le connecteur Outlook du nuage est
  en lecture seule.

## Deux brouillons de réponse à créer dans l'Outlook de Joseph

En réponse à chaque message (même fil, objet « RE: ... »), **en brouillon seulement** : Joseph les relit
et les envoie. Textes approuvés avec les corrections ci-dessus.

**À Simon** (réponse à « RE: Bilan de fin d'année : 5 courriels à vérifier pour la Rive-Nord », reçu le
2026-12-01 à 15 h 42) :

> Salut Simon,
>
> Merci pour la vérification. J'ai tout contre-vérifié dans PlaniLogix et tu as raison sur chaque point.
> On corrige le générateur avant l'envoi :
>
> 1. **Courriel 1 (François Benard)** : l'aide sera au dollar près, 2 189 $ au lieu de 2 200 $.
> 2. **Courriel 2 (Hugo Drouin)** : un client dont les travaux prévus n'ont pas été faits ne recevra plus
>    le courriel « travaux à venir », mais le courriel de vœux. Je t'enverrai la liste de tes clients dans
>    cette situation pour que tu fasses le suivi.
> 3. **Courriel 3 (Yves Dusablon)** : le territoire ne sera plus déduit de l'adresse postale. On cherche
>    la terre dans ses documents ; si on ne la trouve pas, le courriel sera signé par l'équipe.
> 4. **Courriel 4 (Emmanuel Dufour)** : la phrase ne dira plus que le plan doit être renouvelé. Quand on
>    ne connaît pas la date du plan, elle dira qu'il suffit parfois de le réactiver. Le technicien inscrit
>    à la fiche sera présenté dans tous les courriels, seulement s'il est employé de CFRQ. Merci d'avoir
>    ajouté Christian Dumont.
> 5. **Courriel 5 (Bourque et Germain)** : le nom des propriétaires et la municipalité de la terre seront
>    ajoutés quand on les a.
>
> Une question sur le courriel 4 : il présente un martelage et une coupe de récupération de 4,3 ha en
> 2024 (prescription 0431180230007), mais PlaniLogix n'a aucun rapport d'exécution pour ces travaux.
> Est-ce qu'ils ont été faits ? D'ici là, le bilan ne montrera que les travaux qui ont un rapport
> d'exécution.
>
> Bonne idée pour les couches numériques des expertises, je la garde pour PlaniLogix.
>
> Merci

**À Cédric** (réponse à « RE: Bilan de fin d'année : 5 courriels à vérifier pour les Appalaches et les
Bois-Francs », reçu le 2026-12-02 à 7 h 08) :

> Salut Cédric,
>
> Merci pour la vérification. J'ai tout contre-vérifié dans PlaniLogix et on corrige le générateur avant
> l'envoi :
>
> 1. **Dossier 3329 (Mario Roy)** : la plantation sera en nombre de plants, plus en hectares, et l'aide
>    sera au dollar près. Une question : PlaniLogix inscrit 3,85 milliers de plants au suivi (rapport
>    26061). C'est 3 850 ou 3 900 plants ?
> 2. **Dossier 3550 (Alain Roy)** : l'éclaircie de 0,89 ha et le chemin seront ajoutés. Ces deux
>    prescriptions n'étaient reliées au client que par le centre documentaire, c'est pour ça qu'elles
>    manquaient.
> 3. **Technicien** : il sera présenté dans tous les courriels quand il est inscrit à la fiche du client.
>    Peux-tu l'inscrire dans la fiche de Fruitoca (Frank-Olivier), de Paul-André Bégin (1023) et d'Yves
>    Hardy (3217) ? Simon l'a fait pour un de ses clients, c'est la case « technicien » de la fiche.
> 4. **Dossier 1023 (Paul-André Bégin)** : le nom manquait en tête du courriel, il sera ajouté.
>
> Merci

## À garder pour plus tard (pas dans ce mandat)

- Idée de Simon pour PlaniLogix : conserver les couches numériques d'une expertise (exemple : l'évaluation
  d'entailles de 3374 pour l'autorisation de la Ville de Québec), pour faire la carte de fin d'année plus
  facilement.
- Un plan d'érablière ancien (3896 : 2021) sous le titre « voici votre érablière en 2026 » : Simon l'a
  relevé (« Le dossier date de 2021 ! »). À trancher par Joseph si le titre change pour un plan ancien.
