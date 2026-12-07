// =============================================================================
// entente-client : l'entente de service préliminaire que le client remplit et
// signe sur cfrq.ca/entente/ (JM, 2026-12-07 : « c'est pas l'fun aller chercher
// les ententes »).
//
// Publique (verify_jwt = false) : le JETON DU LIEN est l'autorisation. 32 octets
// au hasard, envoyés au client après le # de l'adresse ; la base n'en garde que
// l'empreinte SHA-256 (planilogix.entente_web, migration 149 de PlaniLogix).
// Déployée sur le projet PlaniLogix, comme capter-lead : connexion Postgres
// directe (SUPABASE_DB_URL) aux fonctions planilogix.entente_web_*, jamais l'API
// REST.
//
// Trois gestes :
//   lire    : la page affiche l'entente (préremplie, ou sa copie signée) ;
//   signer  : le client signe, une fois ; copie au client, avis à CFRQ ;
//   envoyer : PlaniLogix vient de créer l'entente, la fonction écrit au client.
//             Le destinataire vient de la BASE, jamais de la demande : sans le
//             jeton on ne fait rien envoyer, et avec, seulement au client, une
//             fois aux 10 minutes (la place se réserve en base d'un seul geste).
//
// Une entente signée est figée en base (déclencheur de la migration 149) ;
// l'empreinte de la signature se recalcule par planilogix.entente_web_empreinte.
//
// Ce dépôt est PUBLIC : aucune grille de prix ni donnée de client ici, tout
// vient de la base.
// Secrets : ceux de _shared/courriel_m365.ts, ENTENTE_AVIS (avis de signature
// quand l'entente n'a pas de courriel de technicien ; défaut cfrq@cfrq.ca).
// =============================================================================
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";
import { bouton, coquille, envoyer, esc, FOOT, graphToken, M365_SENDER, P } from "../_shared/courriel_m365.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

const AVIS_CFRQ = Deno.env.get("ENTENTE_AVIS") || M365_SENDER;

// Les seules pages où le lien peut mener : le site, sa préproduction (derrière
// Cloudflare Access : pour les essais de CFRQ seulement).
const PAGE_DEFAUT = "https://cfrq.ca/entente/";
const PAGES = new Set([
  "https://cfrq.ca/entente/",
  "https://www.cfrq.ca/entente/",
  "https://preview.cfrq.ca/entente/",
  "https://cfrq-preprod.pages.dev/entente/",
]);
function page(demandee: unknown, origine: string | null): string {
  const p = String(demandee ?? "");
  if (PAGES.has(p)) return p;
  if (origine) {
    const o = origine.replace(/\/+$/, "") + "/entente/";
    if (PAGES.has(o)) return o;
  }
  return PAGE_DEFAUT;
}

const JETON = /^[A-Za-z0-9_-]{40,64}$/;

async function empreinte(jeton: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// UNE petite réserve de connexions par instance, gardée d'un appel à l'autre.
// Une connexion par appel laissait n'importe qui, avec des jetons inventés,
// ouvrir des connexions à la base de toute l'équipe (revue du 2026-12-07).
let _sql: ReturnType<typeof postgres> | null = null;
function base() {
  return (_sql ??= postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 30 }));
}

// Au plus 30 demandes par minute et par adresse, avant toute requête à la base
// (par instance : un frein, pas un mur ; un client en fait trois ou quatre).
const FENETRE_MS = 60_000;
const PAR_FENETRE = 30;
const vus = new Map<string, { n: number; debut: number }>();
function tropDeDemandes(cle: string): boolean {
  const t = Date.now();
  if (vus.size > 5000) for (const [k, v] of vus) if (t - v.debut > FENETRE_MS) vus.delete(k);
  const v = vus.get(cle);
  if (!v || t - v.debut > FENETRE_MS) {
    vus.set(cle, { n: 1, debut: t });
    return false;
  }
  v.n += 1;
  return v.n > PAR_FENETRE;
}

const TAILLE_MAX = 500_000; // la signature (400 Ko au plus) et le reste
const PNG = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/;

