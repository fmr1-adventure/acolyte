# Acolyte — Fonctionnalités

*Document vivant, tenu à jour au fil des sessions de développement à
chaque fonctionnalité livrée. Objectif : donner une vue d'ensemble claire
de ce que fait l'application, utilisable pour en parler (famille,
professionnels, futurs collaborateurs...) sans avoir à lire le code. Pour
le détail technique, voir [`app/README.md`](../../app/README.md) ; pour
les pistes à venir, voir la section « Prochaines pistes » du
[`README`](../../README.md) à la racine.*

## En une phrase

Acolyte est une application pour tablette qui aide un enfant à accomplir
ses routines du quotidien — se réveiller, s'habiller, se préparer, se
coucher... — en autonomie, sous la forme d'un petit jeu doux en pixel
art, sans avoir besoin de savoir lire.

## Pour qui, et pourquoi

Conçue au départ pour deux enfants TSA et TDAH, mais pas réservée à eux :
n'importe quelle famille peut configurer l'app pour son ou ses propres
enfants (cf. "Première configuration" ci-dessous). Chaque enfant a son
propre appareil (ce n'est pas un sélecteur de profil dans une même app
partagée) ; s'il y en a plusieurs, tous affichent la même application,
chacun avec son prénom, son avatar et ses routines. Trois contraintes
façonnent chaque écran :

- **Pas besoin de savoir lire** — tout est jouable à l'oreille (voix
  automatique à chaque étape, rejouable) et à l'image (pictogrammes,
  sprites, couleurs), jamais au texte seul.
- **L'enfant garde la main** — aucune étape n'est minutée par défaut
  (un minuteur ne s'affiche que si un parent l'a choisi, et l'enfant
  peut toujours demander de l'aide), aucune navigation n'est imposée de
  force ; quand quelque chose est verrouillé, l'app l'explique calmement
  plutôt que de bloquer sans raison.
- **Sur la tablette familiale, hors-ligne** — installée comme une
  vraie application (icône sur l'écran d'accueil), elle continue de
  fonctionner sans connexion internet une fois ouverte une première
  fois.

## Première configuration

Aucun prénom, avatar ou contenu de famille n'est intégré à l'application
: tout se configure directement dedans, sans jamais toucher au code. Au
tout premier lancement sur un appareil (ou en ajoutant un enfant
supplémentaire depuis l'espace parent), l'acolyte se présente d'abord à
l'enfant lui-même, en trois messages courts (dits à voix haute, chacun
rejouable) qu'il valide un par un d'un tap — « Bienvenue, je suis ton
acolyte... », « Mon rôle est de t'accompagner... », « J'ai besoin de
quelques informations sur toi » — avant qu'un court parcours ne demande le
prénom de l'enfant, sa date de naissance (jour, mois, année, sur trois
roulettes à faire défiler plutôt qu'à taper), si c'est un garçon ou une
fille, puis son avatar — coupe de cheveux, couleur de peau, de cheveux et
d'yeux, chacun avec un aperçu qui se met à jour au fur et à mesure des
choix — et enfin un code parent à définir (deux fois, comme un nouveau
mot de passe) — trois
routines de départ (s'habiller, se préparer à partir, aller se coucher)
sont aussitôt disponibles, avec un texte déjà personnalisé au prénom
choisi, et librement modifiables ensuite depuis l'espace parent. Rien
n'est envoyé où que ce soit : tout reste sur l'appareil.

## Le parcours d'une journée

### Le réveil

Le tout premier jour d'un enfant sur l'application, ce rituel est sauté
: l'acolyte vient déjà de se présenter pendant l'accueil (cf. « Première
configuration » ci-dessus), et on arrive directement à la liste de la
journée. Les jours suivants, avant l'heure du réveil, l'application
reste « endormie » : l'écran
montre l'avatar de l'enfant allongé de tout son long, yeux fermés, sous
sa couette — un fond sombre et volontairement sans décor, pour ne pas
être lumineux à cette heure — un bypass réservé aux parents permet de
l'ouvrir en cas de besoin exceptionnel. Une fois l'heure passée, un
simple tap sur cet écran
lance un petit rituel avant d'arriver dans sa chambre : « Bonjour
[prénom] » (réponse « Bonjour toi »), « As-tu bien dormi ? » (oui/non),
puis « Comment te sens-tu ? » avec un choix d'images (malade,
fatigué, en pleine forme, normal, triste, content). Le jour de son
anniversaire (calculé depuis sa date de naissance), ce premier message
devient « Bonjour [prénom] ! Joyeux anniversaire, tu as maintenant
[âge] ans ! » avec une icône de gâteau — le reste du rituel ne change
pas.

### La journée en une seule liste

L'écran principal de l'enfant **est sa journée**, dans l'ordre choisi
par les parents : routines, activités à la maison, sorties, séances et
repas, chacun avec sa couleur. En haut, une rangée de pictogrammes
rappelle ce qui est **déjà fait** ; en dessous, en grand, ce qu'on fait
**maintenant**, avec un gros bouton « C'est parti ▶ » ; puis ce qui vient
**après**, en moyen, et le reste **plus tard**, en petit. Seul
« maintenant » se lance : une chose à la fois — sauf les sorties, qui
ont leur propre bouton (voir plus bas). Toucher une autre carte
dit simplement son nom. Les repas sont des repères : ils s'affichent à
leur place mais ne se « font » pas. Un repas (ou une info) qui a une
heure passe tout seul dans « déjà fait » 15 minutes après cette heure :
à 16 h, la liste n'annonce plus le déjeuner de midi.

Quand une routine ou une activité est terminée, la liste avance toute
seule. Une routine ou une activité qui a une heure dans le planning
n'est jamais « maintenant » avant cette heure : elle attend plus tard
dans la liste, et ce qui n'a pas d'heure passe devant. À son heure, elle
reprend sa place. Le coucher attend son heure **et** son tour : il ne
passe jamais devant une routine ou une activité pas encore faite, même
en retard, prévue plus tard dans la soirée ou placée après lui dans la
liste — rien n'est sauté, seul un parent peut
passer une activité depuis l'espace parents. Quand il n'y a plus
rien d'autre à faire (le matin, une fois parti à l'école), la liste dit
« Rien à faire pour l'instant » et montre la suite de la journée.

