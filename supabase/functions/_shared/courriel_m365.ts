// =============================================================================
// Courriels de CFRQ par Microsoft 365 (Graph sendMail, depuis cfrq@cfrq.ca) :
// le jeton, l'envoi et la coquille aux couleurs de CFRQ, une seule fois pour
// les fonctions qui les importent (supabase deploie _shared avec elles).
//
// Encore recopies, a ramener ici quand on y touche : capter-lead et send-email
// (graphToken, envoyer, coquille). Secrets : M365_TENANT, M365_CLIENT_ID,
// M365_CLIENT_SECRET, M365_SENDER.
// =============================================================================

const M365_TENANT = Deno.env.get("M365_TENANT") || "";
const M365_CLIENT_ID = Deno.env.get("M365_CLIENT_ID") || "";
const M365_CLIENT_SECRET = Deno.env.get("M365_CLIENT_SECRET") || "";
export const M365_SENDER = Deno.env.get("M365_SENDER") || "cfrq@cfrq.ca";

export const LOGO =
  "https://bpxzznykbikbqbvraqxj.supabase.co/storage/v1/object/public/medias-publics/logo-courriel.png";

/** Un texte sûr dans du HTML (un nom tapé par un client n'y injecte rien). */
export function esc(t: unknown): string {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function graphToken(): Promise<string> {
  const r = await fetch(`https://login.microsoftonline.com/${M365_TENANT}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: M365_CLIENT_ID,
      client_secret: M365_CLIENT_SECRET,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  if (!r.ok) throw new Error("token M365 " + r.status + " " + (await r.text()));
  return (await r.json()).access_token;
}

/** Envoie un courriel HTML. `repondreA` : l'adresse où va la réponse du client
 *  (le technicien qui a préparé l'entente), sinon cfrq@cfrq.ca. */
export async function envoyer(
  access: string,
  to: string,
  subject: string,
  html: string,
  repondreA?: string | null,
): Promise<void> {
  const message: Record<string, unknown> = {
    subject,
    body: { contentType: "HTML", content: html },
    toRecipients: [{ emailAddress: { address: to } }],
  };
  if (repondreA) message.replyTo = [{ emailAddress: { address: repondreA } }];
  const r = await fetch(
    `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(M365_SENDER)}/sendMail`,
    {
      method: "POST",
      headers: { Authorization: "Bearer " + access, "Content-Type": "application/json" },
      body: JSON.stringify({ message, saveToSentItems: false }),
    },
  );
  if (r.status !== 202) throw new Error("sendMail " + r.status + " " + (await r.text()));
}

// --- Identité de marque CFRQ : noir #141414 dominant, vert #5ABD2A accent -----
export const P = "font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#141414;margin:0 0 15px;";
export const FOOT = "font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:1.55;color:#5F655E;margin:16px 0 0;";
const SIGN =
  "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' border='0' style='border-top:1px solid #ececec;margin-top:10px;'><tr><td style='padding-top:18px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#5F655E;'>" +
    "<div style='font-weight:bold;color:#141414;'>Conseillers Forestiers de la Région de Québec inc.</div>" +
    "<div>367 777-0555&nbsp;·&nbsp;<a href='mailto:cfrq@cfrq.ca' style='color:#4BA31F;text-decoration:none;'>cfrq@cfrq.ca</a>&nbsp;·&nbsp;<a href='https://www.cfrq.ca' style='color:#4BA31F;text-decoration:none;'>www.cfrq.ca</a></div>" +
    "</td></tr></table>";

export function coquille(eyebrow: string, titre: string, corps: string, pied = ""): string {
  return "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' border='0' style='background-color:#f4f5f2;margin:0;padding:28px 12px;'><tr><td align='center'>" +
    "<table role='presentation' width='580' cellpadding='0' cellspacing='0' border='0' style='width:580px;max-width:100%;background-color:#ffffff;border:1px solid #e6e8e3;border-radius:14px;overflow:hidden;'>" +
    "<tr><td style='background-color:#5ABD2A;height:4px;line-height:4px;font-size:0;'>&nbsp;</td></tr>" +
    "<tr><td style='padding:30px 38px 0;'>" +
      "<img src='" + LOGO + "' width='150' alt='CFRQ' style='display:block;border:0;width:150px;max-width:150px;height:auto;'/>" +
      "<div style='font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#5ABD2A;font-weight:bold;margin:24px 0 0;'>" + eyebrow + "</div>" +
      "<h1 style='font-family:Arial,Helvetica,sans-serif;font-size:23px;line-height:1.28;color:#141414;margin:7px 0 2px;'>" + titre + "</h1>" +
    "</td></tr>" +
    "<tr><td style='padding:12px 38px 4px;'>" + corps + "</td></tr>" +
    "<tr><td style='padding:4px 38px 30px;'>" + SIGN + pied + "</td></tr>" +
    "</table></td></tr></table>";
}

/** Un bouton qui tient dans Outlook (VML) comme ailleurs. */
export function bouton(lien: string, texte: string): string {
  const l = esc(lien);
  return "<table role='presentation' cellpadding='0' cellspacing='0' border='0' style='margin:22px 0 22px;'><tr><td>" +
    "<!--[if mso]><v:roundrect xmlns:v='urn:schemas-microsoft-com:vml' href='" + l + "' style='height:48px;v-text-anchor:middle;width:280px;' arcsize='20%' stroke='f' fillcolor='#5ABD2A'><center style='color:#123005;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;'>" + esc(texte) + "</center></v:roundrect><![endif]-->" +
    "<!--[if !mso]><!--><a href='" + l + "' style='display:inline-block;background-color:#5ABD2A;color:#123005;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;line-height:48px;padding:0 28px;border-radius:10px;text-decoration:none;'>" + esc(texte) + "</a><!--<![endif]-->" +
    "</td></tr></table>";
}
