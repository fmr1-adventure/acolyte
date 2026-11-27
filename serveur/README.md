# Serveur Acolyte

Relais de synchronisation entre la tablette et les téléphones des parents. Il ne voit que des paquets chiffrés de bout en bout : jamais de contenu en clair, et il ne journalise ni contenu, ni jeton, ni adresse d'abonnement.

Cloudflare Worker et Durable Object (un salon par famille, juridiction UE), sans dépendance à l'exécution hors `@block65/webcrypto-web-push` (Web Push en WebCrypto, sans module Node).

## Routes

| Route | Rôle |
|---|---|
| `POST /familles` | crée une famille `{familleId, empreinte}` |
| `GET /familles/:id/flux` | WebSocket de synchronisation |
| `DELETE /familles/:id` | supprime la famille (Bearer) |
| `GET /cle-vapid` | `{cle}` : clé publique VAPID |
| `POST /familles/:id/abonnements` | `{appareil, abonnement}` → 204, remplace l'abonnement du même appareil (Bearer, 10 appareils au plus, 409 au-delà) |
| `DELETE /familles/:id/abonnements/:appareil` | 204 (Bearer) |
| `POST /familles/:id/alertes` | `{paquet}` → 202 (Bearer) : le paquet chiffré par la tablette part tel quel à chaque abonnement, TTL 300 s, urgence haute. Un abonnement refusé par le service de push en 404 ou 410 est supprimé. |

L'endpoint d'un abonnement doit être en https, sans port ni identifiants, sur un service de push connu : `fcm.googleapis.com`, `*.push.services.mozilla.com`, `web.push.apple.com`, `*.notify.windows.com`. La variable `HOTES_PUSH` (liste séparée par des virgules, `*.` pour les sous-domaines) remplace cette liste. Sinon : 400.

Toute requête dont l'`Origin` n'est pas dans `ORIGINES` reçoit 403.

## Clés VAPID

Générer une paire (une fois, à garder hors du dépôt) :

```sh
node -e '
const { generateKeyPairSync } = require("node:crypto");
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
console.log("VAPID_PUBLIQUE=" + publicKey.export({ format: "der", type: "spki" }).subarray(-65).toString("base64url"));
console.log("VAPID_PRIVEE=" + privateKey.export({ format: "jwk" }).d);
'
```

La clé publique est la clé non compressée de 65 octets en base64url, la privée est le paramètre `d` du JWK. Les poser en production :

```sh
npx wrangler secret put VAPID_PUBLIQUE
npx wrangler secret put VAPID_PRIVEE
npx wrangler secret put VAPID_SUJET   # par exemple mailto:adresse-de-contact
```

## Développement local

```sh
cp .dev.vars.example .dev.vars   # puis remplir les trois VAPID_*
npx wrangler dev                 # http://localhost:8787
```

`.dev.vars` est ignoré par git. `JURIDICTION_LOCALE=1` n'y sert qu'au dev local : ne jamais le poser en production, où l'absence de juridiction UE doit faire échouer la requête.

## Tests

```sh
npm install
npx vitest run
```

Les tests génèrent leurs propres clés VAPID et remplacent `fetch` par un faux service de push.

## Publication de test

Compte Cloudflare de la famille, sous-domaine `acolyte-serveur.workers.dev`. Deux Workers :

| Worker | Adresse | Contenu |
|---|---|---|
| `acolyte-serveur` | `https://acolyte-serveur.acolyte-serveur.workers.dev` | ce serveur |
| `acolyte-test` | `https://acolyte-test.acolyte-serveur.workers.dev` | l'app (`app/`) en fichiers statiques, pour les essais |

L'app publiée (`https://fmr1-adventure.github.io/acolyte/`, GitHub Pages) utilise le même serveur. `ORIGINES` (dans `wrangler.toml`) contient ces deux origines ; `ADRESSE_SERVEUR` (dans `app/synchro.js`) ne donne un serveur qu'à elles et au dev local. Toute autre origine, un fork par exemple, n'a pas de serveur, donc pas de synchro : pour l'activer, publier son propre serveur (sections ci-dessus) et ajouter son origine aux deux endroits.

```sh
cd serveur
npx wrangler login                     # une fois, par la parent
npx wrangler deploy                    # serveur
cd ..
serveur/node_modules/.bin/wrangler deploy --name acolyte-test --assets app --compatibility-date 2026-11-01   # app, depuis la racine
```

L'app se publie depuis la racine du dépôt, jamais depuis `serveur/` : là, `wrangler.toml` ferait publier le serveur sous le nom de l'app. `VAPID_SUJET` vaut l'adresse de l'app de test, pas une adresse personnelle.

Contrôle : `curl -H 'Origin: https://ailleurs.test' …/cle-vapid` → 403.