**Une tablette jamais fermée.** L'app se remet d'elle-même à jour quand
on la retrouve : au changement de jour, elle repart du début (écran de
nuit, rituel du réveil, nouvelle journée) au lieu de garder l'écran, les
étoiles et l'avatar de la veille ; au retour au premier plan, la liste
est redessinée ; et une nouvelle version publiée s'installe dès que
l'enfant est sur sa liste, jamais au milieu d'une activité. Pendant une
activité, la petite bande de pictogrammes allume l'activité en cours.

**Voir demain, ou sa semaine.** Pour se projeter, l'enfant peut regarder
la suite, sans rien pouvoir y lancer. Par défaut, le soir, à l'heure où
« Aller se coucher » se débloque, un bouton « 🌅 Et demain ? » apparaît
en bas de sa liste, et aussi dans le coffre du soir, avant « Terminé ! ».
Il montre la journée de demain telle qu'elle sera vraiment (retouches
comprises), avec en tête les pictogrammes de ses sorties et activités, et
la voix la résume (« Demain, c'est mercredi. Le matin : l'école.
L'après-midi : la piscine. »). Les parents peuvent aussi choisir de ne
rien montrer, ou de montrer **sa semaine** : « 🗓️ Ma semaine » liste
alors les 7 prochains jours avec leurs pictogrammes, et chaque jour
s'ouvre et s'écoute comme demain.

**Partir à l'aventure.** Juste au-dessus de la prochaine sortie de la
liste, un gros bouton violet 🚗 « Partir à l'aventure » : l'enfant sait
qu'il part à l'aventure, et c'est le seul moyen de partir. Dès qu'il
est prêt, il peut partir, même si la sortie n'est pas encore
« maintenant » : la voix dit « On part à l'aventure ! » et l'écran « Les
sorties du jour » lui montre la sortie, qu'il touche pour partir. S'il
n'est pas prêt (« Se préparer à partir », placée avant la sortie, n'est
pas faite), la voix le rappelle et la carte de la routine clignote.

