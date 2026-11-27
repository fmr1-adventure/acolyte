// Liste du jour côté enfant — logique pure, sans DOM ni stockage, testée
// sous Node (tests/journee.test.js) et chargée avant app.js dans la page.
// Un item de planning `{ type, id, heure?, fait?, passe? }` est soit à
// faire (routine, activité, moment au choix), soit un repère (repas,
// info) : un repère n'est jamais « maintenant », il est passé dès que la
// liste le dépasse.

function estAFaire(item) { return item.type === "routine" || item.type === "aventure" || item.type === "choix"; }
function resteAFaire(item) { return estAFaire(item) && !item.fait && !item.passe; }

// L'heure de déblocage d'un item à faire : son heure dans le planning,
// sinon `heureParDefaut` ("HH:MM", celle du coucher), sinon aucune. Renvoie
// `null` sans heure, sinon `true`/`false` selon que `heureHHMM` l'atteint.
// Un repère (repas, info) n'attend jamais : son heure est une indication.
function heureAtteinte(item, heureHHMM, heureParDefaut) {
  if (!estAFaire(item)) return null;
  const h = item.heure || heureParDefaut;
  return h ? heureHHMM >= h : null;
}

// Un repère (repas, info) avec une heure est passé 15 minutes après elle,
// où qu'il soit dans la liste : on a le temps de passer à table, puis
// la liste n'annonce plus un déjeuner à 16 h. Sans heure, il passe quand
// la liste le dépasse (cf. statutsJournee()).
const FENETRE_REPERE_MIN = 15;
function repereEcoule(item, heureHHMM) {
  if (estAFaire(item) || !item.heure) return false;
  const [h, m] = item.heure.split(":").map(Number);
  const fin = h * 60 + m + FENETRE_REPERE_MIN;
  const finHHMM = String(Math.floor(fin / 60)).padStart(2, "0") + ":" + String(fin % 60).padStart(2, "0");
  return heureHHMM >= finHHMM;
}

// `horaire(item)` : `null` si l'item n'a pas d'heure de déblocage, sinon
// `true`/`false` selon qu'elle est atteinte (cf. heureAtteinte()). Avant
// son heure, un item n'est jamais « maintenant » : il attend plus tard,
// même quand il ne reste rien d'autre à faire (le matin, une fois parti à
// l'école, la liste ne propose pas d'aller se coucher). À son heure, il
// prend sa place dans l'ordre de la liste, sans passer devant ce qui n'est
// pas fait. Un item sans heure peut passer devant un item qui attend la
// sienne — sauf `cloture(item)` (le coucher), qui clôt la journée : il
// attend que tout le reste soit fait, où qu'il soit dans la liste (une
// routine ajoutée après lui compris). Rien n'est jamais sauté, seul un
// parent peut passer un item. `ecoule(item)` (facultatif, cf.
// repereEcoule()) : un repère dont l'heure est passée l'est d'emblée.
function statutsJournee(planning, horaire, cloture, ecoule) {
  const attendSonHeure = (it) => horaire(it) === false;
  const attendLaFin = (it, i) => cloture && cloture(it) && planning.some((autre, j) => j !== i && resteAFaire(autre) && !cloture(autre));
  const maintenant = planning.findIndex((it, i) => resteAFaire(it) && !attendSonHeure(it) && !attendLaFin(it, i));
  const statuts = planning.map(it => (it.fait ? "fait" : it.passe ? "passe" : ecoule && ecoule(it) ? "repere-passe" : null));

  let debutSuite;
  if (maintenant !== -1) {
    statuts[maintenant] = "maintenant";
    for (let i = 0; i < maintenant; i++) {
      if (statuts[i] !== null) continue;
      statuts[i] = resteAFaire(planning[i]) ? "plus-tard" : "repere-passe";
    }
    debutSuite = maintenant + 1;
  } else {
    // Plus rien à faire : les repères d'avant le dernier item fait sont
    // passés, ceux d'après restent à venir (ex. le dîner après la
    // dernière routine).
    let dernierFait = -1;
    planning.forEach((it, i) => { if (it.fait) dernierFait = i; });
    for (let i = 0; i <= dernierFait; i++) {
      if (statuts[i] === null) statuts[i] = resteAFaire(planning[i]) ? "plus-tard" : "repere-passe";
    }
    debutSuite = dernierFait + 1;
  }

  let apres = null;
  for (let i = debutSuite; i < planning.length; i++) {
    if (statuts[i] !== null) continue;
    if (apres === null) { statuts[i] = "apres"; apres = i; } else statuts[i] = "plus-tard";
  }
  return {
    statuts,
    maintenant: maintenant === -1 ? null : maintenant,
    apres,
  };
}

