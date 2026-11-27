# Acolyte — jeu pixel art de routines pour enfants (TSA/TDAH)

**Essayer l'app :** https://fmr1-adventure.github.io/acolyte/ — à ouvrir de
préférence sur une tablette. Tout ce qui y est saisi (prénom, avatar,
routines...) reste sur l'appareil. Seule exception, si on relie les
téléphones des parents : des paquets chiffrés de bout en bout, que le
serveur relais ne peut pas lire.

## Contexte du projet

Application pour aider un ou plusieurs enfants — TSA et/ou TDAH à
l'origine du projet, mais pas seulement — à accomplir leurs routines
quotidiennes en autonomie, du réveil au coucher. Le planning visuel de
la journée et un jeu de vie en pixel art sont fusionnés en un seul
objet : la journée est la carte, les lieux sont les niveaux, les
routines sont des phases d'action (on doit faire quelque chose), les
trajets/attentes sont des phases sans pression (on n'a rien à faire).
Chaque enfant a son propre prénom, son propre avatar et ses propres
routines, configurés directement dans l'app (aucune information de
famille n'est codée en dur) — voir "Adapter à ta famille" plus bas.

**Appareil cible :** une tablette Android déjà possédée par la famille.
App web autonome, sans build, installée depuis le navigateur (Chrome,
Firefox... → "Ajouter à l'écran d'accueil"), fonctionnant **hors-ligne**.

**Contrainte structurante :** les enfants ne savent pas forcément lire.
Chaque écran doit être jouable à l'oreille et à l'image — le texte n'est
jamais porteur d'information seul.

## Ce que fait l'app

Vue d'ensemble non technique, tenue à jour :
[`docs/produit/fonctionnalites.md`](docs/produit/fonctionnalites.md).
Détail technique : [`app/README.md`](app/README.md). En bref :

- **Première configuration** sur chaque appareil : prénom, garçon ou
  fille, avatar personnalisé (coupe, couleur de peau, de cheveux et
  d'yeux), code parent. Trois routines de départ sont créées
  ("S'habiller", "Se préparer à partir", "Aller se coucher").
- **Réveil** : écran endormi avant l'heure, puis petit rituel (bonjour,
  sommeil, humeur).
- **La journée en une seule liste** : déjà fait, **maintenant** (seul
  élément qui se lance), après, plus tard — routines, activités, sorties
  et repas dans l'ordre choisi par les parents. Une routine ou une
  activité qui a une heure dans le planning n'est jamais « maintenant »
  avant cette heure ; le coucher attend son heure et que tout le reste
  de la journée soit fait — rien n'est sauté (« Rien à faire pour
  l'instant » s'il ne reste que lui avant son heure). Un repas ou une
  info qui a une heure passe tout seul dans « déjà fait » 15 minutes
  après.
- **Tout s'écoute** : sur chaque écran, 🔊 redit le moment présent et la
  suite, 🗓️🔊 lit toute la journée en allumant chaque élément au moment
  où il est lu.
- **Routines** : une suite de tâches, une à la fois, validées en glissant
  une icône vers l'avatar qui s'habille au fur et à mesure. Mini-jeu pour
  le brossage des dents, écran dédié pour l'histoire du soir. Le coucher
  se débloque à l'heure du planning (18 h par défaut).
- **Minuteur visuel** (optionnel) sur une tâche ou une routine entière,
  en jauge ou en cadran, avec un bouton 🆘 « Besoin d'aide » et une
  alerte au parent si l'enfant reste bloqué.
- **Validation par un parent** (code, relecture/correction), puis
  l'enfant ouvre lui-même un coffre qui lui donne son étoile.
- **Récompenses** : après « Aller se coucher », un coffre montre les
  étoiles du jour ; elles remplissent le lendemain matin, à 8 h 30, une
  jauge qui donne une pièce toutes les 20 étoiles ; l'enfant pose ses pièces à la
  main sur un chemin bordé de récompenses, que les parents règlent et
  marquent « données ». Un chemin terminé s'annonce dans l'espace parent,
  qui en prépare un nouveau. La pièce Acolyte est un dessin original en pixel art.
- **Activités à la maison** (lecture, temps calme...) : une consigne dite
  par l'acolyte, l'endroit, un minuteur facultatif.