L'avatar de l'enfant, habillé progressivement au fil de ses tâches, et
une jauge d'étoiles restent en haut de l'écran.

### Tout s'écoute

L'enfant ne lit pas : sur chaque écran (la liste, une routine, une
activité, le trajet, l'arrivée, les récompenses), deux boutons, toujours
au même endroit en haut :

- **🔊** redit ce qu'on fait maintenant et ce qui vient après
  (« Maintenant : Lecture. Après : le dîner. ») — dans une routine, il
  redit la tâche en cours ;
- **🗓️🔊** lit toute la journée dans l'ordre (« C'est fait : … »,
  « Maintenant : … », « Après : … », « Ensuite : … »), et chaque élément
  **s'allume au moment où il est lu**. Un second appui arrête la
  lecture ; toute autre annonce aussi.

Sur les écrans d'activité, une bande de pictogrammes de la journée reste
visible sous le bandeau, l'élément en cours entouré : un repère
permanent de « où j'en suis ». Rien de tout ça sur l'écran de séance,
tenu par la praticienne, ni côté parents.

### Les activités à la maison

Lecture, temps calme, devoirs : une activité **à la maison** n'a pas de
trajet. Son écran montre son pictogramme, l'endroit (chambre, salon,
cuisine) et dit la phrase choisie par les parents (« On lit un livre,
bien installé dans le salon »). Un minuteur facultatif (10, 20 ou
30 minutes) se vide pendant l'activité, même quand on écoute la
journée ; à la fin, un carillon et « C'est l'heure ! Tu as fini ? ».
« J'ai fini » mène aux félicitations puis à un parent, qui valide avec
son code — avec une pièce dans un coffre si l'activité en donne une.

### Les infos et les moments au choix

Une **info** (« Maman vient te chercher ») se glisse dans la journée
comme un repère, en gris et en pointillés : rien à faire, elle se lit
telle quelle quand on écoute la journée. Un **moment au choix** (le
week-end : vélo, Lego ou lecture) propose 2 ou 3 idées préparées par les
parents : quand c'est son tour, l'enfant les entend, en touche une, puis
« C'est parti » lance l'activité choisie — sans attendre personne. Si
c'est une sortie, le bouton 🚗 apparaît au-dessus d'elle, et c'est lui
qui la lance.

### Les routines

