# Validation parent des oublis (aujourd'hui)

## Pourquoi

La journée n'avance jamais toute seule, et c'est voulu. Mais si l'enfant
oublie de cocher, ou si la tablette est déchargée, ce qu'il a réellement
fait ne lui rapporte rien : le parent ne peut que *sauter* l'élément.
Il doit pouvoir dire « c'est fait » sans que l'enfant perde le bénéfice
de ses actions.

## Décidé (27/11)

- **Aujourd'hui seulement.** Pas de rattrapage de la veille.
- **Routine validée par un parent** : elle passe en « fait », compte comme
  validée, et son ⭐ s'ajoute aux étoiles du jour (qui vont dans la jauge
  comme d'habitude). Pas de coffre. Pas d'étoile en plus pour un second
  passage (comme quand l'enfant la fait).
- **Activité validée par un parent** : elle passe en « fait ». Si elle
  rapporte une pièce, un coffre fermé attend l'enfant dans sa liste ;
  c'est lui qui l'ouvre, reçoit sa pièce, puis la pose sur son chemin.

## Approches (pour la pièce)

- **Coffre qui attend l'enfant** (retenue) : il garde le moment de
  l'ouverture ; petit élément dans la liste, pas de prise d'écran tant
  qu'il ne le touche pas.
- Pièce versée directement : l'enfant ne la « reçoit » pas.
- Pas de pièce : l'enfant perd le bénéfice de l'activité faite.

## Propositions (à corriger si besoin)

- **Où** : « Ma journée », aujourd'hui, en mode édition (déjà derrière le
  code parent). Bouton **✓ Fait** à côté de ⏭ sur chaque routine ou
  activité ni faite ni sautée. **Appui long** pour éviter l'erreur (même
  geste que la remise à zéro).
- **Pas de bouton** sur le coucher (il clôt la journée et reste à
  l'enfant), ni sur un moment au choix sans activité choisie.
- **Pas d'annulation.**
- **Le coffre côté enfant** : une carte en haut de la liste du jour, sous
  la carte « Ce matin » : « 🎁 Un coffre t'attend : [activité] ». La
  toucher ouvre le coffre habituel (même texte, même son, même pièce que
  `terminerAventure()`), puis retour à la liste. Plusieurs coffres : une
  carte chacun.
- **Coffre pas ouvert le soir** (décidé le 27/11) : il reste là le
  lendemain et les jours suivants, jusqu'à ce que l'enfant l'ouvre. Aucune
  pièce ne rejoint les pièces à poser si l'enfant ne l'a pas découverte
  lui-même.

## Le comment

- Item du planning : `fait: true` seulement. Le coffre vit à part, hors de
  la journée (qui est archivée à minuit) : une liste `cle("coffres")` de
  `{ id, pieces, jour }` (activité, nombre de pièces, jour de validation).
  L'ouverture retire l'entrée et appelle `ajouterPieces()`.
- Routine : même écriture d'état que `validerRoutineSansCoffre()` /
  `ouvrirCoffreRoutine()` (`valide`, `etoileDonnee`, `etoiles`,
  `marquerItemFait`), mais sur l'indice de la ligne validée.
- Logique pure testée sous Node quand elle peut l'être (quel item est
  validable, ce que la validation change dans l'état).
- `fonctionnalites.md` mis à jour.
