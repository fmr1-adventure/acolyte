# Prototype de parcours

Prototype **HTML/CSS/JS vanilla, sans build, sans dépendance**. S'ouvre
directement dans un navigateur (`index.html`) ou via un petit serveur
statique local (`python3 -m http.server` depuis ce dossier) si le
navigateur bloque le chargement de `styles.css`/`app.js` en `file://`.

**Concept validé par un test réel.** Utilisé au quotidien par les deux
premiers enfants pour qui il a été conçu pendant que le reste de l'app se
construit — voir `docs/produit/` pour le modèle qui a guidé cette
version.

**Déploiement/installation sur la tablette d'un enfant** : l'app est
publiée sur GitHub Pages (URL stable, HTTPS, indépendante de toute
machine perso — cf. "Gestion des branches" dans le README racine, et
"Adapter à ta famille" pour installer ce projet pour tes propres
enfants). Ouvrir cette URL une fois dans le navigateur de la tablette,
puis "Ajouter à l'écran d'accueil" : `manifest.json` fournit l'icône,
`sw.js` (service worker) met l'app en cache pour qu'elle marche ensuite
**hors-ligne**, sans dépendre d'aucun serveur. Un serveur de dev local
(`python3 -m http.server`, ou l'équivalent utilisé pendant le
développement) reste utile pour tester en cours de route, mais n'est
jamais ce qu'une tablette réelle doit charger au quotidien.

**Version à chaque publication** : `VERSION_APP` (`app.js`), la meta
`acolyte-version` (`index.html`) et `CACHE_NAME` (`sw.js`, `acolyte-v<n>`)
portent toujours le même numéro, incrémenté ensemble. Le service worker ne
lit que son propre cache, et `app.js` recharge (une fois, caches vidés) une
page dont `index.html` et `app.js` ne sont pas de la même version — sans
quoi le câblage des boutons plantait au démarrage pendant une mise à jour.
Le rafraîchissement en tâche de fond redemande chaque fichier au serveur
(`cache: "no-cache"`), jamais au cache HTTP du navigateur, pour ne pas
mettre en cache un `index.html` neuf à côté d'un `app.js` ancien. Une
navigation retombe sur `index.html` en cache quelle que soit l'adresse ;
sans cache ni réseau, elle reçoit une page de secours (« Réessayer »),
jamais une page vide — c'était l'écran noir sans roue ⚙️ qu'il fallait
fermer.

**Journal technique** (`acolyte_journal`, par appareil, 40 entrées) :
démarrages (avec l'écran affiché), rechargements avec leur raison (tous
passent par `rechargerPage()`), nouvelle version en attente et erreurs
non rattrapées (`error`/`unhandledrejection`). Lisible dans l'espace
parent, « Cet appareil » (`construireJournalTechnique()`).

**Piège de test une fois le service worker actif** : après avoir modifié
`app.js`/`styles.css`/`index.html`, un simple rechargement du navigateur
peut continuer à servir l'ancienne version depuis le cache
(stale-while-revalidate sert le cache en premier, cf. `sw.js`). Pendant
le développement, désenregistrer le service worker et vider le cache
avant de retester :
```js
navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister()));
caches.keys().then(ns => ns.forEach(n => caches.delete(n)));
```
(bug réel rencontré en testant l'espace parent dans une session — un
correctif semblait ne rien changer, alors qu'il était simplement masqué
par le cache).

## Mode debug (tests)

Pour accéder à tous les écrans à tout moment, sans attendre que l'heure
réelle passe (réveil à `HEURE_REVEIL`, "Aller se coucher" débloquée à
`disponibleApresHeure`) : sur un serveur de dev local
(`localhost`/`127.0.0.1`, cf. `python3 -m http.server` plus haut), le
mode debug est **toujours actif**, quel que soit le port — pas besoin de
rien activer, y compris après avoir changé de port d'une session de test
à l'autre (cf. `modeDebugActif()` dans `app.js`). Ailleurs (ex. une URL
de prévisualisation non-localhost), ouvrir l'app avec `?debug=1` dans
l'URL une fois — retenu ensuite sur ce navigateur/appareil
(`acolyte_debug` dans `localStorage`, partagé par appareil, pas par
enfant ; `?debug=0` désactive). Jamais activé sur les tablettes réelles,
qui ne chargent que l'URL GitHub Pages publiée, jamais un localhost.
Fait apparaître un bouton 🧪 (à côté de ⚙️/↺) qui ouvre un panneau
listant tous les écrans — chacun atteint via sa vraie fonction d'entrée
(`demarrerRoutine()`, `allerAuTrajet()`...), jamais un `afficherEcran()`
nu, pour que l'écran obtenu ait toujours les données dont il dépend,
comme s'il avait été atteint normalement. Le panneau inclut aussi un
raccourci pour basculer entre les profils déjà configurés sur cet
appareil sans recomposer l'URL (`btn-debug-parent-appareil`, cf.
"Profils" plus bas). Inclut une horloge de test (`dateDebugForcee`, ±1h /
retour au temps réel — une vraie Date, pas juste l'heure du jour :
avancer peut faire passer minuit, sinon le réveil ne se débloquerait
jamais après un coucher simulé) pour les deux verrous ci-dessus, et le
code parent actuel affiché en clair. L'heure simulée ne survit pas à un
rechargement (repart du temps réel) — volontaire, pour ne jamais laisser
une session de test oubliée fausser un chargement ultérieur.

## Première configuration (aucune information de famille en dur)

Aucun prénom, avatar, praticien·ne ou activité n'est codé dans `app.js` :
tout est configuré depuis l'app elle-même, au premier lancement puis
depuis l'espace parent — voir "Adapter à ta famille" dans le README
racine pour le parcours côté utilisateur, et "Profils" plus bas pour le
détail technique.

## Ce qui est couvert

Un ou plusieurs enfants, chacun sur son **propre appareil** — ce n'est
pas un sélecteur de profil dans une même app partagée, cf. "Profils" plus
bas. Un seul jour type. Modèle : une **Routine** a une liste ordonnée de
**Tâches** (relation mère-fille — voir
`docs/produit/modele-de-donnees.md`). Trois routines de départ, amorcées
pour chaque profil à sa création (`routinesDemarrage()` dans `app.js`,
cf. "Profils") puis librement modifiables comme n'importe quelle routine :

- **"S'habiller"** — dessous → haut → bas → chaussettes, deux gabarits
  selon la silhouette choisie à la création du profil : caleçon →
  t-shirt → pantalon → chaussettes, ou culotte → haut → robe →
  chaussettes (`draw_robe()` dans
  `scripts/generate_sprites_detailed_preview.py` — une vraie silhouette
  de robe évasée, pas un pantalon recolorié).
- **"Se préparer à partir"** — chaussures seulement pour l'instant,
  identique quelle que soit la silhouette ; manteau et sac faciles à
  ajouter depuis l'espace parent (modifier la routine) selon la saison.