Chaque routine (s'habiller, se préparer à partir, aller se coucher...)
est une suite de petites tâches à accomplir une par une, en glissant
une icône vers l'enfant — jamais plusieurs choses à la fois. Si plusieurs
enfants utilisent l'app, ils ont les mêmes routines de départ, dans le
même ordre — mais pas forcément les mêmes tâches à l'intérieur : selon
l'avatar choisi à la configuration, un enfant met une culotte, un haut et
une robe là où un autre met un caleçon, un t-shirt et un pantalon,
chacun avec l'avatar qui lui correspond. Une tâche sans geste à faire
sur l'avatar (ex. « Fais tes devoirs ») se valide simplement avec un
bouton « J'ai fini ». Deux tâches ont un traitement particulier :

- **Le brossage des dents** est un mini-jeu avec un minuteur qui
  avance tout seul, sans rien à taper pendant le geste — les mains
  restent libres pour la vraie brosse à dents.
- **L'histoire du soir** ouvre un écran dédié (image + texte), et
  c'est le parent, présent pour la lecture, qui valide la fin de
  l'étape — pas l'enfant.

La routine du coucher se débloque à l'heure prévue dans le planning
(18 h si aucune heure n'est réglée), indépendamment des autres routines : un enfant qui n'a rien fait d'autre de la journée
peut toujours aller se coucher normalement.

Si l'application est quittée en pleine activité (tablette mise en
veille, app fermée), elle **reprend là où on en était** à la
réouverture — même routine, même étape de sortie, même minuteur d'une
activité à la maison — plutôt que de revenir à la liste.

### Le minuteur visuel

Un parent peut ajouter un minuteur à une tâche (ex. 10 minutes pour
les devoirs) ou à une routine entière. Il s'affiche directement sur
l'écran de la routine, à côté de la consigne, sans empêcher de faire
glisser les icônes — au choix sous forme de jauge qui se vide ou de
cadran qui rétrécit, pour voir le temps passer plutôt que lire des
chiffres. Un bouton 🆘 « Besoin d'aide » reste toujours visible.

Si le temps est écoulé et que la tâche n'est pas finie, l'app demande
d'abord « As-tu besoin d'aide ? ». Si l'enfant répond non, un
deuxième temps plus court lui est laissé ; s'il est à nouveau écoulé
(ou si l'enfant a demandé de l'aide), l'écran attend un parent, qui
débloque avec son code — et le minuteur repart pour une nouvelle
chance. Ces alertes peuvent être désactivées : le minuteur devient
alors un simple repère visuel qui s'arrête à zéro.

### La validation par un parent

Une routine terminée déclenche des félicitations, puis un appel à un
parent : code à 4 chiffres, écran de relecture où chaque tâche peut
être décochée si besoin, puis validation — qui déverrouille le coffre
de la routine plutôt que de donner l'étoile directement. Le coffre
apparaît fermé (badge « FERMÉ »), toujours sous la forme d'un coffre :
c'est l'enfant qui appuie dessus pour l'ouvrir, et c'est ce geste-là qui
fait sortir l'étoile elle-même (pas un cadeau générique) et remplit la
jauge du jour.

Une étoile n'est jamais reprise : une routine qui se refait dans la
journée (se rhabiller, remettre ses chaussures) se valide de la même
façon, mais sans coffre — son étoile est déjà acquise.

### Les récompenses : des étoiles aux pièces, des pièces au chemin

**Une étoile n'est jamais reprise.** Chaque routine faite dans la journée
donne son étoile (une fois par jour, même si la routine se refait),
comptée en « étoiles d'aujourd'hui » en haut de la liste.

**Le soir, les étoiles du jour.** Après « Aller se coucher », un coffre
s'ouvre et montre le nombre d'étoiles gagnées dans la journée : c'est le
moment de la récompense. « Terminé ! » endort l'application. Les étoiles
sont mises de côté : elles ne remplissent la jauge que le lendemain
matin.

**Le matin, la jauge se remplit.** À partir de 8 h 30 (heure réglable),
une carte « Ce matin » apparaît en haut de la liste (jamais au milieu
d'une activité) : l'enfant appuie sur « Ajouter mes étoiles » et les
voit entrer une à une dans la jauge, avec un petit « ding » de plus en
plus aigu. À 20 étoiles (réglable), la jauge pleine scintille et devient
une **pièce** (« ting-ting », puis la voix) ; les étoiles en trop
repartent dans la jauge. S'il n'ouvre pas l'app un jour, les étoiles
s'additionnent et l'attendent.

**La pièce Acolyte** est un dessin original en pixel art : une pièce
d'or épaisse avec le « A » d'Acolyte gravé, qui tourne sur elle-même en
sortant du coffre. Les sorties (et, en option, les activités à la
maison) en donnent aussi directement.

**Le chemin.** Les pièces gagnées attendent d'être posées sur « Mon
chemin » (ouvert depuis la jauge) : une route qui serpente du départ
jusqu'à la récompense finale, bordée de quelques arbres, avec un rond par
pièce. L'enfant fait glisser chaque pièce **à la main** jusqu'au rond qui
brille : elle s'y pose avec un petit clic et une vibration ; lâchée
ailleurs, elle revient toute seule. Certaines cases portent une
récompense (choisir le dessert, un tour au parc…) : y arriver déclenche
une petite fanfare et une fête, dite à voix haute. La récompense est
ensuite donnée dans la vraie vie par un parent.

### Les sorties

Une sortie programmée (ex. le magasin de bricolage, une séance chez une
praticienne, l'école) se fait en voiture, à vélo ou à pied — le texte
du trajet et la scène suivent — et se joue en deux temps : le trajet (avec sa propre
petite scène) puis l'arrivée, avant de rentrer à la maison — chaque
étape confirmée par un parent. Une sortie peut rapporter des pièces,
une monnaie à part des étoiles, qui ne repart jamais à zéro d'un jour
sur l'autre. Comme pour les routines, la pièce sort d'un coffre :
le parent le déverrouille en confirmant le retour, et c'est l'enfant
qui l'ouvre.

Quand deux sorties se suivent directement dans le planning du jour (ex.
deux visites chez une praticienne à la suite, sans repas ni routine
entre les deux), le trajet qui suit la première ne raconte pas un retour
à la maison qui n'a pas lieu : il annonce directement la sortie suivante.

**Se préparer avant chaque sortie.** « Se préparer à partir » n'est pas
une routine de tous les jours : elle se place toute seule 30 minutes
avant chaque sortie (une seule fois quand deux sorties se suivent), et
seulement s'il y a une sortie. Elle se voit dès le matin dans la liste,
mais ne devient « maintenant » qu'à son heure. Elle commence par une
question, lue à voix haute : « Avant de partir : es-tu toujours
habillé ? ». « Oui, je suis habillé » : on continue. « Non, je me
rhabille » : « S'habiller » revient juste avant, puis la préparation
reprend. La deuxième préparation de la journée repart de zéro, sans
coffre, et l'étoile déjà gagnée reste acquise. On ne part pas tant que
la préparation de **cette** sortie n'est pas faite. Une sortie ajoutée,
retirée ou sautée dans la journée, ou choisie dans un moment au choix,
ajoute ou retire sa préparation aussitôt. Côté parent, n'importe quelle
routine peut devenir « Avant chaque sortie » (une case dans sa fiche).

Certaines sorties peuvent être propres à un enfant (une praticienne qu'il
est seul à voir), d'autres communes à plusieurs — comme l'école.

Une séance chez une praticienne suit un déroulé à part, une fois sur
place : c'est elle, avec le code, qui démarre la séance et garde
l'appareil pendant qu'elle a lieu ; l'enfant n'a plus la main à partir
de ce moment-là. À la fin, toujours avec le code, elle note comment ça
s'est passé (une note en étoiles obligatoire, une appréciation écrite
optionnelle) avant que le trajet retour ne commence. Cette note est
réservée aux parents — jamais visible dans un écran accessible à
l'enfant — et se retrouve dans un écran dédié de l'espace parent,
« Notes des séances », en plus de l'historique du jour où elle a eu
lieu.

### Préparer une journée (côté parents)

Depuis l'espace parent, chaque journée (aujourd'hui, un jour à venir ou
la journée type) s'ouvre dans le même éditeur : les routines,
activités et repas dans l'ordre, avec une couleur propre à chaque nature
— réorganiser, ajouter, retirer. Pour réorganiser, un parent attrape un
élément par sa poignée ⠿ et le fait glisser, au doigt ou à la souris : les
autres s'écartent pour montrer où il va se poser, et le nouvel ordre est
gardé dès qu'on le lâche (les flèches ▲▼ restent là pour un petit pas).
C'est l'ordre choisi qui compte : la liste ne se trie jamais toute seule.
Seule exception, quand un parent donne une heure à un élément et que
cette heure ne colle pas avec sa place (une activité ajoutée en fin de
journée puis mise à 10 h), l'élément rejoint sa place parmi les heures ;
ailleurs, rien ne bouge. Pour aujourd'hui, l'éditeur montre le même
« maintenant » que la liste de l'enfant, et ce qui est déjà fait
est coché, et un parent peut **sauter** un élément (une sortie annulée)
sans le retirer : il disparaît de la liste de l'enfant et se reprend d'un
appui. À l'inverse, si l'enfant a oublié de cocher (ou si la tablette
était déchargée), un parent **valide** l'élément d'un appui long sur ✓ :
une routine compte comme faite et donne son étoile ; une activité qui
rapporte une pièce laisse un **coffre** en haut de la liste de l'enfant
(« 🎁 Un coffre t'attend »), qu'il ouvre lui-même pour recevoir sa pièce
et la poser sur son chemin. Tant qu'il ne l'a pas ouvert, le coffre reste
là, même les jours suivants, et la pièce ne compte pas. Le coucher, lui,
reste à l'enfant. Un parent peut aussi régler une heure pour un ou plusieurs
moments : affichée sur la carte de l'enfant, jamais lue à voix haute.
Pour une routine ou une activité, l'heure compte : elle n'apparaît pas
comme « maintenant » avant cette heure. Pour un repas ou une info, elle
dit quand il passe : 15 minutes après, il n'est plus annoncé. Pour ajouter
plusieurs éléments d'un coup, un parent peut aussi taper (ou dicter, au
micro) une phrase comme « vélo 15h, goûter chez mamie 17h » : l'app
reconnaît les heures et propose les activités correspondantes, à
confirmer une par une.

## L'espace parent

Protégé par un code, accessible en permanence depuis un bouton
discret, directement connecté à ce que voit l'enfant (rien à
synchroniser séparément). Son accueil tient en **cinq entrées** :
**le planning** et **relancer une routine** (la journée), **la
bibliothèque** (activités, routines, entourage, en trois onglets), **le
chemin et les récompenses**, et **les journées et séances** (le suivi,
en deux onglets). Les réglages, rarement utiles, sont deux petits
boutons en bas : **code parent** et **cet appareil**.

