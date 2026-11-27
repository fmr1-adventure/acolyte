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

if (typeof module !== "undefined") module.exports = { estAFaire, heureAtteinte, repereEcoule, statutsJournee, phrasesJournee, phraseMaintenant, indexAMarquer, indexProchaineSortie, estValidableParParent, validerParParent, retirerCoffre, finPhrase, momentsDuJour, phraseJourAVenir };