const dateFr = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Toronto" })
    : "";
const heureFr = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit", timeZone: "America/Toronto" });

// --- Ce que le client a rempli : on ne garde que ce que la page envoie --------
function texte(v: unknown, max: number): string {
  return String(v ?? "").replace(/\u0000/g, "").trim().slice(0, max);
}
function reponsesPropres(r: unknown): Record<string, unknown> {
  const o = (r && typeof r === "object" && !Array.isArray(r)) ? r as Record<string, unknown> : {};
  // Les clés que le formulaire ne propose pas sont retirées en base (signer).
  const demandes = Array.isArray(o.demandes)
    ? [...new Set(o.demandes.map((d) => texte(d, 40)).filter((d) => d))].slice(0, 20)
    : [];
  return {
    nom: texte(o.nom, 200),
    adresse: texte(o.adresse, 400),
    telephone: texte(o.telephone, 40),
    demandes,
    details: texte(o.details, 2000),
  };
}

// --- Les courriels -------------------------------------------------------------
function htmlInvitation(nom: string, prepare: string, lien: string, expire: string, essai: boolean): string {
  const para = (t: string) => "<p style='" + P + "'>" + t + "</p>";
  const corps =
    (essai ? para("<strong>[ESSAI]</strong> Ce courriel est un essai interne de CFRQ.") : "") +
    para("Bonjour" + (nom ? " " + esc(nom) : "") + ",") +
    para("CFRQ vous a préparé votre entente de service préliminaire. Elle décrit les services que vous nous demandez et les frais qui s'y rattachent." +
      (prepare ? " Elle a été préparée par " + esc(prepare) + "." : "")) +
    para("Vérifiez vos coordonnées, cochez ce que vous souhaitez, puis signez directement à l'écran, avec le doigt ou la souris. Cela prend environ trois minutes.") +
    bouton(lien, "Lire et signer l'entente") +
    "<p style='" + FOOT + "'>Ce lien est personnel ; ne le transférez pas. Il est valide jusqu'au " + esc(expire) +
    ". Une question ? Répondez simplement à ce courriel ou appelez-nous au 367 777-0555.</p>";
  return coquille("Entente de service", "Votre entente avec CFRQ, à signer en ligne", corps);
}

function htmlCopieClient(nom: string, quand: string, lien: string, empreinte: string, essai: boolean): string {
  const para = (t: string) => "<p style='" + P + "'>" + t + "</p>";
  const corps =
    (essai ? para("<strong>[ESSAI]</strong> Ce courriel est un essai interne de CFRQ.") : "") +
    para("Bonjour" + (nom ? " " + esc(nom) : "") + ",") +
    para("Merci ! Nous avons bien reçu votre entente de service préliminaire, signée le " + esc(dateFr(quand)) +
      " à " + esc(heureFr(quand)) + ".") +
    para("Vous pouvez la consulter, l'imprimer ou l'enregistrer en PDF en tout temps :") +
    bouton(lien, "Voir mon entente signée") +
    para("Votre technicien communiquera avec vous pour planifier la suite.") +
    "<p style='" + FOOT + "'>Gardez ce courriel : le lien ci-dessus est votre copie de l'entente. " +
    "Empreinte de votre signature (SHA-256), qui permet de vérifier que l'entente n'a pas changé : " +
    "<span style='font-family:Consolas,monospace;word-break:break-all;'>" + esc(empreinte) + "</span></p>";
  return coquille("Entente signée", "Votre entente est signée", corps);
}

