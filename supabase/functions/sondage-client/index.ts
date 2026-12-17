// =============================================================================
// sondage-client : le sondage de satisfaction que le client remplit sur
// cfrq.ca/sondage/ (conception avec JM le 2026-12-17 ; questionnaire de
// Sébastien Rioux, ing.f.). Six questions, environ deux minutes.
//
// Publique (verify_jwt = false) : le JETON DU LIEN est l'autorisation. 32 octets
// au hasard, envoyés au client après le # de l'adresse ; la base n'en garde que
// l'empreinte SHA-256 (planilogix.sondage, migration 165 de PlaniLogix).
// Déployée sur le projet PlaniLogix, comme entente-client : connexion Postgres
// directe (SUPABASE_DB_URL) aux fonctions planilogix.sondage_*, jamais l'API
// REST.
//
// Trois gestes :
//   lire     : la page affiche les questions (ou « merci, déjà répondu ») ;
//   repondre : le client répond, une fois ; la base ne garde que les réponses
//              aux questions que CE sondage pose, et un choix parmi les siens.
//              Un commentaire, ou une réponse que la question marque
//              « signaler », envoie un avis à CFRQ ;
//   envoyer  : PlaniLogix vient de créer le sondage, la fonction écrit au
//              client. Le destinataire vient de la BASE, jamais de la demande :
//              sans le jeton on ne fait rien envoyer, et avec, seulement au
//              client, une fois aux 10 minutes (la place se réserve en base).
//
// Confidentiel, pas anonyme : le sondage est lié au dossier du client.
// Ce dépôt est PUBLIC : aucune question ni donnée de client ici, tout vient de
// la base.
// Secrets : ceux de _shared/courriel_m365.ts ; SONDAGE_AVIS (où va l'avis d'une
// réponse à lire de près ; défaut cfrq@cfrq.ca).
//
// Codes rendus : 429 = le frein par adresse SEULEMENT (PlaniLogix attend et
// réessaie) ; un envoi trop tôt est un 409 « trop_tot ».
// =============================================================================
import { bouton, coquille, envoyer, esc, FOOT, graphToken, M365_SENDER, P } from "../_shared/courriel_m365.ts";
import {
  adresseBrute, base, cleDuFrein, cors, dateFr, empreinte, JETON, json, lireCorps, pagePermise, tropDeDemandes,
} from "../_shared/lien_public.ts";

const AVIS_CFRQ = Deno.env.get("SONDAGE_AVIS") || M365_SENDER;

// Les seules pages où le lien peut mener : le site, sa préproduction (derrière
// Cloudflare Access : pour les essais de CFRQ seulement).
const PAGE_DEFAUT = "https://cfrq.ca/sondage/";
const PAGES = new Set([
  "https://cfrq.ca/sondage/",
  "https://www.cfrq.ca/sondage/",
  "https://preview.cfrq.ca/sondage/",
  "https://cfrq-preprod.pages.dev/sondage/",
]);

const TAILLE_MAX = 20_000; // six réponses, dont un commentaire de 3 000 caractères
const MAX_REPONSES = 20;

type Question = { cle: string; texte: string; type?: string; choix?: string[]; signaler?: string[] };

/** Les réponses telles que la page les envoie : des textes seulement, coupés.
 *  La base ne garde ensuite que celles que le sondage pose. */
function reponsesPropres(r: unknown): Record<string, string> {
  const o = (r && typeof r === "object" && !Array.isArray(r)) ? r as Record<string, unknown> : {};
  const propres: Record<string, string> = {};
  for (const [k, v] of Object.entries(o).slice(0, MAX_REPONSES)) {
    if (typeof v !== "string" || !/^[a-z_]{1,40}$/.test(k)) continue;
    propres[k] = v.replace(/\u0000/g, "").slice(0, 3000);
  }
  return propres;
}

// --- Les courriels -------------------------------------------------------------
function htmlInvitation(service: string, lien: string, expire: string, essai: boolean): string {
  const para = (t: string) => "<p style='" + P + "'>" + t + "</p>";
  const corps =
    (essai ? para("<strong>[ESSAI]</strong> Ce courriel est un essai interne de CFRQ.") : "") +
    para("Bonjour,") +
    para("Merci d'avoir fait affaire avec CFRQ. Nous aimerions connaître votre avis" +
      (service ? " sur " + esc(service) : " sur nos services") + ".") +
    para("Six questions, environ deux minutes : vos réponses nous aident à améliorer nos services.") +
    bouton(lien, "Répondre au sondage") +
    "<p style='" + FOOT + "'>Vos réponses sont confidentielles : elles sont liées à votre dossier, pour que nous " +
    "puissions y donner suite au besoin, et ne sont transmises à personne à l'extérieur de CFRQ. Ce lien est " +
    "personnel ; il est valide jusqu'au " + esc(expire) + ". Vous préférez ne plus recevoir ce sondage ? " +
    "Répondez simplement à ce courriel.</p>";
  return coquille("Sondage de satisfaction", "Votre avis sur nos services", corps);
}