- **Infos et moments au choix** : « Maman vient te chercher » se lit
  dans la journée ; un moment au choix laisse l'enfant choisir parmi 2 ou
  3 idées préparées par les parents.
- **Sorties** (école, courses, séance chez une praticienne...), en
  voiture, à vélo ou à pied : un gros bouton 🚗 « Partir à l'aventure »
  au-dessus de la prochaine sortie (« On part à l'aventure ! », dès que
  l'enfant est prêt), puis trajet et arrivée, avec un déroulé à part
  pour les séances (la praticienne démarre la séance et laisse une note
  réservée aux parents). « Se préparer à partir » se place toute seule
  30 minutes avant chaque sortie et commence par « es-tu toujours
  habillé ? » ; on ne part pas tant que la préparation de cette sortie
  n'est pas faite.
- **Préparer une journée** (côté parents) : réordonner en faisant glisser
  les éléments (au doigt ou à la souris, l'emplacement d'arrivée est
  montré), ajouter, retirer ou sauter un élément, ajout rapide par phrase
  tapée ou dictée. Un élément à qui l'on donne une heure qui ne colle pas
  avec sa place rejoint sa place parmi les heures. Pour aujourd'hui,
  l'éditeur montre le même « maintenant » que la liste de l'enfant.
- **Un oubli se rattrape** : si l'enfant a oublié de cocher (ou si la
  tablette était déchargée), un parent valide l'élément d'un appui long.
  Une routine donne son étoile ; une activité qui rapporte une pièce
  laisse un coffre « 🎁 Un coffre t'attend » que l'enfant ouvre lui-même,
  même les jours suivants — la pièce ne compte qu'une fois découverte.
- **Voir demain** : le soir, « Et demain ? » montre et lit la journée du
  lendemain, pour se projeter ; les parents peuvent montrer plutôt toute
  la semaine, ou rien.
- **Journée type** : une seule journée pour tous les jours (routines et
  repas), où les activités qui reviennent se placent toutes seules à leur
  heure. Les exceptions se règlent sur les deux semaines à venir, où
  chaque jour dit ce qu'il contient et ce qui change (« + Anniversaire,
  18:00 », « − La piscine ») et ne garde que ces différences : il suit
  ensuite les changements de la journée type. Une sortie ou une séance se
  crée directement depuis le jour qu'on prépare, comme une activité à la
  maison.
- **Quand une activité revient** : sa fiche règle ses jours, son heure et
  son rythme, **chaque semaine** ou **une semaine sur deux** (avec la
  première fois et les prochaines dates à vérifier d'un coup d'œil).
- **Espace parent** (code), en cinq entrées : le planning, relancer une
  routine, la bibliothèque (activités, routines, entourage, en onglets),
  le chemin et les récompenses (avec ce qui est à donner), les journées et
  séances (historique et notes des praticiennes). Les réglages tiennent
  en deux petits boutons : code parent, et cet appareil (profils et
  journal technique, utile pour comprendre un souci après coup).
- **Téléphones des parents** : reliés à la tablette par un QR code, ils
  voient et règlent tout l'espace parent (derrière le même code),
  reçoivent une notification quand l'enfant appuie sur 🆘, et peuvent
  exporter une sauvegarde si la tablette est perdue. La tablette reste
  celle qui décide ; tout est chiffré de bout en bout.
- **Reprise automatique** : quittée en pleine routine ou sortie, l'app
  rouvre là où on en était plutôt que de revenir à la liste. Sur une
  tablette jamais fermée, elle repart d'elle-même au changement de jour
  (écran de nuit, réveil, nouvelle journée) et installe une nouvelle
  version dès que l'enfant est sur sa liste.

## D'où vient ce projet (historique)

1. Premières explorations (boutons électroniques, liseuse recyclée)
   écartées — voir `docs/legacy/` pour le tout premier prototype
   (prénoms fictifs), qui documentait ces décisions.
2. **Handoff de design complet** reçu et versionné dans
   [`docs/design-handoff/`](docs/design-handoff/README.md) : bible
   d'univers, 12 maquettes d'écran, calibrage sensoriel, tokens de
   couleur/typo, modèle de données. Il porte l'ancien nom de travail du
   projet, "Dayrise". C'est la référence d'intention — **à lire avant
   toute décision de design ou de flux**.
