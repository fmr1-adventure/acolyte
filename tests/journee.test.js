const test = require("node:test");
const assert = require("node:assert/strict");
const J = require("../app/journee.js");

// Journée type : petit-déjeuner, S'habiller, Se préparer, déjeuner, coucher.
function journee() {
  return [
    { type: "repas", id: "petit-dej" },
    { type: "routine", id: "shabiller" },
    { type: "routine", id: "partir" },
    { type: "repas", id: "dejeuner" },
    { type: "routine", id: "soir" },
  ];
}
// Le coucher est la seule routine débloquée par l'heure.
const horaire = (heureAtteinte) => (item) => (item.id === "soir" ? heureAtteinte : null);
const NOMS = { "petit-dej": "Petit-déjeuner", shabiller: "S'habiller", partir: "Se préparer à partir", dejeuner: "Déjeuner", soir: "Aller se coucher", lecture: "Lecture" };
const nomDe = (item) => NOMS[item.id];

test("estAFaire : routines et aventures seulement", () => {
  assert.equal(J.estAFaire({ type: "routine", id: "a" }), true);
  assert.equal(J.estAFaire({ type: "aventure", id: "a" }), true);
  assert.equal(J.estAFaire({ type: "repas", id: "a" }), false);
});

test("journée neuve : maintenant = première routine, le repas d'avant est passé", () => {
  const r = J.statutsJournee(journee(), horaire(false));
  assert.equal(r.maintenant, 1);
  assert.equal(r.apres, 2);
  assert.deepEqual(r.statuts, ["repere-passe", "maintenant", "apres", "plus-tard", "plus-tard"]);
});

test("un item fait fait avancer maintenant", () => {
  const p = journee();
  p[1].fait = true;
  const r = J.statutsJournee(p, horaire(false));
  assert.equal(r.maintenant, 2);
  assert.equal(r.apres, 3);
  assert.deepEqual(r.statuts, ["repere-passe", "fait", "maintenant", "apres", "plus-tard"]);
});

// Le cas vécu : à l'heure du coucher, les activités prévues avant lui et
// pas encore faites ne sont jamais sautées.
test("le coucher débloqué attend son tour derrière ce qui n'est pas fait", () => {
  const r = J.statutsJournee(journee(), horaire(true));
  assert.equal(r.maintenant, 1);
  assert.deepEqual(r.statuts, ["repere-passe", "maintenant", "apres", "plus-tard", "plus-tard"]);
  const p = journee();
  p[1].fait = true; p[2].fait = true;
  assert.equal(J.statutsJournee(p, horaire(true)).maintenant, 4);
});

// Le coucher n'est jamais « maintenant » avant son heure : le matin, une
// fois l'école partie, la liste ne propose pas d'aller se coucher, et les
// repas de la journée restent à venir.
test("tout fait sauf le coucher avant son heure : rien maintenant, la suite reste à venir", () => {
  const p = journee();
  p[1].fait = true;
  p[2].fait = true;
  const r = J.statutsJournee(p, horaire(false));
  assert.equal(r.maintenant, null);
  assert.equal(r.apres, 3);
  assert.deepEqual(r.statuts, ["repere-passe", "fait", "fait", "apres", "plus-tard"]);
  assert.equal(J.phraseMaintenant(p, r, nomDe), "Après : Déjeuner.");
});

test("le coucher pas encore à son heure, placé avant une activité, ne la bloque pas", () => {
  const p = [
    { type: "routine", id: "shabiller", fait: true },
    { type: "routine", id: "soir" },
    { type: "aventure", id: "lecture" },
  ];
  const r = J.statutsJournee(p, horaire(false));
  assert.equal(r.maintenant, 2);
  assert.deepEqual(r.statuts, ["fait", "plus-tard", "maintenant"]);
});

test("un item sauté n'est jamais maintenant", () => {
  const p = journee();
  p[1].passe = true;
  const r = J.statutsJournee(p, horaire(false));
  assert.equal(r.maintenant, 2);
  assert.equal(r.statuts[1], "passe");
});

test("tout est fait : plus de maintenant, le repas d'après reste à venir", () => {
  const p = [
    { type: "routine", id: "shabiller", fait: true },
    { type: "repas", id: "dejeuner" },
  ];
  const r = J.statutsJournee(p, horaire(false));
  assert.equal(r.maintenant, null);
  assert.equal(r.apres, 1);
  assert.deepEqual(r.statuts, ["fait", "apres"]);
});

test("phrases lues dans l'ordre, chacune avec son index", () => {
  const p = journee();
  p[1].fait = true;
  const r = J.statutsJournee(p, horaire(false));
  assert.deepEqual(J.phrasesJournee(p, r, nomDe), [
    { index: 0, texte: "C'est fait : Petit-déjeuner." },
    { index: 1, texte: "S'habiller." },
    { index: 2, texte: "Maintenant : Se préparer à partir." },
    { index: 3, texte: "Après : Déjeuner." },
    { index: 4, texte: "Ensuite : Aller se coucher." },
  ]);
});

