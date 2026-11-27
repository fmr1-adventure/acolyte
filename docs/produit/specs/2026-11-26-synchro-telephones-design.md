# Synchro : l'espace parent sur le téléphone des parents — conception

*Conception discutée du 22 au 26/11/2026, avant implémentation. Première
version **de test**, pour la famille seulement (deux téléphones de parents,
la tablette de l'enfant). L'ouverture au public attend que cette synchro
soit prête (décision du 26/11).*

## Pourquoi

Aujourd'hui tout vit sur la tablette de l'enfant (`localStorage`, aucune
couche réseau) : pour changer le planning, une routine ou une récompense,
un parent doit avoir la tablette en main. La parent veut pouvoir **consulter
et modifier tout l'espace parent depuis son téléphone**, où qu'elle soit,
et être **prévenue sur son téléphone** quand l'enfant appuie sur 🆘
« Besoin d'aide ». Cette décision rouvre celle du 01/09 (« pas d'accès à
distance pour l'instant ») : le besoin concret est maintenant là.

C'est aussi la fonction qui doit porter le lancement public, et
l'argument de vente : **tout est chiffré, le serveur ne peut rien lire**.
La parent veut vérifier en famille que ça marche avant d'aller plus loin.

## Objectifs

- Depuis son téléphone, un parent ouvre l'espace parent de l'enfant, y
  voit tout (planning, bibliothèque, chemin et récompenses, journées et
  séances, routines du jour) et peut tout y modifier.
- Ce qui se passe sur la tablette (étoiles, routines faites, réponses du
  réveil, notes des praticiennes, pièces posées) remonte sur les
  téléphones en quelques secondes quand tout est en ligne.
- Quand l'enfant demande de l'aide (🆘, ou deuxième décompte écoulé), les
  téléphones reliés reçoivent une notification qui dit quoi et pour quelle
  routine.
- Le serveur ne voit **aucune** donnée lisible : ni prénom, ni nom de clé
  (`<prefixe>_journee`…), ni contenu. Il ne voit que des paquets chiffrés, un
  identifiant de famille aléatoire, des horaires et des adresses IP.
- Relier un téléphone se fait en scannant un QR code affiché par la
  tablette, sans compte, sans e-mail, sans mot de passe.

## Non-objectifs (pour cette version de test)

- Comptes, paiement, code d'activation, page de présentation, lancement
  public.
- Fonctions d'IA (voir « Prévu pour plus tard » : on laisse la place, on
  ne construit rien).
- Plusieurs tablettes dans la même famille : la structure doit le
  permettre (voir § 2), le test se fait avec **une** tablette.
- Notifications pour d'autres événements que 🆘 (routine finie, arrivée…).
- Réponse « J'arrive » depuis la notification.
- Sauvegarde chiffrée en ligne : l'export JSON existant (« Cet
  appareil ») reste la sauvegarde.
- Publication dans le dépôt public `acolyte` : rien de cette branche n'y
  part avant le lancement.

## À ne pas casser (anti-objectifs)

- **La tablette marche exactement comme avant sans réseau, ou si le
  serveur est en panne.** La synchro est un ajout : aucune attente,
  aucun écran bloqué, aucun message d'erreur montré à l'enfant.
- **Ne jamais perdre ce que l'enfant a fait** : une étoile, une tâche
  cochée, une pièce posée ne doivent jamais être écrasées par une
  modification venue d'un téléphone.
- **Ne jamais interrompre l'enfant** au milieu d'une routine, d'un
  trajet ou d'un mini-jeu parce qu'une modification arrive.
- Aucune donnée en clair ne quitte les appareils, y compris dans les
  journaux du serveur.
- L'adresse actuelle (`fmr1-adventure.github.io/acolyte`) et les données
  qu'elle contient ne sont pas touchées par le test.

## Approches envisagées

**Hébergement du serveur :**

1. **Cloudflare — retenu par la parent (26/11).** Un Worker et un
   Durable Object par famille (un « salon »), stockage SQLite intégré,
   WebSocket pour prévenir les appareils en direct, Web Push depuis le
   Worker. Juridiction européenne possible. Gratuit à l'échelle du test, et
   le même code servira au lancement. Le serveur n'ayant rien à lire, on
   n'a pas besoin d'une base de données ni d'une gestion de comptes.
2. Supabase (base Postgres en Europe, temps réel) : le plus rapide à
   brancher, mais son modèle (comptes, tables lisibles) ne sert à rien ici,
   et les projets gratuits se mettent en pause après une semaine
   d'inactivité.
3. Un petit serveur en France (OVH, Scaleway) : contrôle total, mais
   entretien (mises à jour, sauvegardes, pannes) à la charge de la parent.
   Écarté pour aller vite.

**Qui écrit quoi (modèle de synchro) :**

