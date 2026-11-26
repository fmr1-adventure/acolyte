# Planning : une trame de journée, des activités qui s'y placent — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** remplacer la semaine type à sept journées par une trame unique, où les activités récurrentes se placent toutes seules à leur heure. Un jour retouché ne garde que ses différences. « Se préparer à partir » se place avant chaque sortie et commence par « es-tu toujours habillé ? ». En plus : le planning s'ouvre sur « Prochains jours », et le chemin terminé se voit depuis l'accueil parent.

**Architecture :** un nouveau module pur `app/trame.js`, testé sous Node, calcule la liste d'un jour en quatre temps : trame + activités du jour → retouches → préparations. `app.js` change de stockage : `cle("trame")`, `cle("recurrences")` et `cle("retouches")` remplacent `semaine_type` et `planning_futur`, qui sont gardées en sauvegarde. L'éditeur de journée existant (`screen-journee`) reste l'outil d'édition. Pour un jour à venir, la liste éditée est convertie en retouches à l'enregistrement (`retouchesDepuis`). Aujourd'hui reste une liste concrète (`etat.planning`), calculée une fois le matin. Les préparations y sont resynchronisées en direct.

**Tech Stack :** JavaScript sans framework ni dépendance, `localStorage` par profil (`cle()`), service worker ; tests avec `node --test tests/*.test.js`.

**Spec :** `docs/produit/specs/2026-11-25-trame-journee-design.md`. Maquette : canevas « Journée type — maquettes » (écrans 1 à 8).

## Global Constraints

- Aucune dépendance. Tests : `node --test tests/*.test.js` depuis la racine.
- Clés de jour `"AAAA-M-J"` sans zéro, jamais comparées comme chaînes. Jours de semaine : 1 = lundi … 7 = dimanche. Heures `"HH:MM"` sur deux chiffres, comparables comme chaînes.
- Une seule heure par activité récurrente. Elle est obligatoire dès qu'au moins un jour est coché.
- La trame est la même tous les jours, week-end compris. Pas d'heure « selon le jour ».
- Les préparations (« avant chaque sortie ») se placent à l'heure de la sortie − 30 min. Elles sont visibles dès le matin et ne s'activent qu'à leur heure. Elles ont la couleur des routines.
- Une étoile n'est jamais reprise. Une 2e occurrence d'une routine se fait sans coffre, avec ses tâches décochées.
- Le passage à la trame n'a lieu qu'après « C'est bon » sur l'aperçu. Avant, l'ancien chemin (`semaine_type`, `planning_futur`) sert tel quel.
- Textes exacts : « Journée type », « Prochains jours », « Avant chaque sortie », « automatique », « Avant de partir : es-tu toujours habillé ? », « Oui, je suis habillé », « Non, je me rhabille », « Ta nouvelle journée type », « À regarder », « Pas maintenant », « C'est bon ✓ », « 🏁 Chemin terminé : à préparer », « 🏁 Le chemin est terminé », « Préparer un nouveau chemin ».
- Aucun prénom réel dans le code, les tests ni la doc (le dépôt est publié).
- Commentaires en français, une ligne de « pourquoi » au plus.
- Version 26 partout : `VERSION_APP`, `<meta name="acolyte-version">`, `CACHE_NAME` = `"acolyte-v26"`. Ajouter `./trame.js` au cache du service worker et `<script src="trame.js">` après `semaine.js` dans `index.html`.
- Vérifier l'interface dans le navigateur sur un port jamais utilisé.
- `TODO.md` n'est jamais commité. Commits en français, terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Activité sans élément plus tardif dans la trame** (ex. 21:00) : elle se place juste avant le coucher, jamais après. → test dans la tâche 2.
2. **Deux sorties qui se suivent, ou une sortie en tout début de liste** : une seule préparation avant la première, et aucune ne se place avant le début de la liste. → tests dans la tâche 3.
3. **Retouche orpheline** (activité qui ne tombe plus ce jour-là, élément retiré de la trame, voisin disparu) : la retouche est ignorée, rien ne plante et l'élément reprend sa place calculée. → tests dans la tâche 2.
4. **Appareil neuf, ou `semaine_type` absente ou abîmée** : la migration part de `journeeTypeHistorique()` et ne lève pas d'erreur. → test dans la tâche 4.
5. **Sortie ajoutée aujourd'hui alors qu'une préparation est déjà faite** : la préparation faite n'est jamais retirée ni dédoublée. Une préparation non faite suit sa sortie. → test dans la tâche 3.