test("phrases : pas les items sautés", () => {
  const p = journee();
  p[0].passe = true;
  p[2].passe = true;
  const r = J.statutsJournee(p, horaire(true));
  const lues = J.phrasesJournee(p, r, nomDe).map(ph => ph.index);
  assert.deepEqual(lues, [1, 3, 4]);
});

test("phrases : journée vide", () => {
  const r = J.statutsJournee([], horaire(false));
  assert.deepEqual(J.phrasesJournee([], r, nomDe), [{ index: null, texte: "Rien de prévu aujourd'hui." }]);
});

test("phraseMaintenant dans ses quatre cas", () => {
  const p = journee();
  assert.equal(J.phraseMaintenant(p, J.statutsJournee(p, horaire(false)), nomDe), "Maintenant : S'habiller. Après : Se préparer à partir.");
  const presqueFini = journee();
  presqueFini[1].fait = true; presqueFini[2].fait = true;
  assert.equal(J.phraseMaintenant(presqueFini, J.statutsJournee(presqueFini, horaire(true)), nomDe), "Maintenant : Aller se coucher.");
  const fini = [{ type: "routine", id: "shabiller", fait: true }, { type: "repas", id: "dejeuner" }];
  assert.equal(J.phraseMaintenant(fini, J.statutsJournee(fini, horaire(false)), nomDe), "Après : Déjeuner.");
  const toutFait = [{ type: "routine", id: "shabiller", fait: true }];
  assert.equal(J.phraseMaintenant(toutFait, J.statutsJournee(toutFait, horaire(false)), nomDe), "Tout est fait pour aujourd'hui !");
  assert.equal(J.phraseMaintenant([], J.statutsJournee([], horaire(false)), nomDe), "Rien de prévu aujourd'hui.");
});

test("phrases : ce qui est fait est lu d'abord, même placé plus loin", () => {
  const p = journee();
  p[2].fait = true; // refait plus tard après une relance de S'habiller
  const r = J.statutsJournee(p, horaire(false));
  assert.deepEqual(J.phrasesJournee(p, r, nomDe).map(ph => ph.index), [0, 2, 1, 3, 4]);
});

test("indexAMarquer saute les items faits et sautés", () => {
  const p = [
    { type: "routine", id: "partir", fait: true },
    { type: "routine", id: "partir", passe: true },
    { type: "aventure", id: "partir" },
    { type: "routine", id: "partir" },
  ];
  assert.equal(J.indexAMarquer(p, "routine", "partir"), 3);
  assert.equal(J.indexAMarquer(p, "routine", "absente"), -1);
});

test("un moment au choix est à faire, une info est un repère", () => {
  assert.equal(J.estAFaire({ type: "choix", options: ["a", "b"] }), true);
  assert.equal(J.estAFaire({ type: "note", texte: "Maman vient te chercher" }), false);
  const p = [
    { type: "note", texte: "Maman vient te chercher" },
    { type: "choix", options: ["velo", "lego"] },
  ];
  const r = J.statutsJournee(p, () => null);
  assert.equal(r.maintenant, 1);
  assert.equal(r.statuts[0], "repere-passe");
});

test("indexAMarquer trouve aussi l'activité choisie d'un moment au choix", () => {
  const p = [
    { type: "choix", options: ["velo", "lego"], choisi: "lego" },
    { type: "aventure", id: "lego" },
  ];
  assert.equal(J.indexAMarquer(p, "aventure", "lego"), 0);
  p[0].fait = true;
  assert.equal(J.indexAMarquer(p, "aventure", "lego"), 1);
  assert.equal(J.indexAMarquer([{ type: "choix", options: ["velo"] }], "aventure", "velo"), -1);
});

test("une info passée n'est pas lue, une info à venir l'est", () => {
  const p = [
    { type: "note", texte: "Papi passe ce matin" },
    { type: "routine", id: "shabiller" },
    { type: "note", texte: "Maman vient te chercher" },
  ];
  const r = J.statutsJournee(p, () => null);
  const nom = (it) => it.type === "note" ? it.texte : NOMS[it.id];
  assert.deepEqual(J.phrasesJournee(p, r, nom).map(ph => ph.texte), ["Maintenant : S'habiller.", "Après : Maman vient te chercher."]);
});

test("pas de double ponctuation quand le texte en a déjà une", () => {
  const p = [{ type: "routine", id: "shabiller" }, { type: "note", texte: "Maman vient te chercher." }, { type: "note", texte: "On va au parc !" }];
  const r = J.statutsJournee(p, () => null);
  const nom = (it) => it.type === "note" ? it.texte : NOMS[it.id];
  assert.equal(J.phraseMaintenant(p, r, nom), "Maintenant : S'habiller. Après : Maman vient te chercher.");
  assert.deepEqual(J.phrasesJournee(p, r, nom).map(ph => ph.texte).slice(1), ["Après : Maman vient te chercher.", "Ensuite : On va au parc !"]);
});

