// =============================================================================
// Ce que partagent les fonctions publiques d'un LIEN PERSONNEL (le jeton après
// le # d'un courriel est l'autorisation ; la base n'en garde que l'empreinte
// SHA-256) : en-têtes CORS, réponse JSON, empreinte, petite réserve de
// connexions à la base, frein par adresse, lecture du corps, page permise.
//
// Utilisé par sondage-client. Encore recopié dans entente-client (mêmes règles,
// revue du 2026-12-07) : à ramener ici quand on y touche.
// =============================================================================
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

/** Un jeton de lien : 32 octets en base64url (43 caractères), avec de la marge. */
export const JETON = /^[A-Za-z0-9_-]{40,64}$/;

export async function empreinte(jeton: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(jeton));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// UNE petite réserve de connexions par instance, gardée d'un appel à l'autre :
// une connexion par appel laissait n'importe qui, avec des jetons inventés,
// ouvrir des connexions à la base de toute l'équipe (revue du 2026-12-07).
let _sql: ReturnType<typeof postgres> | null = null;
export function base() {
  return (_sql ??= postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 30 }));
}

// Au plus 30 demandes par minute et par adresse, avant toute requête à la base
// (par instance : un frein, pas un mur ; un client en fait trois ou quatre).
const FENETRE_MS = 60_000;
const PAR_FENETRE = 30;
const vus = new Map<string, { n: number; debut: number }>();
export function tropDeDemandes(cle: string): boolean {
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

/** L'adresse du demandeur telle que reçue (cf-connecting-ip, sinon la chaîne
 *  x-forwarded-for) ; la clé du frein est sa première adresse. */
export function adresseBrute(req: Request): string {
  return (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").trim();
}
export const cleDuFrein = (brute: string) => brute.split(",")[0].trim() || "?";

/** Le corps JSON (un objet), ou une Response d'erreur toute prête. */
export async function lireCorps(req: Request, max: number): Promise<Record<string, unknown> | Response> {
  if (Number(req.headers.get("content-length") || 0) > max) return json({ ok: false, error: "Demande trop grosse" }, 413);
  try {
    const brut = await req.text();
    if (brut.length > max) return json({ ok: false, error: "Demande trop grosse" }, 413);
    const b = JSON.parse(brut);
    if (!b || typeof b !== "object" || Array.isArray(b)) throw new Error("pas un objet");
    return b as Record<string, unknown>;
  } catch {
    return json({ ok: false, error: "Corps JSON invalide" }, 400);
  }
}

/** La page où mène le lien : une des pages permises, sinon celle de l'origine
 *  de la demande si elle l'est, sinon la page par défaut. */
export function pagePermise(
  pages: Set<string>,
  defaut: string,
  chemin: string,
  demandee: unknown,
  origine: string | null,
): string {
  const p = String(demandee ?? "");
  if (pages.has(p)) return p;
  if (origine) {
    const o = origine.replace(/\/+$/, "") + chemin;
    if (pages.has(o)) return o;
  }
  return defaut;
}

/** Une date lisible, à l'heure du Québec. */
export const dateFr = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Toronto" })
    : "";