- **"Aller se coucher"** — enlève les vêtements (retire plusieurs
  calques d'un coup, `retire: true`) → range/sale → dents → histoire →
  coucher. **Débloquée par l'heure** (`disponibleApresHeure: 18`), pas
  par les autres routines — volontairement sortie du chaînage séquentiel
  (cf. plus bas, "Menu de la journée").

Séquence :

1. **Nuit et réveil** — une fois "Aller se coucher" validée, l'app
   s'endort jusqu'au prochain `HEURE_REVEIL` (horodatage dans
   `cle("reveil")`, clé à part de `cle("journee")` pour survivre au
   passage de minuit) : `screen-dodo` montre l'avatar endormi, un bypass
   parent permet de l'ouvrir. Après l'heure, un tap lance le rituel
   `screen-reveil-bonjour` → `screen-reveil-dormi` → `screen-reveil-humeur`
   (`ouvrirReveil()`/`finReveil()`), dont les réponses sont gardées dans
   `etat.reveil` puis archivées dans l'historique.
2. **Liste du jour** (`construireMenu()` → `construireListeJour()`) — le
   menu de l'enfant est sa journée, construite depuis `etat.planning` :
   une rangée de pictogrammes « déjà fait », la carte **maintenant** en
   grand (bouton « C'est parti ▶ », `lancerItemJour()`), **après** en
   moyen, **plus tard** en petit ; couleur par nature (`natureItem()`).
   Les statuts viennent de `statutsJournee()` (`journee.js`) : seul
   « maintenant » se lance ; une routine ou une activité avec une `heure`
   dans le planning n'est jamais « maintenant » avant cette heure
   (`horaireItem()` → `heureAtteinte()`) : elle attend « plus tard », un
   item sans heure passe devant, et à son heure elle reprend sa place dans
   l'ordre, sans jamais passer devant ce qui n'est pas fait. Le coucher
   prend l'heure du planning, sinon `disponibleApresHeure`, et attend en
   plus que tout le reste soit fait, où qu'il soit dans la liste, même
   un item qui attend son heure (`statutsDuJour()` → `statutsJournee(…, estItemCoucher)`) :
   rien n'est jamais sauté ; s'il ne
   reste rien d'autre : « Rien à faire pour l'instant » ; un item
   `passe` (sauté par un parent) n'est pas montré. Une sortie ne part
   que si les routines de `ROUTINES_REQUISES_DEPART` placées avant elle
   sont validées (`partirSiPret()` — voix + clignotement sinon). Le
   chaînage `chainee` n'est plus lu. L'avatar dans son état réel, la
   jauge (une étoile par routine acquise aujourd'hui, `etoileDonnee`) et
   l'horloge restent en haut ; le tick de l'horloge reconstruit la liste
   (sauf pendant une lecture), pour que le coucher arrive seul à son
   heure. **Tablette jamais fermée** : au changement de jour (tick ou
   retour au premier plan, `rechargerSiNouveauJour()`), l'app se
   recharge pour un vrai démarrage ; au retour au premier plan le même
   jour, `auRetourAuPremierPlan()` reconstruit la liste ; une nouvelle
   version (`controllerchange` du service worker) recharge sur la liste
   ou l'écran dodo, sinon au prochain `construireMenu()`. La bande de
   pictogrammes (`construireBandeJournee()`) allume l'activité en cours
   (`etat.enCours`) plutôt que le « maintenant » de la liste.
   **Écoute** (`installerEcoute()`) : sur chaque écran de
   `ECRANS_ECOUTE`, 🔊 (`phraseMaintenant()`, ou le texte de l'écran +
   « Après : … » via `suiteApres()`) et 🗓️🔊 (`lireJournee()` : une
   phrase par élément, `phrasesJournee()`, chacune allumant sa carte ou
   son pictogramme à son `onstart` ; second appui, autre annonce via
   `dire()` ou changement d'écran → `arreterLectureJournee()`). Bande de
   pictogrammes (`construireBandeJournee()`) sous le bandeau des écrans
   de `ECRANS_BANDE`.
3. **Écran de routine** (générique, alimenté par la routine choisie) —
   liste récapitulative complète toujours visible (l'enfant mesure ce
   qu'il reste à faire), ordre imposé (une seule tâche actionnable à la
   fois). Aucune ligne n'est tapable : seule l'icône de l'étape en cours,
   agrandie (72px), est glissable — directement dans sa ligne, le texte
   reste affiché à côté pendant le geste (lecture globale). Les tâches
   faites redescendent en bas de la liste. Un bouton retour discret (←,
   `btn-retour-routine`) ramène au menu sans rien perdre — pour un tap
   accidentel sur la mauvaise routine. Une tâche sans `zone` (case
   "Glisser pour valider" décochée dans le formulaire parent) n'a rien à
   glisser : elle se valide avec le bouton "J'ai fini ✅"
   (`synchroniserMinuteurWidget()`), qu'elle ait un minuteur ou non.
   **Minuteur** optionnel, par tâche (`tache.minuteurDuree`, en secondes)
   et/ou pour toute la routine (`routine.dureeGlobale`), affiché en
   widget à côté de la consigne sans gêner le glisser-déposer, style
   `routine.styleMinuteur` (`"jauge"` ou `"cadran"`). Fin prévue stockée
   en horodatage dans `cle("minuteurs_actifs")` (survit à une fermeture
   de l'app). Escalade si les alertes sont actives
   (`tache.minuteurAlertes`/`routine.alertesGlobales`, vraies par
   défaut) : temps écoulé → `screen-minuteur-verification` ("As-tu besoin
   d'aide ?") → "Non" → 2ᵉ décompte plus court (60 s minimum) → temps
   écoulé → `screen-minuteur-bloque`, débloqué par le code parent
   (`debloquerMinuteurAvecCode()`), qui relance la durée d'origine. Le
   bouton 🆘 "Besoin d'aide" mène directement au blocage, à tout moment.
   Boucle de surveillance : `tickMinuteurGlobal()`.
4. **Fin de routine** — félicitations spécifiques à la routine (texte +
   voix, personnalisées avec le prénom de l'enfant), puis message pour
   aller chercher un parent.
5. **Validation parent** — code à 4 chiffres (choisi à la première
   configuration, cf. "Profils" plus bas) puis écran de
   **relecture/correction** : toutes les tâches redeviennent cliquables
   pour que le parent décoche ce qui n'a pas été réellement fait avant de
   valider. La validation déverrouille le coffre de la routine
   (`screen-coffre`) : c'est l'enfant qui tape dessus pour l'ouvrir et
   faire sortir l'étoile (`ouvrirCoffreRoutine()`).
6. **Coffre du soir** — « Aller se coucher » (la routine à
   `disponibleApresHeure`) se valide sans coffre fermé (`validerCoucher()`) ;
   `allerDormir()` met les étoiles du jour de côté
   (`mettreDeCoteEtoiles()`, `etat.etoilesMisesDeCote` empêche tout double
   compte), puis ouvre le coffre (`ouvrirCoffre()`) avec le nombre
   d'étoiles du jour (`texteFinJournee()`) ; « Terminé ! » endort l'app.
   La jauge ne se remplit que le lendemain matin. Les étoiles d'un jour sans coucher sont mises de côté au
   changement de jour (`chargerEtat()`).
7. **Aventures** (`AVENTURES_COMMUNES` dans `app.js` — un catalogue de
   départ commun, un exemple générique ; un profil n'a par ailleurs
   aucune aventure propre en dur, cf. "Profils" plus bas) — lancées
   depuis la carte « maintenant » de la liste (`demarrerAventure()`) ;
   une **sortie** part, elle, par le bouton 🚗 « Partir à l'aventure »
   posé au-dessus de la prochaine sortie (`boutonDepart()`,
   `partirALAventure()`) : dès que les routines de départ placées avant
   elle sont faites, même si elle n'est pas encore « maintenant » ; la
   voix dit « On part à l'aventure ! » et `screen-missions` ne montre que
   cette sortie, à toucher pour partir. Un moment au choix n'a le bouton
   qu'une fois une sortie choisie :
   - **Mode de transport** (`modeTransport` : voiture par défaut, vélo,
     à pied) — texte de trajet suggéré (`texteTrajetSuggere()`), et hors
     voiture la fenêtre de voiture est remplacée par un grand pictogramme
     (`#trajet-transport`).
   - **Moment au choix** (item `choix` du planning) — `screen-choix`
     (`ouvrirChoix()`/`validerChoix()`) : les 2 ou 3 idées, toucher =
     nom dit + sélection, « C'est parti » enregistre `choisi` et lance
     l'activité via la liste (une sortie attend le bouton 🚗) ; sa fin marque le moment au choix fait.
     Ajouté depuis l'éditeur (« + Moment au choix », bloc en ligne), comme
     une **info** (item `note`, « + Info »).
   - **Activité à la maison** (`nature: "maison"`) — `screen-maison`
     (`ouvrirActiviteMaison()`) : pictogramme, endroit, consigne dite à
     l'ouverture, minuteur facultatif (`minuteurMinutes`) calculé depuis
     `enCours.debut` (reprise après fermeture) ; « J'ai fini » →
     félicitations (`suiteBravo`) → code → `terminerAventure()` (coffre
     si `recompensePieces`).
   - **Trajet** — pas de barre de progression/minuteur, juste un temps
     d'attente avec la scène de la fenêtre de voiture
     (`app/assets/scenes/fenetre-voiture.jpg`) et l'enfant de profil en
     silhouette SVG au premier plan (`#silhouette-enfant`, partagée entre
     tous les profils — à contre-jour, elle n'a pas besoin de les
     distinguer) → bouton "On est arrivés", qui ouvre l'écran de
     **validation parent** (code à 4 chiffres, pas de correction) plutôt
     que d'avancer tout seul.
   - **Arrivée** — le vrai sprite avatar de l'enfant actif (habillé selon
     l'état réel, pas un emoji générique), programme annoncé (3 lignes)
     → "C'est parti", qui déclenche un **trajet retour** vers la maison
     (texte différent, fenêtre + silhouette retournées en CSS,
     `sensTrajet`) plutôt que la récompense directement.
   - **Séance chez une praticienne** (aventure avec un champ
     `personne`, cf. `terminerVisite()`) : "C'est parti" demande d'abord
     le code, tapé par la praticienne (`demarrerSeanceCode()`), puis
     affiche `screen-seance` pendant qu'elle garde l'appareil. "Terminer
     la séance" redemande le code et ouvre `screen-seance-note` : note
     de 1 à 5 étoiles obligatoire, appréciation écrite optionnelle,
     gardées dans `etat.seances` (jamais affichées à l'enfant, consultables
     dans l'espace parent), puis trajet retour.
   - Une fois l'arrivée à la maison confirmée par un parent : la
     récompense. Une aventure peut rapporter des **pièces**
     (`recompensePieces`) au lieu d'une étoile de routine : monnaie
     séparée, stockée à part (`cle("pieces")`), jamais remise à zéro au
     changement de jour, affichée en permanence à côté de la jauge de
     journée dès qu'elle est non nulle. Sort d'un coffre que l'enfant
     ouvre lui-même, comme pour une routine : le code parent tapé pour
     confirmer le retour fait office de déverrouillage. Voir
     `docs/produit/concept.md` et `modele-de-donnees.md` pour la
     philosophie (pourquoi pas une étoile). Une visite chez une
     praticienne est une aventure comme une autre, ajoutée depuis
     l'espace parent ("+ Nouvelle activité") avec un champ `personne` —
     cf. plus bas, "Espace parent".
8. **"Ma journée"** (`construireJournee()`, éditeur parent ouvert depuis
   l'écran Planning — plus montré à l'enfant) — le planning (`etat.planning`) affiché **dans l'ordre
   chronologique** (routines, aventure(s) du jour, repas — `REPAS` —
   mélangés en une seule liste). Chaque item peut porter une `heure`
   optionnelle ; dès qu'il y en a, un repère "maintenant" suit l'horloge
   (purement visuel, ne débloque rien). Calculé
   par défaut à chaque nouvelle journée (`PLANNING_DEFAUT` +
   insertion des aventures du jour via leur champ `apres`), puis
   **éditable** via un mode protégé par le code parent (bouton ✏️ →
   code → ▲/▼/✕ sur chaque ligne + un catalogue "Ajouter à la journée").
   Sortir du mode édition ne redemande pas le code ; revenir au menu si.
   En mode édition, un parent peut aussi taper ou dicter une phrase
   ("vélo 15h, goûter 17h") : `analyserTexteLibre()` extrait les heures
   et rapproche le reste des catalogues existants par mots-clés
   (reconnaissance locale, sans IA, dictée via `SpeechRecognition` quand
   le navigateur la propose) ; chaque proposition est à confirmer.
9. **Récompenses** (`recompenses.js`, logique pure testée par
   `tests/recompenses.test.js`) — `cle("jauge_etoiles")` `{ dansLaJauge,
   aDecouvrir }`, `cle("pieces_a_poser")` (migré une fois depuis
   `cle("pieces")`, `migrerPiecesUneFois()`), `cle("chemin")` (`cases`,
   `etoilesParPiece`, `heureDecouverte`, `sons`, `recompenses`, `posees`,
   `atteintes`, `archives`, cf. `normaliserChemin()`).
   - Bandeau de la liste (`construireBandeauRecompenses()`) : jauge,
     étoiles d'aujourd'hui, pièces (+ à poser) ; un appui ouvre le chemin.
   - Carte « Ce matin » (`construireCarteMatin()`, `ajouterEtoilesDuMatin()`)
     à partir de `heureDecouverte` : enregistre tout d'abord
     (`verserEtoiles()`), puis anime une étoile à la fois avec les sons
     (`sonEtoile()`, `sonJaugePleine()`, `sonPiece()`), la voix après.
   - « Mon chemin » (`screen-chemin`, `construireChemin()`) : route en
     épingles (`geometrieChemin()`), ronds de 48 px (64 au bout), plateau ;
     glisser au pointeur (`commencerGlisserPiece()`/`lacherPiece()`,
     écouté sur la fenêtre) ; `poserPiece()` → `sonPose()`, récompense →
     `atteintes` + fête + `sonFanfare()` puis la voix.
   - La pièce Acolyte (`elementPiece(s, { pose, tourne })`) : face 16 × 16
     en ombres portées (« A » gravé), tranches empilées découpées en
     escalier, dos ; remplace l'emoji partout (`data-piece` dans le HTML).
   - Sons (`jouerNotes()`) : doux (triangle), arcade (carré) ou coupés,
     selon `chemin.sons` ; chaque son renvoie sa durée.
10. **Espace parent** (`ouvrirEspaceParent()`, bouton ⚙️ discret en haut à
   gauche, sur tous les écrans — symétrique du reset, mais un simple tap
   suffit : rien ici n'est destructif) — hub protégé par le code parent,
   **directement lié à l'espace enfant** (même `app.js`, même état,
   aucun outil séparé). Rangé en cinq blocs (`construireEspaceParent()`) :
   LA JOURNÉE (Planning, Relancer une routine), LA BIBLIOTHÈQUE
   (Activités, Routines, Mon entourage), LE SUIVI (Historique, Notes des
   séances), LES RÉCOMPENSES (Chemin et récompenses :
   `construireParentChemin()` — à donner, réglages, estimation,
   récompenses, nouveau chemin ; point sur ⚙️ via
   `majBadgeEspaceParent()`), RÉGLAGES (Code parent, Cet appareil) :
   - **Relancer une routine** — pour corriger l'état si l'enfant a changé
     entre-temps (ex. redéshabillé après une routine validée). Réutilise
     l'écran de correction déjà existant (`construireCorrection()`,
     `screen-validation`) plutôt que d'en dupliquer un : mêmes tâches
     décochables, bouton "Mettre à jour" au lieu de "Valider". Si des
     tâches ont été décochées, la routine redevient à faire : son dernier
     item `fait` du planning est rouvert (elle repasse « maintenant »),
     l'étoile reste acquise (`etoileDonnee`) et le nouveau passage se
     valide sans coffre (`validerRoutineSansCoffre()`). Pour le coucher,
     `journeeFaite` repasse aussi à `false`.
   - **Historique des journées** — lecture seule de `cle("historique")`
     (`construireHistorique()`), avec les réponses du réveil.
   - **Notes des séances** — toutes les notes laissées par les
     praticiennes, les plus récentes d'abord (`construireParentSeances()`).
   - **Changer le code parent** — deux saisies identiques de suite avant
     d'enregistrer, réutilise le même pavé numérique que la vérification
     (généralisé, cf. "Points d'entrée" plus bas). Partagé par
     **appareil**, pas par enfant (`acolyte_code_parent`, cf. "Profils").
   - **Planning** (`construireParentPlanningJournees()`, onglet courant
     dans `ongletPlanning`) — onglet « Semaine type » : les 7 jours du
     modèle (`cle("semaine_type")`), avec les emojis de leurs activités ;
     onglet « Prochains jours » : aujourd'hui puis les
     `JOURS_PLANNING_FUTUR` (7) prochains jours, « Comme d'habitude » ou
     « Modifié ». Chaque ligne ouvre le même écran d'édition que "Ma
     journée" (cf. `planningCible`), sans redemander le code ; ← y ramène.
     Un jour futur modifié est gardé dans `cle("planning_futur")` et
     devient le planning du jour quand ce jour arrive. En édition, « +
     Nouvelle sortie » / « + Nouvelle séance » ouvrent le formulaire
     d'activité (`ouvrirNouvelleAventure({ nature, depuisPlanning })`) et
     ajoutent l'activité créée au jour édité.
   - **Activités** — liste toutes les activités (`toutesLesAventures()`),
     chacune modifiable (✏️). Bouton "+ Nouvelle activité" → formulaire
     (nom, icône, texte du trajet, texte de l'arrivée, 3 étapes sur place,
     pièce à la fin oui/non, entourage ; pour une séance, la personne
     avec qui elle a lieu). Créée depuis la bibliothèque, elle n'entre
     qu'au catalogue : "AJOUTER À LA JOURNÉE" la place sur un jour.
     Persistée à part (`cle("aventures_perso")`), fusionnée avec le
     catalogue commun (`AVENTURES_COMMUNES`) via `toutesLesAventures()`
     partout où le code cherche une aventure — pas de distinction entre
     les sources ailleurs dans l'app.
   - **Routines** — liste toutes les routines (`toutesLesRoutines()`,
     `construireRoutinesCatalogue()`) avec leur état du jour ; taper une
     routine l'ouvre en modification (pas de bascule planning : une
     routine fait partie du parcours tous les jours dès qu'elle existe).
     Bouton "+ Nouvelle routine" → formulaire (`creerNouvelleRoutine()`) :
     nom, icône, lieu, jusqu'à 5 tâches — texte, emoji, case "Glisser
     pour valider" (cible unique `#zone-corps` ; décochée = bouton "J'ai
     fini"), minuteur optionnel par tâche — plus un minuteur global et
     son style. Pas de `calque` proposé (demanderait un sprite existant) :
     une tâche créée ici n'a pas d'effet persistant sur l'avatar ; en
     modification, les champs absents du formulaire (`calque`, `retire`,
     `avatarGlissable`...) sont conservés. Persistée à part (`cle("routines_perso")`), fusionnée
     avec le socle du profil actif via `toutesLesRoutines()`, utilisée
     partout où `app.js` cherchait un catalogue de routines directement
     (menu, avatar, jauge, planning...) pour qu'une routine créée se
     comporte identiquement aux trois routines de départ.
   - **Mon entourage** — carnet de personnes (nom, emoji, rôle), vide
     au départ (`ENTOURAGE_COMMUNES` est vide), persisté dans
     `cle("entourage_perso")` et fusionné via `toutesLesPersonnes()`.
     Une routine ou une activité peut y piocher des personnes
     (`entourageIds`), affichées sur "Ma journée".
   - **Cet appareil** — indique quel profil (`tousLesProfils()`) cet
     appareil affiche, et permet de le changer
     (`changerProfilAppareil()`, écrit `acolyte_enfant` puis recharge la
     page) ou d'en créer un nouveau ("+ Nouvel enfant", réutilise l'écran
     de première configuration). Pas un sélecteur destiné à l'enfant :
     sert à configurer un appareil une bonne fois pour toutes, ou à en
     réattribuer un — cf. "Profils" plus bas. En bas, le journal
     technique de l'appareil (cf. plus haut).

Voix : synthèse vocale native du navigateur (`SpeechSynthesis`, `fr-FR`),
annoncée automatiquement à chaque nouvelle étape, rejouable via le bouton
🔊. Retour haptique (`navigator.vibrate`) sur chaque validation —
Android/Chrome uniquement.

Bouton reset (coin haut-droit sur tous les écrans, ou en pied de l'écran
de fin) protégé par un **appui long** (~900ms) plutôt qu'un simple tap,
pour qu'un enfant ne puisse pas effacer sa journée par accident.

## Ce qui n'est volontairement PAS couvert (voir `docs/produit/` et `docs/design-handoff/`)

- **Ordre/verrouillage entre routines** : toujours séquentiel et figé
  (`chainee: true` posé sur les routines de départ, cf. "Profils" plus
  bas) — pas encore reconfigurable depuis une UI parent. Un parent peut
  déjà librement créer/modifier des routines et des aventures depuis
  l'app (cf. "Espace parent" plus haut) ; c'est seulement l'ORDRE/le
  chaînage entre elles qui reste à coder en dur.
- **Dépense des pièces** : le total s'accumule et s'affiche, mais aucune
  boutique/mécanique de dépense n'est encore conçue.
- **Barème de récompense de fin de journée** : le total d'étoiles
  s'affiche, mais rien ne varie encore selon la quantité.
- **Petit-déjeuner** : pas de routine dédiée, envisagé comme un mini-jeu
  à part (préparation de la table dans la cuisine), sur le modèle du
  brossage des dents (`screen-dents`) qui en est déjà un.
- **Visites chez une praticienne** : ajoutées comme une aventure depuis
  l'espace parent (mêmes écrans génériques `screen-trajet`/`screen-arrivee`
  que les autres aventures), avec un champ `personne` qui déclenche le
  flux dédié (cf. `terminerVisite()`) — mais sans `date`, une aventure
  n'apparaît jamais toute seule dans les sorties du jour : à programmer
  explicitement le jour voulu.
- **Sélecteur de profil dans l'app** — volontairement absent côté enfant,
  et pas prévu : chaque enfant a son propre appareil (cf. "Profils" plus
  bas), pas un même appareil partagé entre plusieurs enfants (un parent
  peut techniquement configurer plusieurs profils sur un même appareil
  depuis "Cet appareil", mais c'est pensé comme un outil de test/
  réattribution, pas un sélecteur pour l'enfant). L'avatar se compose
  trait par trait à la création du profil (cf. "Avatars"), mais ne se
  modifie pas ensuite.
- Décor de pièce : la scène reste un simple dégradé CSS (teinte
  différente par routine via `lieu`), pas de vrai décor illustré, y
  compris pour la "chambre" (aucune photo de chambre par profil créé
  depuis l'app). L'avatar, lui, est un vrai sprite (voir
  `assets/generated/` et `scripts/generate_*.py` pour le générateur qui
  l'alimente, dans `app/assets/avatar/`).
- Écran parent (06), calibrage sensoriel (07, au-delà du contour
  doux/appuyé déjà propre à chaque avatar — cf. "Profils"), écran
  praticienne complet du handoff (11, au-delà du déroulé de séance
  actuel), renfort en cas de dépassement (12).

## Profils

Aucun profil n'est codé en dur par défaut : `PROFILS` (`app.js`) est un
socle vide, prévu pour qu'une entrée puisse y être ajoutée à la main si
un déploiement veut un jour figer un profil au code plutôt que le
configurer depuis l'app (avec dans ce cas des accesseurs
`routines()`/`aventuresPropres()` vers des catalogues dédiés — cf.
commentaire au-dessus de `PROFILS`). En usage normal, un profil est créé
depuis l'app : au tout premier lancement sur un appareil (écran de
première configuration — prénom, genre, puis peau/coupe/couleur de
cheveux/couleur d'yeux, code parent) ou plus tard depuis l'espace parent
("Cet appareil" → "+ Nouvel enfant"). Un profil créé ainsi est persisté
dans `profils_perso` (`localStorage`, clé `acolyte_profils_perso`) — même
principe que `routines_perso`/`aventures_perso`/`entourage_perso` plus
bas : `tousLesProfils()` fusionne `PROFILS` et `profils_perso` (un profil
perso masque une éventuelle entrée en dur du même id), et c'est cette
fonction qu'il faut utiliser partout où le code cherche/liste des
profils — jamais `PROFILS` seul. `id`/`prefixe` sont identiques pour un
profil créé depuis l'app (un timestamp, ex. `enfant-1788536651477`) ;
`sprites`/`dodo` sont calculés depuis les traits choisis
(`spritesPourTraits()`, cf. "Avatars" plus bas) au moment de la création
(cf. `finaliserPremiereConfiguration()`), pas recalculés ensuite. À sa
création, un profil est amorcé avec trois
routines de départ génériques (`routinesDemarrage(prenom, silhouette)`,
cf. "Ce qui est couvert" plus haut), directement dans `routines_perso` —
ce ne sont pas des routines "en dur" spéciales, juste le point de départ,
librement modifiable ensuite. Ajouter un enfant plus tard = "Cet
appareil" → "+ Nouvel enfant" ; il apparaît alors automatiquement dans
l'écran parent "Cet appareil".

**Chaque enfant a son propre appareil** — ce n'est **pas** un sélecteur
de profil dans une même app partagée (cf. "Ce qui n'est volontairement
PAS couvert" plus haut). `profilActifId()`/`profilActif()` déterminent
une bonne fois pour toutes quel enfant un appareil donné affiche : query
param `?enfant=<id>` (une fois dans l'URL, pour un profil déjà créé —
même mécanisme que `?debug=1`, cf. plus haut), retenu ensuite dans
`localStorage` (`acolyte_enfant`) **sur cet appareil**. Si rien ne
résout (aucun profil créé, ou `acolyte_enfant` ne correspond à aucun
profil connu) : `profilActifId()` renvoie `null`, et `demarrer()` affiche
l'écran de première configuration plutôt que le parcours normal — cf.
tout en bas de `app.js`. Un parent peut aussi changer le profil d'un
appareil depuis l'espace parent ("Cet appareil", cf. plus haut) — écrit
la même clé puis recharge la page.

`cle(nomBase)` (ex. `cle("journee")`) préfixe une clé `localStorage`
propre à l'enfant actif avec `profilActif().prefixe` — cf. "État et
persistance" ci-dessous pour la liste. Deux clés restent volontairement
**partagées par appareil**, pas préfixées par enfant, car ce sont les
mêmes parents des deux côtés : le code parent (`acolyte_code_parent`) et
le mode debug (`acolyte_debug`).

### Avatars

Personnalisable par traits combinables (`app.js`) plutôt qu'un choix
figé entre quelques avatars complets : genre (`garcon`/`fille`,
détermine `silhouette` — voir plus bas), coupe de cheveux
(`COUPES_PAR_GENRE`, 2 par genre), couleur de peau (`PEAUX`), couleur de
cheveux (`CHEVEUX_COULEURS`), couleur d'yeux (`YEUX_COULEURS`). Choisis
via des menus à l'écran de première configuration
(`construireChoixApparenceInitiale()`), jamais une galerie à parcourir —
320 combinaisons (4 peaux × 5 cheveux × 4 coupes × 4 yeux) rendraient ça
impraticable. `spritesPourTraits()` résout la combinaison choisie
(`configInitiale`, ou un profil déjà créé) vers les fichiers réels ; le
choix est définitif pour ce profil (pas de re-sélection depuis l'espace
parent pour l'instant — recréer un profil si besoin, cf. "Cet appareil").

Corps/visage (`base`/`dodo`) : un fichier par combinaison, généré à
l'avance par `scripts/generate_sprites_detailed_preview.py`
(`generer_avatars_perso()`) directement dans `app/assets/avatar/perso/`,
nommés `<coupe>-<peau>-<cheveux>-<yeux>-{base,dodo}.png` — ids qui
doivent rester synchronisés entre le script et les constantes
`PEAUX`/`CHEVEUX_COULEURS`/`YEUX_COULEURS` d'`app.js` (même ids `p1-4`/
`n1-5`/`y1-4`). Vêtements : volontairement PAS concernés par ce choix
(non demandé) — un seul jeu de calques par silhouette
(`CALQUES_PAR_SILHOUETTE`, "pantalon"→`avatar-a-*`, "robe"→`avatar-c-*`),
partagé par toutes les combinaisons de cette silhouette ; `silhouette`
pilote aussi le gabarit de routines de départ amorcé à la création d'un
profil (`routinesDemarrage()`).

Ajouter une couleur/coupe = ajouter une entrée aux constantes
correspondantes des DEUX côtés (script Python ET `app.js`, mêmes ids),
relancer `python3 scripts/generate_sprites_detailed_preview.py` (régénère
tout `perso/`, pas seulement les nouvelles combinaisons). Un profil déjà
créé garde ses fichiers existants (chemin déjà résolu et stocké dans
`sprites`/`dodo`, jamais recalculé) — rien à migrer.

## État et persistance

`localStorage`, clé `cle("journee")` (ex. `enfant-1788536651477_journee`
pour un profil créé depuis l'app — cf. "Profils" ci-dessus), remise à
zéro automatiquement si la date stockée diffère d'aujourd'hui. Forme :

```
{
  jour: "2026-8-26",
  routines: { shabiller: { fait: [...idsDeTâches], valide: bool },
              partir:    { fait: [...idsDeTâches], valide: bool } },
  etoiles: 0,
  journeeFaite: bool,
  reveilFait: bool,
  reveil: { bienDormi: bool|null, humeur: "..."|null },
  seances: [ ...notes de séance du jour ],
  planning: [ { type: "routine"|"aventure"|"repas", id: "...", heure?: "HH:MM" }, ... ]
}
```

`fait` est un tableau d'**id de tâches** (pas d'index numériques) —
robuste au fait qu'il y ait plusieurs routines indépendantes.

`planning` est la version *éditable* de "Ma journée" (cf. plus haut) :
calculé une fois par `planningParDefaut()` à la création de l'état du
jour, puis modifié en place par le mode édition
(`deplacerItemPlanning`/`retirerItemPlanning`/`ajouterItemPlanning`).
Chaque item ne stocke qu'une référence `{ type, id }`, jamais le
nom/emoji : `libelleItemPlanning()` les résout à l'affichage depuis les
catalogues de routines/aventures du profil actif + `REPAS`, pour rester
à jour si le catalogue change. Une référence qui ne résout plus rien (id
supprimé du catalogue) est silencieusement ignorée à l'affichage plutôt
que de planter.

Les **pièces** sont dans une clé séparée, `cle("pieces")`, volontairement
**hors de `cle("journee")`** : contrairement aux étoiles, elles ne
doivent pas être remises à zéro au changement de jour
(`chargerPieces`/`sauverPieces`/`ajouterPieces` dans `app.js`).

L'**historique** des journées passées est dans une troisième clé,
`cle("historique")` (tableau, jamais remis à zéro, borné à 90 entrées) :
chaque journée y est archivée (`archiverJournee()`) au moment où
`chargerEtat()` détecte un changement de date, juste avant que
`cle("journee")` ne soit écrasée par la nouvelle journée. Entrée :
`{ jour, etoiles, routinesValidees: [...ids], journeeFaite, reveil, seances }`.
Consultable en lecture seule depuis l'espace parent
(`construireHistorique()`, `construireParentSeances()`).

Autres clés par enfant, toutes jamais remises à zéro au changement de
jour : `cle("planning_futur")` (plannings préparés à l'avance, map
`{ "AAAA-M-J": [items] }`, consommée le jour venu par
`consommerPlanningFuturPourAujourdhui()`), `cle("entourage_perso")`
(personnes de "Mon entourage"), `cle("minuteurs_actifs")` (minuteurs en
cours, vidée au changement de jour) et `cle("reveil")` (heure jusqu'à
laquelle l'app reste endormie).

Le **code parent** est dans `acolyte_code_parent` (une chaîne de 4
chiffres, **partagée par appareil, pas par enfant** — cf. "Profils"),
choisie à la première configuration de l'appareil — `codeParentActuel()`
retombe sur `"1234"` tant qu'aucun code n'a encore été enregistré (ne
devrait normalement pas arriver en usage réel, la première configuration
en demandant toujours un). Modifiable depuis l'espace parent
(`demarrerChangementCode()`/`sauverCodeParent()`).

Les **profils** créés depuis l'app sont dans `acolyte_profils_perso` (cf.
"Profils" plus haut) — partagée par appareil comme le code parent,
jamais remise à zéro.

Les **activités créées par un parent** sont dans `cle("aventures_perso")`
(tableau d'objets au même format que les entrées du catalogue commun),
jamais remise à zéro. `toutesLesAventures()` = `AVENTURES_COMMUNES` + ce
tableau : c'est cette fonction qu'il faut utiliser partout où on
cherche/liste des aventures (`aventureParId()`, le catalogue "Ajouter à
la journée"...), jamais le catalogue en dur seul, sous peine d'ignorer
les activités créées depuis l'app.

Les **routines créées par un parent** suivent exactement le même
principe dans `cle("routines_perso")` (même format que les trois routines
de départ), fusionnée via `toutesLesRoutines()` = socle du profil actif
(vide pour un profil créé depuis l'app, cf. "Profils") + ce tableau.
**Un socle de routines seul ne doit quasiment jamais être utilisé
directement dans le code** (menu, avatar, jauge, planning,
historique...) — toujours `toutesLesRoutines()`, sous peine qu'une
routine se comporte différemment des trois routines de départ.

**Important si tu changes la forme de `cle("journee")`** :
`chargerEtat()` appelle `etatRepare()`, qui **complète en place** les
champs manquants d'un état dont le jour est bon plutôt que de tout jeter
(seul un changement de date fait vraiment repartir de zéro — et archive
l'ancien état au lieu de le perdre, cf. ci-dessus). Avant, un
`etatValide()` tout-ou-rien repartait d'un état neuf au moindre champ
manquant, y compris quand seule la *forme* avait changé (ex. l'ajout du
champ `planning`) — **ça a fait perdre une vraie progression d'un enfant
en cours de journée**, pas juste un bug théorique. Si tu ajoutes un champ
à la forme de l'état, ajoute sa réparation dans `etatRepare()` (valeur
par défaut sensée), pas juste sa vérification. Il y a aussi un filet de
sécurité au démarrage (`try/catch` dans l'IIFE `demarrer()`) pour le
seul cas vraiment irrécupérable (JSON corrompu) — dernier recours, pas
le mécanisme principal.

## Synchro avec les téléphones des parents

Conception : `docs/produit/specs/2026-11-26-synchro-telephones-design.md` ;
plan : `docs/produit/plans/2026-11-27-synchro-telephones.md` ; serveur et
publication : `serveur/README.md`.

- **Rôles** (`acolyte_synchro_role`) : `"tablette"` (seule à écrire,
  fait foi) ou `"telephone"` (miroir de l'espace parent). Sans rôle,
  l'appareil se comporte exactement comme avant : aucun réseau, aucun
  enrobage. `roleSynchro()` / `estTelephoneParent()` dans `app.js` ne
  plantent jamais, même sans `synchro.js`.
- **Fichiers**, chargés avant `app.js` dans cet ordre :
  `synchro-cle.js` (clé de famille `K` dans IndexedDB, dérivations
  HKDF, chiffrement AES-GCM, lien `#relier=`, contenu des notifications),
  `synchro-coeur.js` (fonctions pures : `estCleSynchronisee`,
  `differences`, `appliquerChangements`, `appliquerTout`, testées dans
  `tests/`), `synchro.js` (liaison, WebSocket, file de publication,
  propositions, alertes). QR : `vendor/qrcode-generator.js` et
  `vendor/jsQR.js` (chargé seulement sans `BarcodeDetector`).
- **Ce qui se synchronise** : `acolyte_profils_perso`,
  `acolyte_code_parent` et toutes les clés du profil (`<prefixe>_…`)
  sauf `_minuteurs_actifs`. Les clés `acolyte_synchro_*` sont propres à
  l'appareil, jamais synchronisées, ni exportées, ni importées.
- **Tablette** : `localStorage.setItem`/`removeItem` sont enrobés pour
  noter les clés à publier ; une boucle de 3 s publie les enregistrements
  chiffrés. Les propositions des téléphones (diffs par chemin, comparés
  à `avant`, appliqués tout ou rien) sont vérifiées par
  `verifierPropositionTablette()` : jamais la journée d'hier non
  archivée, jamais le jour d'une journée, jamais `<prefixe>_coffres`
  (les coffres en attente, écrits par la tablette seulement). Les
  commandes passent par une fonction pure de `journee.js` :
  `relancer-routine` par `relanceToujoursValable()`, `valider-oubli`
  (`{ jour, type, id, occurrence, heure? }`, la ligne désignée par
  `designerOubli()` et retrouvée par `ligneDeLOubli()`) par
  `oubliToujoursValable()` : journée et jour envoyés égaux à aujourd'hui,
  ligne présente, encore validable, et pas en cours sur la tablette
  (`journee.enCours`, cf. `oubliEnCours()` ; le téléphone affiche alors
  « en cours sur la tablette » à la place de ✓). La tablette applique alors
  `validerParParent()` et le coffre comme pour une validation faite sur
  elle ; `finActivite()` et `ouvertureCoffreRoutine()` évitent une pièce
  ou une étoile doublée si l'enfant était dans l'activité.
  Pas de rechargement pendant la lecture à voix haute ni la question
  « habillé ? ».
- **Téléphone** : ne démarre que l'espace parent (`demarrerTelephone()`),
  derrière le code, redemandé au retour d'arrière-plan (sauf juste après
  un sélecteur de fichier, un partage ou le scan). Il n'écrit jamais la
  journée lui-même (`sauverEtat()` gardé tant que la journée reçue n'est
  pas celle du jour), ni les coffres. Valider un oubli (✓ de « Ma
  journée », masqué si la journée reçue n'est pas celle du jour) envoie
  la commande `valider-oubli` et n'écrit rien sur le téléphone. Un geste
  qui touche plusieurs clés part en une seule proposition.
- **Adresse du serveur** : `ADRESSE_SERVEUR` dans `synchro.js`, choisie
  par `location.hostname` (dev local, ou app de test). Toute autre
  origine n'a pas de serveur, donc pas de synchro.
- **Dev local** : tablette sur `http://localhost:<port>`, téléphone sur
  `http://127.0.0.1:<port>` (deux `localStorage`), serveur via
  `cd serveur && npx wrangler dev` (port 8787, `.dev.vars` ignoré par git).

## Points d'entrée utiles pour étendre

- `routinesDemarrage(prenom, silhouette)` (`app.js`) — le gabarit de
  routines amorcé à la création d'un profil (cf. "Profils" plus haut),
  chacune avec `id`, `nom`, `emoji` (repris par l'écran "Ma journée"),
  `lieu` (pilote la teinte de scène), `felicitation` (texte de fin,
  personnalisé avec le prénom), et `taches` (`zone` doit correspondre à
  un élément `.zone-cible` dans `index.html`, `calque` révèle un sprite
  du profil actif via `data-calque` — cf. `profilActif().sprites`,
  `badge` affiche un emoji via `data-badge` si aucun sprite n'existe
  encore), et `disponibleApresHeure` optionnel (nombre, 0-23) : si
  présent, la routine sort du chaînage séquentiel et se débloque à partir
  de cette heure au lieu d'attendre que les précédentes soient validées
  (cf. "Aller se coucher"). `chainee: true` (posé sur "shabiller"/
  "partir") marque une routine comme participant au chaînage/verrouillage
  séquentiel du menu (cf. `construireMenu()`) — absent sur une routine
  créée depuis l'espace parent, qui reste donc toujours disponible. Pour
  une routine créée par un parent depuis l'app, cf.
  `cle("routines_perso")`/`toutesLesRoutines()` plus haut — même format,
  sans `chainee`. Une routine apparaît automatiquement au menu.
- `REPAS` (`app.js`) — tableau plat `{ id, nom, emoji }` (+ `heureDefaut`
  optionnelle), commun à tous les profils (les repas ne dépendent pas du
  profil), purement informatif pour l'écran "Ma journée" (pas de
  tâches).
- `AVENTURES_COMMUNES` (`app.js`) — catalogue de départ commun à tous les
  profils (l'école, à titre d'exemple). Chaque aventure a `lieu`, `emoji`,
  `texteTrajet`, `texteArrivee`, `texteTrajetRetour` (trajet du retour
  vers la maison — texte générique par défaut si absent), `programme`
  (3 lignes), `personne` optionnelle (`{ emoji, nom }`, affiche un 2ᵉ
  sprite à l'arrivée à côté du vrai avatar de l'enfant actif — c'est ce
  champ qui distingue une visite chez une praticienne d'une sortie
  ordinaire, cf. "Ce qui n'est volontairement pas couvert" ; une séance
  créée depuis le planning le reçoit de la personne choisie dans
  l'entourage) et `recompensePieces` (0 = pas de récompense propre,
  sinon une pièce sort du coffre une fois le retour à la maison
  confirmé). Ajouter une aventure commune = ajouter une entrée à ce
  tableau. **Ce qui la rend accessible dans "Partir à l'aventure" est sa
  présence dans `etat.planning` du jour** : le bouton 🚗 se pose
  au-dessus de la prochaine sortie de la liste et `construireMissions()`
  ne montre qu'elle (`indexProchaineSortie()`, `journee.js`). L'ancien champ `date` n'est plus
  lu : `migrerDatesUneFois()` recopie une seule fois les aventures datées
  d'aujourd'hui ou d'un jour à venir dans le planning de ce jour-là.
- `semaine.js` — logique pure de la **semaine type** (`creerSemaineType`,
  `planningDuJour`, `ajouterAuxSeptJours`, `insererActivite`,
  `migrerActivitesDatees`, `NOMS_JOURS`), chargée avant `app.js` et
  testée sans navigateur : `node --test tests/*.test.js` depuis la racine
  du dépôt (Node 18 ou plus récent).
- `trame.js` — logique pure de la **trame de journée** (chargée après
  `semaine.js`, testée par `tests/trame.test.js`) : `jourDeBase` (trame +
  activités du jour), `retouchesDepuis`/`appliquerRetouches` (un jour à
  venir ne garde que ses différences, éléments désignés par
  `cleComparaison#rang`), `placerPreparations`/`resynchroniserPreparations`
  (routines « avant chaque sortie », items `auto: true, pour: <ref sortie>`),
  `migrerVersTrame` (reprise de la semaine type).
- Stockage de la trame (`app.js`, actif quand `cle("trame_validee") === "1"`,
  après l'aperçu) : `cle("trame")` (items), `cle("recurrences")`
  (`{ id: { jours, heure, rythme } }`), `cle("retouches")` (`{ date:
  { ajouts, retraits, heures, deplaces, preparationsRetirees } }`).
  `planningCalcule(date)` donne un jour ; l'ancienne semaine type et le
  carnet sont gardés sous `semaine_type_avant_trame` et
  `planning_futur_avant_trame`. Avant la bascule, `semaine_type` et
  `planning_futur` servent comme avant.
- `journee.js` — logique pure de la **liste du jour** (`statutsJournee`,
  `phrasesJournee`, `phraseMaintenant`, `indexAMarquer`), chargée avant
  `app.js`, testée par `tests/journee.test.js` (même commande).
- `chargerSemaineType()`/`sauverSemaineType()` (`app.js`) —
  `cle("semaine_type")`, un planning par jour de la semaine ("1" = lundi
  … "7" = dimanche). `planningParDefaut(dateKey)` renvoie le jour de la
  semaine type correspondant : c'est lui qui initialise `etat.planning`
  à chaque nouveau jour (sauf jour déjà modifié dans `planning_futur`).
  Créée au premier lancement depuis `journeeTypeHistorique()`
  (`PLANNING_DEFAUT` + routines sur mesure), recopiée sur les 7 jours.
- `planningCible` (`app.js`) — ce que l'éditeur de "Ma journée" modifie :
  `null` (aujourd'hui), `{ date }` (un jour à venir) ou `{ jourSemaine }`
  (un jour de la semaine type), via `chargerPlanningCible()`/
  `sauverPlanningCible()`. Entrées : `ciblerAujourdhui()`,
  `ouvrirJourneeFuture(dateKey)`, `ouvrirJourSemaineType(jour)`.
- `PLANNING_DEFAUT` (`app.js`) — le squelette de journée historique,
  recopié dans la semaine type à sa création. Référence les ids
  `shabiller`/`partir`/`soir` du gabarit de départ — cf.
  `routinesDemarrage()` ci-dessus.
- `synchroniserAvatar()` — recalcule les calques/badges visibles à partir
  de **toutes** les routines (pas seulement la routine en cours), pour
  que l'avatar reste cohérent entre le menu et l'écran de routine.
- `rendreGlissable(el, etape)` — moteur générique de glisser-déposer
  (pointer events, hit-test). Glisse un **clone** de `el` positionné en
  `fixed`, pas `el` lui-même (qui passe juste en `visibility:hidden` le
  temps du geste) : ça permet à `el` de vivre dans une ligne de liste,
  à côté de son texte, sans faire sauter la mise en page quand le geste
  commence.
- Panneau debug (`btn-debug-parent-appareil` en plus des boutons
  existants) affiche le code parent en clair (`debug-code-parent`, cf.
  `codeParentActuel()`) pour ajuster rapidement le code pendant les
  tests, plutôt qu'une constante en tête de fichier.
- `#silhouette-enfant` (`index.html`/`styles.css`) — l'enfant de profil
  sur l'écran de trajet est un `<path>` SVG à aplat uni (`fill`), pas un
  sprite, **partagé entre tous les profils** (à contre-jour, une
  silhouette n'a pas besoin de les distinguer) : simple à retourner
  (`scaleX(-1)`, cf. `.retour`) et à recolorer, mais grossier — à
  remplacer par un vrai sprite de profil si la direction artistique
  l'exige un jour.
- `.piece-visage` (`styles.css`) — portrait de pièce recadré via un
  positionnement `absolute` en px (pas de détourage réel) puis teinté au
  filtre CSS (`grayscale`+`sepia`+`hue-rotate`) façon profil gravé.
  `construireRecompenses()` (`app.js`) pointe la balise `<img>` vers
  `profilActif().sprites.base` : mêmes valeurs de recadrage pour tous les
  avatars, parce que tous les sprites de base viennent du même générateur
  avec la tête au même endroit sur la même grille (cf.
  `scripts/generate_sprites_detailed_preview.py`) — à recalculer
  seulement si cette grille change.
- `A_METTRE_EN_CACHE` (`sw.js`) — liste des fichiers mis en cache pour le
  fonctionnement hors-ligne. **Si tu ajoutes un asset référencé par
  `index.html`/`styles.css`/un nouvel avatar** (nouvelle image, nouvelle
  scène...), ajoute-le ici aussi, sinon il ne sera pas disponible
  hors-ligne. Incrémenter `CACHE_NAME` (ex. `acolyte-v15`) force le
  renouvellement du cache d'un appareil déjà installé au prochain
  chargement en ligne.
- `construireClavier(conteneur, onTouche)` / `majCasesCode(conteneurCases, saisi)`
  (`app.js`) — pavé numérique générique (partagé entre la vérification du
  code existant, la saisie d'un nouveau code et le tout premier code
  parent d'un profil, cf. `modeCode` dans `validerCode()`), pas un
  composant par écran. Pour un nouvel écran de code, appeler ces deux
  fonctions avec les éléments `.case-code`/`.touche-code` de cet écran
  plutôt que d'en dupliquer le HTML/JS.