3. Le prototype a ensuite été utilisé au quotidien par les deux premiers
   enfants pour qui il a été conçu. Leurs retours ont fait évoluer le
   parcours et le modèle de données au-delà du handoff initial ; ces
   décisions produit propres au projet sont versionnées dans
   [`docs/produit/`](docs/produit/concept.md), distinctes du handoff
   (figé).
4. Le projet a été rendu générique pour pouvoir être partagé : plus
   aucun prénom, avatar ou contenu de famille dans le code, tout se
   configure dans l'app.

## Où en est le projet

### Prototype fonctionnel (`app/`) — priorité actuelle

Tout le parcours décrit plus haut est jouable et utilisé en conditions
réelles. L'avatar utilise de vrais sprites pixel art (calques révélés au
fil des tâches) ; les autres décors restent simples (dégradés, formes
CSS, emoji, quelques scènes illustrées pour le trajet et l'histoire du
soir).

### Exploration de direction artistique (`scripts/`, `assets/`)

En parallèle, exploration de sprites et décors plus détaillés :
- génération procédurale (Python/Pillow) — voir `scripts/generate_*.py`
  (c'est ce générateur qui produit les sprites de l'avatar utilisés par
  l'app, dans `app/assets/avatar/`)
- intégration d'assets sous licence libre (packs Bitglow, pièces vue du
  dessus) — voir `scripts/extract_sprites.py` et
  `scripts/compose_room_from_assets.py`. Les packs eux-mêmes ne sont pas
  versionnés (licence qui interdit leur redistribution), à télécharger
  dans `assets/external/` pour lancer ces scripts.

Les décors de pièces issus de cette exploration ne sont pas encore
reliés à l'app — seul l'avatar l'est.

### Prochaines pistes

- Calibrage sensoriel par enfant (contraste, densité, mouvement, débit
  vocal).
- Vrais décors de pièces dans l'app.
- Récompense de fin de journée différenciée selon les étoiles gagnées.
- Reprendre la famille sur une nouvelle tablette (perdue ou cassée) sans
  passer par un fichier de sauvegarde.

## Structure du dépôt

```
acolyte/
├── README.md                     ce fichier
├── .github/workflows/deploy.yml  publication de app/ sur GitHub Pages à chaque push sur main
├── app/                          l'application (voir app/README.md)
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── semaine.js, trame.js,     logique pure du planning (semaine type, journée type),
│   │   journee.js, recompenses.js   de la liste du jour et des récompenses, testée par tests/
│   ├── sw.js                     service worker : fonctionnement hors-ligne
│   ├── manifest.json             installation sur l'écran d'accueil
│   └── assets/
│       ├── avatar/               sprites de l'avatar (dont perso/ : toutes les combinaisons coupe/peau/cheveux/yeux)
│       ├── icons/                icônes de l'app
│       └── scenes/               images de scène (trajet, histoire du soir)
├── docs/
│   ├── design-handoff/           référence de design reçue (figée, à lire avant toute décision de flux/UI)
│   ├── produit/                  décisions produit (concept, parcours, modèle de données) + fonctionnalites.md (vue d'ensemble tenue à jour)
│   └── legacy/                   tout premier prototype (prénoms fictifs), conservé pour mémoire
├── serveur/                      relais de synchro tablette ↔ téléphones (Cloudflare Worker, voir serveur/README.md)
├── tests/                        tests sans navigateur : node --test tests/*.test.js
├── scripts/                      génération procédurale + extraction de sprites (Python/Pillow)
└── assets/
    └── generated/                sorties des scripts (sprites, aperçus) — pas de travail manuel dedans
```

## Gestion des branches

Une fois l'app installée sur les tablettes de vos enfants, ils l'utilisent
tous les jours : le dépôt distingue donc une branche stable de ce qu'ils
ont réellement sous les mains d'une branche de travail.

- **`main`** — version stable, celle qui est publiée et installée sur
  les tablettes. On n'y touche pas directement.
- **`dev`** — branche de développement, où se fait tout le travail en
  cours.

Workflow :

1. Le travail se fait sur `dev` (ou une branche dédiée créée depuis
   `dev` pour un chantier précis, fusionnée dans `dev` une fois prête).
2. Une fois un changement testé et jugé prêt, fusionner `dev` dans
   `main` (de préférence via une pull request, pour relire avant).