1. *La dernière modification gagne, clé par clé* — proposé d'abord dans la
   discussion, **écarté** en regardant le code : la tablette réécrit
   `journee`, `chemin`, `pieces`… à chaque geste de l'enfant ; une
   modification venue d'un téléphone au même moment effacerait une tâche
   cochée ou une pièce posée.
2. **La tablette est la seule à écrire les données de l'enfant — retenu
   par la parent (26/11).** Les téléphones ont
   une copie à jour et **proposent** leurs modifications ; la tablette les
   applique si rien n'a bougé entre-temps, sinon les refuse et le
   téléphone le dit. Les actions sur la journée en cours (« Relancer une
   routine ») partent comme des **commandes** que la tablette exécute
   avec son code existant.
3. Fusion fine élément par élément (CRDT) : la plus souple, mais lourde à
   écrire pour toutes les structures de l'app. Écartée pour le test.

Conséquence assumée de l'approche 2 : une modification faite depuis le
téléphone pendant que la tablette est éteinte ou hors ligne reste « en
attente » jusqu'à ce que la tablette se reconnecte. Le téléphone l'affiche
clairement.

## Le fonctionnement

### 1. La clé de la famille

- La tablette tire au sort une clé secrète de 32 octets `K` (WebCrypto)
  et un identifiant de famille aléatoire `familleId` (16 octets,
  base64url). Rien de cela ne dépend du prénom ou de l'appareil.
- De `K`, par HKDF-SHA-256 avec trois étiquettes différentes :
  - `cleChiffrement` : AES-GCM 256, chiffre chaque paquet (IV aléatoire
    de 12 octets par paquet) ;
  - `cleNoms` : HMAC-SHA-256, transforme un nom de clé (`<prefixe>_journee`)
    en identifiant opaque pour le serveur ;
  - `jetonAcces` : prouvé au serveur à chaque connexion ; le serveur n'en
    garde qu'une empreinte (SHA-256), fixée à la création de la famille.
- `K` est gardée sur chaque appareil relié, dans **IndexedDB** (le service
  worker doit pouvoir la lire pour déchiffrer les notifications ; il n'a
  pas accès à `localStorage`). Jamais dans une URL envoyée au serveur.

### 2. Ce qui est synchronisé

Chaque **enregistrement** = une clé `localStorage`. Identifiant pour le
serveur : `HMAC(cleNoms, nomDeCle)`. Contenu : `AES-GCM({ cle, valeur,
version, auteur })`. `version` est un entier qui augmente à chaque
écriture par la tablette.

