# Synchro : l'espace parent sur le téléphone des parents — plan de mise en œuvre

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** une version de test où la tablette de l'enfant publie ses données chiffrées. Les téléphones des parents reliés par QR code y consultent et modifient tout l'espace parent, et ils reçoivent une notification quand l'enfant appuie sur 🆘.

**Architecture :**
- Deux modules purs, testés sous Node et chargés aussi dans la page et le service worker :
  - `app/synchro-cle.js` : clé de famille, chiffrement, lien de liaison ;
  - `app/synchro-coeur.js` : choix des clés synchronisées, différences par chemin, application avec vérification.
- `app/synchro.js` relie ces modules à `localStorage` et au serveur :
  - il enrobe `Storage.prototype.setItem`/`removeItem` ;
  - il tient les files d'attente et la WebSocket ;
  - il joue le rôle « tablette » ou « téléphone » selon un marqueur local. Sans marqueur, il ne fait rien.
- `serveur/` : un Worker Cloudflare et un Durable Object `Famille` par famille. Le stockage est SQLite, en juridiction UE. Le serveur ne fait que ranger et relayer des paquets opaques.

**Tech Stack :**
- App : JavaScript sans framework ni dépendance, WebCrypto, IndexedDB, Web Push, service worker. Tests : `node --test tests/*.test.js`.
- Serveur : Workers + Durable Objects (SQLite), `wrangler`. Tests : vitest + `@cloudflare/vitest-pool-workers`, dépendances de développement **dans `serveur/` seulement**.

**Spec :** `docs/produit/specs/2026-11-26-synchro-telephones-design.md`.

## Global Constraints

- L'app reste sans dépendance. Les deux bibliothèques nécessaires sont copiées telles quelles dans `app/vendor/`, avec leur licence en tête de fichier :
  - un générateur de QR, `qrcode-generator` (MIT) ;
  - un lecteur de QR, `jsQR` (Apache-2.0). Il sert seulement si `BarcodeDetector` est absent.
- **Un appareil sans marqueur `acolyte_synchro_role` se comporte exactement comme avant.** Pas d'enrobage de `setItem`, pas de réseau, pas d'écran nouveau, sauf les deux boutons d'entrée : « Téléphones des parents » et « Relier à une tablette ».
- La tablette n'attend jamais le réseau et ne montre jamais d'erreur réseau à l'enfant. Les échecs vont dans `noterJournal("synchro", …)`, sans contenu.
- Clés propres à la synchro, toutes locales (jamais synchronisées) : `acolyte_synchro_role` (`"tablette"` | `"telephone"`), `acolyte_synchro_file`, `acolyte_synchro_versions`, `acolyte_synchro_position`, `acolyte_synchro_propositions`, `acolyte_synchro_appareil`. La clé `K` et `familleId` vivent dans IndexedDB (base `acolyte-synchro`, magasin `cle`, entrée `famille`).
- Dérivation, identique sur tous les appareils : HKDF-SHA-256 sur `K`, sel de 32 octets nuls, infos `"acolyte chiffrement"`, `"acolyte noms"`, `"acolyte jeton"`. Le jeton fait 32 octets, en base64url. Son empreinte est le SHA-256 du jeton, en base64url.
- Paquet chiffré : `base64url(iv de 12 octets ‖ texte chiffré AES-GCM)` d'un `JSON.stringify(objet)`.
- Lien : `<origine><chemin>#relier=<familleId>.<K en base64url>`.
- Textes exacts :
  - « Téléphones des parents », « Relier un téléphone », « Relier à une tablette », « Délier ce téléphone », « Changer la clé de la famille » ;
  - « en attente de la tablette » ;
  - « Ce réglage a changé sur la tablette entre-temps, refais ta modification » ;
  - titre de notification « 🆘 <prénom> a besoin d’aide — <routine> ».
- Aucun prénom réel dans le code, les tests ni la doc. Le serveur ne journalise ni contenu ni jeton.
- Version 28 partout, dans la tâche 6 : `VERSION_APP`, `<meta name="acolyte-version">`, `CACHE_NAME` = `"acolyte-v28"`. Chaque nouveau fichier de `app/` entre dans `A_METTRE_EN_CACHE` de `sw.js`. Les scripts se chargent avant `app.js` dans `index.html`, dans cet ordre : `synchro-cle.js`, `synchro-coeur.js`, `synchro.js`.
- Vérifier dans le navigateur avec deux origines, qui ont chacune leur `localStorage` :
  - la tablette sur `http://localhost:<port>` ;
  - le téléphone sur `http://127.0.0.1:<port>` ;
  - le serveur via `wrangler dev` sur `http://localhost:8787`.

  Le port doit être un port jamais utilisé.
- Documentation produit (`fonctionnalites.md`, READMEs) : seulement à la fusion, hors de ce plan. `TODO.md` n'est jamais commité. Commits en français, terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Aucun push sans l'accord de la parent.

## Review Focus

1. **Un écran du téléphone qui écrit en lisant.**
   - Le problème : `chargerEtat()` change de jour, archive et consomme le planning futur ; les migrations s'exécutent ; d'autres lectures « réparent » en écrivant. Sur le téléphone, ces écritures deviendraient des propositions qui écraseraient la journée de l'enfant.
   - Le comportement attendu : le téléphone ne propose que ce que le parent a touché.
   - Le test : dans la tâche 7.