// « Après : » + nom, terminé par un point — sauf si le nom (une info
// écrite par un parent) a déjà sa ponctuation.
function finPhrase(texte) { return /[.!?…]$/.test(texte.trim()) ? texte.trim() : texte + "."; }

// Lecture de toute la journée : une phrase courte par élément, ce qui est
// fait d'abord, puis maintenant / après / ensuite, sans les items sautés.
// `nomDe(item)` peut renvoyer `null` (référence orpheline) : l'item est
// alors ignoré.
function phrasesJournee(planning, resultat, nomDe) {
  const faits = [];
  const suite = [];
  const prefixes = { maintenant: "Maintenant : ", apres: "Après : ", "plus-tard": "Ensuite : " };
  resultat.statuts.forEach((statut, i) => {
    const nom = nomDe(planning[i]);
    if (!nom) return;
    // Une info passée n'est pas « faite » : elle n'est simplement plus lue.
    if (statut === "repere-passe" && planning[i].type === "note") return;
    if (statut === "fait" || statut === "repere-passe") faits.push({ index: i, nom });
    else if (prefixes[statut]) suite.push({ index: i, texte: finPhrase(prefixes[statut] + nom) });
  });
  const phrases = faits.map((f, n) => ({ index: f.index, texte: finPhrase((n === 0 ? "C'est fait : " : "") + f.nom) })).concat(suite);
  return phrases.length ? phrases : [{ index: null, texte: "Rien de prévu aujourd'hui." }];
}

// Ce que dit 🔊 sur la liste : l'élément en cours et le suivant.
function phraseMaintenant(planning, resultat, nomDe) {
  if (!planning.some(it => !it.passe)) return "Rien de prévu aujourd'hui.";
  const nom = (i) => (i === null ? null : nomDe(planning[i]));
  const m = nom(resultat.maintenant);
  const a = nom(resultat.apres);
  if (m && a) return finPhrase("Maintenant : " + m) + " " + finPhrase("Après : " + a);
  if (m) return finPhrase("Maintenant : " + m);
  if (a) return finPhrase("Après : " + a);
  return "Tout est fait pour aujourd'hui !";
}

// L'item à marquer fait quand une routine ou une activité se termine : le
// premier de ce type et de cet id qui reste à faire — pour une activité,
// un moment au choix où elle a été choisie compte aussi. `depuis` : indice
// à partir duquel chercher.
function indexAMarquer(planning, type, id, depuis) {
  return planning.findIndex((it, i) => i >= (depuis || 0) && !it.fait && !it.passe
    && ((it.type === type && it.id === id) || (type === "aventure" && it.type === "choix" && it.choisi === id)));
}

// Un jour à venir, vu par l'enfant : ses activités par moment de la
// journée. Sans heure, un élément prend celle de ce qui le précède.
function momentsDuJour(items, estActivite, nomDe) {
  const moments = [["Le matin", []], ["L'après-midi", []], ["Le soir", []]];
  let heure = "00:00";
  items.forEach(it => {
    if (it.heure) heure = it.heure;
    if (!estActivite(it)) return;
    const nom = nomDe(it);
    if (!nom) return;
    moments[heure < "12:00" ? 0 : heure < "18:00" ? 1 : 2][1].push(nom);
  });
  return moments.filter(([, noms]) => noms.length).map(([moment, noms]) => ({ moment, noms }));
}

// « A, B et C »
function enumeration(noms) {
  return noms.length > 1 ? noms.slice(0, -1).join(", ") + " et " + noms[noms.length - 1] : noms[0];
}

function phraseJourAVenir(intro, items, estActivite, nomDe) {
  const moments = momentsDuJour(items, estActivite, nomDe);
  if (!moments.length) return intro + " Une journée à la maison.";
  return [intro, ...moments.map(m => finPhrase(m.moment + " : " + enumeration(m.noms)))].join(" ");
}

// Validation par un parent (« Ma journée », aujourd'hui) d'un oubli de
// l'enfant : une routine, une activité, ou un moment au choix dont
// l'activité est choisie ; ni déjà faite, ni sautée, ni le coucher (qui
// clôt la journée et reste à l'enfant).
function estValidableParParent(item, estCoucher) {
  if (!item || item.fait || item.passe) return false;
  if (estCoucher && estCoucher(item)) return false;
  return item.type === "routine" || item.type === "aventure" || (item.type === "choix" && !!item.choisi);
}