---

### Task 1: Petits correctifs de l'espace parent (chemin terminé, onglet par défaut)

**Files:**
- Modify: `app/recompenses.js` (nouvelle fonction + export)
- Modify: `app/app.js:3057` (`ongletPlanning`), `app/app.js:4580-4590` (carte « Chemin et récompenses »), `app/app.js:4660-4710` (`aDonner`, `majBadgeEspaceParent`, `construireParentChemin`)
- Test: `tests/recompenses.test.js`

**Interfaces:**
- Produces: `cheminTermine(chemin) -> boolean` (`chemin.posees >= chemin.cases`).

- [ ] **Step 1 : test qui échoue.** `cheminTermine` vaut `true` pour `{cases: 20, posees: 20}` et `false` pour `{cases: 20, posees: 19}`.
- [ ] **Step 2 :** `node --test tests/recompenses.test.js` → FAIL (`cheminTermine is not a function`).
- [ ] **Step 3 :** implémenter et exporter `cheminTermine`. Puis, dans `app.js` :
  - `ongletPlanning` démarre à `"jours"`, et `ouvrirJourSemaineType` ne le force plus à `"semaine"` au-delà de la visite en cours ;
  - le sous-titre de la carte d'accueil commence par « 🏁 Chemin terminé : à préparer » quand le chemin est terminé, avant la ligne « à donner » ;
  - `majBadgeEspaceParent` allume le point si `aDonner().length > 0 || cheminTermine(chargerChemin())` ;
  - dans `construireParentChemin`, le bloc « 🏁 Le chemin est terminé » et son bouton « Préparer un nouveau chemin » passent avant « À DONNER », et `majBadgeEspaceParent()` est appelé après le clic.
- [ ] **Step 4 :** tests → PASS. Dans le navigateur, depuis l'état debug d'un chemin plein : point sur ⚙️, carte d'accueil, bloc en tête. Le planning s'ouvre sur « Prochains jours ».
- [ ] **Step 5 : commit** « Espace parent : le chemin terminé se voit, le planning s'ouvre sur les prochains jours ».

### Task 2: Calcul d'un jour et retouches (`app/trame.js`)

**Files:**
- Create: `app/trame.js`, `tests/trame.test.js`
- Modify: `app/index.html:1246` (script), `app/sw.js:41` (cache)