// Le bouton 🚗 se pose au-dessus de la prochaine sortie à venir (ni faite,
// ni sautée, ni dépassée) ; un moment au choix ne compte qu'une fois une
// sortie choisie.
test("indexProchaineSortie : la première sortie encore à venir", () => {
  const SORTIES = { ecole: true, ortho: true };
  const estSortie = (it) => (it.type === "aventure" && SORTIES[it.id]) || (it.type === "choix" && SORTIES[it.choisi]) || false;
  const planning = [
    { type: "routine", id: "shabiller", fait: true },
    { type: "aventure", id: "ecole", passe: true },
    { type: "routine", id: "partir" },
    { type: "aventure", id: "lecture" },
    { type: "choix", options: ["lecture", "ortho"] },
    { type: "aventure", id: "ortho" },
  ];
  const r = J.statutsJournee(planning, () => null);
  assert.equal(J.indexProchaineSortie(planning, r.statuts, estSortie), 5);
  planning[4].choisi = "ortho";
  assert.equal(J.indexProchaineSortie(planning, r.statuts, estSortie), 4);
  planning[4].fait = true; planning[5].fait = true;
  assert.equal(J.indexProchaineSortie(planning, J.statutsJournee(planning, () => null).statuts, estSortie), -1);
});

test("indexProchaineSortie : une sortie pas faite reste la prochaine, même à l'heure du coucher", () => {
  const estSortie = (it) => it.type === "aventure";
  const planning = [{ type: "aventure", id: "ecole" }, { type: "routine", id: "soir" }];
  const r = J.statutsJournee(planning, (it) => (it.id === "soir" ? true : null));
  assert.equal(r.statuts[0], "maintenant");
  assert.equal(J.indexProchaineSortie(planning, r.statuts, estSortie), 0);
});

// L'heure d'un élément à faire est son heure de déblocage : avant, il
// attend « plus tard » ; sans heure, il peut être « maintenant ». Le coucher
// suit l'heure du planning, et son heure par défaut sans elle. Aucun item
// ne passe devant un autre.
test("heureAtteinte : l'heure du planning, sinon l'heure par défaut, jamais pour un repère", () => {
  assert.equal(J.heureAtteinte({ type: "aventure", id: "lecture" }, "15:00", null), null);
  assert.equal(J.heureAtteinte({ type: "aventure", id: "lecture", heure: "16:00" }, "15:59", null), false);
  assert.equal(J.heureAtteinte({ type: "aventure", id: "lecture", heure: "16:00" }, "16:00", null), true);
  assert.equal(J.heureAtteinte({ type: "routine", id: "soir" }, "18:30", "18:00"), true);
  assert.equal(J.heureAtteinte({ type: "routine", id: "soir", heure: "19:00" }, "18:30", "18:00"), false);
  assert.equal(J.heureAtteinte({ type: "routine", id: "soir", heure: "19:00" }, "19:05", "18:00"), true);
  assert.equal(J.heureAtteinte({ type: "repas", id: "gouter", heure: "16:00" }, "15:00", null), null);
});

test("une activité avec une heure attend son heure, une activité sans heure passe devant", () => {
  const p = [
    { type: "routine", id: "partir", fait: true },
    { type: "aventure", id: "ortho", heure: "16:00" },
    { type: "aventure", id: "lecture" },
    { type: "routine", id: "soir", heure: "19:00" },
  ];
  const a = (hhmm) => (it) => J.heureAtteinte(it, hhmm, it.id === "soir" ? "18:00" : null);
  let r = J.statutsJournee(p, a("10:00"));
  assert.equal(r.maintenant, 2);
  assert.deepEqual(r.statuts, ["fait", "plus-tard", "maintenant", "apres"]);
  r = J.statutsJournee(p, a("16:00"));
  assert.equal(r.maintenant, 1);
  r = J.statutsJournee(p, a("19:00"));
  assert.equal(r.maintenant, 1);
  assert.equal(r.statuts[3], "plus-tard");
  p[1].fait = true; p[2].fait = true;
  assert.equal(J.statutsJournee(p, a("18:30")).maintenant, null);
  assert.equal(J.statutsJournee(p, a("19:00")).maintenant, 3);
});