// Ce que la validation de l'item `i` change, sur une COPIE de `etat` : une
// routine est validée et donne son étoile (une seule par jour, comme
// quand l'enfant la fait) ; une activité qui rapporte des pièces renvoie
// un `coffre` { id, nom, pieces } que l'enfant ouvrira lui-même.
// `aventure(id)` -> { lieu, recompensePieces } ou null.
// `options.jour` (facultatif) : le jour que montrait l'écran ; si minuit
// est passé entre-temps, l'indice `i` ne désigne plus la même ligne et
// rien n'est validé.
function validerParParent(etat, i, options) {
  const item = etat.planning[i];
  if (options.jour && etat.jour !== options.jour) return { etat, coffre: null };
  if (!estValidableParParent(item, options.estCoucher)) return { etat, coffre: null };
  const copie = JSON.parse(JSON.stringify(etat));
  copie.planning[i].fait = true;
  // Trace de la validation : la fin de cette activité, si l'enfant y était
  // en même temps, ne redonne pas la pièce (cf. finActivite()).
  copie.planning[i].valideParParent = true;
  if (item.type === "routine") {
    copie.routines = copie.routines || {};
    const r = copie.routines[item.id] || (copie.routines[item.id] = { fait: [], valide: false, etoileDonnee: false });
    r.valide = true;
    if (!r.etoileDonnee) { r.etoileDonnee = true; copie.etoiles = (copie.etoiles || 0) + 1; }
    return { etat: copie, coffre: null };
  }
  const id = item.type === "choix" ? item.choisi : item.id;
  const a = options.aventure(id);
  const coffre = a && a.recompensePieces > 0 ? { id, nom: a.lieu, pieces: a.recompensePieces } : null;
  return { etat: copie, coffre };
}

// Retire UN coffre en attente identique à `coffre` (par son contenu : la
// liste a pu changer depuis l'affichage). `trouve: false` : il n'y est
// plus (déjà ouvert), donc aucune pièce à donner.
function retirerCoffre(liste, coffre) {
  const cle = JSON.stringify(coffre);
  const pos = liste.findIndex(x => JSON.stringify(x) === cle);
  if (pos === -1) return { liste: liste.slice(), trouve: false };
  return { liste: liste.slice(0, pos).concat(liste.slice(pos + 1)), trouve: true };
}

// La prochaine sortie de la liste, où se pose le bouton « Partir à
// l'aventure » : la première encore à venir (maintenant, après ou plus
// tard) — `-1` s'il n'y en a plus. `estSortie(item)` dit si un item est une
// sortie (un moment au choix ne l'est qu'une fois une sortie choisie).
function indexProchaineSortie(planning, statuts, estSortie) {
  return planning.findIndex((it, i) => ["maintenant", "apres", "plus-tard"].includes(statuts[i]) && estSortie(it));
}

// Commande « relancer-routine » venue d'un téléphone : exécutée seulement si
// la journée gardée (`journee`, lue sans changer de jour) est encore celle
// d'aujourd'hui et celle que le téléphone a vue, et si la routine a toujours
// les tâches faites qu'il a montrées (`donnees.faitVu`, dans n'importe quel ordre).
function relanceToujoursValable(journee, donnees, aujourdhui) {
  if (!journee || !donnees || typeof donnees.jour !== "string" || !Array.isArray(donnees.faitVu)) return false;
  if (journee.jour !== aujourdhui || donnees.jour !== aujourdhui) return false;
  const r = journee.routines && typeof donnees.routineId === "string" ? journee.routines[donnees.routineId] : null;
  if (!r || !Array.isArray(r.fait)) return false;
  const vu = new Set(donnees.faitVu);
  return vu.size === new Set(r.fait).size && r.fait.every(id => vu.has(id));
}

// Une ligne du jour désignée sans son indice brut, qui bouge dès qu'on
// ajoute, déplace ou retire une autre ligne : son type, l'id de ce qu'elle
// récompense (l'activité choisie pour un moment au choix), son rang parmi
// les lignes de même type et de même id (comme refsDe() dans trame.js), et
// son heure si elle en a une. `null` si la ligne n'est pas validable.
function cleOubli(item) { return item.type === "choix" ? item.choisi : item.id; }
function memeOubli(item, type, id) { return !!item && item.type === type && typeof id === "string" && cleOubli(item) === id; }
function designerOubli(planning, i) {
  const item = planning[i];
  if (!item || !["routine", "aventure", "choix"].includes(item.type) || typeof cleOubli(item) !== "string") return null;
  const id = cleOubli(item);
  let occurrence = 0;
  for (let j = 0; j < i; j++) if (memeOubli(planning[j], item.type, id)) occurrence++;
  const d = { type: item.type, id, occurrence };
  if (item.heure) d.heure = item.heure;
  return d;
}
// L'indice actuel de la ligne désignée par designerOubli(), ou -1.
function ligneDeLOubli(planning, d) {
  if (!Array.isArray(planning) || !d || typeof d.type !== "string" || typeof d.id !== "string" || !Number.isInteger(d.occurrence) || d.occurrence < 0) return -1;
  let n = 0;
  for (let i = 0; i < planning.length; i++) {
    if (!memeOubli(planning[i], d.type, d.id)) continue;
    if (n++ !== d.occurrence) continue;
    if (d.heure !== undefined && planning[i].heure !== d.heure) return -1;
    return i;
  }
  return -1;
}

