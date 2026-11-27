const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/synchro-coeur.js");

const J = JSON.stringify;
const REC = { cases: 20, posees: 12, recompenses: [{ id: "r4", case: 8, nom: "Glace" }], atteintes: [] };

test("estCleSynchronisee : clés partagées et clés locales", () => {
  for (const n of ["p_journee", "p_trame_validee", "acolyte_code_parent"]) assert.equal(C.estCleSynchronisee(n, "p"), true, n);
  for (const n of ["p_minuteurs_actifs", "acolyte_enfant", "acolyte_synchro_file", "pp_journee"]) assert.equal(C.estCleSynchronisee(n, "p"), false, n);
});

test("pièce posée et récompense renommée : les deux changements se composent", () => {
  const apres = { ...REC, recompenses: [{ id: "r4", case: 8, nom: "Crêpe" }] };
  const d = C.differences(J(REC), J(apres));
  assert.deepEqual(d, [{ chemin: ["recompenses", { id: "r4" }, "nom"], avant: "Glace", apres: "Crêpe" }]);
  const tablette = { ...REC, posees: 13 };
  const r = C.appliquerChangements(J(tablette), d);
  assert.equal(r.ok, true);
  const v = JSON.parse(r.texte);
  assert.equal(v.posees, 13);
  assert.equal(v.recompenses[0].nom, "Crêpe");
});

test("le même changement est refusé si la tablette a déjà changé le nom", () => {
  const d = C.differences(J(REC), J({ ...REC, recompenses: [{ id: "r4", case: 8, nom: "Crêpe" }] }));
  const tablette = { ...REC, recompenses: [{ id: "r4", case: 8, nom: "Gâteau" }] };
  assert.deepEqual(C.appliquerChangements(J(tablette), d), { ok: false });
});

test("liste qui a bougé : id introuvable, tableau sans id remplacé en bloc", () => {
  const d = [{ chemin: ["recompenses", { id: "r9" }, "nom"], avant: "x", apres: "y" }];
  assert.deepEqual(C.appliquerChangements(J(REC), d), { ok: false });

  const avant = { liste: [1, 2, 3] };
  const apres = { liste: [3, 2, 1, 0] };
  const d2 = C.differences(J(avant), J(apres));
  assert.deepEqual(d2, [{ chemin: ["liste"], avant: [1, 2, 3], apres: [3, 2, 1, 0] }]);
  assert.equal(C.appliquerChangements(J(avant), d2).ok, true);
  assert.deepEqual(C.appliquerChangements(J({ liste: [1, 2] }), d2), { ok: false });

  // Même longueur, sans id : comparaison par position.
  assert.deepEqual(C.differences(J({ l: [1, 2] }), J({ l: [1, 5] })), [{ chemin: ["l", 1], avant: 2, apres: 5 }]);
});

test("valeurs particulières", () => {
  const d = C.differences(null, "1");
  assert.deepEqual(d, [{ chemin: [], apres: "1" }]);
  assert.deepEqual(C.appliquerChangements(null, d), { ok: true, texte: "1" });
  assert.deepEqual(C.appliquerChangements("1", d), { ok: false });

  const d2 = C.differences("0123", "0456");
  assert.deepEqual(C.appliquerChangements("0123", d2), { ok: true, texte: "0456" });

  const ajout = C.differences(J({ a: 1 }), J({ a: 1, b: 2 }));
  assert.deepEqual(ajout, [{ chemin: ["b"], apres: 2 }]);
  assert.equal(C.appliquerChangements(J({ a: 1 }), ajout).ok, true);
  assert.deepEqual(C.appliquerChangements(J({ a: 1, b: 2 }), ajout), { ok: false });

  const t = J({ x: [1] });
  assert.deepEqual(C.differences(t, t), []);
  assert.deepEqual(C.differences(null, null), []);
});

test("propriété retirée : avant seul, et refus si la tablette l'a modifiée", () => {
  const d = C.differences(J({ a: 1, b: 2 }), J({ a: 1 }));
  assert.deepEqual(d, [{ chemin: ["b"], avant: 2 }]);
  assert.deepEqual(JSON.parse(C.appliquerChangements(J({ a: 1, b: 2 }), d).texte), { a: 1 });
  assert.deepEqual(C.appliquerChangements(J({ a: 1, b: 3 }), d), { ok: false });
});

test("aller-retour sur une journée réaliste modifiée à trois endroits", () => {
  const avant = {
    date: "2026-11-27",
    routines: [{ id: "matin", etapes: [{ id: "e1", fait: false }, { id: "e2", fait: false }] }, { id: "soir", etapes: [] }],
    planning: [{ id: "p1", titre: "École", heure: "08:30" }, { id: "p2", titre: "Goûter", heure: "16:30" }],
    note: null,
  };
  const apres = J(avant);
  const m = JSON.parse(apres);
  m.routines[0].etapes[1].fait = true;
  m.planning[1].heure = "17:00";
  m.note = "ok";
  const r = C.appliquerChangements(J(avant), C.differences(J(avant), J(m)));
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(r.texte), m);
});