- **Préparer le planning**, en deux onglets (il s'ouvre sur « Prochains
  jours ») :
  - **Prochains jours** — aujourd'hui et les deux semaines qui suivent,
    regroupés par semaine, pour les exceptions. Chaque jour montre d'un
    coup d'œil ce qu'il contient (les icônes de ses activités, moments
    au choix et infos). Un jour qu'on modifie (une sortie en plus, un
    rendez-vous déplacé) devient « modifié » et dit ce qui change par
    rapport à d'habitude (« + Anniversaire, 18:00 », « − La piscine »,
    ou « Ordre ou heures changés »). Il ne garde que ces différences :
    si la journée type ou l'heure d'une activité change ensuite, il suit
    le changement et garde ses retouches. Les autres restent « comme
    d'hab. ». Les préparations placées toutes seules y portent la mention
    « automatique » et se sautent pour ce jour-là d'un appui (⏭).
  - **Journée type** — une seule journée pour tous les jours, week-end
    compris : les routines et les repas, avec leurs heures. Dessous, ce
    qui s'y ajoute tout seul : les routines **« Avant chaque sortie »**,
    et les **activités qui reviennent**, chacune avec ses jours et son
    heure (la toucher ouvre sa fiche). Chaque journée de l'enfant se
    prépare toute seule à partir de là. La première fois, un aperçu
    montre ce que l'app a repris de l'ancienne semaine type (avec ce qui
    demande un coup d'œil : un élément qui n'était pas tous les jours,
    une heure qui changeait selon le jour) : rien ne change avant
    « C'est bon ✓ ». D'ici là, l'ancienne semaine type reste modifiable
    depuis l'aperçu.
  - En bas de « Prochains jours », **ce que l'enfant voit à l'avance** :
    rien, demain le soir (par défaut), ou sa semaine.