function htmlAvisCfrq(
  r: Record<string, unknown>,
  rep: Record<string, unknown>,
  signataire: string,
  titre: string,
  lien: string,
  libelles: Map<string, string>,
  copie: boolean,
): string {
  const ligne = (k: string, v: string) =>
    "<tr><td style='padding:4px 14px 4px 0;font-family:Arial,sans-serif;font-size:13px;color:#5F655E;vertical-align:top;'>" + k +
    "</td><td style='padding:4px 0;font-family:Arial,sans-serif;font-size:14px;color:#141414;'>" + v + "</td></tr>";
  const demandes = (rep.demandes as string[]).map((d) => "• " + esc(libelles.get(d) || d)).join("<br>") || "(aucune cochée)";
  const quand = String(r.signee_le);
  const corps =
    "<table role='presentation' cellpadding='0' cellspacing='0' border='0'>" +
    ligne("Client", esc(rep.nom || r.nom_client)) +
    ligne("Signée par", esc(signataire) + (titre ? " (" + esc(titre) + ")" : "")) +
    ligne("Le", esc(dateFr(quand)) + " à " + esc(heureFr(quand))) +
    (r.no_prescription ? ligne("Prescription", esc(r.no_prescription)) : "") +
    ligne("Adresse", esc(rep.adresse).replace(/\n/g, "<br>")) +
    (rep.telephone ? ligne("Téléphone", esc(rep.telephone)) : "") +
    ligne("Courriel", esc(r.courriel)) +
    ligne("Demandes", demandes) +
    (rep.details ? ligne("Détails", esc(rep.details).replace(/\n/g, "<br>")) : "") +
    "</table>" +
    bouton(lien, "Voir l'entente signée") +
    (copie ? "" : "<p style='" + P + "'><strong>La copie n'a pas pu partir au client.</strong> Transférez-lui ce lien.</p>") +
    "<p style='" + FOOT + "'>Empreinte de la signature (SHA-256) : " +
    "<span style='font-family:Consolas,monospace;word-break:break-all;'>" + esc(String(r.empreinte)) + "</span></p>";
  return coquille("Entente signée", "Entente préliminaire signée en ligne", corps);
}