test("valeurPubliee ne garde que le profil demandé", () => {
  assert.equal(C.valeurPubliee("acolyte_profils_perso", J([{ id: "a" }, { id: "b" }]), "b"), '[{"id":"b"}]');
  assert.equal(C.valeurPubliee("p_journee", "{}", "b"), "{}");
});

test("expose globalThis.SynchroCoeur", () => {
  assert.equal(globalThis.SynchroCoeur, C);
});

test("un chemin ne peut pas atteindre le prototype", () => {
  const avant = Object.getOwnPropertyNames(Object.prototype).sort();
  for (const nom of ["__proto__", "constructor", "prototype"]) {
    assert.deepEqual(C.appliquerChangements('{"a":1}', [{ chemin: [nom, "pollue"], apres: 1 }]), { ok: false }, nom);
    assert.deepEqual(C.appliquerChangements('{"a":1}', [{ chemin: [nom], apres: 1 }]), { ok: false }, nom);
  }
  assert.equal(({}).pollue, undefined);
  assert.deepEqual(Object.getOwnPropertyNames(Object.prototype).sort(), avant);
});

test("reappliquer : la tablette a posé une pièce, le renommage en attente reste visible", () => {
  const tablette = { ...REC, posees: 13 };
  const renommage = C.differences(J(REC), J({ ...REC, recompenses: [{ id: "r4", case: 8, nom: "Crêpe" }] }));
  const v = JSON.parse(C.reappliquer(J(tablette), [renommage]));
  assert.equal(v.posees, 13);
  assert.equal(v.recompenses[0].nom, "Crêpe");
});

test("reappliquer : une proposition qui ne passe plus est ignorée sans erreur", () => {
  const tablette = { ...REC, recompenses: [{ id: "r4", case: 8, nom: "Piscine" }] };
  const renommage = [{ chemin: ["recompenses", { id: "r4" }, "nom"], avant: "Glace", apres: "Crêpe" }];
  const cases = [{ chemin: ["cases"], avant: 20, apres: 25 }];
  const v = JSON.parse(C.reappliquer(J(tablette), [renommage, cases]));
  assert.equal(v.recompenses[0].nom, "Piscine");
  assert.equal(v.cases, 25);
  assert.equal(C.reappliquer(null, [renommage]), null);
  assert.equal(C.reappliquer("pas du json", [cases]), "pas du json");
  assert.equal(C.reappliquer(J(tablette), []), J(tablette));
});

test("reappliquer : les propositions s'enchaînent dans l'ordre, et une clé retirée peut revenir", () => {
  const a = C.differences(J(REC), J({ ...REC, cases: 25 }));
  const b = C.differences(J({ ...REC, cases: 25 }), J({ ...REC, cases: 30 }));
  assert.equal(JSON.parse(C.reappliquer(J(REC), [a, b])).cases, 30);
  assert.equal(C.reappliquer(null, [C.differences(null, "1")]), "1");
  assert.equal(C.reappliquer("1", [C.differences("1", null)]), null);
});

test("appliquerTout : toutes les clés passent, ou aucune", () => {
  const stock = { "p_chemin": J(REC), "p_pieces": "3" };
  const lire = cle => Object.prototype.hasOwnProperty.call(stock, cle) ? stock[cle] : null;
  const chemin = C.differences(J(REC), J({ ...REC, posees: 13 }));
  const ok = C.appliquerTout(lire, [{ cle: "p_chemin", changements: chemin }, { cle: "p_pieces", changements: C.differences("3", "4") }]);
  assert.equal(ok.ok, true);
  assert.equal(JSON.parse(ok.textes.p_chemin).posees, 13);
  assert.equal(ok.textes.p_pieces, "4");
  const refus = C.appliquerTout(lire, [{ cle: "p_chemin", changements: chemin }, { cle: "p_pieces", changements: C.differences("2", "4") }]);
  assert.deepEqual(refus, { ok: false });
  assert.equal(stock.p_pieces, "3");
});

test("appliquerTout : deux fois la même clé s'enchaîne, une clé retirée vaut null", () => {
  const lire = () => "1";
  const r = C.appliquerTout(lire, [{ cle: "p_x", changements: C.differences("1", "2") }, { cle: "p_x", changements: C.differences("2", null) }]);
  assert.deepEqual(r, { ok: true, textes: { p_x: null } });
  assert.deepEqual(C.appliquerTout(lire, []), { ok: false });
  assert.deepEqual(C.appliquerTout(lire, [{ cle: "p_x", changements: "pas une liste" }]), { ok: false });
});