// Une activité du soir prévue après l'heure du coucher, mais placée avant
// lui : le coucher l'attend au lieu de la doubler.
test("le coucher ne double pas une activité du soir qui attend son heure", () => {
  const p = [
    { type: "routine", id: "partir", fait: true },
    { type: "aventure", id: "lecture", heure: "19:30" },
    { type: "routine", id: "soir", heure: "19:00" },
  ];
  const coucher = (it) => it.id === "soir";
  const a = (hhmm) => (it) => J.heureAtteinte(it, hhmm, null);
  let r = J.statutsJournee(p, a("19:10"), coucher);
  assert.equal(r.maintenant, null);
  assert.deepEqual(r.statuts, ["fait", "apres", "plus-tard"]);
  r = J.statutsJournee(p, a("19:30"), coucher);
  assert.equal(r.maintenant, 1);
  p[1].fait = true;
  assert.equal(J.statutsJournee(p, a("19:40"), coucher).maintenant, 2);
});

// Une routine créée par un parent atterrissait après le coucher : le
// coucher l'attend aussi.
test("le coucher attend aussi ce qui est placé après lui", () => {
  const p = [
    { type: "routine", id: "partir", fait: true },
    { type: "routine", id: "soir" },
    { type: "routine", id: "lecture" },
  ];
  const r = J.statutsJournee(p, horaire(true), (it) => it.id === "soir");
  assert.equal(r.maintenant, 2);
  assert.equal(r.statuts[1], "plus-tard");
  p[2].fait = true;
  assert.equal(J.statutsJournee(p, horaire(true), (it) => it.id === "soir").maintenant, 1);
});

// Un enfant en retard le matin garde sa routine : passée son heure, elle
// reste « maintenant » au lieu d'être doublée par la suivante.
test("une routine en retard n'est pas doublée par la suivante à son heure", () => {
  const p = [
    { type: "routine", id: "shabiller", heure: "07:30" },
    { type: "routine", id: "partir", heure: "08:00" },
    { type: "routine", id: "soir" },
  ];
  const a = (it) => J.heureAtteinte(it, "08:10", it.id === "soir" ? "18:00" : null);
  const r = J.statutsJournee(p, a);
  assert.equal(r.maintenant, 0);
  assert.deepEqual(r.statuts, ["maintenant", "apres", "plus-tard"]);
});

test("indexAMarquer : la deuxième occurrence, et à partir d'un indice", () => {
  const p = [
    { type: "routine", id: "partir", fait: true },
    { type: "aventure", id: "ecole" },
    { type: "routine", id: "partir", auto: true },
  ];
  assert.equal(J.indexAMarquer(p, "routine", "partir"), 2);
  assert.equal(J.indexAMarquer(p, "routine", "partir", 3), -1);
});

test("momentsDuJour : les activités du matin, de l'après-midi et du soir", () => {
  const items = [
    { type: "repas", id: "petit-dej", heure: "08:00" },
    { type: "aventure", id: "ecole", heure: "08:30" },
    { type: "repas", id: "dejeuner", heure: "12:00" },
    { type: "aventure", id: "seance" },
    { type: "aventure", id: "piscine", heure: "17:15" },
    { type: "choix", options: ["a", "b"] },
    { type: "aventure", id: "veillee", heure: "19:30" },
  ];
  const estActivite = it => it.type === "aventure" || it.type === "choix";
  const nomDe = it => ({ ecole: "l'école", seance: "la séance", piscine: "la piscine", veillee: "la veillée" }[it.id] || "un moment au choix");
  assert.deepEqual(J.momentsDuJour(items, estActivite, nomDe), [
    { moment: "Le matin", noms: ["l'école"] },
    { moment: "L'après-midi", noms: ["la séance", "la piscine", "un moment au choix"] },
    { moment: "Le soir", noms: ["la veillée"] },
  ]);
  assert.equal(J.phraseJourAVenir("Demain, c'est mercredi.", items, estActivite, nomDe),
    "Demain, c'est mercredi. Le matin : l'école. L'après-midi : la séance, la piscine et un moment au choix. Le soir : la veillée.");
  assert.equal(J.phraseJourAVenir("Demain, c'est dimanche.", items.slice(0, 1), estActivite, nomDe),
    "Demain, c'est dimanche. Une journée à la maison.");
});

test("relanceToujoursValable : même jour, aujourd'hui, et routine telle que le téléphone l'a vue", () => {
  const journee = { jour: "2026-11-27", routines: { matin: { fait: ["a", "b"], valide: true } } };
  const d = { routineId: "matin", jour: "2026-11-27", faitVu: ["b", "a"] };
  assert.equal(J.relanceToujoursValable(journee, d, "2026-11-27"), true);
  // Commande d'hier soir exécutée ce matin : la journée a changé.
  assert.equal(J.relanceToujoursValable(journee, { ...d, jour: "2026-11-26" }, "2026-11-27"), false);
  // Journée gardée d'hier, pas encore passée au jour suivant sur la tablette.
  assert.equal(J.relanceToujoursValable({ ...journee, jour: "2026-11-26" }, { ...d, jour: "2026-11-26" }, "2026-11-27"), false);
  // L'enfant a coché une tâche de plus depuis.
  assert.equal(J.relanceToujoursValable(journee, { ...d, faitVu: ["a"] }, "2026-11-27"), false);
  // Sans jour ni coches vues (ancienne commande), sans journée, routine absente : refusée.
  assert.equal(J.relanceToujoursValable(journee, { routineId: "matin" }, "2026-11-27"), false);
  assert.equal(J.relanceToujoursValable(null, d, "2026-11-27"), false);
  assert.equal(J.relanceToujoursValable(journee, { ...d, routineId: "soir" }, "2026-11-27"), false);
  assert.equal(J.relanceToujoursValable(journee, null, "2026-11-27"), false);
});