function htmlAvisCfrq(r: Record<string, unknown>): string {
  const ligne = (k: string, v: string, rouge = false) =>
    "<tr><td style='padding:5px 14px 5px 0;font-family:Arial,sans-serif;font-size:13px;color:#5F655E;vertical-align:top;'>" + k +
    "</td><td style='padding:5px 0;font-family:Arial,sans-serif;font-size:14px;color:" + (rouge ? "#B45309;font-weight:bold" : "#141414") +
    ";'>" + v + "</td></tr>";
  const reponses = (r.reponses ?? {}) as Record<string, string>;
  const questions = (r.questions ?? []) as Question[];
  const lignes = questions.map((q) => {
    const v = reponses[q.cle];
    const signale = Boolean(v) && (q.type === "texte" || (q.signaler ?? []).includes(v));
    return ligne(esc(q.texte), v ? esc(v).replace(/\n/g, "<br>") : "<span style='color:#9AA19A'>(pas de réponse)</span>", signale);
  }).join("");
  const corps =
    "<p style='" + P + "'>Un client vient de répondre au sondage, avec un commentaire ou une réponse à lire de près " +
    "(en orange). Ses réponses sont aussi dans PlaniLogix : Producteurs, Sondages aux clients.</p>" +
    "<table role='presentation' cellpadding='0' cellspacing='0' border='0'>" +
    ligne("Client", esc(r.client_nom || "")) +
    ligne("Courriel", esc(r.courriel || "")) +
    (r.dossier ? ligne("Dossier", esc(r.dossier)) : "") +
    (r.service ? ligne("Service", esc(r.service)) : "") +
    (r.conseiller ? ligne("Conseiller", esc(r.conseiller)) : "") +
    "</table>" +
    "<table role='presentation' cellpadding='0' cellspacing='0' border='0' style='margin-top:14px;border-top:1px solid #ececec;'>" +
    lignes + "</table>";
  return coquille("Sondage de satisfaction", "Une réponse à lire", corps);
}

// --- Les trois gestes ----------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "Méthode non permise" }, 405);

  if (tropDeDemandes(cleDuFrein(adresseBrute(req)))) {
    return json({ ok: false, etat: "trop_de_demandes" }, 429);
  }
  const body = await lireCorps(req, TAILLE_MAX);
  if (body instanceof Response) return body;

  const jeton = String(body.jeton ?? "");
  if (!JETON.test(jeton)) return json({ ok: false, etat: "introuvable" }, 404);
  const hash = await empreinte(jeton);
  const action = String(body.action ?? "lire");
  const sql = base();

  try {
    // ---------------------------------------------------------------- lire
    if (action === "lire") {
      const [{ r }] = await sql`select planilogix.sondage_lire(${hash}) as r`;
      const etat = r?.etat;
      if (etat === "introuvable") return json({ ok: false, etat }, 404);
      if (etat === "expire") return json({ ok: false, etat }, 410);
      if (etat !== "a_repondre" && etat !== "repondu") return json({ ok: false, etat }, 409);
      return json({ ok: true, ...r });
    }

    // ------------------------------------------------------------ repondre
    if (action === "repondre") {
      const rep = reponsesPropres(body.reponses);
      const [{ r }] = await sql`select planilogix.sondage_repondre(${hash}, ${sql.json(rep)}) as r`;
      if (r?.etat !== "repondu") {
        const code = r?.etat === "introuvable" ? 404 : r?.etat === "expire" ? 410 : r?.etat === "invalide" ? 400 : 409;
        return json({ ok: false, etat: r?.etat, manque: r?.manque ?? [] }, code);
      }
      // L'avis ne défait jamais la réponse : elle est écrite. Son envoi se note
      // en base (avis_envoye_le) ; un échec se lit au journal de la fonction.
      if (r.alerte === true) {
        try {
          const access = await graphToken();
          await envoyer(access, AVIS_CFRQ,
            (r.essai === true ? "[ESSAI] " : "") + "Sondage : une réponse à lire, " + String(r.client_nom || r.courriel || ""),
            htmlAvisCfrq(r));
          await sql`select planilogix.sondage_avis_envoye(${hash})`;
        } catch (e) {
          console.error("avis à CFRQ :", (e as Error).message);
        }
      }
      return json({ ok: true, etat: "repondu", merci: r.merci, repondu_le: r.repondu_le });
    }

    // ------------------------------------------------------------- envoyer
    if (action === "envoyer") {
      const [{ r }] = await sql`select planilogix.sondage_pour_envoi(${hash}) as r`;
      if (r?.etat !== "a_envoyer") {
        const code = r?.etat === "introuvable" ? 404 : r?.etat === "expire" ? 410 : 409;
        return json({ ok: false, etat: r?.etat }, code);
      }
      const lien = pagePermise(PAGES, PAGE_DEFAUT, "/sondage/", body.page, null) + "#" + jeton;
      const essai = r.essai === true;
      try {
        const access = await graphToken();
        await envoyer(access, String(r.courriel),
          (essai ? "[ESSAI] " : "") + "Votre avis sur nos services : six questions, deux minutes",
          htmlInvitation(String(r.service || ""), lien, dateFr(String(r.expire_le)), essai));
      } catch (e) {
        // La place reste prise 10 minutes : on ne réessaie pas en boucle.
        console.error("invitation :", (e as Error).message);
        return json({ ok: false, etat: "echec_envoi" }, 502);
      }
      // Le courriel est parti : même si la note en base échoue, le dire (une
      // erreur ici ferait croire à PlaniLogix que rien n'est parti, et un
      // renvoi tuerait le lien que le client vient de recevoir).
      try {
        await sql`select planilogix.sondage_envoye(${hash})`;
      } catch (e) {
        console.error("envoi noté :", (e as Error).message);
      }
      return json({ ok: true, etat: "envoye", courriel: r.courriel, page: lien.split("#")[0] });
    }

    return json({ ok: false, error: "Geste inconnu" }, 400);
  } catch (e) {
    console.error("sondage-client :", (e as Error).message);
    return json({ ok: false, etat: "erreur" }, 500);
  }
});