- **Quand une activité revient** — toucher une activité dans la
  bibliothèque (ou dans la journée type) ouvre sa fiche : on y coche
  ses jours, **son heure** (une seule, obligatoire dès qu'un jour est
  coché) et son rythme, **chaque
  semaine** ou **une semaine sur deux** (en choisissant la première
  fois). Les cinq prochaines dates s'affichent, marquées « oui » ou
  « pas cette fois », et une phrase résume le tout (« Un mardi sur deux
  à 17:15. Première fois : mar. 10 nov. »). Chaque jour concerné, l'app
  place l'activité toute seule à son heure. Changer l'heure un jour
  précis (dans « Prochains jours ») ne touche ni la fiche ni les autres
  jours ; la fiche l'indique (« oui · 18:00 ce jour-là »). Aujourd'hui,
  déjà préparé, ne change pas : la fiche le signale. Une activité
  créée depuis la bibliothèque ouvre aussitôt sa fiche.

  Depuis n'importe quel jour en cours de préparation, on peut créer
  directement une **nouvelle sortie**, une **activité à la maison** ou une
  **nouvelle séance** (on choisit alors avec qui, dans « Mon
  entourage ») : elle est ajoutée au jour qu'on prépare, sans passer par
  la bibliothèque. On y ajoute aussi une **info** ou un **moment au
  choix**.