test("repereEcoule : un repas ou une info avec heure passe 15 min après", () => {
  assert.equal(J.repereEcoule({ type: "repas", id: "d", heure: "12:00" }, "12:14"), false);
  assert.equal(J.repereEcoule({ type: "repas", id: "d", heure: "12:00" }, "12:15"), true);
  assert.equal(J.repereEcoule({ type: "note", texte: "x", heure: "09:50" }, "10:05"), true);
  assert.equal(J.repereEcoule({ type: "repas", id: "d" }, "23:00"), false);
  assert.equal(J.repereEcoule({ type: "aventure", id: "a", heure: "08:00" }, "12:00"), false);
  assert.equal(J.repereEcoule({ type: "repas", id: "d", heure: "23:50" }, "23:59"), false);
});

test("un repas dont l'heure est passée ne reste pas « après »", () => {
  const p = [
    { type: "aventure", id: "ecole", heure: "08:30", fait: true },
    { type: "repas", id: "dejeuner", heure: "12:00" },
    { type: "repas", id: "gouter", heure: "16:30" },
    { type: "routine", id: "soir" },
  ];
  const ecoule = (h) => (it) => J.repereEcoule(it, h);
  const coucher = (it) => it.id === "soir";
  // 16:00 : le déjeuner est passé, le goûter vient après.
  let r = J.statutsJournee(p, (it) => (it.id === "soir" ? false : null), coucher, ecoule("16:00"));
  assert.deepEqual(r.statuts, ["fait", "repere-passe", "apres", "plus-tard"]);
  // 12:10 : encore dans la fenêtre, le déjeuner est annoncé.
  r = J.statutsJournee(p, (it) => (it.id === "soir" ? false : null), coucher, ecoule("12:10"));
  assert.deepEqual(r.statuts, ["fait", "apres", "plus-tard", "plus-tard"]);
  // Sans la fonction, rien ne change (compatibilité).
  r = J.statutsJournee(p, (it) => (it.id === "soir" ? false : null), coucher);
  assert.equal(r.statuts[1], "apres");
});

test("un repas passé avant la routine en cours reste passé, sans gêner maintenant", () => {
  const p = [
    { type: "routine", id: "devoirs" },
    { type: "repas", id: "gouter", heure: "16:30" },
    { type: "routine", id: "bain" },
  ];
  const r = J.statutsJournee(p, () => null, null, (it) => J.repereEcoule(it, "17:00"));
  assert.deepEqual(r.statuts, ["maintenant", "repere-passe", "apres"]);
});

// --- Validation par un parent (oubli de l'enfant, tablette déchargée) ---
const estCoucherV = (it) => it.id === "soir";
const AVENTURES_V = { piscine: { lieu: "Piscine", recompensePieces: 1 }, parc: { lieu: "Parc", recompensePieces: 0 } };
const optsV = { estCoucher: estCoucherV, aventure: (id) => AVENTURES_V[id] || null };

test("estValidableParParent : routines, activités et choix faits, jamais le coucher", () => {
  assert.equal(J.estValidableParParent({ type: "routine", id: "r" }, estCoucherV), true);
  assert.equal(J.estValidableParParent({ type: "aventure", id: "a" }, estCoucherV), true);
  assert.equal(J.estValidableParParent({ type: "choix", choisi: "a" }, estCoucherV), true);
  assert.equal(J.estValidableParParent({ type: "repas", id: "d" }, estCoucherV), false);
  assert.equal(J.estValidableParParent({ type: "choix", options: ["a", "b"] }, estCoucherV), false);
  assert.equal(J.estValidableParParent({ type: "routine", id: "r", fait: true }, estCoucherV), false);
  assert.equal(J.estValidableParParent({ type: "routine", id: "r", passe: true }, estCoucherV), false);
  assert.equal(J.estValidableParParent({ type: "routine", id: "soir" }, estCoucherV), false);
});

