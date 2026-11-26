# Planning : une trame de journée, des activités qui s'y placent — conception

*Conception discutée le 25/11/2026, avant implémentation. Remplace la
« semaine type » à sept journées de `2026-11-01-espace-parent-rythme-design.md`
(section 1). Inclut un petit correctif sur l'écran du chemin. Maquettes : canvas
« Journée type — maquettes » (https://claude.ai/artifact/8hZT7ycbxuyjJEfeV74g6k).*

## Pourquoi

Aujourd'hui la semaine type, ce sont **sept journées indépendantes**.
Changer l'ordre d'une routine ou l'heure d'un repas oblige à le refaire
sept fois, et la parent a l'impression que « ça ne se met pas à jour ».
Deux autres causes renforcent cette impression :

- **aujourd'hui** est figé dès le matin (copie de la semaine type) ;
- un jour retouché dans « Prochains jours » garde une **copie complète**
  de sa liste (`planning_futur`) : il ne voit plus rien des changements
  faits ensuite dans la semaine type, même sans rapport avec la retouche.

Le besoin, dans les mots de la parent : *une trame de journée standard,
toujours la même ; des activités récurrentes qui s'y mettent
automatiquement ; la possibilité d'ajouter ponctuellement ces mêmes
éléments ; une heure fixe par activité, réglée dans ses paramètres, qu'on
peut changer pour une journée sans remettre en cause la trame.*

## Objectifs

- Une modification de la trame se fait **une fois** et vaut pour tous
  les jours, y compris les jours déjà retouchés.
- Le rythme et l'heure d'une activité se règlent **dans sa fiche**,
  et nulle part ailleurs.
- Une retouche d'un jour ne vaut **que pour ce jour** et survit aux
  changements de la trame ou des fiches.
- « Se préparer à partir » n'apparaît que lorsqu'il y a une sortie, et
  juste avant elle.

## Non-objectifs

- Plusieurs trames (jour d'école / week-end) : écarté, voir Pistes.
- Rythmes mensuels, vacances, périodes : toujours « plus tard ».
- Une routine « en rentrant » (pendant de « avant chaque sortie ») :
  idée notée, pas dans ce chantier.
- La synchronisation téléphone → tablette : sans lien, mais le nouveau
  format (trame + différences par jour) devra lui convenir.

## À ne pas casser (anti-objectifs)

- Ce que voit l'enfant aujourd'hui ne doit pas bouger à la bascule :
  pas de journée en cours réécrite, pas d'étoile ni de progression perdue.
- Aucune activité récurrente ne doit disparaître ou changer de jour à la
  migration.
- Le blocage « on ne part pas tant que S'habiller / Se préparer à partir
  ne sont pas faits » (`ROUTINES_REQUISES_DEPART`) doit continuer de
  marcher.
- Pas plus d'appuis qu'aujourd'hui pour préparer une journée.

## Pistes envisagées

| Piste | Ce qu'elle donne | Pourquoi |
|---|---|---|
| **A. Une trame unique + activités placées selon leur rythme et leur heure** | Une seule modification pour tout ; la fiche d'activité porte tout | **Retenue** : c'est la formulation même du besoin |
| B. Quelques journées types nommées (école, mercredi, week-end) | Parlant si les journées diffèrent beaucoup | Une routine commune se modifie autant de fois qu'il y a de journées types : le problème revient |
| C. Garder sept jours + « appliquer à tous » | Peu de travail | Il faut penser au bouton ; les jours retouchés restent figés |

Pour « Se préparer à partir » : la laisser dans la trame et la masquer
sans sortie la placerait au mauvais moment (le matin pour une sortie à
17 h). **Retenu** : elle quitte la trame et se place avant chaque sortie.

**Revirement assumé** : la conception du 01/11 avait écarté « squelette
+ activités insérées d'après leur heure », parce que l'ordre ne
dépendrait plus que des heures. C'est désormais voulu : chaque activité
récurrente a une heure fixe ; l'ordre se retouche jour par jour si besoin.

## Le fonctionnement

### 1. La trame

Une seule liste ordonnée de tout ce qui revient chaque jour : repas,
routines, coucher, et aussi les infos et moments au choix quotidiens
*(choix de conception : sinon ils n'auraient plus de place)*.
Pas d'activité : elles viennent de leur fiche. Chaque élément peut avoir
une heure (affichée ; elle gate les routines comme aujourd'hui), **la
même tous les jours, week-end compris** (validé par la parent : pas
d'heure « selon le jour » dans la trame ; un écart ponctuel se retouche
sur le jour). Elle
s'édite dans l'onglet qui remplace « Semaine type » (nom proposé :
**« Journée type »**, second onglet : « Préparer le planning » s'ouvre
par défaut sur **« Prochains jours »**, validé par la parent), avec le même éditeur que les jours (glisser ⠿,
heures, ajouter / retirer une routine ou un repas).

### 2. Les activités récurrentes

La fiche « quand » garde : jours cochés, rythme (chaque semaine / une
sur deux + première fois), et **une seule heure, obligatoire** pour une
activité récurrente (aujourd'hui l'heure peut varier selon le jour :
ce cas disparaît). Une activité sans jour coché n'est pas récurrente :
elle ne s'ajoute que ponctuellement.

### 3. Construire la liste d'un jour

Fonction pure (dans `semaine.js`, testée sous Node) :

1. partir de la trame, sans les routines « avant chaque sortie » ;
2. insérer chaque activité qui tombe ce jour-là (rythme), à son heure :
   juste avant le premier élément plus tardif, jamais après le coucher
   (règle actuelle de `placerSelonHeure`) ; à heure égale, ordre stable
   (ordre de création des activités) ;
3. appliquer les retouches qui portent sur la trame et les activités
   (ajouts, retraits, heures, ordre — §4) ;
4. placer les routines « avant chaque sortie » (§5) ;
5. appliquer les retouches qui portent sur ces occurrences (les sauter
   ou les retirer pour ce jour-là).

Le jour courant reste instancié une fois le matin dans `etat.planning`
(progression, `fait`, `passe` y vivent) : **pas de recalcul en cours de
journée**. Modifier la trame ou une fiche ne change pas aujourd'hui ;
l'éditeur le dit comme aujourd'hui (« Aujourd'hui est déjà préparé »).

### 4. Les retouches d'un jour (à venir)

Un jour à venir retouché ne stocke plus sa liste mais **ses différences**
par rapport à la liste calculée :

- ajouts ponctuels (activité, routine, repas, info, moment au choix),
  avec leur heure éventuelle et leur position ;
- retraits (un élément de la trame ou une activité récurrente) ;
- heure changée pour un élément ;
- ordre retouché.

Un élément est désigné par `type + id` (et un rang pour les doublons,
comme `differencesJour`) ; une occurrence « avant chaque sortie » est
désignée par la sortie qu'elle précède.

**Ordre retouché** : on retient, pour chaque élément déplacé, son
voisin d'avant (« juste après X », ou « en tête »). Si la trame ou une
heure change ensuite, l'élément reste collé à ce voisin ; si le voisin a
disparu, l'élément reprend sa place calculée. Si la trame ou une fiche change ensuite, la
liste est recalculée puis les retouches réappliquées ; une retouche qui
ne s'applique plus (élément disparu de la trame, activité qui ne tombe
plus ce jour) est ignorée silencieusement. Les badges « modifié » /
« comme d'hab. » et les phrases de changement (`changementsDuJour`)
restent, calculés à partir de ces retouches.

### 5. « Avant chaque sortie »

Nouvelle option sur la fiche d'une routine : **« avant chaque sortie »**,
cochée par défaut pour « Se préparer à partir ». Une telle routine ne
figure pas dans la trame ; elle est placée juste avant chaque sortie du
jour (activité dont `nature` ≠ `maison`, séances comprises), sauf si
la sortie suit directement une autre sortie (même règle que le trajet
enchaîné). Une sortie sautée ou retirée ne déclenche rien. Une sortie
ajoutée ponctuellement en déclenche une.

**Apparence** : une occurrence placée automatiquement a la même couleur
que toute routine (comme « S'habiller ») ; seule une petite mention
« automatique » la distingue côté parent (validé par la parent).

**Contrôle « toujours habillé ? »** : chaque occurrence commence par une
question posée à l'enfant, lue à voix haute, dans la carte elle-même
(pas d'écran plein) : « Avant de partir : es-tu toujours habillé ? ».
« Oui » : la routine continue. « Non, je me rhabille » : « S'habiller »
réapparaît juste avant, tâches décochées, sans coffre, l'étoile restant
acquise ; « Se préparer à partir » reprend ensuite. La question est
omise quand « S'habiller » vient d'être fait juste avant (le matin).
*(Demandé par la parent ; forme en carte et réponse par l'enfant :
choix de conception, maquette écran 8.)*

**Heure d'une occurrence** : celle de la sortie moins 30 minutes. Elle
est visible dans la liste de l'enfant dès le matin, comme le reste de la
journée, mais ne s'active (« maintenant ») qu'à partir de cette heure,
comme toute routine qui a une heure. Une sortie sans heure (ajout ponctuel) donne une occurrence
sans heure, placée juste avant elle.

Plusieurs occurrences dans la journée : chacune a son propre état. La
deuxième repart de tâches **toutes décochées** (l'enfant remet ses
chaussures), sans passer par la parent, et se fait sans coffre ;
l'étoile gagnée la première fois reste acquise (une étoile n'est jamais
reprise). Le blocage de départ vérifie l'occurrence
placée avant **la sortie concernée**, pas seulement « la routine
validée ».

**Aujourd'hui aussi** : une sortie ajoutée, retirée ou sautée sur la
journée en cours, ou un moment au choix où l'enfant choisit une sortie,
ajoute ou retire l'occurrence en direct dans `etat.planning` (même
règle, appliquée à la liste du jour).

### 6. Migration (une fois, par appareil)

- **Trame** = la journée du lundi de la semaine type actuelle, sans ses
  activités ; « Se préparer à partir » en sort et reçoit l'option.
- **Activités** : jours et rythme repris tels quels (`quandDeLActivite`).
  Heure : celle commune à ses jours ; si elle diffère selon le jour, la
  plus fréquente (puis la plus tôt). Une activité sans heure reçoit
  provisoirement celle de l'élément qui la précède dans le lundi (ou de
  son premier jour). Dans les deux cas, elle est signalée dans l'aperçu
  pour que la parent choisisse l'heure.
- **Éléments présents certains jours seulement** (routine, repas, info,
  moment au choix hors lundi) et **heures différentes selon le jour**
  (la trame garde celle du lundi) : listés dans l'aperçu, rubrique
  « À regarder ».
- **Jours retouchés** (`planning_futur`) : convertis en différences par
  rapport à la nouvelle liste calculée.
- **Aujourd'hui** : inchangé.
- Sauvegarde de l'ancienne `semaine_type` sous une autre clé, pour
  revenir en arrière en cas de problème.

**Aperçu dans l'app** : à la première ouverture de l'onglet « Journée
type » après la mise à jour, un écran montre la trame proposée, les
activités avec leur heure, et la liste de ce qui demande son attention
(éléments de certains jours, heures choisies d'office). Rien ne bascule
avant « C'est bon » ; d'ici là, l'ancienne semaine type continue de
servir.

### 7. Correctif : retrouver « Nouveau chemin »

Le bouton existe mais la parent ne l'a pas trouvé. Quand le chemin est
terminé :

- la carte « Chemin et récompenses » de l'accueil parent l'annonce
  (« 🏁 Chemin terminé, à préparer ») et le point sur ⚙️ s'allume, comme
  pour une récompense à donner ;
- dans l'écran du chemin, le bloc « 🏁 Le chemin est terminé » et son
  bouton « Préparer un nouveau chemin » passent en tête, avant « À
  donner ». Les récompenses non données restent à donner.

## Laissé au constructeur

- Forme exacte du stockage des retouches et des clés `localStorage`.
- Découpage en étapes livrables (le correctif chemin peut partir seul).
- Wording des écrans, en suivant le ton existant.

## Documentation

Mettre à jour `docs/produit/fonctionnalites.md` (sections « Préparer le
planning » et « Chemin et récompenses ») à la livraison.