2. **Une proposition sur un élément de liste qui a bougé entre-temps.**
   - Le problème : l'élément a été retiré, ajouté ou réordonné sur la tablette.
   - Le comportement attendu : la proposition est refusée, jamais appliquée au mauvais élément.
   - Les tests : dans la tâche 1.
3. **La tablette qui applique une proposition pendant que l'enfant est en pleine routine.**
   - Le problème : un objet `etat` gardé en mémoire puis sauvé réécrirait l'ancienne valeur par-dessus la modification.
   - Le comportement attendu : la modification survit, et l'écran ne se recharge qu'au repos.
   - Le test : dans la tâche 6.
4. **Une clé absente d'un côté.**
   - Les cas : clé créée ou supprimée par `removeItem`, valeur non JSON (`"1"`, code `"0123"`).
   - Le comportement attendu : la différence et l'application se font sans erreur et à l'identique, octet pour octet.
   - Les tests : dans la tâche 1.
5. **Tablette hors ligne plusieurs heures, ou serveur en panne.**
   - Le comportement attendu : la tablette marche, sa file survit à un rechargement et se vide au retour du réseau, une seule fois par clé (la dernière valeur). Les propositions des téléphones attendent sur le serveur et sont appliquées ou refusées au retour de la tablette.
   - Les tests : dans les tâches 3 et 6.

---

### Task 1: Le cœur pur de la synchro (`app/synchro-coeur.js`)

**Files:**
- Create: `app/synchro-coeur.js`, `tests/synchro-coeur.test.js`

**Interfaces:**
- Produces (`globalThis.SynchroCoeur`, et `module.exports` sous Node) :
  - `Chemin = Array<string | number | {id: string}>`. `string` est une propriété d'objet. `{id}` désigne l'élément de liste qui porte cet `id`. `number` désigne une position, utilisée seulement quand les éléments n'ont pas tous un `id` unique.
  - `Changement = {chemin: Chemin, avant?: any, apres?: any}`. Une propriété omise signifie « absent ». Pour `chemin: []`, `avant` et `apres` sont les **textes bruts** de `localStorage`.
  - `estCleSynchronisee(nom: string, prefixe: string) -> boolean`. Vrai pour `prefixe + "_*"` sauf `prefixe + "_minuteurs_actifs"`, et pour `acolyte_profils_perso` et `acolyte_code_parent`. Faux pour tout le reste, y compris `acolyte_synchro_*`.
  - `differences(avantTexte: string|null, apresTexte: string|null) -> Changement[]`.
  - `appliquerChangements(texte: string|null, changements: Changement[]) -> {ok: true, texte: string|null} | {ok: false}`.
  - `valeurPubliee(nom: string, texte: string, profilId: string) -> string`. Pour `acolyte_profils_perso`, ne garde que l'entrée `id === profilId`. Ailleurs, renvoie le texte tel quel.