test("validerParParent : une routine donne son étoile, sans coffre", () => {
  const etat = { planning: [{ type: "routine", id: "r" }], routines: { r: { fait: [], valide: false, etoileDonnee: false } }, etoiles: 2 };
  const avant = JSON.stringify(etat);
  const { etat: e, coffre } = J.validerParParent(etat, 0, optsV);
  assert.equal(e.planning[0].fait, true);
  assert.equal(e.routines.r.valide, true);
  assert.equal(e.routines.r.etoileDonnee, true);
  assert.equal(e.etoiles, 3);
  assert.equal(coffre, null);
  assert.equal(JSON.stringify(etat), avant); // l'état d'origine n'est pas touché
});

test("validerParParent : une routine déjà étoilée ne donne pas d'étoile en plus", () => {
  const etat = { planning: [{ type: "routine", id: "r" }], routines: { r: { fait: [], valide: true, etoileDonnee: true } }, etoiles: 2 };
  const { etat: e } = J.validerParParent(etat, 0, optsV);
  assert.equal(e.etoiles, 2);
  assert.equal(e.planning[0].fait, true);
});

test("validerParParent : une activité à pièce laisse un coffre, pas d'étoile", () => {
  const etat = { planning: [{ type: "aventure", id: "piscine" }, { type: "aventure", id: "parc" }, { type: "choix", choisi: "piscine" }], routines: {}, etoiles: 1 };
  let r = J.validerParParent(etat, 0, optsV);
  assert.equal(r.etat.planning[0].fait, true);
  assert.deepEqual(r.coffre, { id: "piscine", nom: "Piscine", pieces: 1 });
  assert.equal(r.etat.etoiles, 1);
  r = J.validerParParent(etat, 1, optsV);
  assert.equal(r.etat.planning[1].fait, true);
  assert.equal(r.coffre, null);
  r = J.validerParParent(etat, 2, optsV);
  assert.deepEqual(r.coffre, { id: "piscine", nom: "Piscine", pieces: 1 });
});

test("validerParParent : un élément non validable ne change rien", () => {
  const etat = { planning: [{ type: "routine", id: "soir" }, { type: "repas", id: "d" }], routines: { soir: { fait: [], valide: false, etoileDonnee: false } }, etoiles: 0 };
  for (const i of [0, 1, 5]) {
    const r = J.validerParParent(etat, i, optsV);
    assert.deepEqual(r.etat, etat);
    assert.equal(r.coffre, null);
  }
});

test("retirerCoffre : retire un seul coffre identique, signale s'il manque", () => {
  const c = { id: "piscine", nom: "Piscine", pieces: 1, jour: "2026-11-27" };
  let r = J.retirerCoffre([c, Object.assign({}, c)], c);
  assert.equal(r.trouve, true);
  assert.equal(r.liste.length, 1);
  r = J.retirerCoffre([], c);
  assert.equal(r.trouve, false);
  assert.deepEqual(r.liste, []);
});

test("validerParParent : rien si la journée affichée n'est plus celle de l'état (minuit passé)", () => {
  const etat = { jour: "2026-11-28", planning: [{ type: "routine", id: "r" }], routines: {}, etoiles: 0 };
  const r = J.validerParParent(etat, 0, Object.assign({ jour: "2026-11-27" }, optsV));
  assert.deepEqual(r.etat, etat);
  assert.equal(r.coffre, null);
  assert.equal(J.validerParParent(etat, 0, Object.assign({ jour: "2026-11-28" }, optsV)).etat.etoiles, 1);
});

// --- Validation d'un oubli depuis un téléphone (commande « valider-oubli ») ---
const PLANNING_OUBLI = [
  { type: "routine", id: "matin", heure: "07:30" },
  { type: "aventure", id: "piscine", heure: "10:00" },
  { type: "repas", id: "dejeuner" },
  { type: "choix", options: ["parc", "piscine"], choisi: "piscine" },
  { type: "aventure", id: "piscine", heure: "17:00" },
  { type: "routine", id: "soir" },
];

test("designerOubli : type, id récompensé, rang parmi les mêmes, heure", () => {
  assert.deepEqual(J.designerOubli(PLANNING_OUBLI, 0), { type: "routine", id: "matin", occurrence: 0, heure: "07:30" });
  assert.deepEqual(J.designerOubli(PLANNING_OUBLI, 4), { type: "aventure", id: "piscine", occurrence: 1, heure: "17:00" });
  assert.deepEqual(J.designerOubli(PLANNING_OUBLI, 3), { type: "choix", id: "piscine", occurrence: 0 });
  assert.equal(J.designerOubli(PLANNING_OUBLI, 2), null);
  assert.equal(J.designerOubli(PLANNING_OUBLI, 9), null);
  assert.equal(J.designerOubli([{ type: "choix", options: ["parc"] }], 0), null);
});

