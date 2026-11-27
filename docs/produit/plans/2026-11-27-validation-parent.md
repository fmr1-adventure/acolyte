# Validation parent des oublis — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** dans « Ma journée » (aujourd'hui, mode édition), un parent valide une routine ou une activité oubliée : la routine donne son ⭐, l'activité à pièce laisse un coffre que l'enfant ouvre lui-même, même les jours suivants.

**Architecture :** la règle (quoi est validable, ce que la validation écrit dans l'état du jour) est pure, dans `app/journee.js`, testée sous Node. Les coffres en attente vivent hors de la journée, dans `cle("coffres")`, pour survivre à l'archivage de minuit. `app/app.js` branche le bouton (appui long) et la carte côté enfant.

**Tech Stack :** JavaScript sans dépendance, `node --test`, PWA (service worker versionné).

**Spec :** `docs/produit/specs/2026-11-27-validation-parent-design.md`

## Global Constraints

- Aujourd'hui seulement ; pas de rattrapage de la veille.
- Aucune pièce n'entre dans `ajouterPieces()` sans que l'enfant ait ouvert le coffre.
- Pas de bouton sur le coucher (`estItemCoucher`) ni sur un moment au choix sans `choisi`. Pas d'annulation.
- Appui long : `protegerParAppuiLong(bouton, action)` (900 ms par défaut).
- Pas de prénom dans le code ni les commentaires (dépôt anonymisé) ; textes accordés via `accorderPourEnfant` / `profilActif().prenom` comme ailleurs.
- Version 29 : `VERSION_APP` (app.js), meta `acolyte-version` (index.html), `CACHE_NAME = "acolyte-v29"` (sw.js).
- Branche `feat/validation-parent` depuis `main` ; `TODO.md` jamais commité.

## Review Focus

- Routine déjà passée une fois (`etoileDonnee: true`) puis validée par un parent : aucune étoile en plus.
- Deux validations de la même activité dans la journée (deux occurrences) : deux coffres, deux pièces.
- Coffre jamais ouvert, changement de jour : la carte est toujours là le lendemain, le compte de pièces n'a pas bougé.
- Moment au choix avec `choisi` : le coffre porte l'activité choisie (son nom, sa pièce).
- Activité supprimée du catalogue alors qu'un coffre l'attend : la carte s'affiche quand même (nom gardé dans le coffre) et donne sa pièce.

---

### Task 1 : règle pure de validation (journee.js)

**Files :**
- Modify : `app/journee.js` (ajout + export)
- Test : `tests/journee.test.js`

**Interfaces :**
- Produces :
  - `estValidableParParent(item, estCoucher) -> boolean` : routine, aventure, ou choix avec `choisi` ; ni `fait`, ni `passe`, ni coucher.
  - `validerParParent(etat, i, { estCoucher, aventure }) -> { etat, coffre }` : renvoie une **copie** de `etat` (`{ planning, routines, etoiles }` au minimum). `aventure(id) -> { lieu, recompensePieces } | null`. `coffre` = `{ id, nom, pieces }` ou `null`. Item non validable : `etat` inchangé, `coffre: null`.

- [ ] **Step 1 : tests en échec** — `tests/journee.test.js` :
  - `estValidableParParent` : `true` pour `{type:"routine",id:"r"}`, `{type:"aventure",id:"a"}`, `{type:"choix",choisi:"a"}` ; `false` pour un repas, un choix sans `choisi`, un item `fait`, un item `passe`, et le coucher (`estCoucher = it => it.id === "soir"`).
  - routine : `validerParParent({ planning:[{type:"routine",id:"r"}], routines:{ r:{valide:false,etoileDonnee:false} }, etoiles:2 }, 0, opts)` → `planning[0].fait === true`, `routines.r.valide === true`, `routines.r.etoileDonnee === true`, `etoiles === 3`, `coffre === null`.
  - routine déjà étoilée (`etoileDonnee:true`, `etoiles:2`) → `etoiles === 2`, `fait === true`.
  - activité avec `recompensePieces: 1` → `fait === true`, `coffre` deep-égal `{ id:"piscine", nom:"Piscine", pieces:1 }`, `etoiles` inchangé.
  - activité à 0 pièce → `coffre === null`, `fait === true`.
  - choix `{type:"choix",choisi:"piscine"}` → coffre de `piscine`.
  - l'objet `etat` passé n'est pas modifié (comparer à une copie JSON avant l'appel).
- [ ] **Step 2 :** `node --test tests/journee.test.js` → FAIL (`is not a function`).
- [ ] **Step 3 : implémenter** les deux fonctions dans `app/journee.js`, copie via `JSON.parse(JSON.stringify(etat))` ; `routines[id]` absent → créé `{ fait: [], valide: false, etoileDonnee: false }`. Ajouter à `module.exports`.
- [ ] **Step 4 :** `node --test tests/*.test.js` → tout passe.
- [ ] **Step 5 : commit** `Validation parent : la règle (ce qui se valide, ce que ça donne)`.

### Task 2 : coffres en attente (stockage + carte enfant + ouverture)

**Files :**
- Modify : `app/app.js` (près de `construireCarteMatin`, ~l. 1726 ; `construireListeJour`, ~l. 1828), `app/styles.css`

**Interfaces :**
- Consumes : `coffre = { id, nom, pieces }` (Task 1).
- Produces :
  - `chargerCoffres() -> Array<{ id, nom, pieces, jour }>` / `sauverCoffres(liste)` sur `cle("coffres")` (via `lireJSON`/`ecrireJSON` ; valeur non-tableau → `[]`).
  - `ajouterCoffre(coffre)` : pousse `{ ...coffre, jour: cleJour() }`.
  - `construireCartesCoffres(liste)` : une carte `.carte-coffre` par coffre, insérée juste après la carte « Ce matin » dans `construireListeJour`.
  - `ouvrirCoffreEnAttente(k)`.

- [ ] **Step 1 :** stockage `chargerCoffres` / `sauverCoffres` / `ajouterCoffre`.
- [ ] **Step 2 :** carte : libellé `🎁 UN COFFRE T'ATTEND`, texte = `coffre.nom`, bouton « Ouvrir mon coffre » ; un appui sur le texte le dit à voix haute (`dire`). Affichée même pendant la lecture de la journée et au-dessus de « Rien de prévu aujourd'hui. » (appeler avant le retour anticipé de `construireListeJour`).
- [ ] **Step 3 :** `ouvrirCoffreEnAttente(k)` : `ouvrirCoffre(null, null, () => construireMenu(), avantOuverture)` où `avantOuverture` retire l'entrée `k` de `cle("coffres")`, **puis** `ajouterPieces(pieces)`, et remplit `#coffre-texte` / `#coffre-recompense-texte` et renvoie `{ texteVoix, symbolesConfettis, emojiRevele: "pièce" }` exactement comme `terminerAventure()` (factoriser ce bloc en `remplirCoffrePiece(nom, pieces)` utilisé par les deux).
- [ ] **Step 4 : vérif navigateur** (port neuf, cf. cache) : injecter `ajouterCoffre({id:"piscine",nom:"Piscine",pieces:1})`, voir la carte, l'ouvrir, constater pièces à poser +1 et la carte disparue ; recharger : toujours disparue. Injecter un coffre avec `jour` d'hier : la carte s'affiche.
- [ ] **Step 5 : commit** `Coffres en attente : l'enfant ouvre lui-même la pièce, même le lendemain`.

### Task 3 : bouton ✓ Fait dans « Ma journée »

**Files :**
- Modify : `app/app.js` (`construireJournee`, branches édition ~l. 2770 et ~l. 2800), `app/styles.css`, `docs/produit/fonctionnalites.md`, version 29 (app.js, index.html, sw.js)

**Interfaces :**
- Consumes : `estValidableParParent`, `validerParParent` (Task 1), `ajouterCoffre` (Task 2).
- Produces : `validerItemParParent(i)`.

- [ ] **Step 1 :** `validerItemParParent(i)` : `chargerEtat()` → `validerParParent(etat, i, { estCoucher: estItemCoucher, aventure: aventureParId })` → `sauverEtat` ; si `coffre`, `ajouterCoffre(coffre)` ; `construireJournee()`. Uniquement si `planningCibleEstAujourdhui()`.
- [ ] **Step 2 :** bouton `.btn-mini-edition` « ✓ », `aria-label` « Valider « nom » (appui long) », branché par `protegerParAppuiLong`, ajouté avant ⏭ quand `aujourdhui && estValidableParParent(item, estItemCoucher)` — dans les deux branches (élément normal et préparation automatique).
- [ ] **Step 3 : vérif navigateur** : routine non faite → appui long → ✓ affiché, ⭐ du jour +1, liste enfant avance ; appui court → rien ; activité à pièce → carte coffre côté enfant ; coucher et choix sans activité : pas de bouton.
- [ ] **Step 4 :** `fonctionnalites.md` (section « Préparer une journée ») : un parent peut valider un oubli ; routine → étoile ; activité à pièce → coffre que l'enfant ouvre lui-même, même plus tard. Passer en version 29.
- [ ] **Step 5 :** `node --test tests/*.test.js` → tout passe.
- [ ] **Step 6 : commit** `Ma journée : un parent valide un oubli sans que l'enfant perde son étoile ou sa pièce (v29)`.