3. Pousser `main` déclenche automatiquement la publication de `app/` sur
   GitHub Pages (cf. "Déploiement" ci-dessous) — c'est ce qui rend le
   changement réellement disponible pour les tablettes.

## Déploiement

- **Dépôt** : le tien, une fois ce projet forké.
- **App en ligne** : active GitHub Pages sur ton dépôt (Settings → Pages
  → Source : GitHub Actions) — `.github/workflows/deploy.yml` publie
  automatiquement `app/` à chaque push sur `main`, sur l'URL
  `https://<ton-compte>.github.io/<ton-dépôt>/`.
- **Installation sur la tablette d'un enfant** : ouvrir cette URL une
  fois dans le navigateur, puis "Ajouter à l'écran d'accueil". Un
  service worker (`app/sw.js`) met ensuite l'app en cache : elle
  continue de fonctionner **hors-ligne**, sans dépendre d'aucun serveur
  (ni GitHub, ni la machine utilisée pour développer) — voir
  `app/README.md` pour le détail technique. La première configuration
  doit se faire avec une connexion internet. Si l'app ne peut vraiment
  pas se charger (ni copie sur la tablette, ni connexion), elle affiche
  un bouton « Réessayer » plutôt qu'un écran noir.
- **Mises à jour** : la tablette récupère la nouvelle version en tâche
  de fond quand elle est connectée ; elle s'affiche à une ouverture
  suivante de l'app (pas forcément la toute prochaine).
- **Les données restent attachées à l'adresse** : pièces, historique et
  réglages sont stockés par le navigateur pour cette URL précise. Changer
  d'adresse (renommer le dépôt, changer de compte) ou de navigateur
  repart d'une app vide.

## Adapter à ta famille

Aucune information de famille n'est codée en dur : ni prénom, ni avatar,
ni praticien·ne, ni activité. Pour installer ce projet pour tes propres
enfants :

1. **Fork** ce dépôt sur ton compte GitHub (bouton "Fork" en haut de la
   page du dépôt).
2. **Active GitHub Pages** sur ton fork (Settings → Pages → Source :
   GitHub Actions) — le premier push sur `main` déclenche `deploy.yml` et
   publie `app/` sur ton URL `https://<ton-compte>.github.io/<ton-dépôt>/`.
3. Sur la tablette de chaque enfant, ouvre cette URL une fois, puis
   "Ajouter à l'écran d'accueil" (cf. "Déploiement" ci-dessus).
4. **Premier lancement** : l'app demande le prénom de l'enfant, s'il
   s'agit d'un garçon ou d'une fille, puis de composer son avatar (coupe
   de cheveux, couleur de peau, de cheveux et d'yeux), et enfin un code
   parent à 4 chiffres (à saisir deux fois). Ça crée le profil de cet
   appareil, avec trois routines de départ aussitôt modifiables. Chaque
   enfant a son propre appareil : répète cette étape sur chaque
   tablette.
5. Depuis l'espace parent (icône ⚙️ discrète en haut, code demandé),
   personnalise ensuite : les tâches de chaque routine (et leur
   minuteur éventuel), les activités/sorties (dont une visite chez une
   praticienne, si besoin — "+ Nouvelle activité"), l'entourage
   ("+ Nouvelle personne"), la journée type et les prochains jours
   ("Planning"), ou ajoute un 2ᵉ enfant
   sur le même appareil ("Cet appareil" → "+ Nouvel enfant") si jamais
   deux enfants partagent exceptionnellement une tablette.

6. **Téléphones des parents** (facultatif) : la synchro passe par un
   serveur relais. Celui du projet ne sert que l'adresse officielle de
   l'app ; sur un fork, il faut publier le sien (gratuit sur Cloudflare,
   voir `serveur/README.md`) et y renseigner son adresse. Sans ça, l'app
   marche exactement pareil, sans téléphones.

Rien de tout ça ne touche au code : tout est stocké sur l'appareil
(`localStorage`), jamais envoyé au dépôt Git ni, sans téléphone relié, à un serveur — voir
`app/README.md` ("État et persistance") pour le détail technique. Éditer
`app.js` reste utile pour des changements plus profonds (nouveaux
vêtements, nouveau type d'écran...) mais n'est pas nécessaire pour
l'usage courant.