test("ligneDeLOubli : retrouve la ligne quand d'autres lignes bougent", () => {
  const d = J.designerOubli(PLANNING_OUBLI, 4);
  assert.equal(J.ligneDeLOubli(PLANNING_OUBLI, d), 4);
  // Une ligne ajoutée en tête, une autre retirée : même ligne, autre indice.
  const bouge = [{ type: "aventure", id: "velo" }].concat(PLANNING_OUBLI.filter(it => it.type !== "repas"));
  assert.equal(J.ligneDeLOubli(bouge, d), 4);
  assert.equal(bouge[4].heure, "17:00");
  // La piscine du matin retirée : son rang désigne celle du soir, l'heure le voit.
  assert.equal(J.ligneDeLOubli(PLANNING_OUBLI.filter((_, i) => i !== 1), J.designerOubli(PLANNING_OUBLI, 1)), -1);
  // Celle du soir, plus que seule de son espèce : le rang 1 n'existe plus.
  assert.equal(J.ligneDeLOubli(PLANNING_OUBLI.filter((_, i) => i !== 1), d), -1);
  // L'heure a changé : ce n'est plus la ligne montrée.
  assert.equal(J.ligneDeLOubli(PLANNING_OUBLI.map((it, i) => (i === 4 ? { ...it, heure: "18:00" } : it)), d), -1);
  // Le moment au choix a changé d'activité : introuvable.
  const autreChoix = PLANNING_OUBLI.map((it, i) => (i === 3 ? { ...it, choisi: "parc" } : it));
  assert.equal(J.ligneDeLOubli(autreChoix, J.designerOubli(PLANNING_OUBLI, 3)), -1);
  for (const mauvais of [null, {}, { type: "routine", id: "matin" }, { type: "routine", id: "matin", occurrence: -1 }, { type: "routine", id: 3, occurrence: 0 }]) {
    assert.equal(J.ligneDeLOubli(PLANNING_OUBLI, mauvais), -1);
  }
});

test("oubliToujoursValable : aujourd'hui des deux côtés, ligne présente et encore validable", () => {
  const journee = { jour: "2026-11-27", planning: PLANNING_OUBLI };
  const d = Object.assign({ jour: "2026-11-27" }, J.designerOubli(PLANNING_OUBLI, 1));
  assert.equal(J.oubliToujoursValable(journee, d, "2026-11-27", estCoucherV), true);
  // C2 : la commande d'hier soir arrive sur la journée de ce matin.
  assert.equal(J.oubliToujoursValable({ ...journee, jour: "2026-11-28" }, d, "2026-11-28", estCoucherV), false);
  assert.equal(J.oubliToujoursValable(journee, { ...d, jour: "2026-11-26" }, "2026-11-27", estCoucherV), false);
  // La tablette n'est pas encore passée à aujourd'hui.
  assert.equal(J.oubliToujoursValable({ ...journee, jour: "2026-11-26" }, { ...d, jour: "2026-11-26" }, "2026-11-27", estCoucherV), false);
  // Déjà faite (l'enfant vient de la finir), sautée, ou le coucher.
  const faite = { ...journee, planning: PLANNING_OUBLI.map((it, i) => (i === 1 ? { ...it, fait: true } : it)) };
  assert.equal(J.oubliToujoursValable(faite, d, "2026-11-27", estCoucherV), false);
  const sautee = { ...journee, planning: PLANNING_OUBLI.map((it, i) => (i === 1 ? { ...it, passe: true } : it)) };
  assert.equal(J.oubliToujoursValable(sautee, d, "2026-11-27", estCoucherV), false);
  const coucher = Object.assign({ jour: "2026-11-27" }, J.designerOubli(PLANNING_OUBLI, 5));
  assert.equal(J.oubliToujoursValable(journee, coucher, "2026-11-27", estCoucherV), false);
  // Retirée.
  assert.equal(J.oubliToujoursValable({ ...journee, planning: PLANNING_OUBLI.filter((_, i) => i !== 1) }, d, "2026-11-27", estCoucherV), false);
  assert.equal(J.oubliToujoursValable(null, d, "2026-11-27", estCoucherV), false);
  assert.equal(J.oubliToujoursValable(journee, { type: "aventure", id: "piscine", occurrence: 0 }, "2026-11-27", estCoucherV), false);
});

test("validerParParent : la ligne validée garde la trace du parent", () => {
  const etat = { planning: [{ type: "aventure", id: "piscine" }], routines: {}, etoiles: 0 };
  assert.equal(J.validerParParent(etat, 0, optsV).etat.planning[0].valideParParent, true);
});

test("finActivite : sans validation d'un parent, la ligne est faite et la pièce donnée", () => {
  const planning = [{ type: "aventure", id: "piscine" }, { type: "aventure", id: "piscine" }];
  assert.deepEqual(J.finActivite(planning, "piscine", [], "2026-11-27"), { index: 0, coffre: null, piece: true });
  // Activité hors de la liste, ou déjà faite par l'enfant : la pièce comme avant.
  assert.deepEqual(J.finActivite([{ type: "aventure", id: "piscine", fait: true }], "piscine", [], "2026-11-27"), { index: -1, coffre: null, piece: true });
  assert.deepEqual(J.finActivite([], "parc", [], "2026-11-27"), { index: -1, coffre: null, piece: true });
});