// La routine ou l'activité de cette ligne est-elle celle que l'enfant fait
// en ce moment sur la tablette (`enCours`, cf. memoriserEnCours() dans
// app.js) ? On ne sait pas quelle occurrence il fait : toutes comptent.
function oubliEnCours(item, enCours) {
  if (!item || !enCours || typeof enCours.id !== "string") return false;
  if (enCours.type === "routine") return memeOubli(item, "routine", enCours.id);
  if (enCours.type === "aventure") return memeOubli(item, "aventure", enCours.id) || memeOubli(item, "choix", enCours.id);
  return false;
}

// Commande « valider-oubli » venue d'un téléphone (`donnees` : { jour, type,
// id, occurrence, heure? }) : exécutée seulement si la journée gardée
// (`journee`, lue sans changer de jour) est celle d'aujourd'hui, comme le
// jour que montrait le téléphone, et si la ligne existe toujours, n'est
// ni faite ni sautée, reste validable (`estCoucher` : cf. estValidableParParent()),
// et si l'enfant n'est pas en train de faire cette routine ou cette activité :
// sa fin marquerait sinon une autre occurrence et redonnerait la récompense.
function oubliToujoursValable(journee, donnees, aujourdhui, estCoucher) {
  if (!journee || !donnees || typeof donnees.jour !== "string" || !Array.isArray(journee.planning)) return false;
  if (journee.jour !== aujourdhui || donnees.jour !== aujourdhui) return false;
  const i = ligneDeLOubli(journee.planning, donnees);
  return i !== -1 && estValidableParParent(journee.planning[i], estCoucher) && !oubliEnCours(journee.planning[i], journee.enCours);
}

// Fin d'une activité sur la tablette : la ligne à marquer faite (`index`,
// -1 s'il n'y en a plus), et si une pièce est à donner. Un parent a pu
// valider la ligne pendant que l'enfant y était (depuis un téléphone) :
// alors son coffre en attente du jour (`coffre`) est celui que l'enfant
// ouvre maintenant, et si ce coffre est déjà ouvert, la pièce est acquise.
function finActivite(planning, id, coffres, jour) {
  const index = indexAMarquer(planning, "aventure", id);
  if (index !== -1) return { index, coffre: null, piece: true };
  const validee = planning.some(it => it.fait && it.valideParParent && (memeOubli(it, "aventure", id) || memeOubli(it, "choix", id)));
  if (!validee) return { index: -1, coffre: null, piece: true };
  const coffre = (Array.isArray(coffres) ? coffres : []).find(c => c && c.id === id && c.jour === jour) || null;
  return { index: -1, coffre, piece: !!coffre };
}

// Ouverture du coffre d'une routine par l'enfant, sur une COPIE de `etat` :
// l'étoile n'est donnée que si elle ne l'est pas déjà — un parent a pu
// valider la routine depuis un téléphone entre le code et l'ouverture ; sa
// ligne est alors déjà faite, et aucune autre ne l'est à sa place.
function ouvertureCoffreRoutine(etat, routineId) {
  const copie = JSON.parse(JSON.stringify(etat));
  copie.routines = copie.routines || {};
  const r = copie.routines[routineId] || (copie.routines[routineId] = { fait: [], valide: false, etoileDonnee: false });
  r.valide = true;
  if (r.etoileDonnee) return { etat: copie, etoile: false };
  r.etoileDonnee = true;
  copie.etoiles = (copie.etoiles || 0) + 1;
  const i = indexAMarquer(copie.planning || [], "routine", routineId);
  if (i !== -1) copie.planning[i].fait = true;
  return { etat: copie, etoile: true };
}

if (typeof module !== "undefined") module.exports = { relanceToujoursValable, designerOubli, ligneDeLOubli, oubliEnCours, oubliToujoursValable, finActivite, ouvertureCoffreRoutine, estAFaire, heureAtteinte, repereEcoule, statutsJournee, phrasesJournee, phraseMaintenant, indexAMarquer, indexProchaineSortie, estValidableParParent, validerParParent, retirerCoffre, finPhrase, momentsDuJour, phraseJourAVenir };