Règles de `differences` (algorithme que les tests ne fixent pas entièrement) :
- si les deux textes se lisent en JSON objet ou tableau, on compare la structure :
  - deux objets : une comparaison par propriété, sur l'union des clés ;
  - deux tableaux dont tous les éléments des deux côtés sont des objets à `id` unique, avec les mêmes `id` dans le même ordre : une comparaison par `{id}` ;
  - deux tableaux de même longueur sans ces `id` : une comparaison par position ;
  - tout autre cas (ajout, retrait ou réordonnancement d'éléments, types différents) : un seul changement qui remplace la valeur entière à ce chemin ;
- sinon, si les textes diffèrent : `[{chemin: [], avant, apres}]` sur les textes bruts ;
- deux textes identiques donnent `[]`.

`appliquerChangements` vérifie **tous** les `avant` (égalité profonde, absence comprise) avant d'écrire quoi que ce soit. Si l'un ne correspond plus, ou si un `{id}` est introuvable, il renvoie `{ok: false}`. Le texte rendu est `JSON.stringify` du résultat, sauf pour `chemin: []`, qui rend `apres` brut.

- [ ] **Step 1 : tests qui échouent** (`tests/synchro-coeur.test.js`).
  - `estCleSynchronisee` :
    - vrai pour `("p_journee","p")`, `("p_trame_validee","p")`, `("acolyte_code_parent","p")` ;
    - faux pour `("p_minuteurs_actifs","p")`, `("acolyte_enfant","p")`, `("acolyte_synchro_file","p")`, `("pp_journee","p")`.
  - Pièce posée et récompense renommée :
    - données : `avant` = `{cases:20, posees:12, recompenses:[{id:"r4", case:8, nom:"Glace"}], atteintes:[]}` ; le téléphone change `nom` en `"Crêpe"` ;
    - attendu : `differences` donne `[{chemin:["recompenses",{id:"r4"},"nom"], avant:"Glace", apres:"Crêpe"}]` ;
    - et `appliquerChangements` sur la valeur de la tablette, où `posees` vaut 13, rend `ok` avec `posees: 13` **et** `nom: "Crêpe"`.
  - Le même changement appliqué à une tablette où `nom` vaut déjà `"Gâteau"` rend `{ok: false}`.
  - **(Review 2)** Une liste qui a bougé :
    - une proposition qui vise `{id:"r9"}`, absent de la tablette, rend `{ok:false}` ;
    - un tableau sans `id`, réordonné ou rallongé d'un côté, produit un remplacement du tableau entier ;
    - et ce remplacement est refusé si la tablette a changé ce tableau entre-temps.
  - **(Review 4)** Les valeurs particulières :
    - `differences(null, "1")` donne `[{chemin:[], apres:"1"}]`, et l'appliquer à `null` rend `"1"` ;
    - `differences("0123","0456")` puis l'application rendent `"0456"` exactement ;
    - une propriété ajoutée (`avant` omis) est refusée si la tablette l'a déjà ;
    - `differences(t, t)` vaut `[]`.
  - Aller-retour : pour une `journee` réaliste (routines, planning avec `id`) modifiée à trois endroits, `appliquerChangements(avant, differences(avant, apres)).texte`, relu en JSON, est `deepEqual` à `apres`.
  - `valeurPubliee("acolyte_profils_perso", JSON.stringify([{id:"a"},{id:"b"}]), "b")` vaut `'[{"id":"b"}]'`.
- [ ] **Step 2 :** `node --test tests/synchro-coeur.test.js` → FAIL (`Cannot find module`).
- [ ] **Step 3 :** implémenter `app/synchro-coeur.js`, avec l'export double (`globalThis` et `module.exports`) comme `journee.js`.
- [ ] **Step 4 :** `node --test tests/*.test.js` → tout PASS.
- [ ] **Step 5 : commit** « Synchro : différences par chemin et application vérifiée ».

### Task 2: Clé de famille et chiffrement (`app/synchro-cle.js`)

**Files:**
- Create: `app/synchro-cle.js`, `tests/synchro-cle.test.js`

**Interfaces:**
- Produces (`globalThis.SynchroCle`, et `module.exports`). Le module ne s'appuie que sur `globalThis.crypto`, présent dans la page, le service worker et Node 20 :
  - `genererCleFamille() -> Uint8Array` (32 octets) ; `genererFamilleId() -> string` (16 octets en base64url) ;
  - `deriverCles(K: Uint8Array) -> Promise<{cleChiffrement: CryptoKey, cleNoms: CryptoKey, jeton: string}>` ;
  - `empreinte(jeton: string) -> Promise<string>` ;
  - `chiffrer(cleChiffrement, objet) -> Promise<string>` ; `dechiffrer(cleChiffrement, paquet: string) -> Promise<any>`, qui lève une erreur si le paquet est altéré ;
  - `idEnregistrement(cleNoms, nomCle: string) -> Promise<string>` (HMAC en base64url) ;
  - `lienRelier(base: string, familleId: string, K: Uint8Array) -> string` ;
  - `lireLienRelier(texte: string) -> {familleId: string, K: Uint8Array} | null`. Il accepte l'URL complète, le seul fragment, ou `familleId.K` collé avec des espaces autour. Il renvoie `null` pour tout le reste, y compris une clé qui ne fait pas 32 octets ;
  - dans la page et le service worker seulement : `garderCle({familleId, K}) -> Promise<void>`, `lireCle() -> Promise<{familleId, K} | null>`, `oublierCle() -> Promise<void>` (IndexedDB, cf. Global Constraints).

- [ ] **Step 1 : tests qui échouent.**
  - `dechiffrer(c, await chiffrer(c, {a:1, b:"é"}))` est `deepEqual` à l'objet de départ ;
  - deux chiffrements du même objet donnent deux paquets différents ;
  - un paquet dont on change un caractère fait rejeter `dechiffrer` ;
  - `deriverCles` du même `K` donne le même `jeton` et le même `idEnregistrement("p_journee")` deux fois ; deux `K` différents donnent des valeurs différentes ;
  - `idEnregistrement` ne contient pas `"journee"` ;
  - `lireLienRelier(lienRelier("https://x.test/app/", id, K))` rend le même `id` et les mêmes octets ;
  - `lireLienRelier("n'importe quoi")` et un `K` de 31 octets rendent `null`.
- [ ] **Step 2 :** `node --test tests/synchro-cle.test.js` → FAIL.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** `node --test tests/*.test.js` → PASS.
- [ ] **Step 5 : commit** « Synchro : clé de famille et chiffrement ».

### Task 3: Le serveur, salon de famille (`serveur/`)

**Files:**
- Create: `serveur/package.json` (devDependencies : `wrangler`, `vitest`, `@cloudflare/vitest-pool-workers`), `serveur/wrangler.toml`, `serveur/src/index.js` (Worker), `serveur/src/famille.js` (Durable Object), `serveur/test/famille.test.js`, `serveur/vitest.config.js`, `serveur/.gitignore` (`node_modules`, `.wrangler`, `.dev.vars`).

**Interfaces:**
- Produces, le protocole que les tâches 5 à 8 utilisent :
  - Variables du Worker : `ORIGINES` (liste séparée par des virgules ; en dev, `http://localhost:<port>,http://127.0.0.1:<port>`). Le Durable Object `FAMILLE` s'obtient par `env.FAMILLE.jurisdiction("eu").idFromName(familleId)`.
  - `POST /familles` `{familleId, empreinte}` → `201`, ou `409` si la famille existe déjà.
  - `DELETE /familles/:id`, avec l'en-tête `Authorization: Bearer <jeton>` → `204`. Tout est effacé.
  - `GET /familles/:id/flux` : ouverture de la WebSocket. Le premier message doit être `{t:"auth", jeton, role, depuis}`, où `role` vaut `"tablette"` ou `"telephone"` et `depuis` est un entier (0 au départ). Si l'auth est fausse ou absente au bout de 5 s, la socket est fermée avec le code `4001`.
  - Après l'auth, le serveur envoie :
    - `{t:"enregistrements", items:[{id, paquet, position}]}` (position > `depuis`) ;
    - pour un téléphone : `{t:"reponses", items:[{id, paquet, position}]}` (position > `depuis`) ;
    - pour une tablette : `{t:"propositions", items:[{id, paquet}]}` (toutes celles en attente).

    Ensuite, les mêmes messages arrivent en direct à chaque nouveauté.
  - Messages de la tablette :
    - `{t:"publier", items:[{id, paquet}]}` → le serveur remplace chaque enregistrement, lui donne une nouvelle position, répond `{t:"publie", ids}` à l'émetteur et diffuse aux autres ;
    - `{t:"repondre", id, paquet}` → la proposition est retirée, la réponse est gardée 7 jours et diffusée aux téléphones.
  - Message du téléphone : `{t:"proposer", id, paquet}` (`id` est un UUID tiré par le téléphone) → le serveur garde la proposition et la transmet aux tablettes connectées. Le même `id` envoyé deux fois n'est gardé qu'une fois.
  - Une seule suite de `position` par famille, croissante, partagée par les enregistrements et les réponses.
  - Tables SQLite : `famille(empreinte)`, `enregistrements(id PRIMARY KEY, paquet, position)`, `propositions(id PRIMARY KEY, paquet)`, `reponses(id PRIMARY KEY, paquet, position, cree_le)`, `abonnements(appareil PRIMARY KEY, abonnement)` (la dernière sert à la tâche 4).
  - Toute requête et toute WebSocket dont l'`Origin` n'est pas dans `ORIGINES` reçoit `403`. Le CORS ne s'ouvre qu'à ces origines.

- [ ] **Step 1 : tests qui échouent** (`serveur/test/famille.test.js`, avec `SELF` / `runInDurableObject`).
  - Création et accès :
    - `POST /familles` deux fois → `201` puis `409` ;
    - une auth avec un mauvais jeton → la socket est fermée en `4001`.
  - Publication et reprise :
    - la tablette publie deux fois le même `id` → le téléphone connecté reçoit les deux, positions croissantes ;
    - un téléphone qui se connecte avec `depuis` égal à la première position ne reçoit que la seconde.
  - **(Review 5)** Propositions qui attendent :
    - données : une proposition déposée alors qu'aucune tablette n'est connectée ;
    - attendu : elle est envoyée à la tablette à sa connexion ;
    - puis `repondre` → le téléphone reçoit la réponse, et elle ne figure plus dans les propositions en attente.
  - `DELETE` avec le bon jeton → `204`, et une nouvelle auth échoue.
  - Une requête avec `Origin: https://ailleurs.test` → `403`.
  - Rien de ce qui passe dans `console.log` ne contient un paquet ou un jeton (espionner `console`).
- [ ] **Step 2 :** `cd serveur && npm install && npx vitest run` → FAIL.
- [ ] **Step 3 :** implémenter le Worker, qui route vers le Durable Object, et le Durable Object, avec l'API WebSocket Hibernation et `ctx.storage.sql`. La purge des réponses de plus de 7 jours se fait à chaque `repondre`.
- [ ] **Step 4 :** `npx vitest run` → PASS. `npx wrangler dev` démarre sur le port 8787.
- [ ] **Step 5 : commit** « Synchro : serveur du salon de famille ».

### Task 4: Le serveur, alertes Web Push

**Files:**
- Modify: `serveur/src/index.js`, `serveur/src/famille.js`, `serveur/package.json` (bibliothèque Web Push compatible Workers, par exemple `@block65/webcrypto-web-push`), `serveur/test/famille.test.js`
- Create: `serveur/README.md`. Il explique comment générer les clés VAPID et les poser avec `wrangler secret put VAPID_PUBLIQUE`, `VAPID_PRIVEE` et `VAPID_SUJET`, et comment lancer en dev avec `.dev.vars`.

**Interfaces:**
- Produces :
  - `GET /cle-vapid` → `{cle}` (la clé publique) ;
  - `POST /familles/:id/abonnements`, avec Bearer, `{appareil, abonnement}` → `204`. L'abonnement remplace celui du même `appareil` ;
  - `DELETE /familles/:id/abonnements/:appareil`, avec Bearer → `204` ;
  - `POST /familles/:id/alertes`, avec Bearer, `{paquet}` → `202`. Le serveur envoie `paquet` tel quel, comme corps du push, à chaque abonnement, en TTL court (300 s, urgence haute). Il supprime un abonnement auquel le service de push répond `404` ou `410`.

- [ ] **Step 1 : tests qui échouent** :
  - deux abonnements enregistrés, puis une alerte → deux envois, avec `fetch` remplacé par un faux qui note les appels ;
  - un faux service de push qui répond `410` → l'abonnement disparaît ;
  - une alerte sans Bearer valide → `401`, aucun envoi.
- [ ] **Step 2 :** `npx vitest run` → FAIL.
- [ ] **Step 3 :** implémenter.
- [ ] **Step 4 :** `npx vitest run` → PASS.
- [ ] **Step 5 : commit** « Synchro : alertes Web Push ».

### Task 5: Relier un téléphone (QR, liaison, déliaison, nouvelle clé)

**Files:**
- Create:
  - `app/vendor/qrcode-generator.js`, `app/vendor/jsQR.js` (copiés, licence en tête) ;
  - `app/synchro.js`, première partie : configuration et liaison.
- Modify:
  - `app/index.html` : écrans `screen-parent-telephones` (tablette), `screen-relier` (téléphone : scanner ou coller) et `screen-synchro-attente` (« Relié ✓ — en attente de la tablette… »), plus les scripts ;
  - `app/app.js` :
    - `construireParentAppareil` (vers 5421) : un bouton « Téléphones des parents » ;
    - `ouvrirAccueil` : un bouton « Relier à une tablette » ;
    - `demarrer` (vers 7961) : la lecture de `#relier=` avant tout.
  - `app/sw.js` (cache).

**Interfaces:**
- Consumes : `SynchroCle.*` (tâche 2) ; `POST /familles` et `DELETE /familles/:id` (tâche 3).
- Produces (`globalThis.Synchro`) :
  - `ADRESSE_SERVEUR`. Elle vaut `"http://localhost:8787"` quand `location.hostname` est `localhost` ou `127.0.0.1`, et sinon l'adresse de production, à remplir dans la tâche 10 ;
  - `role() -> "tablette" | "telephone" | null` (lit `acolyte_synchro_role`) ;
  - `creerFamille() -> Promise<void>`. Elle tire `K` et `familleId`, fait `POST /familles` avec l'empreinte, appelle `garderCle`, pose le rôle `"tablette"` et inscrit toutes les clés synchronisées dans la file (cf. tâche 6) ;
  - `lienDeLaFamille() -> Promise<string>` ;
  - `relierCeTelephone(texte: string) -> Promise<boolean>`. Elle passe par `lireLienRelier`, puis `garderCle`, et pose le rôle `"telephone"` ;
  - `changerCleFamille() -> Promise<void>`. Elle crée une nouvelle famille et republie tout ; le `DELETE` de l'ancienne n'a lieu qu'après la première publication confirmée ;
  - `delierCeTelephone() -> Promise<void>`. Elle appelle `oublierCle`, désabonne le push, fait `localStorage.clear()` et recharge.

Comportements à tenir :
- **Sur la tablette, « Cet appareil » → « Téléphones des parents ».**
  - La première fois, le bouton « Relier un téléphone » appelle `creerFamille`.
  - L'écran montre alors le QR du lien, le lien en texte et une phrase : le serveur ne voit que des paquets chiffrés, il ne lit ni prénom ni contenu.
  - L'écran porte aussi un bouton « Changer la clé de la famille », confirmé par `confirm()`.
  - Hors ligne : une phrase « Il faut être connecté pour relier un téléphone. ». Rien n'est créé.
- **`#relier=` à l'ouverture.**
  - Sur iPhone ou iPad hors de l'app installée (`!navigator.standalone`) : la clé n'est **pas** gardée. L'app affiche : installer d'abord l'app (Partager → Sur l'écran d'accueil), puis relier depuis l'app installée.
  - Ailleurs : l'app relie le téléphone, efface le fragment (`history.replaceState`) et montre `screen-synchro-attente`.
- **`screen-relier` (bouton « Relier à une tablette »).** Scanner avec `BarcodeDetector` sur la caméra s'il existe, sinon avec `jsQR` sur une image de `getUserMedia`, ou coller le texte. Un texte invalide affiche « Ce lien ne vient pas d'une tablette Acolyte. ».

- [ ] **Step 1 :** implémenter (la logique pure est déjà testée dans la tâche 2).
- [ ] **Step 2 : vérifier dans le navigateur** (deux origines, `wrangler dev`).
  - La tablette affiche un QR, et la famille existe côté serveur.
  - Le lien collé dans `screen-relier` côté téléphone mène à l'écran d'attente.
  - Un appareil non relié ne montre rien de nouveau hormis les deux boutons, et ne fait aucune requête réseau (onglet Réseau).
- [ ] **Step 3 :** `node --test tests/*.test.js` → PASS.
- [ ] **Step 4 : commit** « Synchro : relier un téléphone à la tablette ».

### Task 6: Côté tablette : publier, appliquer, relancer, rafraîchir

**Files:**
- Modify:
  - `app/synchro.js` : enrobage, file, socket, rôle tablette ;
  - `app/app.js` :
    - `demarrer` : appeler `Synchro.demarrer` juste après la garde `profilActifId()` ;
    - `relancerRoutine` et `confirmerRelanceRoutine` (5532-5580) ;
    - `rechargerSiNouvelleVersion` (7666) ;
  - `app/index.html`, `app/sw.js` : version 28.
- Test: `tests/synchro-coeur.test.js` si une fonction pure s'ajoute.

**Interfaces:**
- Consumes : `SynchroCoeur.estCleSynchronisee`, `appliquerChangements`, `valeurPubliee` (tâche 1) ; le protocole de la tâche 3.
- Produces :
  - `Synchro.demarrer({prefixe: string, profilId: string, prenom: string}) -> void`. Sans rôle, ne fait rien. Avec un rôle, installe l'enrobage **synchrone** de `setItem`/`removeItem` (les appels d'origine sont gardés pour l'usage interne), ouvre la socket et reconnecte avec un délai croissant plafonné à 60 s ;
  - `Synchro.surCommande(nom: string, executer: (donnees) => {ok: boolean, raison?: string}) -> void` ;
  - `Synchro.surDonneesAppliquees(rappel: () => void) -> void` ;
  - dans `app.js` : `relancerRoutineSansEcran(routineId: string, tachesADefaire: string[]) -> {ok: boolean, raison?: "introuvable"}`. C'est la logique de la correction (retirer `tachesADefaire` de `etat.routines[id].fait`) suivie de celle de `confirmerRelanceRoutine`, sans écran, sans son ni vibration. `confirmerRelanceRoutine` l'appelle désormais avec les tâches décochées dans la liste.

Comportements :
- **Capter.** Chaque écriture d'une clé synchronisée ajoute son nom à `acolyte_synchro_file` (sans doublon).
- **Publier.** Toutes les 3 s et sur `online`, quand la socket est ouverte, la tablette lit la valeur **actuelle** de chaque clé de la file. Elle chiffre `{cle, valeur, version, auteur: "tablette"}` (`valeur` = `valeurPubliee(...)`, ou `null` si la clé est absente ; `version` augmente dans `acolyte_synchro_versions`) et l'envoie. Une clé quitte la file à la réception de `publie`.
- **Appliquer une proposition.** Le paquet déchiffré vaut `{type: "proposition", cle, changements}` ou `{type: "commande", nom, donnees}`.
  - Proposition : `appliquerChangements` sur la valeur actuelle. Si `ok`, la tablette écrit (ce qui la remet dans la file), publie, **puis** répond `{ok: true}`. Sinon elle répond `{ok: false, raison: "change"}`.
  - Une clé non synchronisée est refusée avec `raison: "interdit"`.
  - `acolyte_profils_perso` s'applique sur la liste complète de la tablette.
  - Une commande passe par `surCommande`. `relancer-routine` est enregistrée par `app.js` et appelle `relancerRoutineSansEcran(donnees.routineId, donnees.tachesADefaire)`.
- **Rafraîchir.** Après une proposition ou une commande appliquée, `surDonneesAppliquees` lève un drapeau `donneesDistantesEnAttente`. `rechargerSiNouvelleVersion` devient `rechargerSiEnAttente`, avec la même règle d'écrans (`screen-menu`, `screen-dodo`, ou au retour à la liste). Elle recharge pour une nouvelle version **ou** pour des données distantes, en notant la raison au journal.

- [ ] **Step 1 :** implémenter.
- [ ] **Step 2 : vérifier dans le navigateur.** Le téléphone de test n'existe pas encore : envoyer une proposition à la main depuis la console de la seconde origine (`Synchro` y est chargé, avec la clé reliée dans la tâche 5).
  - Renommer une récompense pendant que la tablette pose une pièce → les deux sont gardés.
  - Une proposition dont `avant` est faux → refus.
  - La commande `relancer-routine` sur une routine validée → la routine redevient à faire, l'étoile reste acquise.
  - **(Review 3)** Une proposition sur `journee` appliquée pendant que la tablette est dans une routine :
    - l'écran ne se recharge pas ;
    - cocher la tâche suivante ne fait pas disparaître la modification (relire `localStorage`) ;
    - le rechargement se fait au retour à la liste.
  - **(Review 5)** Couper `wrangler dev`, poser deux pièces, recharger la tablette, relancer le serveur → `acolyte_synchro_file` contenait `p_chemin` une fois. La clé est publiée une fois, et la tablette n'a jamais affiché d'erreur.
  - L'adresse sans liaison se comporte comme la v27 : faire une routine complète, aucune requête réseau.
- [ ] **Step 3 :** `node --test tests/*.test.js` → PASS.
- [ ] **Step 4 : commit** « Synchro : la tablette publie et applique les propositions (v28) ».

### Task 7: Côté téléphone : le mode parent

**Files:**
- Modify:
  - `app/synchro.js` : rôle téléphone ;
  - `app/app.js` :
    - `demarrer` ;
    - `chargerEtat` (1047), `migrerDatesUneFois` et `migrerPiecesUneFois` (appelés vers 7985) ;
    - le contrôle de changement de jour (`JOUR_AU_DEMARRAGE`, 7680) ;
    - `ouvrirEspaceParent` (5077) et la sortie de l'espace parent ;
    - `relancerRoutine` ;
    - `construireParentAppareil` ;
  - `app/styles.css` : le repère d'attente.
- Test: `tests/synchro-coeur.test.js`.

**Interfaces:**
- Consumes : `SynchroCoeur.differences`, `appliquerChangements` ; protocole de la tâche 3 ; `Synchro.demarrer` (tâche 6).
- Produces :
  - `estTelephoneParent() -> boolean` dans `app.js` (`Synchro.role() === "telephone"`) ;
  - `Synchro.envoyerCommande(nom: string, donnees: object) -> void` ;
  - `Synchro.enAttente() -> number` (le nombre de propositions non confirmées) ;
  - `Synchro.surChangement(rappel: (evenement: {type: "donnees" | "refus" | "attente"}) => void) -> void` ;
  - `SynchroCoeur.reappliquer(texteTablette: string|null, propositions: Changement[][]) -> string|null`, fonction pure. Elle applique dans l'ordre chaque liste de changements qui passe, et ignore celles qui échouent.

Comportements :
- **Recevoir.** Pour chaque enregistrement déchiffré :
  - le téléphone écrit `valeur` avec le `setItem` d'origine (pas de proposition), ou retire la clé si `valeur` est `null` ;
  - si des propositions sur cette clé attendent encore, il écrit à la place `reappliquer(valeur, leurs changements)`, pour que la modification du parent reste visible ;
  - il pose `acolyte_enfant` à l'`id` du profil reçu dans `acolyte_profils_perso`, et met à jour `acolyte_synchro_position`.
- **Proposer.**
  - Une écriture d'une clé synchronisée calcule `differences(ancien, nouveau)` :
    - `[]` ne produit rien ;
    - sinon, le téléphone garde `{id, cle, changements}` dans `acolyte_synchro_propositions`, puis l'envoie chiffré.
  - La réponse `ok` retire la proposition.
  - Un refus la retire aussi. Le téléphone réécrit alors la dernière valeur reçue de la tablette, réappliquée avec les propositions restantes, et affiche le texte de refus exact.
- **Démarrer.**
  - `demarrer`, en rôle téléphone : si aucun profil n'a encore été reçu, afficher `screen-synchro-attente` ; sinon, `appliquerProfilAuDom()` puis `ouvrirEspaceParent()`, qui demande le code.
  - Ne jamais afficher `screen-menu` ni un écran de l'enfant.
  - Quitter l'espace parent ramène au pavé du code.
- **(Review 1) Ne jamais écrire en lisant.** Sur le téléphone :
  - pas de `migrerDatesUneFois` ni de `migrerPiecesUneFois` ;
  - pas de rechargement au changement de jour ;
  - `chargerEtat()` ne change pas de jour, n'archive pas, ne consomme pas le planning futur et n'appelle pas `sauverEtat`. Il rend `etatRepare(etat)`, ou un état vide du jour s'il n'y a rien.
- **Relancer une routine.** Même liste de correction. À la confirmation, le téléphone appelle `Synchro.envoyerCommande("relancer-routine", {routineId, tachesADefaire})` au lieu de sauver `journee`, puis affiche « Envoyé à la tablette ».
- **Repère d'attente.** Tant que `enAttente() > 0`, une petite bande « ⏳ N modification(s) en attente de la tablette » s'affiche en haut des écrans `screen-parent*`.
- **Rafraîchir l'écran.** À l'arrivée de données :
  - si l'écran actif est une liste de l'espace parent (accueil, planning, bibliothèque, chemin, historique, séances, routines), la rappeler par sa fonction `construire…` ;
  - un formulaire en cours d'édition n'est jamais reconstruit.
- **« Cet appareil » sur le téléphone.** Il montre seulement « Relié à la tablette de <prénom> » et « Délier ce téléphone » (confirmé).
- **Clé changée sur la tablette.** Une socket fermée en `4001` arrête les reconnexions. Le téléphone affiche « Ce téléphone n'est plus relié. Relie-le à nouveau depuis la tablette. » et propose « Délier ce téléphone ».

- [ ] **Step 1 : test qui échoue.** `reappliquer` :
  - avec la tablette à `posees: 13` et une proposition en attente qui renomme `r4`, le résultat a `posees: 13` et `nom: "Crêpe"` ;
  - une proposition qui ne passe plus est ignorée sans erreur.
- [ ] **Step 2 :** `node --test tests/synchro-coeur.test.js` → FAIL, puis implémenter `reappliquer` → PASS.
- [ ] **Step 3 :** implémenter le reste.
- [ ] **Step 4 : vérifier dans le navigateur** (tablette et téléphone sur deux origines).
  - Le téléphone demande le code, puis voit planning, bibliothèque, chemin, historique et séances identiques à la tablette.
  - Ajouter une activité au planning du jour depuis le téléphone pendant que la tablette coche une tâche → les deux restent.
  - La bande d'attente s'affiche tablette éteinte, puis disparaît à sa reconnexion.
  - Les deux téléphones (deux fenêtres privées sur `127.0.0.1`) renomment la même récompense → l'un voit le message de refus.
  - **(Review 1)**
    - Données : régler l'horloge du téléphone au lendemain (DevTools → Sensors), ou mettre un `jour` d'hier dans `journee` côté tablette ;
    - Action : ouvrir chaque écran de l'espace parent sur le téléphone ;
    - Attendu : `acolyte_synchro_propositions` reste vide.
- [ ] **Step 5 : commit** « Synchro : l'espace parent sur le téléphone ».

### Task 8: 🆘 jusqu'au téléphone

**Files:**
- Modify:
  - `app/synchro.js` : `envoyerAlerte`, `abonnerAuxAlertes` ;
  - `app/app.js` :
    - `entrerBlocageMinuteur` (4726). Vérifier par `grep` que le deuxième décompte écoulé y passe aussi ;
    - l'écran d'attente et l'accueil de l'espace parent sur le téléphone : un bouton « Activer les alertes » tant que la permission n'est pas accordée ;
  - `app/sw.js` : `importScripts("synchro-cle.js")`, événements `push` et `notificationclick`.

**Interfaces:**
- Consumes : `SynchroCle.lireCle`, `deriverCles`, `chiffrer`, `dechiffrer` ; les routes de la tâche 4.
- Produces :
  - `Synchro.envoyerAlerte({prenom, routine, tache, heure}) -> void`. Fire-and-forget. Elle ne fait rien hors ligne, sans rôle tablette, ou en cas d'échec : rien n'est gardé pour plus tard ;
  - `Synchro.abonnerAuxAlertes() -> Promise<boolean>`. Sur un geste du parent : `Notification.requestPermission()`, puis `pushManager.subscribe` avec la clé de `GET /cle-vapid`, puis `POST /abonnements`, sous un `appareil` tiré une fois (`acolyte_synchro_appareil`).

Comportements :
- `entrerBlocageMinuteur` appelle `Synchro.envoyerAlerte` après `jouerAlerte()`, avec le prénom, le nom de la routine, le nom de la tâche (ou `null`) et l'heure `"HH:MM"`. La sonnerie et l'écran restent inchangés.
- Le service worker reçoit le paquet, lit `K` dans IndexedDB et déchiffre. Il affiche :
  - le titre « 🆘 <prénom> a besoin d’aide — <routine> » ;
  - le corps : la tâche s'il y en a une, et l'heure ;
  - `tag: "acolyte-aide"`, `requireInteraction: true`.

  Si le déchiffrement échoue, il affiche « 🆘 Besoin d’aide sur la tablette », sans détail.
- `notificationclick` met au premier plan l'app ouverte, ou ouvre `./`. Sur le téléphone, elle démarre de toute façon sur le pavé du code.
- Sur iPhone hors de l'app installée, le bouton « Activer les alertes » est remplacé par la consigne d'installation de la tâche 5.

- [ ] **Step 1 :** implémenter.
- [ ] **Step 2 : vérifier.**
  - Dans Chrome sur `127.0.0.1` (téléphone) : activer les alertes.
  - Côté tablette, déclencher 🆘 sur une routine avec minuteur → notification avec le prénom et la routine. La tablette sonne comme avant.
  - Tablette hors ligne : 🆘 sonne, rien n'est envoyé plus tard.
  - Dans `wrangler dev`, les journaux ne montrent pas le paquet.
- [ ] **Step 3 : commit** « Synchro : 🆘 prévient les téléphones ».

### Task 9: L'espace parent au format téléphone

**Files:**
- Modify: `app/styles.css` (un bloc `@media (max-width: 480px)` limité aux écrans `screen-parent*`, `screen-validation`, `screen-relier` et `screen-synchro-attente`), et `app/index.html` si un écran a besoin d'une classe.

- [ ] **Step 1 :** dans DevTools, à 375 × 812, parcourir chaque écran de l'espace parent du téléphone.
  - Les écrans à parcourir : accueil, planning (jour, prochains jours, journée type), bibliothèque (routines, activités, entourage), chemin et récompenses, historique, séances, relancer une routine, code parent, Cet appareil.
  - Corriger jusqu'à ce que :
    - rien ne déborde horizontalement ;
    - toute cible tactile fasse au moins 44 px ;
    - les formulaires restent lisibles avec le clavier ouvert.
- [ ] **Step 2 :** vérifier que la tablette (1024 px et plus) n'a pas bougé : comparer des captures avant et après de l'accueil parent et du planning.
- [ ] **Step 3 : commit** « Synchro : l'espace parent tient sur un téléphone ».

### Task 10: Publication de test et essai en famille

**Files:**
- Modify: `app/synchro.js` (`ADRESSE_SERVEUR` de production), `serveur/wrangler.toml` (`ORIGINES` de production), `serveur/README.md` (procédure ci-dessous).

- [ ] **Step 1 : la parent.** Elle crée le compte Cloudflare, puis lance `npx wrangler login` dans `serveur/`, elle-même.
- [ ] **Step 2 : publier le serveur.** `npx wrangler secret put VAPID_PUBLIQUE`, `VAPID_PRIVEE`, `VAPID_SUJET`, puis `npx wrangler deploy`. Noter l'adresse `*.workers.dev`.
- [ ] **Step 3 : publier l'app.**
  - Renseigner `ADRESSE_SERVEUR` et `ORIGINES` (`https://acolyte-test.pages.dev`), puis `npx wrangler deploy` à nouveau.
  - Ensuite `npx wrangler pages deploy app --project-name acolyte-test --branch main`, depuis la branche, sans rien pousser vers le dépôt public.
- [ ] **Step 4 : contrôle.** Depuis un ordinateur :
  - l'app de test s'ouvre et marche hors ligne après un premier chargement ;
  - un `curl` sur `/cle-vapid` avec `Origin: https://ailleurs.test` → `403`.
- [ ] **Step 5 : essai en famille**, avec la parent.
  - Sur la tablette, l'export JSON se fait depuis l'adresse habituelle, l'import sur l'adresse de test (`?restaurer=1`).
  - La tablette relie les deux téléphones :
    - sur iPhone, ajouter d'abord l'app à l'écran d'accueil, puis la relier depuis l'app installée ;
    - activer les alertes.
  - Dérouler : une modification de récompense depuis un téléphone pendant que l'enfant pose une pièce, une relance de routine, un 🆘.
  - L'adresse habituelle n'est pas touchée.
- [ ] **Step 6 : commit** « Synchro : publication de test sur Cloudflare ».