// --- Les trois gestes ----------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "Méthode non permise" }, 405);

  const ipBrute = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").trim();
  if (tropDeDemandes(ipBrute.split(",")[0].trim() || "?")) {
    return json({ ok: false, etat: "trop_de_demandes" }, 429);
  }
  if (Number(req.headers.get("content-length") || 0) > TAILLE_MAX) return json({ ok: false, error: "Demande trop grosse" }, 413);

  let body: Record<string, unknown>;
  try {
    const brut = await req.text();
    if (brut.length > TAILLE_MAX) return json({ ok: false, error: "Demande trop grosse" }, 413);
    const b = JSON.parse(brut);
    if (!b || typeof b !== "object" || Array.isArray(b)) throw new Error("pas un objet");
    body = b as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "Corps JSON invalide" }, 400);
  }

  const jeton = String(body.jeton ?? "");
  if (!JETON.test(jeton)) return json({ ok: false, etat: "introuvable" }, 404);
  const hash = await empreinte(jeton);
  const action = String(body.action ?? "lire");
  const sql = base();

  try {
    // ---------------------------------------------------------------- lire
    if (action === "lire") {
      const [{ r }] = await sql`select planilogix.entente_web_lire(${hash}) as r`;
      const etat = r?.etat;
      if (etat === "introuvable") return json({ ok: false, etat }, 404);
      if (etat !== "a_signer" && etat !== "signee") return json({ ok: false, etat }, 410);
      return json({ ok: true, ...r });
    }

    // -------------------------------------------------------------- signer
    if (action === "signer") {
      if (body.accepte !== true) return json({ ok: false, etat: "invalide", error: "Le consentement manque." }, 400);
      const signature = String(body.signature ?? "");
      const nom = texte(body.signataire_nom, 120);
      const titre = texte(body.signataire_titre, 120);
      if (nom.length < 2) return json({ ok: false, etat: "invalide", error: "Le nom de la personne qui signe manque." }, 400);
      if (!PNG.test(signature) || signature.length > 400000) {
        return json({ ok: false, etat: "invalide", error: "La signature manque." }, 400);
      }
      const rep = reponsesPropres(body.reponses);
      // La preuve garde l'adresse telle que reçue (cf-connecting-ip, sinon toute la
      // chaîne x-forwarded-for : sa première adresse peut venir du client).
      const ip = ipBrute.slice(0, 200);
      const agent = req.headers.get("user-agent") || "";

      const [{ r }] = await sql`select planilogix.entente_web_signer(
        ${hash}, ${sql.json(rep)}, ${nom}, ${titre}, ${signature}, ${ip}, ${agent}) as r`;
      if (r?.etat !== "signee") {
        const code = r?.etat === "introuvable" ? 404 : r?.etat === "invalide" ? 400 : 409;
        return json({ ok: false, etat: r?.etat }, code);
      }

      // Les courriels ne défont jamais la signature : elle est écrite. Chacun a
      // son essai : un refus de l'adresse du client n'empêche pas l'avis à CFRQ,
      // dont l'envoi se note en base (sinon `scripts/entente_web.py --etat` le dit).
      const lien = page(null, req.headers.get("origin")) + "#" + jeton;
      const essai = r.essai === true;
      const signees = (r.reponses ?? rep) as Record<string, unknown>;
      const libelles = new Map<string, string>(
        ((r.demandes_du_formulaire ?? []) as { cle: string; texte: string }[]).map((d) => [d.cle, d.texte]),
      );
      const nomClient = String(signees.nom || r.nom_client || "");
      const repondre = r.cree_par_courriel ? String(r.cree_par_courriel) : null;
      let access = "";
      let copie = false;
      try {
        access = await graphToken();
        await envoyer(access, String(r.courriel), (essai ? "[ESSAI] " : "") + "Votre entente de service préliminaire est signée",
          htmlCopieClient(nomClient, String(r.signee_le), lien, String(r.empreinte), essai), repondre);
        copie = true;
      } catch (e) {
        console.error("copie au client :", (e as Error).message);
      }
      try {
        access = access || await graphToken();
        await envoyer(access, repondre || AVIS_CFRQ,
          (essai ? "[ESSAI] " : "") + "Entente préliminaire signée : " + (nomClient || r.courriel),
          htmlAvisCfrq(r, signees, nom, titre, lien, libelles, copie));
        await sql`select planilogix.entente_web_avis_envoye(${hash})`;
      } catch (e) {
        console.error("avis à CFRQ :", (e as Error).message);
      }
      return json({ ok: true, etat: "signee", signee_le: r.signee_le, empreinte: r.empreinte, courriels: copie ? "envoyes" : "echec" });
    }

    // ------------------------------------------------------------- envoyer
    if (action === "envoyer") {
      const [{ r }] = await sql`select planilogix.entente_web_pour_envoi(${hash}) as r`;
      if (r?.etat !== "a_envoyer") {
        const code = r?.etat === "introuvable" ? 404 : r?.etat === "trop_tot" ? 429 : 409;
        return json({ ok: false, etat: r?.etat }, code);
      }
      const lien = page(body.page, null) + "#" + jeton;
      const essai = r.essai === true;
      try {
        const access = await graphToken();
        await envoyer(access, String(r.courriel),
          (essai ? "[ESSAI] " : "") + "Votre entente de service avec CFRQ, à signer en ligne",
          htmlInvitation(String(r.nom_client || ""), String(r.cree_par || ""), lien, dateFr(String(r.expire_le)), essai),
          r.cree_par_courriel ? String(r.cree_par_courriel) : null);
      } catch (e) {
        // La place reste prise 10 minutes : on ne réessaie pas en boucle.
        console.error("invitation :", (e as Error).message);
        return json({ ok: false, etat: "echec_envoi" }, 502);
      }
      // Le courriel est parti : même si la note en base échoue, le dire (une
      // erreur ici ferait croire à PlaniLogix que rien n'est parti, et un
      // renvoi tuerait le lien que le client vient de recevoir).
      try {
        await sql`select planilogix.entente_web_envoyee(${hash})`;
      } catch (e) {
        console.error("envoi noté :", (e as Error).message);
      }
      return json({ ok: true, etat: "envoyee", courriel: r.courriel, page: lien.split("#")[0] });
    }

    return json({ ok: false, error: "Geste inconnu" }, 400);
  } catch (e) {
    console.error("entente-client :", (e as Error).message);
    return json({ ok: false, etat: "erreur" }, 500);
  }
});
