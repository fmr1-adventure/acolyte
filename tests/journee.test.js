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
