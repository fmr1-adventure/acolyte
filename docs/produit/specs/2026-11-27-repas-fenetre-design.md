# Repas et infos : passés 15 minutes après leur heure

## Pourquoi

Un repas ne passait que quand la liste le dépassait (un élément d'après
coché). L'après-midi, une fois l'école cochée, la liste disait encore
« Après : Déjeuner » à 16 h. Le repas doit passer tout seul.

## Décidé (27/11)

- Un repère (repas, info) qui a une heure est passé **15 minutes après
  son heure**, où qu'il soit dans la liste. Avant, il reste « après » ou
  « plus tard » comme aujourd'hui.
- Un repère sans heure garde la règle actuelle : passé quand la liste le
  dépasse.
- Les routines et activités n'avancent jamais toutes seules (un oubli se
  rattrape par une validation parent, sujet à part).
- Si ça ne suffit pas, le déjeuner deviendra une activité à part entière :
  on observe d'abord.

## Approches

- **Fenêtre de 15 min** (retenue) : le repas reste annoncé pendant qu'on
  passe à table, puis disparaît.
- Passé dès son heure : plus simple, mais le repas disparaît au moment où
  on le prend.
- Fenêtre longue (1 h) : arbitraire, le dîner resterait « après » bien
  après.

## Le comment

- `journee.js` : `repereEcoule(item, heureHHMM)` (repère avec heure,
  heure + 15 min atteinte) ; `statutsJournee` prend en option cette
  fonction et marque ces repères `repere-passe` d'emblée.
- `app.js` : `statutsDuJour` la passe avec l'heure actuelle (heure de
  debug comprise). La liste, 🔊, la lecture de la journée et « Ma journée »
  suivent, puisqu'ils partagent ce calcul ; le tic de 15 s rafraîchit la
  liste.
- Une heure tard le soir (23 h 50 + 15 min) ne passe jamais ce jour-là :
  acceptable.