**Interfaces:**
- Consumes (semaine.js, chargé avant) : `jourSemaineDe`, `tombeCeJour`, `placerSelonHeure`, `cleComparaison`, `copieProfonde`.
- Produces :
  - `Recurrence = { jours: number[], heure: "HH:MM", rythme: {toutesLes, depuis} | null }`, et `recurrences = { [idActivite]: Recurrence }` ;
  - `Retouches = { ajouts: [{item, apres: Ref|null}], retraits: Ref[], heures: {[Ref]: "HH:MM"|""}, deplaces: [{ref: Ref, apres: Ref|null}], preparationsRetirees: Ref[] }`, où `Ref = cleComparaison(item) + "#" + rang` et `rang` est l'indice de l'occurrence parmi les items de même `cleComparaison` dans la liste calculée ;
  - `refsDe(items) -> Ref[]` ;
  - `jourDeBase(trame, recurrences, cleJour, estCoucher) -> items` : la trame, puis chaque activité qui tombe ce jour-là (`jours` contient le jour et `tombeCeJour(rythme)`), insérée avec `placerSelonHeure` dans l'ordre croissant des heures, et dans l'ordre des clés de `recurrences` à heure égale. Items `{type: "aventure", id, heure}`, sans `rythme` ;
  - `appliquerRetouches(items, retouches) -> items` : retraits, puis heures, puis déplacements (l'élément est mis juste après `apres`, ou en tête si `null`), puis ajouts (juste après `apres`, ou en tête). Une `Ref` introuvable est ignorée ; un élément déplacé dont le voisin a disparu reste à sa place calculée ;
  - `retouchesDepuis(modifie, base) -> Retouches` : diffère `modifie` de `base` (items `auto` exclus des deux côtés) ;
  - `retouchesVides(r) -> boolean`.

- [ ] **Step 1 : tests qui échouent** (`tests/trame.test.js`, `process.env.TZ = "Europe/Paris"` comme `semaine.test.js`) :
  - `jourDeBase` : avec une trame `[petit-dej 08:00, shabiller, gouter 16:30, diner 19:00, soir]` et une piscine `{jours:[2], heure:"17:15", rythme:null}`, le mardi `"2026-12-1"` donne la piscine entre `gouter` et `diner`, et le mercredi `"2026-12-2"` ne la contient pas ;
  - rythme une semaine sur deux, `depuis "2026-11-30"` : présente le `"2026-12-1"`, absente le `"2026-12-8"` ;
  - **(Review 1)** une activité à 21:00 se place juste avant `soir` (`estCoucher = it => it.id === "soir"`) ;
  - aller-retour : pour une base et une liste modifiée contenant un ajout, un retrait, une heure changée et un déplacement, `appliquerRetouches(base, retouchesDepuis(modifie, base))` est `deepEqual` à `modifie` ;
  - une liste non modifiée donne `retouchesVides(...) === true` ;
  - **la retouche survit** : piscine déplacée « juste après dejeuner » ; on ajoute `{type:"routine", id:"mains"}` à la trame après `dejeuner`. La liste recalculée puis retouchée vaut `dejeuner, piscine, mains, gouter…` (exemple de la conception) ;
  - **(Review 3)** une retouche de retrait ou d'heure sur une piscine absente ce jour-là ne change rien. Un déplacement dont le voisin `apres` a disparu laisse l'élément à sa place calculée.
- [ ] **Step 2 :** `node --test tests/trame.test.js` → FAIL (module introuvable).
- [ ] **Step 3 :** implémenter les fonctions ci-dessus dans `app/trame.js`, au même format que `semaine.js` : fonctions globales et `module.exports` conditionnel, avec `require("./semaine.js")` sous Node. Brancher le script et le cache.
- [ ] **Step 4 :** tous les tests → PASS.
- [ ] **Step 5 : commit** « Trame : calcul d'un jour et retouches, sans stockage ».

### Task 3: Préparations avant chaque sortie

**Files:**
- Modify: `app/trame.js`, `tests/trame.test.js`

**Interfaces:**
- Produces :
  - `heureMoins(hhmm, minutes) -> "HH:MM"` (sans passer sous 00:00) ;
  - `placerPreparations(items, idsPreparation, estSortie, retirees) -> items`. Pour chaque sortie (`estSortie(item)`, item non `passe`) qui ne suit pas directement une autre sortie, insère juste avant elle, pour chaque id de `idsPreparation`, `{type: "routine", id, auto: true, pour: refSortie, heure?}`. L'heure vaut `heureMoins(sortie.heure, 30)` si la sortie a une heure. Saute les sorties dont la `Ref` est dans `retirees`. N'insère rien si un item `auto` avec le même `pour` existe déjà ;
  - `resynchroniserPreparations(items, idsPreparation, estSortie, retirees) -> items` : retire les items `auto` non `fait` dont la sortie a disparu, est `passe` ou suit désormais une autre sortie, puis appelle `placerPreparations`. Un item `auto` `fait` n'est jamais retiré.
  - « Suit directement » : l'item non `passe` qui précède est une sortie. Une préparation `auto` intercalée ne compte pas.

- [ ] **Step 1 : tests qui échouent :**
  - une école à 08:30 reçoit `partir` à 08:00 juste avant elle ;
  - **(Review 2)** piscine 18:00 puis anniversaire 18:30 qui se suivent : une seule préparation, avant la piscine. Une sortie en tête de liste reçoit sa préparation en index 0 ;
  - une sortie `passe`, ou dont la `Ref` est dans `retirees`, n'en reçoit pas ;
  - une sortie sans heure donne une préparation sans `heure` ;
  - **(Review 5)** `resynchroniserPreparations` : la préparation `fait` de l'école reste quand on retire l'école. Une préparation non faite disparaît quand sa sortie est sautée. Appeler deux fois de suite ne dédouble rien.
- [ ] **Step 2 :** → FAIL.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** → PASS.
- [ ] **Step 5 : commit** « Trame : se préparer à partir avant chaque sortie ».

### Task 4: Migration de la semaine type (pure)

**Files:**
- Modify: `app/trame.js`, `tests/trame.test.js`

**Interfaces:**
- Consumes : `quandDeLActivite` (semaine.js), `jourDeBase`, `retouchesDepuis`.
- Produces : `migrerVersTrame(semaineType, planningFutur, idsPreparation, estCoucher) -> { trame, recurrences, retouches, aRegarder }`, avec `aRegarder: [{genre: "certainsJours"|"heureDifferente"|"heureChoisie", item, detail}]` :
  - `trame` = les items non `aventure` du lundi (`"1"`), sans les `idsPreparation` ;
  - `recurrences[id]` = `jours` et `rythme` de `quandDeLActivite`. `heure` = l'heure commune si elle existe, sinon la plus fréquente, puis la plus tôt. Une activité sans heure prend celle de l'item qui la précède le lundi (ou son premier jour), sinon `"09:00"`. Ces deux derniers cas ajoutent un `heureChoisie` ;
  - un item non `aventure` absent du lundi mais présent un autre jour → `certainsJours` (une seule fois par `cleComparaison`). Un item de la trame avec une autre heure un autre jour → `heureDifferente` ;
  - `retouches[date]` = `retouchesDepuis(planningFutur[date], jourDeBase(trame, recurrences, date, estCoucher))` pour chaque date, sans les retouches vides.

- [ ] **Step 1 : tests qui échouent :**
  - une semaine où « partir » est tous les jours et la piscine le mardi à 17:15 → la trame n'a pas `partir`, et `recurrences.piscine` vaut `{jours:[2], heure:"17:15", rythme:null}` ;
  - une séance sans heure, placée après `dejeuner 12:00` → `heure "12:00"` et un `heureChoisie` ;
  - un moment au choix le mercredi seulement → `certainsJours`. Un déjeuner à 12:30 le samedi → `heureDifferente` ;
  - un jour de `planning_futur` égal au jour calculé → aucune retouche. Un jour avec un anniversaire en plus → un `ajouts` ;
  - **(Review 4)** `semaineType` `null` → la fonction appelante passe `creerSemaineType(journeeTypeHistorique())`. Tester que `migrerVersTrame(creerSemaineType([...]), {}, ["partir"], estCoucher)` ne lève rien et rend une trame non vide.
- [ ] **Step 2 :** → FAIL.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** → PASS.
- [ ] **Step 5 : commit** « Trame : reprise de la semaine type ».

### Task 5: Stockage, aperçu et bascule

**Files:**
- Modify: `app/app.js` (planning : `chargerSemaineType` et voisins vers 830-875, `planningParDefaut`, `chargerPlanningCible`/`sauverPlanningCible` vers 2327-2350, `construireParentPlanningJournees` vers 3066-3140, `ouvrirPlanning` 3060)
- Modify: `app/index.html` (écran `screen-parent-apercu-trame`), `app/styles.css`

**Interfaces:**
- Consumes : tâches 2 à 4.
- Produces (app.js) :
  - `trameActive() -> boolean` (`cle("trame_validee") === "1"`) ;
  - `chargerTrame()/sauverTrame(items)`, `chargerRecurrences()/sauverRecurrences(map)`, `chargerRetouches()/sauverRetouches(map)` ;
  - `idsPreparation() -> string[]` : routines dont `avantChaqueSortie === true`, ou `id === "partir"` quand le champ est absent ;
  - `estSortieItem(item) -> boolean` (aventure dont la nature ≠ `"maison"`, réutiliser le test existant vers la ligne 1589) ;
  - `planningCalcule(dateKey) -> items` = `placerPreparations(appliquerRetouches(jourDeBase(...), retouches[date] || vide), ...)` ;
  - `planningParDefaut(dateKey)` renvoie `planningCalcule` si `trameActive()`, sinon l'ancien calcul.

- [ ] **Step 1 :** brancher le stockage. Avec la trame active :
  - `chargerPlanningCible` d'une date renvoie `planningCalcule(date)` ;
  - `sauverPlanningCible` d'une date enregistre `retouchesDepuis(liste, jourDeBase(...))`, en ajoutant aux `preparationsRetirees` les `pour` des items `auto` retirés de la liste ;
  - la cible « Journée type » (`{trame: true}`, qui remplace `{jourSemaine}`) lit et écrit `chargerTrame()` ;
  - « Prochains jours » calcule « modifié / comme d'hab. » et les phrases avec `differencesJour(planningCalcule(d), placerPreparations(jourDeBase(...)))`.
  - `consommerPlanningFuturPourAujourdhui` devient, avec la trame active : la graine du matin = `planningCalcule(cleJour())`, puis la retouche du jour est supprimée.
- [ ] **Step 2 :** écran d'aperçu (maquette, écran 1). Il s'affiche à la première ouverture du planning tant que `!trameActive()`. Il montre `migrerVersTrame(...)` : trame, activités avec heure (bouton heure modifiable pour `heureChoisie`), et la rubrique « À regarder ».
  - « Pas maintenant » : rien n'est écrit.
  - « C'est bon ✓ » : copie `semaine_type` vers `semaine_type_avant_trame` et `planning_futur` vers `planning_futur_avant_trame`, écrit trame, recurrences et retouches, puis met `trame_validee` à `"1"`. `etat.planning` n'est pas touché.
- [ ] **Step 3 :** dans le navigateur, sur un port neuf, avec une semaine type de test (piscine le mardi, séance sans heure, un jour à venir modifié) : vérifier l'aperçu, la bascule, « Prochains jours » (le jour modifié garde son ajout) et la journée en cours inchangée. Puis modifier l'heure du dîner dans la trame et vérifier que le jour modifié suit.
- [ ] **Step 4 :** `node --test tests/*.test.js` → PASS.
- [ ] **Step 5 : commit** « Planning : une trame, des retouches par jour, aperçu avant la bascule ».

### Task 6: Éditeurs côté parent (journée type, fiche d'activité, routine « avant chaque sortie »)

**Files:**
- Modify: `app/app.js` (`construireJournee` / `construireEnteteSemaine` vers 2394-2530, fiche d'activité 5180-5372, formulaire routine vers 5768-5840), `app/index.html`, `app/styles.css`

**Interfaces:**
- Consumes : tâche 5.

- [ ] **Step 1 : onglet « Journée type »** (maquette, écran 2).
  - L'éditeur de la cible trame n'a plus les puces des sept jours.
  - Sous la liste : une rubrique « Avant chaque sortie » (les routines `idsPreparation()`, en lecture), puis « Activités qui reviennent ». Cette liste reprend `chargerRecurrences()`, triée par heure. Chaque activité montre son étiquette (réutiliser `etiquetteRythme`) et son heure, et ouvre sa fiche au toucher.
  - L'ajout depuis l'éditeur de la trame ne propose pas d'activité.
- [ ] **Step 2 : fiche d'activité** (écran 3).
  - Elle lit et écrit `chargerRecurrences()[id]` au lieu de `quandDeLActivite` / `appliquerQuand`.
  - Le champ heure devient unique. « Enregistrer » est refusé, avec un message à côté du champ, si au moins un jour est coché et que l'heure est vide. Décocher tous les jours supprime la récurrence.
  - La liste des prochaines fois marque « oui · HH:MM ce jour-là » quand une retouche change l'heure ce jour-là.
- [ ] **Step 3 : formulaire de routine.** Ajouter une case « Avant chaque sortie » qui enregistre `avantChaqueSortie` sur la routine perso. Elle est cochée par défaut pour `partir`. La cocher retire la routine de la trame, et la décocher la remet avant le coucher.
- [ ] **Step 4 : jours à venir** (écran 4). Les items `auto` sont affichés comme une routine, avec la mention « automatique · avant <nom de la sortie> » et le bouton ⏭. Pas de poignée ⠿ : ils suivent leur sortie. Les items retouchés ont le cadre orange.
- [ ] **Step 5 :** navigateur sur un port neuf : parcours des écrans 2, 3 et 4 de la maquette, plus un test : fiche enregistrée sans heure → refus. Tests Node → PASS.
- [ ] **Step 6 : commit** « Espace parent : éditer la journée type et l'heure unique des activités ».

### Task 7: Côté enfant — occurrences, contrôle « toujours habillé ? », aujourd'hui en direct

**Files:**
- Modify: `app/journee.js` (`indexAMarquer`), `tests/journee.test.js`
- Modify: `app/app.js` (`routinesManquantesAvantDepart` 2167, `demarrerRoutine` 2133, `finDeRoutine` / `validerRoutineSansCoffre` 4301-4520, insertion/retrait/saut d'items du jour 2650-2695, choix d'un moment au choix)

**Interfaces:**
- Consumes : `resynchroniserPreparations`, `idsPreparation`, `estSortieItem`.
- Produces : `indexAMarquer(planning, type, id, depuis?)`. Le nouveau paramètre `depuis` donne l'indice à partir duquel chercher, pour marquer l'occurrence en cours plutôt que la première.

- [ ] **Step 1 : test qui échoue** (journee.test.js). Avec deux items `routine partir`, le premier `fait`, `indexAMarquer(planning, "routine", "partir")` renvoie l'indice du second. Avec `depuis` placé après le second, il renvoie -1.
- [ ] **Step 2 :** → FAIL si le comportement manque, sinon garder le test comme garde-fou et passer à la suite.
- [ ] **Step 3 : occurrences.**
  - Démarrer une préparation dont la routine est déjà `valide` : remettre `fait = []` et `valide = false` sans toucher `etoileDonnee`. La fin passe donc par `validerRoutineSansCoffre`.
  - Le blocage de départ vérifie, pour la sortie d'indice `i`, que l'item `auto` dont `pour` désigne cette sortie est `fait` (ou `passe`). « S'habiller » reste vérifiée comme aujourd'hui.
- [ ] **Step 4 : contrôle** (écran 8).
  - Au démarrage d'une préparation, la carte de la liste affiche la question « Avant de partir : es-tu toujours habillé ? », lue par `dire()`, avec deux boutons. Elle n'est pas posée si l'item non `passe` qui précède est `shabiller` et `fait`.
  - « Oui, je suis habillé » : la routine démarre.
  - « Non, je me rhabille » : insérer `{type: "routine", id: "shabiller", auto: true, pour: même Ref}` juste avant la préparation, remettre les tâches de `shabiller` à zéro (étoile gardée), et rendre la liste. L'enfant fait « S'habiller », puis la préparation reprend sans reposer la question.
- [ ] **Step 5 : aujourd'hui en direct.** Après chaque changement de `etat.planning` côté parent (ajout, retrait, saut, déplacement) et après le choix d'une sortie dans un moment au choix, appliquer `resynchroniserPreparations` avant `sauverEtat`.
- [ ] **Step 6 :** navigateur sur un port neuf. Avec l'heure simulée du panneau debug, sur un jour « école + piscine » : la préparation du soir est visible et verrouillée avant 17:30, puis active ; « Non » fait revenir S'habiller ; les étoiles ne changent pas à la 2e occurrence ; le blocage du départ piscine fonctionne. Tests Node → PASS.
- [ ] **Step 7 : commit** « Journée : se préparer avant chaque sortie, toujours habillé ? ».

### Task 8: Documentation et version

**Files:**
- Modify: `docs/produit/fonctionnalites.md` (« Préparer le planning », « Quand une activité revient », « Chemin et récompenses », les sorties), `app/app.js` (`VERSION_APP`), `app/index.html` (meta), `app/sw.js` (`CACHE_NAME`), `app/README.md` (mention de `trame.js` et des clés de stockage)

- [ ] **Step 1 :** mettre à jour `fonctionnalites.md`, en langage non technique, avec « Journée type » et « Prochains jours » à la place de la semaine type. Version 26 aux trois endroits.
- [ ] **Step 2 :** `node --test tests/*.test.js` → PASS. Chercher dans le diff (`git diff origin/dev -- . ':!TODO.md'`) les prénoms réels de la famille → aucune ligne ajoutée.
- [ ] **Step 3 : commit** « Version 26 : la journée type, et la doc à jour ».