- **Relancer une routine** si la situation a changé (ex. l'enfant
  s'est redéshabillé après coup) : les tâches décochées sont à refaire
  et la routine redevient « maintenant » dans la liste — l'étoile
  gagnée, elle, reste acquise.
- **Journées et séances**, en deux onglets :
  - **Journées** — chaque jour archivé avec ses étoiles, ses routines
    faites, et **les réponses du réveil** (sommeil, humeur).
  - **Séances** — toutes les notes laissées par les praticiennes, les
    plus récentes d'abord, sans avoir à les chercher jour par jour dans
    l'historique.
- **Changer le code parent.**
- **Créer et modifier des activités et des routines sur mesure**, sans
  toucher au code — y compris les routines de départ (S'habiller...),
  pas seulement celles créées après coup. Pour chaque tâche : une icône
  à glisser vers l'avatar ou un simple bouton « J'ai fini », et un
  minuteur optionnel. L'icône se choisit dans un
  large choix d'emoji qu'on retrouve en tapant un mot (« vélo », « chat »,
  « pizza »...), plutôt que dans une petite liste figée.
- **Mon entourage** — un petit carnet des personnes autour de l'enfant,
  vide au départ, à remplir au fil des besoins (famille proche,
  praticiennes...) avec un nom, une icône et un rôle. Sert à associer en
  option des personnes à une activité ou une routine sur mesure et à voir
  « avec qui » directement sur « Ma journée ».
- **Chemin et récompenses** — ce qui est **à donner** (une récompense
  atteinte sur le chemin attend qu'un parent coche « Je l'ai donnée » ; un
  petit point sur ⚙️ le rappelle), les réglages (étoiles par pièce, nombre
  de cases, heure de découverte des étoiles, sons doux, arcade ou coupés),
  l'état de la jauge, une estimation du rythme (« environ une pièce tous
  les 7 jours… ») et les récompenses elles-mêmes (case, pictogramme, nom).
  Quand le chemin est au bout, ça se voit tout de suite : la carte de
  l'accueil parent l'annonce (« 🏁 Chemin terminé : à préparer »), le
  petit point s'allume sur ⚙️, et l'écran s'ouvre sur « Préparer un
  nouveau chemin », même si toutes les récompenses n'ont pas encore été
  données. Les pièces ne sont jamais perdues.
- **Cet appareil** — indique quel profil cet appareil affiche, pour le
  configurer une bonne fois pour toutes, ou pour ajouter un enfant
  supplémentaire (« + Nouvel enfant », cf. "Première configuration"
  ci-dessus). En bas, un **journal technique** note les démarrages, les
  rechargements et les erreurs de l'appareil : en cas de souci, une photo
  de cet écran aide à comprendre ce qui s'est passé.

## Les téléphones des parents

La tablette reste l'appareil de l'enfant et celui qui fait foi. Les
téléphones des parents peuvent s'y relier pour voir et régler **tout
l'espace parent** à distance : préparer le planning, relancer une
routine, changer une récompense, lire les journées et les séances.

- **Relier un téléphone** — sur la tablette, Cet appareil →
  **Téléphones des parents** → **Relier un téléphone** affiche un QR
  code. Sur le téléphone, on installe d'abord l'app sur l'écran
  d'accueil, puis **Relier à une tablette** et on scanne le QR code. Le
  lien peut aussi se copier-coller.
- **Le code parent est demandé sur le téléphone aussi**, à chaque
  ouverture et à chaque retour sur l'app, au cas où l'enfant s'en
  empare.
- **La tablette décide.** Une modification faite sur un téléphone part
  vers la tablette, qui l'applique. Tant qu'elle ne l'a pas reçue, le
  téléphone affiche « en attente de la tablette ». Si le même réglage a
  changé entre-temps sur la tablette, le téléphone remet la valeur de la
  tablette et l'explique : « Ce réglage a changé sur la tablette
  entre-temps, refais ta modification ». La tablette n'attend jamais le
  réseau et ne montre jamais d'erreur à l'enfant.
- **Valider un oubli depuis le téléphone passe par la tablette** : un
  appui long sur ✓ dans « Ma journée » lui demande de valider l'élément,
  qui reste « en attente de la tablette » jusqu'à sa réponse. Si la
  journée a changé entre-temps (l'enfant l'a fait, ou minuit est passé),
  le téléphone l'explique : « La tablette n'a pas pu valider : la journée
  a changé entre-temps. »
- **Avant le réveil**, la journée du jour se prépare depuis le téléphone
  comme un jour à venir ; une fois l'enfant réveillé, on modifie
  directement la journée en cours.
- **🆘** — quand l'enfant demande de l'aide sur la tablette, les
  téléphones reliés reçoivent une notification (« 🆘 … a besoin d'aide »,
  avec la routine). La toucher ouvre l'app sur le code parent. Il faut
  avoir touché **Activer les alertes** une fois sur le téléphone.
- **Sauvegarde depuis un téléphone** — si la tablette est perdue ou
  cassée, un téléphone relié exporte une sauvegarde complète
  (**Exporter une sauvegarde**), à importer sur la nouvelle tablette.
  Il faut le faire **avant** de relier ce téléphone à une autre tablette.
- **Délier un téléphone** efface sa copie ; **Changer la clé de la
  famille**, sur la tablette, délie tous les téléphones d'un coup.

Tout ce qui passe par internet est **chiffré sur la tablette et sur les
téléphones** : le serveur relais (hébergé en Europe) ne transporte que
des paquets qu'il ne peut pas lire, sans prénom ni contenu en clair.

## En bref, côté technique

Installée une fois sur la tablette, l'application continue de
fonctionner **sans connexion internet**. Pas de compte à créer. Sans
téléphone relié, rien n'est envoyé à un serveur : tout reste sur la
tablette. Avec des téléphones reliés, seuls des paquets chiffrés de bout
en bout transitent par le relais (cf. « Les téléphones des parents »).
Si l'app ne peut vraiment pas se charger (ni copie sur la tablette, ni connexion), elle
affiche « Acolyte n'arrive pas à se charger » avec un bouton
« Réessayer », jamais un écran noir.

## Et ensuite

Toujours en développement actif. Pistes : des réglages sensoriels
propres à chaque enfant (contraste, mouvement, débit de la voix), de
vrais décors de pièces, des notes libres dans le planning, le mode de
transport avec de vrais décors (vélo, à pied), une animation plus riche
des étoiles qui deviennent une pièce, et une période « vacances » qui
retire l'école sur plusieurs jours d'un coup.