test("finActivite : validée par un parent pendant l'activité, une seule pièce", () => {
  const coffre = { id: "piscine", nom: "Piscine", pieces: 1, jour: "2026-11-27" };
  const valide = [{ type: "aventure", id: "piscine", fait: true, valideParParent: true }];
  // Coffre encore fermé : c'est lui qu'on ouvre à la fin, pas une pièce en plus.
  assert.deepEqual(J.finActivite(valide, "piscine", [{ ...coffre, jour: "2026-11-26" }, coffre], "2026-11-27"), { index: -1, coffre, piece: true });
  // Coffre déjà ouvert : la pièce est acquise.
  assert.deepEqual(J.finActivite(valide, "piscine", [], "2026-11-27"), { index: -1, coffre: null, piece: false });
  assert.deepEqual(J.finActivite(valide, "piscine", [{ ...coffre, jour: "2026-11-26" }], "2026-11-27"), { index: -1, coffre: null, piece: false });
  // Un moment au choix validé compte pareil.
  const choix = [{ type: "choix", options: ["piscine"], choisi: "piscine", fait: true, valideParParent: true }];
  assert.deepEqual(J.finActivite(choix, "piscine", [coffre], "2026-11-27"), { index: -1, coffre, piece: true });
});

test("ouvertureCoffreRoutine : l'étoile une seule fois, même validée entre-temps", () => {
  const etat = { planning: [{ type: "routine", id: "matin" }, { type: "routine", id: "matin" }], routines: { matin: { fait: ["a"], valide: false, etoileDonnee: false } }, etoiles: 1 };
  const avant = JSON.stringify(etat);
  let r = J.ouvertureCoffreRoutine(etat, "matin");
  assert.equal(r.etoile, true);
  assert.equal(r.etat.etoiles, 2);
  assert.equal(r.etat.routines.matin.etoileDonnee, true);
  assert.deepEqual(r.etat.planning.map(it => !!it.fait), [true, false]);
  assert.equal(JSON.stringify(etat), avant);
  // Validée depuis un téléphone entre le code et l'ouverture du coffre.
  const validee = J.validerParParent(etat, 0, optsV).etat;
  assert.equal(validee.etoiles, 2);
  r = J.ouvertureCoffreRoutine(validee, "matin");
  assert.equal(r.etoile, false);
  assert.equal(r.etat.etoiles, 2);
  assert.equal(r.etat.routines.matin.valide, true);
  assert.deepEqual(r.etat.planning.map(it => !!it.fait), [true, false]);
});

test("oubliToujoursValable : refusé pendant que l'enfant fait cette routine ou cette activité", () => {
  const planning = [
    { type: "aventure", id: "velo", heure: "10:00" },
    { type: "routine", id: "prep", heure: "13:30" },
    { type: "aventure", id: "velo", heure: "16:00" },
    { type: "routine", id: "prep", heure: "15:30" },
    { type: "choix", options: ["velo", "parc"], choisi: "velo" },
  ];
  const d = (i) => Object.assign({ jour: "2026-11-27" }, J.designerOubli(planning, i));
  const avec = (enCours) => ({ jour: "2026-11-27", planning, enCours });
  // Sans rien en cours : toutes passent.
  for (const i of [0, 1, 2, 3, 4]) assert.equal(J.oubliToujoursValable(avec(undefined), d(i), "2026-11-27", estCoucherV), true, String(i));
  // L'enfant fait une préparation : aucune des deux ne se valide, le vélo oui.
  const prep = avec({ type: "routine", id: "prep" });
  assert.equal(J.oubliToujoursValable(prep, d(1), "2026-11-27", estCoucherV), false);
  assert.equal(J.oubliToujoursValable(prep, d(3), "2026-11-27", estCoucherV), false);
  assert.equal(J.oubliToujoursValable(prep, d(0), "2026-11-27", estCoucherV), true);
  // L'enfant est au vélo (trajet, arrivée…) : les deux sorties et le moment au choix qui l'a choisi.
  const velo = avec({ type: "aventure", id: "velo", sens: "aller", etape: "trajet" });
  for (const i of [0, 2, 4]) assert.equal(J.oubliToujoursValable(velo, d(i), "2026-11-27", estCoucherV), false, String(i));
  assert.equal(J.oubliToujoursValable(velo, d(1), "2026-11-27", estCoucherV), true);
  // Même id, autre type : pas en cours.
  assert.equal(J.oubliEnCours({ type: "routine", id: "velo" }, { type: "aventure", id: "velo" }), false);
  assert.equal(J.oubliEnCours(planning[0], null), false);
});