| Clés | Synchronisées ? | Qui écrit |
|---|---|---|
| `<prefixe>_*` du profil de la tablette (`routines_perso`, `aventures_perso`, `entourage_perso`, `trame`, `recurrences`, `retouches`, `semaine_type`, `planning_futur`, `chemin`, `pieces`, `pieces_a_poser`, `jauge_etoiles`, `journee`, `historique`, `reveil`, `voir_avance`, marqueurs de migration…) | oui | la tablette seule ; les téléphones proposent |
| `<prefixe>_minuteurs_actifs` | non (état en direct de l'appareil) | — |
| `acolyte_profils_perso` (seulement l'entrée du profil de la tablette) | oui | la tablette |
| `acolyte_code_parent` | oui | la tablette (« Changer le code parent » depuis un téléphone = proposition) |
| `acolyte_enfant`, `acolyte_debug`, `acolyte_journal`, `acolyte_rechargement_version`, clés propres à la synchro | non | — |

Règle générale à garder : **toute nouvelle clé de profil est synchronisée
par défaut** ; seules les clés listées comme locales ne le sont pas. Ainsi
les chantiers en cours (trame de journée…) n'ont rien à déclarer.

La tablette du test ne porte qu'un profil (confirmé le 26/11) : on
synchronise le profil actif de la tablette. Plusieurs profils sur une
même tablette ne sont pas gérés dans cette version.

Plusieurs tablettes plus tard : chaque tablette reste seule à écrire **son**
profil ; la famille partage la même `K`. Les téléphones voient tous les
profils de la famille et choisissent l'enfant.

### 3. Côté tablette

- **Capter les écritures** : un module `app/synchro.js` enrobe
  `Storage.prototype.setItem`/`removeItem` (les 27 écritures directes de
  `app.js` passent toutes par là) et note chaque clé synchronisée
  modifiée. Toutes les quelques secondes (et à la reprise du réseau), il
  chiffre et envoie la dernière valeur de chaque clé notée. Les envois en
  attente vivent dans une file locale, qui survit à un rechargement.
- **Appliquer une proposition** reçue d'un téléphone. Une proposition ne
  porte pas la clé entière mais **seulement les morceaux changés** : une
  liste de chemins dans le JSON (par ex. `atteintes[2].donneeLe`,
  `recompenses[4].nom`), chacun avec la valeur que le téléphone y voyait
  et la nouvelle. La tablette vérifie, chemin par chemin, que la valeur
  actuelle est encore celle que le téléphone voyait :
  - si oui pour tous, elle applique les changements **sur sa valeur du
    moment** (ce que l'enfant a fait entre-temps ailleurs dans la même clé
    est gardé) et republie la clé avec une nouvelle version ;
  - sinon elle refuse toute la proposition (« a changé entre-temps »).
  Ainsi une pièce posée (`chemin.posees`) ne fait pas refuser un nom de
  récompense modifié, et une tâche cochée dans `journee` ne fait pas
  refuser un changement du planning du jour. *(Appel du concepteur, après
  relecture : `chemin` et `journee` sont écrits à la fois par l'enfant et
  par les parents.)* Les éléments de liste sont désignés par leur `id`
  quand ils en ont un, sinon par leur position.
- **Exécuter une commande** `relancer-routine { routineId, tachesADefaire }` :
  le téléphone montre la même liste de correction que la tablette
  aujourd'hui (il a les données) ; la tablette exécute ensuite la logique
  existante de `confirmerRelanceRoutine()` avec ces tâches, sans afficher
  d'écran de correction à l'enfant. *(Appel du concepteur.)*
- **Rafraîchir l'affichage sans déranger l'enfant** : la plupart des états
  sont lus au démarrage. Une modification appliquée est donc écrite tout de
  suite dans `localStorage`, et l'écran est rechargé seulement quand
  l'enfant est sur un écran de repos (accueil, « Ma journée », écran
  endormi), jamais pendant une routine, un trajet, un mini-jeu ou l'espace
  parent ouvert sur la tablette. Le constructeur choisit le mécanisme
  (rechargement complet, déjà utilisé pour changer d'enfant, ou
  reconstruction de l'écran).
- **🆘** : dans `entrerBlocageMinuteur()`, en plus de la sonnerie actuelle,
  la tablette envoie une alerte chiffrée `{ type: "aide", prenom, routine,
  tache, heure }` au salon de la famille. Si elle est hors ligne,
  l'alerte n'est pas gardée pour plus tard (elle n'aurait plus de sens) :
  seule la sonnerie sur place compte.

### 4. Côté téléphone : le « mode parent »

- Même app, même adresse. Un appareil relié comme **téléphone parent**
  (marqueur local) démarre directement sur l'espace parent du profil
  choisi ; les écrans de l'enfant n'y sont jamais proposés.
- Le téléphone tient une copie déchiffrée des enregistrements dans son
  propre `localStorage`, sous les **mêmes noms de clés** : les écrans
  existants de l'espace parent s'affichent sans être réécrits.
- Ses écritures sont captées de la même façon et deviennent des
  **propositions** `{ enregistrement, changements: [{ chemin, avant, apres }] }`
  (différence entre l'ancienne et la nouvelle valeur, cf. § 3).
  La valeur s'affiche tout de suite, avec un petit repère « en attente de
  la tablette » tant qu'elle n'est pas confirmée. En cas de refus, le
  téléphone reprend la valeur de la tablette et le dit en une phrase
  (« Ce réglage a changé sur la tablette entre-temps, refais ta
  modification »). Une écriture identique à la valeur actuelle ne produit
  pas de proposition.
- Le téléphone **n'exécute pas** les migrations de données ni les
  traitements de début de journée : c'est le rôle de la tablette.
- Les écrans qui n'ont de sens que sur place restent sur la tablette :
  validation d'une routine, confirmation d'arrivée, déblocage après 🆘.
  « Cet appareil » sur le téléphone montre seulement à quelle tablette il
  est relié, et « Délier ce téléphone ».
- Mise en page : l'espace parent doit être utilisable sur un écran de
  téléphone (environ 375 px de large), au doigt.
- **Le code parent est demandé sur le téléphone aussi**, à chaque
  ouverture de l'espace parent, comme sur la tablette (décision de la
  parent, 26/11 : un enfant peut s'emparer du téléphone). C'est le même
  code, synchronisé (`acolyte_code_parent`) ; toucher une notification 🆘
  ouvre l'app sur ce même pavé.

### 5. Relier un téléphone

- Sur la tablette, « Cet appareil » → **Téléphones des parents** →
  « Relier un téléphone ». La première fois, cela crée la famille sur le
  serveur. L'écran affiche un QR code et le même contenu en texte
  (à recopier si besoin), avec une phrase sur ce que le serveur voit et
  ne voit pas.
- Contenu du QR : `https://<adresse-de-l'app>/#relier=<familleId>.<K>`.
  Le fragment (`#…`) n'est jamais envoyé au serveur web.
- Sur le téléphone, deux chemins :
  - scanner avec l'appareil photo : le lien ouvre l'app, qui enregistre
    la clé, puis propose de l'ajouter à l'écran d'accueil ;
  - depuis l'app déjà installée : « Relier à une tablette » → scanner dans
    l'app (`BarcodeDetector` si disponible, sinon petite bibliothèque
    copiée dans `app/`) ou coller le texte.
- **iPhone** : une app ajoutée à l'écran d'accueil n'a pas le même
  stockage que Safari, et les notifications n'y marchent que depuis
  l'app installée (iOS 16.4 ou plus récent). Sur iPhone, l'app guide
  donc : installer d'abord, puis relier depuis l'app installée.
- Après la liaison, le téléphone demande l'autorisation des notifications
  et s'abonne aux alertes (Web Push).
- **Délier / téléphone perdu** : sur la tablette, « Changer la clé de la
  famille » crée une nouvelle famille, renvoie toutes les données,
  supprime l'ancienne sur le serveur ; les téléphones à garder se relient
  à nouveau. Sur un téléphone, « Délier ce téléphone » efface sa clé et
  sa copie des données.

### 6. Le serveur (Cloudflare)

- Dossier `serveur/` dans le dépôt : un Worker et un Durable Object
  `Famille` (stockage SQLite, juridiction UE). Aucun secret dans le code ;
  les clés VAPID (Web Push) sont des secrets du Worker.
- Ce que le salon garde : l'empreinte du jeton, pour chaque enregistrement
  le dernier paquet chiffré et sa position, les propositions en attente,
  les abonnements Web Push des téléphones. Rien d'autre.
- Échanges (le constructeur fixe le détail) :
  - créer une famille (empreinte du jeton) ; la supprimer ;
  - ouvrir le flux (WebSocket, jeton exigé) : recevoir ce qui a changé
    depuis une position, puis en direct ;
  - publier des enregistrements (tablette) ; déposer une proposition ou
    une commande (téléphone) ; publier la réponse (tablette) ;
  - enregistrer un abonnement Web Push ; envoyer une alerte : le salon
    transmet le paquet chiffré à chaque abonnement, sans le lire.
- Le service worker du téléphone reçoit le push, déchiffre avec `K` lue
  dans IndexedDB et affiche « 🆘 <prénom> a besoin d’aide — S'habiller ».
  Toucher la notification ouvre l'app.
- Journaux du Worker : jamais de contenu, ni de jeton.
- Origine autorisée (CORS / WebSocket) : seulement l'adresse de l'app de
  test.

### 7. L'essai en famille

- L'app de test est publiée à une **adresse à part** sur Cloudflare Pages
  (par exemple `acolyte-test.pages.dev`), envoyée directement depuis la
  branche avec `wrangler`, sans passer par le dépôt public.
- La parent crée le compte Cloudflare et lance `wrangler login`
  elle-même.
- Pour démarrer : sur la tablette, export JSON depuis l'adresse habituelle,
  puis import sur l'adresse de test (`?restaurer=1`, existant). L'adresse
  habituelle garde les données d'avant le test et sert de repli.
- Version : incrémenter `VERSION_APP`, `CACHE_NAME` et la meta
  `acolyte-version` ensemble, comme d'habitude.

## Prévu pour plus tard (on laisse la place, on ne construit rien)

- **IA sur accord des parents** (organisation du planning, génération
  d'images…) : une route séparée sur le même Worker, qui détient les clés
  des services d'IA, transmet sans rien garder ; les noms (enfant,
  entourage, praticiennes) sont remplacés sur l'appareil avant l'envoi et
  remis au retour ; les images générées deviennent des enregistrements
  synchronisés (prévoir un stockage de fichiers, R2).
- **Lancement public** : code d'activation payé auprès d'un prestataire
  (Stripe, Lemon Squeezy), lié à un salon anonyme ; licence du dépôt
  public ; page de présentation ; mentions légales.
- Notifications « routine finie », « arrivé », réponse « J'arrive ».
- Fusion fine pour éviter les refus quand deux parents modifient la même
  liste.

## Laissé au constructeur

- Format exact des messages, des positions et de la file d'attente.
- Bibliothèque Web Push pour Workers et bibliothèque de lecture de QR.
- Mécanisme de rafraîchissement de l'écran de la tablette (dans les
  limites du § 3).
- Mise en page téléphone de chaque écran de l'espace parent.
- Tests : la logique pure (chiffrement aller-retour, choix des clés
  synchronisées, application d'une proposition selon la version) dans
  `tests/` comme les autres ; le serveur avec les outils de test de
  Cloudflare.

## Documentation

À la fusion seulement (pas pendant le test) : `docs/produit/fonctionnalites.md`,
`app/README.md` et le README racine.
