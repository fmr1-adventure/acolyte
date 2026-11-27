// Synchro des appareils de la famille, première partie : configuration et liaison (tablette ↔ téléphones).
// Rien ne s'exécute au chargement : un appareil sans `acolyte_synchro_role` reste exactement comme avant.
(function () {
  const C = () => globalThis.SynchroCle;
  // Serveur selon l'origine de l'app : dev local, app de test sur Cloudflare, ou app publiée
  // (fmr1-adventure.github.io). Toute autre origine (un fork, par exemple) n'a pas de serveur :
  // pas de synchro, l'app marche comme avant (cf. serveur/README.md pour héberger le sien).
  const ADRESSE_SERVEUR = {
    "localhost": "http://localhost:8787",
    "127.0.0.1": "http://localhost:8787",
    "acolyte-test.acolyte-serveur.workers.dev": "https://acolyte-serveur.acolyte-serveur.workers.dev",
    "fmr1-adventure.github.io": "https://acolyte-serveur.acolyte-serveur.workers.dev",
  }[location.hostname] || "";

  const CLE_ROLE = "acolyte_synchro_role";
  const CLE_FILE = "acolyte_synchro_file";
  const CLE_APPAREIL = "acolyte_synchro_appareil";
  const CLE_ANCIENNE = "acolyte_synchro_ancienne_famille";

  const CLE_VERSIONS = "acolyte_synchro_versions";
  // Sur la tablette : réponses déjà données, rejouées si le serveur renvoie la même proposition.
  const CLE_PROPOSITIONS = "acolyte_synchro_propositions";

  const journal = detail => { if (typeof noterJournal === "function") noterJournal("synchro", detail); };
  // Appels d'origine de Storage, gardés avant l'enrobage : les écritures internes ne sont jamais captées.
  const origine = { setItem: Storage.prototype.setItem, removeItem: Storage.prototype.removeItem, getItem: Storage.prototype.getItem };
  function lireLocal(cle) { try { return origine.getItem.call(localStorage, cle); } catch (e) { return null; } }
  function ecrireLocal(cle, valeur) { try { origine.setItem.call(localStorage, cle, valeur); } catch (e) {} }
  function retirerLocal(cle) { try { origine.removeItem.call(localStorage, cle); } catch (e) {} }

  function role() {
    const r = lireLocal(CLE_ROLE);
    return r === "tablette" || r === "telephone" ? r : null;
  }

  // Un réseau qui ne répond pas ne doit jamais laisser un écran en attente sans fin.
  async function requete(chemin, options) {
    const arret = new AbortController();
    const minuterie = setTimeout(() => arret.abort(), 8000);
    try { return await fetch(ADRESSE_SERVEUR + chemin, Object.assign({ signal: arret.signal }, options)); }
    finally { clearTimeout(minuterie); }
  }

  const jetonDe = async K => (await C().deriverCles(K)).jeton;

  // Le serveur ne reçoit que l'identifiant et l'empreinte du jeton, jamais K.
  async function enregistrerFamille(familleId, K) {
    const empreinte = await C().empreinte(await jetonDe(K));
    const rep = await requete("/familles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ familleId, empreinte }),
    });
    if (rep.status !== 201) throw new Error("création de famille refusée (" + rep.status + ")");
  }

  // Toutes les clés synchronisées entrent dans la file : la tâche 6 les publie.
  function remplirFile() {
    const profil = typeof profilActif === "function" ? profilActif() : null;
    if (!profil) return;
    let file = [];
    try { const f = JSON.parse(lireLocal(CLE_FILE)); if (Array.isArray(f)) file = f; } catch (e) {}
    const noms = new Set(file);
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const nom = localStorage.key(i);
        if (nom && globalThis.SynchroCoeur.estCleSynchronisee(nom, profil.prefixe)) noms.add(nom);
      }
    } catch (e) {}
    ecrireLocal(CLE_FILE, JSON.stringify([...noms]));
  }

  async function nouvelleFamille() {
    if (!navigator.onLine) throw new Error("hors ligne");
    const K = C().genererCleFamille(), familleId = C().genererFamilleId();
    await enregistrerFamille(familleId, K);
    await C().garderCle({ familleId, K });
    ecrireLocal(CLE_ROLE, "tablette");
    remplirFile();
  }

  async function creerFamille() {
    if (role() === "telephone") throw new Error("appareil relié comme téléphone");
    await nouvelleFamille();
    // Sans rôle au démarrage, rien n'était lancé : la tablette commence à publier tout de suite.
    lancer();
  }

  async function lienDeLaFamille() {
    const cle = await C().lireCle();
    if (!cle) throw new Error("aucune famille sur cet appareil");
    return C().lienRelier(location.origin + location.pathname, cle.familleId, cle.K);
  }

  // Un appareil non relié qui porte un enfant est une tablette avec des données d'origine.
  function aDesDonneesEnfant() {
    if (lireLocal("acolyte_enfant")) return true;
    try { const p = JSON.parse(lireLocal("acolyte_profils_perso")); if (Array.isArray(p) && p.length) return true; } catch (e) {}
    try { if (typeof tousLesProfils === "function" && Object.keys(tousLesProfils()).length) return true; } catch (e) {}
    return false;
  }

  // Des profils sans miroir reçu sont des données d'origine : jamais effacées.
  // Couplage : la tâche 7 pose acolyte_synchro_position à la première réception depuis la tablette.
  const donneesSansMiroir = () => aDesDonneesEnfant() && !lireLocal("acolyte_synchro_position");

  // Une tablette ne devient jamais téléphone : sa clé et les données de l'enfant seraient perdues.
  // Un téléphone déjà relié repart de zéro (position, propositions, miroir de l'ancienne famille) :
  // il renvoie true, et l'appelant recharge la page (cf. relierDepuisTexte dans app.js).
  async function relierCeTelephone(texte) {
    if (role() === "tablette") return false;
    if (role() === null && aDesDonneesEnfant()) return false;
    const lu = C().lireLienRelier(texte);
    if (!lu) return false;
    if (role() === "telephone") {
      if (donneesSansMiroir()) { journal("liaison refusée : données d'enfant sans miroir"); return false; }
      let ancienne = null;
      try { ancienne = await C().lireCle(); } catch (e) {}
      await couperTelephone();
      await desabonner(ancienne);
      await C().garderCle(lu);
      try { localStorage.clear(); } catch (e) {}
    } else {
      await C().garderCle(lu);
    }
    ecrireLocal(CLE_ROLE, "telephone");
    return true;
  }

  // Après la première publication confirmée dans la nouvelle famille (tâche 6) : l'ancienne peut partir.
  async function supprimerAncienneFamille() {
    let ancienne = null;
    try { ancienne = JSON.parse(lireLocal(CLE_ANCIENNE)); } catch (e) {}
    if (!ancienne || !ancienne.familleId || !ancienne.jeton) { retirerLocal(CLE_ANCIENNE); return; }
    try {
      const rep = await requete("/familles/" + encodeURIComponent(ancienne.familleId), {
        method: "DELETE",
        headers: { Authorization: "Bearer " + ancienne.jeton },
      });
      // 404 ou 401 : déjà supprimée, ou plus jamais supprimable avec ce jeton.
      if (rep.status === 204 || rep.status === 404 || rep.status === 401) retirerLocal(CLE_ANCIENNE);
      else journal("suppression de l'ancienne famille : " + rep.status);
    } catch (e) {
      journal("suppression de l'ancienne famille : réseau");
    }
  }

  async function changerCleFamille() {
    if (role() !== "tablette") throw new Error("seule la tablette change la clé");
    if (!navigator.onLine) throw new Error("hors ligne");
    const ancienne = await C().lireCle();
    // Deux changements sans publication entre eux : l'avant-dernière famille part tout de suite.
    if (lireLocal(CLE_ANCIENNE)) await supprimerAncienneFamille();
    await nouvelleFamille();
    const jetonAncien = ancienne ? await jetonDe(ancienne.K) : null;
    if (ancienne) ecrireLocal(CLE_ANCIENNE, JSON.stringify({ familleId: ancienne.familleId, jeton: jetonAncien }));
    reconnecter();
    lancer();
  }

  // Désabonnement au mieux : un téléphone hors ligne doit pouvoir se délier quand même.
  async function desabonner(cle) {
    const appareil = lireLocal(CLE_APPAREIL);
    if (cle && appareil) {
      try {
        await requete("/familles/" + encodeURIComponent(cle.familleId) + "/abonnements/" + encodeURIComponent(appareil), {
          method: "DELETE",
          headers: { Authorization: "Bearer " + await jetonDe(cle.K) },
        });
      } catch (e) { journal("désabonnement : réseau"); }
    }
    try {
      const enregistrement = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      const abonnement = enregistrement && enregistrement.pushManager && await enregistrement.pushManager.getSubscription();
      if (abonnement) await abonnement.unsubscribe();
    } catch (e) { journal("désabonnement du navigateur impossible"); }
  }

  // Réservé au téléphone : sur la tablette, vider localStorage effacerait les données de l'enfant.
  async function delierCeTelephone() {
    if (role() !== "telephone") return;
    if (donneesSansMiroir()) { journal("déliaison refusée : données d'enfant sans miroir"); return; }
    let cle = null;
    try { cle = await C().lireCle(); } catch (e) {}
    await desabonner(cle);
    try { await C().oublierCle(); } catch (e) { journal("clé non effacée"); }
    try { localStorage.clear(); } catch (e) {}
    location.reload();
  }

  // ---------------------------------------------------------------------
  // Deuxième partie (tâche 6) : la tablette capte ses écritures, les publie,
  // et applique les propositions et commandes venues des téléphones.
  // ---------------------------------------------------------------------
  const MAX_LOT = 200;              // serveur : items par « publier »
  const MAX_PAQUET = 400000;        // serveur : taille d'un paquet
  // Clés trop grosses pour un paquet : un marqueur part à leur place, la clé repart à sa prochaine écriture.
  const CLE_TROP_GROS = "acolyte_synchro_trop_gros";
  const MAX_MESSAGE_UTILE = 400 * 1024; // sous les 512 Ko d'un message serveur
  const DELAI_PUBLICATION_MS = 3000;
  const DELAI_ENVOL_MS = 20000;     // sans « publie » dans ce délai, la file est renvoyée
  const DELAI_MAX_RECONNEXION_MS = 60000;
  const MAX_REPONSES_GARDEES = 100;

  let contexte = null;              // {prefixe, profilId, prenom}, gardé même sans rôle
  let lance = false;
  const commandes = {};
  const rappelsAppliques = [];

  let socket = null, authentifiee = false, connexionEnCours = false, arretDefinitif = false;
  let generation = 0;               // change à chaque déliaison ou nouvelle clé : une connexion en cours d'ouverture devient caduque
  let delaiReconnexion = 1000, minuterieReconnexion = null, echecSignale = false;
  let cles = null;                  // {cleChiffrement, cleNoms, jeton}
  const idsParNom = new Map();
  let enVol = null, envolDepuis = 0;  // Map id → nom du lot envoyé, en attente de « publie »
  const reecritesPendantEnvol = new Set();
  let publicationEnCours = false;
  let attentes = [];                // [{noms, fin}] : propositions qui attendent leur publication
  let traitements = Promise.resolve();

  const estSynchro = nom => !!contexte && typeof nom === "string" && !nom.startsWith("acolyte_synchro_")
    && globalThis.SynchroCoeur.estCleSynchronisee(nom, contexte.prefixe);

  function lireJson(cle, defaut) {
    try { const v = JSON.parse(lireLocal(cle)); return v === null || v === undefined ? defaut : v; } catch (e) { return defaut; }
  }
  function lireFile() { const f = lireJson(CLE_FILE, []); return Array.isArray(f) ? f.filter(n => typeof n === "string") : []; }
  function lireTropGros() { const f = lireJson(CLE_TROP_GROS, []); return Array.isArray(f) ? f.filter(n => typeof n === "string") : []; }

  // Capter : synchrone et sans exception, appelé juste après l'écriture d'origine.
  function noterEcriture(nom) {
    const file = lireFile();
    if (!file.includes(nom)) { file.push(nom); ecrireLocal(CLE_FILE, JSON.stringify(file)); }
    if (enVol && [...enVol.values()].includes(nom)) reecritesPendantEnvol.add(nom);
  }

  // Une écriture qui ne change rien n'entre pas dans la file : chargerEtat() réécrit journee à chaque lecture.
  function installerEnrobage() {
    const proto = Storage.prototype;
    proto.setItem = function (nom, valeur) {
      let capter = false;
      try { capter = this === localStorage && estSynchro(String(nom)) && origine.getItem.call(this, String(nom)) !== String(valeur); } catch (e) {}
      const r = origine.setItem.call(this, nom, valeur);
      if (capter) { try { noterEcriture(String(nom)); } catch (e) {} }
      return r;
    };
    proto.removeItem = function (nom) {
      let capter = false;
      try { capter = this === localStorage && estSynchro(String(nom)) && origine.getItem.call(this, String(nom)) !== null; } catch (e) {}
      const r = origine.removeItem.call(this, nom);
      if (capter) { try { noterEcriture(String(nom)); } catch (e) {} }
      return r;
    };
  }

  const socketPrete = () => !!socket && authentifiee && socket.readyState === 1;

  function envoyer(s, message) {
    if (s !== socket || !socketPrete()) return false;
    try { s.send(JSON.stringify(message)); return true; } catch (e) { return false; }
  }

  async function idDe(nom) {
    if (!idsParNom.has(nom)) idsParNom.set(nom, await C().idEnregistrement(cles.cleNoms, nom));
    return idsParNom.get(nom);
  }

  function retirerDeLaFile(noms) {
    if (!noms.length) return;
    ecrireLocal(CLE_FILE, JSON.stringify(lireFile().filter(n => !noms.includes(n))));
  }

  // Publier : la valeur actuelle de chaque clé de la file, jamais une valeur gardée en mémoire.
  async function publier() {
    if (!socketPrete() || publicationEnCours) return;
    if (enVol) {
      if (Date.now() - envolDepuis < DELAI_ENVOL_MS) return;
      enVol = null; reecritesPendantEnvol.clear();
    }
    const s = socket;
    publicationEnCours = true;
    try {
      const file = lireFile();
      if (!file.length) return;
      const versions = lireJson(CLE_VERSIONS, {});
      const items = [], noms = new Map(), ecartees = [];
      let taille = 0;
      for (const nom of file) {
        if (items.length >= MAX_LOT) break;
        if (!estSynchro(nom)) { ecartees.push(nom); continue; }
        const texte = lireLocal(nom);
        const valeur = texte === null ? null : globalThis.SynchroCoeur.valeurPubliee(nom, texte, contexte.profilId);
        const version = (Number.isInteger(versions[nom]) ? versions[nom] : 0) + 1;
        let paquet = await C().chiffrer(cles.cleChiffrement, { cle: nom, valeur, version, auteur: "tablette" });
        const tropGros = lireTropGros();
        if (paquet.length > MAX_PAQUET) {
          if (!tropGros.includes(nom)) { tropGros.push(nom); ecrireLocal(CLE_TROP_GROS, JSON.stringify(tropGros)); journal("clé trop grosse"); }
          paquet = await C().chiffrer(cles.cleChiffrement, { cle: nom, trop_gros: true, version, auteur: "tablette" });
        } else if (tropGros.includes(nom)) {
          ecrireLocal(CLE_TROP_GROS, JSON.stringify(tropGros.filter(n => n !== nom)));
        }
        if (items.length && taille + paquet.length > MAX_MESSAGE_UTILE) break;
        versions[nom] = version;
        const id = await idDe(nom);
        items.push({ id, paquet });
        noms.set(id, nom);
        taille += paquet.length + id.length + 20;
      }
      ecrireLocal(CLE_VERSIONS, JSON.stringify(versions));
      retirerDeLaFile(ecartees);
      if (!items.length || s !== socket || !socketPrete()) return;
      enVol = noms; envolDepuis = Date.now(); reecritesPendantEnvol.clear();
      if (!envoyer(s, { t: "publier", items })) enVol = null;
    } catch (e) {
      journal("publication impossible");
    } finally {
      publicationEnCours = false;
    }
  }

  function verifierAttentes(fin) {
    const file = lireFile();
    attentes = attentes.filter(a => {
      if (fin || !a.noms.some(n => file.includes(n))) { a.fin(); return false; }
      return true;
    });
  }

  // Résout quand ces clés ont quitté la file (publiées), ou au plus tard après le délai.
  function attendrePublication(noms) {
    return new Promise(fin => {
      const a = { noms, fin };
      attentes.push(a);
      setTimeout(() => { attentes = attentes.filter(x => x !== a); fin(); }, DELAI_ENVOL_MS);
      verifierAttentes(false);
      publier();
    });
  }

  function recuPublie(ids) {
    if (!enVol || !Array.isArray(ids)) return;
    const publiees = [];
    for (const id of ids) {
      const nom = enVol.get(id);
      if (nom === undefined) continue;
      if (reecritesPendantEnvol.has(nom)) reecritesPendantEnvol.delete(nom);
      else publiees.push(nom);
    }
    enVol = null;
    retirerDeLaFile(publiees);
    verifierAttentes(false);
    // Première publication confirmée dans la famille actuelle : l'ancienne peut partir.
    if (lireLocal(CLE_ANCIENNE)) supprimerAncienneFamille().catch(() => journal("suppression de l'ancienne famille impossible"));
    if (lireFile().length) setTimeout(publier, 0);
  }

  function reponsesGardees() { const r = lireJson(CLE_PROPOSITIONS, {}); return r && typeof r === "object" && !Array.isArray(r) ? r : {}; }
  function garderReponse(id, reponse) {
    const r = reponsesGardees();
    r[id] = reponse;
    const ids = Object.keys(r);
    for (const vieux of ids.slice(0, Math.max(0, ids.length - MAX_REPONSES_GARDEES))) delete r[vieux];
    ecrireLocal(CLE_PROPOSITIONS, JSON.stringify(r));
  }

  const cheminValide = ch => Array.isArray(ch) && ch.every(p => typeof p === "string" || Number.isInteger(p)
    || (p && typeof p === "object" && typeof p.id === "string"));

  // Vérifications propres à l'app (ex. la journée d'hier pas encore archivée) : (cle, changements) -> raison | null.
  const verifications = [];

  // Une proposition porte une ou plusieurs clés (`items`), ou une seule (`cle`, `changements`, ancienne forme).
  // Tout passe ou rien. Synchrone de la lecture à l'écriture : rien ne peut s'intercaler.
  function appliquerProposition(m) {
    const items = Array.isArray(m.items) ? m.items : [{ cle: m.cle, changements: m.changements }];
    if (!items.length) return { ok: false, raison: "format" };
    for (const item of items) {
      if (!item || !estSynchro(item.cle)) return { ok: false, raison: "interdit" };
      if (!Array.isArray(item.changements) || !item.changements.length || !item.changements.every(c => c && typeof c === "object" && cheminValide(c.chemin))) {
        return { ok: false, raison: "format" };
      }
      for (const verifier of verifications) {
        let raison = null;
        try { raison = verifier(item.cle, item.changements); } catch (e) { raison = "erreur"; }
        if (raison) return { ok: false, raison: String(raison) };
      }
    }
    // acolyte_profils_perso : appliquée sur la liste complète, les profils sont désignés par leur id.
    const r = globalThis.SynchroCoeur.appliquerTout(lireLocal, items);
    if (!r.ok) return { ok: false, raison: "change" };
    for (const [nom, texte] of Object.entries(r.textes)) {
      if (texte === null) localStorage.removeItem(nom); else localStorage.setItem(nom, texte);
    }
    return { ok: true };
  }

  function executerCommande(m) {
    const executer = typeof m.nom === "string" && Object.prototype.hasOwnProperty.call(commandes, m.nom) ? commandes[m.nom] : null;
    if (!executer) return { ok: false, raison: "inconnue" };
    let r;
    try { r = executer(m.donnees); } catch (e) { journal("commande en échec"); return { ok: false, raison: "erreur" }; }
    if (!r || r.ok !== true) return { ok: false, raison: (r && typeof r.raison === "string") ? r.raison : "erreur" };
    return { ok: true };
  }

  function prevenirApplique() {
    for (const rappel of rappelsAppliques) { try { rappel(); } catch (e) { journal("rappel après application en échec"); } }
  }

  async function traiterProposition(s, item) {
    if (!item || typeof item.id !== "string" || typeof item.paquet !== "string") return;
    const dejaDonnee = reponsesGardees()[item.id];
    if (dejaDonnee) {
      // Rejeu après coupure : la clé modifiée part d'abord, la réponse ensuite.
      if (dejaDonnee.ok) await attendrePublication(lireFile());
      envoyer(socket, { t: "repondre", id: item.id, paquet: await C().chiffrer(cles.cleChiffrement, dejaDonnee) });
      return;
    }
    let m = null;
    try { m = await C().dechiffrer(cles.cleChiffrement, item.paquet); } catch (e) { journal("proposition illisible"); }
    if (s !== socket) return;
    let resultat;
    try {
      if (!m || typeof m !== "object") resultat = { ok: false, raison: "illisible" };
      else if (m.type === "proposition") resultat = appliquerProposition(m);
      else if (m.type === "commande") resultat = executerCommande(m);
      else resultat = { ok: false, raison: "inconnue" };
    } catch (e) {
      journal("proposition en échec");
      resultat = { ok: false, raison: "erreur" };
    }
    const reponse = resultat.ok ? { ok: true } : { ok: false, raison: resultat.raison };
    // Gardée avant tout envoi : un renvoi après coupure reçoit la même réponse, sans réappliquer.
    garderReponse(item.id, reponse);
    if (resultat.ok) await attendrePublication(lireFile());
    envoyer(socket, { t: "repondre", id: item.id, paquet: await C().chiffrer(cles.cleChiffrement, reponse) });
    // Laisse partir la réponse avant un éventuel rechargement de l'écran.
    if (resultat.ok) setTimeout(prevenirApplique, 1000);
  }

  function recuPropositions(s, items) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      traitements = traitements.then(() => traiterProposition(s, item)).catch(() => journal("proposition en échec"));
    }
  }

  function planifierReconnexion() {
    if (arretDefinitif || minuterieReconnexion) return;
    minuterieReconnexion = setTimeout(() => { minuterieReconnexion = null; connecter(); }, delaiReconnexion);
    delaiReconnexion = Math.min(delaiReconnexion * 2, DELAI_MAX_RECONNEXION_MS);
  }

  function signalerEchec(detail) {
    if (echecSignale) return;
    echecSignale = true;
    journal(detail);
  }

  async function connecter() {
    if (socket || connexionEnCours || arretDefinitif || !ADRESSE_SERVEUR) return;
    connexionEnCours = true;
    const miene = generation;
    let s, caduque = false;
    try {
      const famille = await C().lireCle();
      if (!famille) { journal("aucune clé de famille"); arretDefinitif = true; return; }
      if (arretDefinitif || miene !== generation) { caduque = miene !== generation; return; }
      const clesDerivees = await C().deriverCles(famille.K);
      // Déliée ou reliée à une autre famille pendant l'attente : on n'ouvre rien vers l'ancienne.
      if (arretDefinitif || miene !== generation) { caduque = miene !== generation; return; }
      cles = clesDerivees;
      idsParNom.clear();
      s = new WebSocket(ADRESSE_SERVEUR.replace(/^http/, "ws") + "/familles/" + encodeURIComponent(famille.familleId) + "/flux");
    } catch (e) {
      signalerEchec("connexion impossible");
      planifierReconnexion();
      return;
    } finally {
      connexionEnCours = false;
      // Nouvelle clé arrivée pendant l'attente : la demande de reconnexion d'alors a été ignorée, on la refait.
      if (caduque && !arretDefinitif) setTimeout(connecter, 0);
    }
    if (!s) return;
    socket = s; authentifiee = false;
    const telephone = role() === "telephone";
    // La tablette n'a rien à recevoir des enregistrements : elle en est la seule autrice.
    // Le téléphone reprend après la dernière position reçue.
    const depuis = telephone ? positionRecue() : Number.MAX_SAFE_INTEGER;
    s.onopen = () => { try { s.send(JSON.stringify({ t: "auth", jeton: cles.jeton, role: role(), depuis })); } catch (e) {} };
    s.onmessage = e => {
      if (s !== socket) return;
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      if (!m || typeof m !== "object") return;
      if (!authentifiee) {
        authentifiee = true;
        delaiReconnexion = 1000;
        echecSignale = false;
        if (!telephone) setTimeout(publier, 0);
      }
      if (telephone) {
        if (m.t === "enregistrements") recuEnregistrements(m.items);
        // Les réponses suivent toujours les enregistrements à l'authentification : ce qui reste
        // en attente après elles part (ou repart) vers la tablette.
        else if (m.t === "reponses") recuReponses(m.items, s);
        return;
      }
      if (m.t === "publie") recuPublie(m.ids);
      else if (m.t === "propositions") recuPropositions(s, m.items);
    };
    s.onerror = () => {};
    s.onclose = e => {
      if (s !== socket) return;
      socket = null; authentifiee = false; enVol = null; reecritesPendantEnvol.clear();
      verifierAttentes(true);
      if (e.code === 4001) {
        arretDefinitif = true;
        journal("connexion refusée par le serveur");
        if (telephone) { plusRelie = true; prevenir("plus-relie"); }
        return;
      }
      signalerEchec("connexion perdue");
      planifierReconnexion();
    };
  }

  // Après un changement de clé : on repart sur la nouvelle famille.
  function reconnecter() {
    if (!lance) return;
    generation++;
    const s = socket;
    socket = null; authentifiee = false; enVol = null; reecritesPendantEnvol.clear(); cles = null;
    verifierAttentes(true);
    if (s) { try { s.close(1000, "nouvelle clé"); } catch (e) {} }
    arretDefinitif = false; delaiReconnexion = 1000;
    if (minuterieReconnexion) { clearTimeout(minuterieReconnexion); minuterieReconnexion = null; }
    connecter();
  }

  function lancer() {
    if (lance || !contexte || role() !== "tablette") return;
    lance = true;
    installerEnrobage();
    setInterval(() => { publier(); }, DELAI_PUBLICATION_MS);
    window.addEventListener("online", () => {
      if (socket) { publier(); return; }
      delaiReconnexion = 1000;
      if (minuterieReconnexion) { clearTimeout(minuterieReconnexion); minuterieReconnexion = null; }
      connecter();
    });
    connecter();
  }

  // ---------------------------------------------------------------------
  // Troisième partie (tâche 7) : le téléphone tient une copie des
  // enregistrements sous les mêmes noms de clés, et transforme ses propres
  // écritures en propositions envoyées à la tablette.
  // ---------------------------------------------------------------------
  const CLE_POSITION = "acolyte_synchro_position";
  // Dernière valeur reçue de la tablette, gardée seulement pour les clés qui ont des propositions en attente.
  const CLE_RECU = "acolyte_synchro_recu";
  const rappelsChangement = [];
  let plusRelie = false;
  let socketRenvoyee = null;
  let receptions = Promise.resolve();
  const nonClassees = new Map();    // reçues avant le profil : on ne sait pas encore si elles sont à nous

  function prevenir(type, detail) {
    for (const rappel of rappelsChangement) { try { rappel(Object.assign({ type }, detail)); } catch (e) { journal("rappel de changement en échec"); } }
  }

  function positionRecue() {
    const n = Number(lireLocal(CLE_POSITION));
    return Number.isInteger(n) && n > 0 ? n : 0;
  }
  function noterPosition(n) { if (Number.isInteger(n) && n > positionRecue()) ecrireLocal(CLE_POSITION, String(n)); }

  // [{id, items: [{cle, changements}]}] pour une proposition, [{id, nom, donnees}] pour une commande, dans l'ordre d'envoi.
  function enAttenteListe() { const l = lireJson(CLE_PROPOSITIONS, []); return Array.isArray(l) ? l.filter(p => p && typeof p.id === "string") : []; }
  const itemsDe = p => Array.isArray(p.items) ? p.items : (typeof p.cle === "string" ? [{ cle: p.cle, changements: p.changements }] : []);
  // Les changements encore en attente sur une clé, dans l'ordre où ils ont été faits.
  const changementsEnAttente = (liste, nom) => liste.flatMap(p => itemsDe(p).filter(i => i.cle === nom).map(i => i.changements));
  const clesEnAttente = liste => new Set(liste.flatMap(p => itemsDe(p).map(i => i.cle)));
  function garderEnAttente(l) { ecrireLocal(CLE_PROPOSITIONS, JSON.stringify(l)); }
  function recus() { const r = lireJson(CLE_RECU, {}); return r && typeof r === "object" && !Array.isArray(r) ? r : {}; }
  function garderRecus(r) { if (Object.keys(r).length) ecrireLocal(CLE_RECU, JSON.stringify(r)); else retirerLocal(CLE_RECU); }

  // Un profil reçu qui ferait passer des clés de l'appareil (acolyte_…) pour les siennes est ignoré.
  const prefixeValide = p => typeof p === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(p) && !p.toLowerCase().startsWith("acolyte");

  function contexteDuTelephone() {
    let profils = null;
    try { profils = JSON.parse(lireLocal("acolyte_profils_perso")); } catch (e) {}
    const p = Array.isArray(profils) ? profils.find(x => x && typeof x.id === "string" && prefixeValide(x.prefixe)) : null;
    return p ? { prefixe: p.prefixe, profilId: p.id, prenom: p.prenom } : null;
  }

  function noterTropGros(nom, oui) {
    const l = lireTropGros();
    if (oui === l.includes(nom)) return;
    ecrireLocal(CLE_TROP_GROS, JSON.stringify(oui ? l.concat([nom]) : l.filter(n => n !== nom)));
  }

  function ecrireRecu(nom, texte) {
    if (texte === null) retirerLocal(nom); else ecrireLocal(nom, texte);
  }

  // La valeur de la tablette, avec par-dessus les propositions de ce téléphone qui attendent encore.
  function appliquerRecu(nom, valeur) {
    const enAttente = changementsEnAttente(enAttenteListe(), nom);
    if (enAttente.length) {
      const r = recus(); r[nom] = valeur; garderRecus(r);
      ecrireRecu(nom, globalThis.SynchroCoeur.reappliquer(valeur, enAttente));
    } else {
      ecrireRecu(nom, valeur);
    }
    if (nom === "acolyte_profils_perso") {
      const c = contexteDuTelephone();
      if (c) { contexte = c; ecrireLocal("acolyte_enfant", c.profilId); }
    }
  }

  function recuEnregistrements(items) {
    if (!Array.isArray(items)) return;
    receptions = receptions.then(async () => {
      // Les écritures pas encore proposées partent avant que la tablette ne les recouvre.
      viderLot();
      const lus = [];
      let position = 0;
      for (const item of items) {
        if (!item || typeof item.paquet !== "string") continue;
        if (Number.isInteger(item.position) && item.position > position) position = item.position;
        let m = null;
        try { m = await C().dechiffrer(cles.cleChiffrement, item.paquet); } catch (e) { journal("enregistrement illisible"); continue; }
        if (!m || typeof m.cle !== "string") continue;
        // Trop grosse pour la synchro : la copie gardée reste, l'écran qui la lit le dit.
        if (m.trop_gros === true) { if (m.cle.startsWith("acolyte_synchro_")) continue; noterTropGros(m.cle, true); lus.push(m); continue; }
        if (!(typeof m.valeur === "string" || m.valeur === null)) continue;
        noterTropGros(m.cle, false);
        lus.push(m);
      }
      // Le profil d'abord : c'est lui qui dit quelles clés sont celles de l'enfant.
      lus.sort((a, b) => (b.cle === "acolyte_profils_perso") - (a.cle === "acolyte_profils_perso"));
      for (const m of lus) {
        if (m.trop_gros === true) continue;
        if (m.cle === "acolyte_profils_perso" || estSynchro(m.cle)) appliquerRecu(m.cle, m.valeur);
        else if (!contexte) nonClassees.set(m.cle, m.valeur);
      }
      if (contexte && nonClassees.size) {
        for (const [nom, valeur] of nonClassees) if (estSynchro(nom)) appliquerRecu(nom, valeur);
        nonClassees.clear();
      }
      // Sans profil reçu, rien n'est encore à nous : la prochaine connexion reprend du début.
      if (contexte) noterPosition(position);
      if (lus.length) prevenir("donnees");
    }).catch(() => journal("réception en échec"));
  }

  // Après un refus : la dernière valeur de la tablette, avec les propositions qui restent.
  function retablir(nom) {
    const r = recus();
    if (!Object.prototype.hasOwnProperty.call(r, nom)) return;
    const restantes = changementsEnAttente(enAttenteListe(), nom);
    const valeur = r[nom];
    ecrireRecu(nom, globalThis.SynchroCoeur.reappliquer(valeur, restantes));
    if (!restantes.length) { delete r[nom]; garderRecus(r); }
  }

  function oublierRecusSansAttente() {
    const r = recus(), attente = clesEnAttente(enAttenteListe());
    let change = false;
    for (const nom of Object.keys(r)) if (!attente.has(nom)) { delete r[nom]; change = true; }
    if (change) garderRecus(r);
  }

  function recuReponses(items, s) {
    receptions = receptions.then(async () => {
      viderLot();
      let position = 0, refus = false, change = false;
      const refusCommandes = new Set();
      for (const item of Array.isArray(items) ? items : []) {
        if (!item || typeof item.id !== "string") continue;
        if (Number.isInteger(item.position) && item.position > position) position = item.position;
        // Réponse déjà traitée (rejouée après une reconnexion) : ignorée.
        const liste = enAttenteListe();
        const p = liste.find(x => x.id === item.id);
        if (!p) continue;
        let r = null;
        try { r = await C().dechiffrer(cles.cleChiffrement, item.paquet); } catch (e) { journal("réponse illisible"); continue; }
        if (!r || typeof r.ok !== "boolean") continue;
        garderEnAttente(enAttenteListe().filter(x => x.id !== item.id));
        change = true;
        if (!r.ok) {
          if (itemsDe(p).length) refus = true; else refusCommandes.add(typeof p.nom === "string" ? p.nom : "");
          journal("proposition refusée : " + (typeof r.raison === "string" ? r.raison.slice(0, 20) : "?"));
          // Tout le lot est refusé : chacune de ses clés revient à la tablette.
          for (const nom of new Set(itemsDe(p).map(i => i.cle))) retablir(nom);
        }
      }
      oublierRecusSansAttente();
      if (contexte) noterPosition(position);
      if (refus) prevenir("refus");
      // Le nom de la commande refusée : l'écran dit ce qui n'a pas pu se faire.
      for (const nom of refusCommandes) prevenir("refus", { commande: true, nom });
      if (change) prevenir("attente");
      // Une fois par connexion, après les réponses de l'authentification : ce qui attend encore
      // (envoyé hors ligne, ou réponse perdue) repart. Le serveur ne garde qu'une fois le même id.
      if (s === socket && socketRenvoyee !== s) {
        socketRenvoyee = s;
        for (const p of enAttenteListe()) await envoyerEnAttente(p);
      }
    }).catch(() => journal("réponses en échec"));
  }

  function nouvelId() {
    try { if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID(); } catch (e) {}
    const o = globalThis.crypto.getRandomValues(new Uint8Array(16));
    o[6] = (o[6] & 0x0f) | 0x40; o[8] = (o[8] & 0x3f) | 0x80;
    const h = [...o].map(x => x.toString(16).padStart(2, "0")).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }

  async function envoyerEnAttente(p) {
    if (!socketPrete() || !cles) return;
    const s = socket;
    try {
      const contenu = itemsDe(p).length
        ? { type: "proposition", items: itemsDe(p) }
        : { type: "commande", nom: p.nom, donnees: p.donnees };
      const paquet = await C().chiffrer(cles.cleChiffrement, contenu);
      if (paquet.length > MAX_PAQUET) {
        // Le serveur l'ignorerait : refusée tout de suite, plutôt qu'en attente pour toujours.
        journal("proposition trop grande");
        garderEnAttente(enAttenteListe().filter(x => x.id !== p.id));
        for (const nom of new Set(itemsDe(p).map(i => i.cle))) retablir(nom);
        oublierRecusSansAttente();
        prevenir("refus", itemsDe(p).length ? {} : { commande: true, nom: p.nom }); prevenir("attente");
        return;
      }
      envoyer(s, { t: "proposer", id: p.id, paquet });
    } catch (e) { journal("envoi de proposition impossible"); }
  }

  function mettreEnAttente(p) {
    const liste = enAttenteListe();
    liste.push(p);
    garderEnAttente(liste);
    prevenir("attente");
    envoyerEnAttente(p);
  }

  // Toutes les écritures d'une même tâche (un geste : chemin + jauge + pièces…) forment une
  // seule proposition, que la tablette applique en entier ou refuse en entier.
  let lot = null;                   // Map nom → {avant (avant la première écriture), apres (la dernière)}
  function noterDansLot(nom, avant, apres) {
    if (!lot) { lot = new Map(); setTimeout(viderLot, 0); }
    if (lot.has(nom)) lot.get(nom).apres = apres;
    else lot.set(nom, { avant, apres });
  }
  // Une écriture qui revient à l'identique ne propose rien.
  function viderLot() {
    if (!lot) return;
    const ecritures = lot;
    lot = null;
    const items = [];
    for (const [nom, { avant, apres }] of ecritures) {
      const changements = globalThis.SynchroCoeur.differences(avant, apres);
      if (changements.length) items.push({ cle: nom, changements, avant });
    }
    if (!items.length) return;
    const attente = clesEnAttente(enAttenteListe());
    const r = recus();
    for (const i of items) if (!attente.has(i.cle)) r[i.cle] = i.avant;
    garderRecus(r);
    mettreEnAttente({ id: nouvelId(), items: items.map(({ cle, changements }) => ({ cle, changements })) });
  }

  function installerEnrobageTelephone() {
    const proto = Storage.prototype;
    proto.setItem = function (nom, valeur) {
      let capter = false, avant = null;
      try { capter = this === localStorage && estSynchro(String(nom)); if (capter) avant = origine.getItem.call(this, String(nom)); } catch (e) {}
      const r = origine.setItem.call(this, nom, valeur);
      if (capter) { try { noterDansLot(String(nom), avant, String(valeur)); } catch (e) { journal("proposition impossible"); } }
      return r;
    };
    proto.removeItem = function (nom) {
      let capter = false, avant = null;
      try { capter = this === localStorage && estSynchro(String(nom)); if (capter) avant = origine.getItem.call(this, String(nom)); } catch (e) {}
      const r = origine.removeItem.call(this, nom);
      if (capter && avant !== null) { try { noterDansLot(String(nom), avant, null); } catch (e) { journal("proposition impossible"); } }
      return r;
    };
  }

  function lancerTelephone() {
    if (lance || role() !== "telephone") return;
    lance = true;
    if (!contexte) contexte = contexteDuTelephone();
    installerEnrobageTelephone();
    const reprendre = () => {
      if (socket || arretDefinitif) return;
      delaiReconnexion = 1000;
      if (minuterieReconnexion) { clearTimeout(minuterieReconnexion); minuterieReconnexion = null; }
      connecter();
    };
    window.addEventListener("online", reprendre);
    // Un téléphone remis en poche puis ressorti : on n'attend pas la fin du délai.
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reprendre(); });
    connecter();
  }

  // Avant d'effacer la copie : plus rien de l'ancienne famille ne doit s'y réécrire.
  async function couperTelephone() {
    arretDefinitif = true;
    generation++;
    if (minuterieReconnexion) { clearTimeout(minuterieReconnexion); minuterieReconnexion = null; }
    const s = socket;
    socket = null; authentifiee = false;
    if (s) { try { s.close(1000, "nouvelle famille"); } catch (e) {} }
    lot = null;
    try { await receptions; } catch (e) {}
  }

  function envoyerCommande(nom, donnees) {
    if (role() !== "telephone" || typeof nom !== "string") return;
    mettreEnAttente({ id: nouvelId(), nom, donnees: donnees === undefined ? null : donnees });
  }
  function enAttente() { return role() === "telephone" ? enAttenteListe().length : 0; }
  // Les données des commandes `nom` envoyées par ce téléphone, encore sans réponse.
  function commandesEnAttente(nom) {
    if (role() !== "telephone") return [];
    return enAttenteListe().filter(p => !itemsDe(p).length && p.nom === nom).map(p => p.donnees);
  }
  function surChangement(rappel) { if (typeof rappel === "function") rappelsChangement.push(rappel); }
  function estPlusRelie() { return plusRelie; }
  function tropGros(nom) { return lireTropGros().includes(nom); }

  // Sans rôle : rien. Tablette : publier. Téléphone : recevoir et proposer (le profil vient de la tablette).
  function demarrer({ prefixe, profilId, prenom } = {}) {
    try {
      if (role() === "telephone") { lancerTelephone(); return; }
      if (typeof prefixe !== "string" || !prefixe || typeof profilId !== "string") return;
      contexte = { prefixe, profilId, prenom };
      lancer();
    } catch (e) { journal("démarrage impossible"); }
  }

  function surVerification(verifier) { if (typeof verifier === "function") verifications.push(verifier); }
  function surCommande(nom, executer) { if (typeof nom === "string" && typeof executer === "function") commandes[nom] = executer; }
  function surDonneesAppliquees(rappel) { if (typeof rappel === "function") rappelsAppliques.push(rappel); }

  // ---------------------------------------------------------------------
  // Quatrième partie (tâche 8) : 🆘 jusqu'au téléphone. La tablette envoie
  // une alerte chiffrée ; le serveur la transmet telle quelle en Web Push ;
  // le service worker du téléphone la déchiffre (cf. sw.js).
  // ---------------------------------------------------------------------
  // Bornés en caractères : le paquet reste sous les 3500 du serveur.
  const borne = v => typeof v === "string" ? Array.from(v).slice(0, 120).join("") : null;
  const TAILLE_ALERTE = 1024; // octets du JSON de l'alerte, remplissage compris

  async function envoyerAlerteMaintenant(alerte) {
    const famille = await C().lireCle();
    if (!famille) { journal("alerte : aucune clé de famille"); return; }
    const { cleChiffrement, jeton } = await C().deriverCles(famille.K);
    const paquet = await C().chiffrer(cleChiffrement, alerte);
    let rep;
    try {
      rep = await requete("/familles/" + encodeURIComponent(famille.familleId) + "/alertes", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + jeton },
        body: JSON.stringify({ paquet }),
      });
    } catch (e) { journal("alerte : réseau"); return; }
    if (rep.status !== 202) journal("alerte : " + rep.status);
  }

  // Fire-and-forget : jamais d'attente ni d'erreur pour la tablette, et rien n'est gardé pour plus tard.
  function envoyerAlerte({ prenom, routine, tache, heure } = {}) {
    try {
      if (role() !== "tablette" || !ADRESSE_SERVEUR || !navigator.onLine) return;
      const alerte = { type: "aide", prenom: borne(prenom), routine: borne(routine), tache: borne(tache) || null, heure: borne(heure) };
      // Taille fixe avant chiffrement : le service de push ne déduit pas la longueur des textes
      // (le serveur n'ajoute plus de remplissage, cf. serveur/src/famille.js, MAX_PAQUET_ALERTE).
      const taille = new TextEncoder().encode(JSON.stringify(alerte)).byteLength;
      alerte.bourrage = " ".repeat(Math.max(0, TAILLE_ALERTE - taille - 14));
      envoyerAlerteMaintenant(alerte).catch(() => journal("alerte impossible"));
    } catch (e) { journal("alerte impossible"); }
  }

  function octetsDepuisB64(texte) {
    const b = String(texte).replace(/-/g, "+").replace(/_/g, "/");
    const s = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
    return Uint8Array.from(s, c => c.charCodeAt(0));
  }
  const memesOctets = (a, b) => !!a && !!b && a.byteLength === b.byteLength && new Uint8Array(a).every((o, i) => o === b[i]);

  const pushPossible = () => typeof Notification !== "undefined" && "serviceWorker" in navigator && typeof PushManager !== "undefined";

  // Le service worker actif, sans attendre sans fin s'il n'y en a pas.
  function serviceWorkerPret() {
    return Promise.race([navigator.serviceWorker.ready, new Promise((_, ko) => setTimeout(() => ko(new Error("pas de service worker")), 8000))]);
  }

  // Sur un geste du parent (ou au démarrage du téléphone si la permission est déjà là : aucune question n'est posée).
  // Le serveur garde l'abonnement sous `appareil`, tiré une fois : un nouvel envoi remplace l'ancien.
  async function abonnerAuxAlertes() {
    try {
      if (role() !== "telephone" || !ADRESSE_SERVEUR || !pushPossible()) return false;
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return false;
      const famille = await C().lireCle();
      if (!famille) return false;
      const repCle = await requete("/cle-vapid");
      if (!repCle.ok) { journal("abonnement : clé VAPID " + repCle.status); return false; }
      const cleVapid = octetsDepuisB64((await repCle.json()).cle);
      const enregistrement = await serviceWorkerPret();
      let abonnement = await enregistrement.pushManager.getSubscription();
      if (abonnement && !memesOctets(abonnement.options && abonnement.options.applicationServerKey, cleVapid)) {
        await abonnement.unsubscribe();
        abonnement = null;
      }
      if (!abonnement) abonnement = await enregistrement.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleVapid });
      let appareil = lireLocal(CLE_APPAREIL);
      if (!appareil) { appareil = C().genererFamilleId(); ecrireLocal(CLE_APPAREIL, appareil); }
      const rep = await requete("/familles/" + encodeURIComponent(famille.familleId) + "/abonnements", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + await jetonDe(famille.K) },
        body: JSON.stringify({ appareil, abonnement: abonnement.toJSON() }),
      });
      if (rep.status !== 204) { journal("abonnement : " + rep.status); return false; }
      return true;
    } catch (e) {
      journal("abonnement impossible");
      return false;
    }
  }

  // Pour l'affichage du bouton « Activer les alertes ».
  async function alertesActives() {
    try {
      if (!pushPossible() || Notification.permission !== "granted") return false;
      const enregistrement = await navigator.serviceWorker.getRegistration();
      return !!(enregistrement && enregistrement.pushManager && await enregistrement.pushManager.getSubscription());
    } catch (e) { return false; }
  }

  globalThis.Synchro = {
    ADRESSE_SERVEUR, role, creerFamille, lienDeLaFamille, relierCeTelephone, aDesDonneesEnfant, changerCleFamille, delierCeTelephone, supprimerAncienneFamille,
    republierTout: () => { if (role() === "tablette") remplirFile(); }, demarrer, surCommande, surDonneesAppliquees, surVerification, envoyerCommande, enAttente, commandesEnAttente, surChangement, estPlusRelie, tropGros,
    envoyerAlerte, abonnerAuxAlertes, alertesActives, pushPossible,
  };
})();
