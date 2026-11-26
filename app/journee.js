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
// parent peut passer un item.
function statutsJournee(planning, horaire, cloture) {
  const attendSonHeure = (it) => horaire(it) === false;
  const attendLaFin = (it, i) => cloture && cloture(it) && planning.some((autre, j) => j !== i && resteAFaire(autre) && !cloture(autre));
  const maintenant = planning.findIndex((it, i) => resteAFaire(it) && !attendSonHeure(it) && !attendLaFin(it, i));
  const statuts = planning.map(it => (it.fait ? "fait" : it.passe ? "passe" : null));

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

// La prochaine sortie de la liste, où se pose le bouton « Partir à
// l'aventure » : la première encore à venir (maintenant, après ou plus
// tard) — `-1` s'il n'y en a plus. `estSortie(item)` dit si un item est une
// sortie (un moment au choix ne l'est qu'une fois une sortie choisie).
function indexProchaineSortie(planning, statuts, estSortie) {
  return planning.findIndex((it, i) => ["maintenant", "apres", "plus-tard"].includes(statuts[i]) && estSortie(it));
}

if (typeof module !== "undefined") module.exports = { estAFaire, heureAtteinte, statutsJournee, phrasesJournee, phraseMaintenant, indexAMarquer, indexProchaineSortie, finPhrase, momentsDuJour, phraseJourAVenir };
