import { Famille } from "./famille.js";

export { Famille };

const ID_FAMILLE = /^[A-Za-z0-9_-]{16,64}$/;
const EMPREINTE = /^[A-Za-z0-9_-]{43}$/;
const TAILLE_MAX_CORPS = 2048;
// Un abonnement Web Push (endpoint + clés) ou un paquet d'alerte tiennent largement ici
const TAILLE_MAX_CORPS_PUSH = 8192;
const ID_APPAREIL = /^[A-Za-z0-9_-]{1,64}$/;

const origines = (env) => (env.ORIGINES || "").split(",").map((o) => o.trim()).filter(Boolean);

const entetesCors = (origine) => ({
  "Access-Control-Allow-Origin": origine,
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "600",
  Vary: "Origin",
});

// Un salon par famille, en juridiction UE ; échoue fermé, le repli n'existe que si JURIDICTION_LOCALE est posée (dev et tests)
const salon = (env, familleId) => {
  let espace;
  try {
    espace = env.FAMILLE.jurisdiction("eu");
  } catch (e) {
    if (env.JURIDICTION_LOCALE !== "1") throw e;
    espace = env.FAMILLE;
  }
  return espace.get(espace.idFromName(familleId));
};

const avecCors = (reponse, origine) => {
  const r = new Response(reponse.body, reponse);
  for (const [k, v] of Object.entries(entetesCors(origine))) r.headers.set(k, v);
  return r;
};

// Lit un corps JSON borné ; renvoie un objet ou une Response d'erreur
const lireJson = async (request) => {
  const texte = await request.text();
  if (texte.length > TAILLE_MAX_CORPS_PUSH) return new Response(null, { status: 413 });
  try {
    const v = JSON.parse(texte);
    return v && typeof v === "object" ? { valeur: v } : new Response(null, { status: 400 });
  } catch {
    return new Response(null, { status: 400 });
  }
};

// Abonnements Web Push et alertes ; le Bearer est vérifié dans le salon
const routePush = async (request, env, familleId, ressource, appareil) => {
  const auth = { Authorization: request.headers.get("Authorization") || "" };
  const vers = (chemin, methode, corps) =>
    salon(env, familleId).fetch(`http://famille/${chemin}`, { method: methode, headers: auth, body: corps });

  if (ressource === "abonnements" && request.method === "POST" && !appareil) {
    const lu = await lireJson(request);
    if (lu instanceof Response) return lu;
    return vers("abonner", "POST", JSON.stringify(lu.valeur));
  }
  if (ressource === "abonnements" && request.method === "DELETE" && appareil) {
    if (!ID_APPAREIL.test(appareil)) return new Response(null, { status: 400 });
    return vers(`desabonner/${appareil}`, "DELETE");
  }
  if (ressource === "alertes" && request.method === "POST" && !appareil) {
    const lu = await lireJson(request);
    if (lu instanceof Response) return lu;
    return vers("alerter", "POST", JSON.stringify(lu.valeur));
  }
  return new Response(null, { status: 405 });
};

export default {
  async fetch(request, env) {
    const origine = request.headers.get("Origin");
    if (!origine || !origines(env).includes(origine)) return new Response(null, { status: 403 });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: entetesCors(origine) });

    const chemin = new URL(request.url).pathname;

    // Clé publique VAPID, nécessaire au téléphone pour s'abonner ; elle n'a rien de secret
    if (request.method === "GET" && chemin === "/cle-vapid") {
      if (!env.VAPID_PUBLIQUE) return avecCors(new Response(null, { status: 503 }), origine);
      return avecCors(Response.json({ cle: env.VAPID_PUBLIQUE }), origine);
    }

    if (request.method === "POST" && chemin === "/familles") {
      const texte = await request.text();
      if (texte.length > TAILLE_MAX_CORPS) return avecCors(new Response(null, { status: 413 }), origine);
      let corps;
      try {
        corps = JSON.parse(texte);
      } catch {
        return avecCors(new Response(null, { status: 400 }), origine);
      }
      const { familleId, empreinte } = corps || {};
      if (!ID_FAMILLE.test(familleId) || !EMPREINTE.test(empreinte)) {
        return avecCors(new Response(null, { status: 400 }), origine);
      }
      const r = await salon(env, familleId).fetch("http://famille/creer", {
        method: "POST",
        body: JSON.stringify({ empreinte }),
      });
      return avecCors(r, origine);
    }

    const m = chemin.match(/^\/familles\/([^/]+)(\/flux)?$/);
    if (!m) {
      const p = chemin.match(/^\/familles\/([^/]+)\/(abonnements|alertes)(?:\/([^/]+))?$/);
      if (!p || !ID_FAMILLE.test(p[1])) return avecCors(new Response(null, { status: 404 }), origine);
      return avecCors(await routePush(request, env, p[1], p[2], p[3]), origine);
    }
    if (!ID_FAMILLE.test(m[1])) return avecCors(new Response(null, { status: 404 }), origine);
    const familleId = m[1];

    if (request.method === "DELETE" && !m[2]) {
      const r = await salon(env, familleId).fetch("http://famille/supprimer", {
        method: "DELETE",
        headers: { Authorization: request.headers.get("Authorization") || "" },
      });
      return avecCors(r, origine);
    }

    if (request.method === "GET" && m[2]) {
      if (request.headers.get("Upgrade") !== "websocket") {
        return avecCors(new Response(null, { status: 426 }), origine);
      }
      return salon(env, familleId).fetch("http://famille/flux", request);
    }

    return avecCors(new Response(null, { status: 405 }), origine);
  },
};