// Un tableau à la racine qui change de longueur (`historique`, `aventures_perso`,
// `coffres`…) : remplacé en bloc, comparé au texte entier.
test("tableau racine : ajout et retrait d'un élément, avec ids uniques", () => {
  const un = J([{ id: "a", nom: "Piscine" }]), deux = J([{ id: "a", nom: "Piscine" }, { id: "b", nom: "Parc" }]);
  const ajout = C.differences(un, deux);
  assert.deepEqual(ajout, [{ chemin: [], avant: un, apres: deux }]);
  assert.deepEqual(C.appliquerChangements(un, ajout), { ok: true, texte: deux });
  const retrait = C.differences(deux, un);
  assert.deepEqual(C.appliquerChangements(deux, retrait), { ok: true, texte: un });
  // Depuis un tableau vide (un coffre ouvert laisse « [] »).
  const premier = C.differences("[]", J([{ id: "b" }]));
  assert.deepEqual(C.appliquerChangements("[]", premier), { ok: true, texte: J([{ id: "b" }]) });
});

test("tableau racine : ajout et retrait d'un élément, sans ids", () => {
  const avant = J([{ jour: "2026-11-26", etoiles: 2 }]), apres = J([{ jour: "2026-11-26", etoiles: 2 }, { jour: "2026-11-27", etoiles: 1 }]);
  assert.deepEqual(C.appliquerChangements(avant, C.differences(avant, apres)), { ok: true, texte: apres });
  assert.deepEqual(C.appliquerChangements(apres, C.differences(apres, avant)), { ok: true, texte: avant });
  assert.deepEqual(C.appliquerChangements(J([1, 2]), C.differences(J([1, 2]), J([1, 2, 3]))), { ok: true, texte: J([1, 2, 3]) });
  // Même longueur, sans id : toujours comparé par position.
  assert.deepEqual(C.differences(J([1, 2]), J([1, 5])), [{ chemin: [1], avant: 2, apres: 5 }]);
});

test("tableau racine : refusé si la tablette a changé la valeur entre-temps", () => {
  const un = J([{ id: "a" }]), deux = J([{ id: "a" }, { id: "b" }]);
  const ajout = C.differences(un, deux);
  assert.deepEqual(C.appliquerChangements(J([{ id: "a" }, { id: "c" }]), ajout), { ok: false });
  assert.deepEqual(C.appliquerChangements(J([{ id: "a", nom: "x" }]), ajout), { ok: false });
  assert.deepEqual(C.appliquerChangements(null, ajout), { ok: false });
  const sansId = C.differences(J([1]), J([1, 2]));
  assert.deepEqual(C.appliquerChangements(J([0]), sansId), { ok: false });
  // Le téléphone garde sa proposition par-dessus tant qu'elle passe, puis la lâche.
  assert.equal(C.reappliquer(un, [ajout]), deux);
  assert.equal(C.reappliquer(J([{ id: "z" }]), [ajout]), J([{ id: "z" }]));
});

test("tableau imbriqué : ajout et retrait d'un élément, avec et sans ids", () => {
  const avant = { liste: [{ id: "a" }], n: [1] };
  const apres = { liste: [{ id: "a" }, { id: "b" }], n: [1, 2] };
  const d = C.differences(J(avant), J(apres));
  assert.deepEqual(d, [
    { chemin: ["liste"], avant: [{ id: "a" }], apres: [{ id: "a" }, { id: "b" }] },
    { chemin: ["n"], avant: [1], apres: [1, 2] },
  ]);
  assert.deepEqual(JSON.parse(C.appliquerChangements(J(avant), d).texte), apres);
  // Un autre champ a bougé sur la tablette : le changement passe quand même.
  assert.deepEqual(JSON.parse(C.appliquerChangements(J({ ...avant, autre: 1 }), d).texte), { ...apres, autre: 1 });
  const retour = C.differences(J(apres), J(avant));
  assert.deepEqual(JSON.parse(C.appliquerChangements(J(apres), retour).texte), avant);
});

test("tableau imbriqué : refusé si la tablette a changé ce tableau entre-temps", () => {
  const avant = { liste: [{ id: "a" }] };
  const d = C.differences(J(avant), J({ liste: [{ id: "a" }, { id: "b" }] }));
  assert.deepEqual(C.appliquerChangements(J({ liste: [{ id: "a" }, { id: "c" }] }), d), { ok: false });
  assert.deepEqual(C.appliquerChangements(J({ liste: [] }), d), { ok: false });
  const sansId = C.differences(J({ n: [1] }), J({ n: [1, 2] }));
  assert.deepEqual(C.appliquerChangements(J({ n: [3] }), sansId), { ok: false });
});
