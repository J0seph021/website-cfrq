// Le sondage de satisfaction des clients (page /sondage/).
//
// Les questions viennent du sondage en base, copiées du questionnaire au moment
// de l'envoi : la page n'en écrit aucune, elle les met en forme. Une question à
// choix se répond d'un clic ; le commentaire est facultatif. Une fois répondu,
// le même lien dit merci, en lecture seule.
import { useCallback, useEffect, useRef, useState } from "react";
import { site } from "../data/site";

const FONCTION_PROD =
  import.meta.env.PUBLIC_SONDAGE_URL ||
  "https://bpxzznykbikbqbvraqxj.supabase.co/functions/v1/sondage-client";
// En développement seulement (npm run dev), ?fonction=http://localhost:8787
// essaie la page contre une doublure locale ; le build l'élimine.
const fonction = () =>
  (import.meta.env.DEV && new URLSearchParams(window.location.search).get("fonction")) || FONCTION_PROD;

// --- Ce que la base envoie -------------------------------------------------------
type Question = { cle: string; texte: string; type?: "choix" | "texte"; choix?: string[]; facultatif?: boolean };
type Contenu = {
  titre: string;
  intro?: string;
  service?: string;
  questions: Question[];
  confidentialite?: string;
  merci?: string;
};
type Sondage = {
  etat: "a_repondre" | "repondu";
  contenu?: Contenu;
  merci?: string;
  essai?: boolean;
  expire_le?: string;
};
type Etat = "chargement" | "sans_lien" | "introuvable" | "expire" | "erreur" | "pret" | "merci";

function lireJeton(): string | null {
  const h = window.location.hash.replace(/^#/, "");
  const j = h.startsWith("j=") ? h.slice(2) : h;
  return /^[A-Za-z0-9_-]{40,64}$/.test(j) ? j : null;
}

async function appeler(corps: Record<string, unknown>) {
  const r = await fetch(fonction(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  let donnees: any = {};
  try { donnees = await r.json(); } catch { /* corps vide */ }
  return { statut: r.status, donnees };
}

const carte = "min-w-0 rounded-[16px] border border-black/10 bg-white p-5 sm:p-7 shadow-[0_1px_2px_rgba(0,0,0,.04)]";
const MERCI_PAR_DEFAUT = "Merci ! Vos réponses sont bien reçues. Elles seront lues par notre équipe.";

// --- La page ----------------------------------------------------------------------
export default function SondageClient() {
  const [etat, setEtat] = useState<Etat>("chargement");
  const [jeton, setJeton] = useState<string | null>(null);
  const [s, setS] = useState<Sondage | null>(null);
  const [merci, setMerci] = useState(MERCI_PAR_DEFAUT);

  const charger = useCallback(async (j: string) => {
    try {
      const { statut, donnees } = await appeler({ action: "lire", jeton: j });
      if (statut === 200 && donnees.ok) {
        if (donnees.etat === "repondu") {
          setMerci(donnees.merci || MERCI_PAR_DEFAUT);
          setEtat("merci");
          return;
        }
        setS(donnees as Sondage);
        setEtat("pret");
      } else if (["introuvable", "expire"].includes(donnees.etat)) {
        setEtat(donnees.etat);
      } else {
        setEtat("erreur");
      }
    } catch {
      setEtat("erreur");
    }
  }, []);

  useEffect(() => {
    const j = lireJeton();
    if (!j) { setEtat("sans_lien"); return; }
    setJeton(j);
    charger(j);
  }, [charger]);

  // Un autre lien ouvert dans le même onglet ne change que le # : le navigateur
  // ne recharge pas la page, on le fait.
  useEffect(() => {
    const surLien = () => window.location.reload();
    window.addEventListener("hashchange", surLien);
    return () => window.removeEventListener("hashchange", surLien);
  }, []);

  if (etat === "merci") return <Merci texte={merci} />;
  if (etat !== "pret" || !s?.contenu || !jeton) return <Message etat={etat} />;
  return (
    <Questions
      c={s.contenu}
      essai={s.essai === true}
      jeton={jeton}
      apresReponse={(t) => {
        setMerci(t || s.contenu?.merci || MERCI_PAR_DEFAUT);
        setEtat("merci");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    />
  );
}

// --- Les messages (pas de lien, lien mort, erreur, merci) ---------------------------
function Message({ etat }: { etat: Etat }) {
  if (etat === "chargement") {
    return (
      <Enveloppe>
        <p className="py-16 text-center text-[17px] text-cfrq-ink/70" role="status">Chargement du sondage…</p>
      </Enveloppe>
    );
  }
  const textes: Record<string, [string, string]> = {
    sans_lien: ["Ouvrez le lien de votre courriel", "Cette page affiche le sondage que CFRQ vous a envoyé par courriel. Ouvrez-le à partir du bouton « Répondre au sondage » de ce courriel."],
    introuvable: ["Nous ne trouvons pas ce sondage", "Le lien est peut-être incomplet : ouvrez-le directement à partir du courriel reçu, sans le recopier."],
    expire: ["Ce lien est expiré", "Le lien d'un sondage ne dure qu'un temps. Si vous souhaitez quand même nous donner votre avis, écrivez-nous ou appelez-nous : il sera bienvenu."],
    erreur: ["Le sondage ne se charge pas pour l'instant", "Vérifiez votre connexion Internet et réessayez dans quelques minutes. Si le problème persiste, communiquez avec nous."],
  };
  const [titre, texte] = textes[etat] ?? textes.erreur;
  return (
    <Enveloppe>
      <div className={carte + " mt-2"}>
        <h1 className="font-display text-[clamp(26px,4vw,34px)] font-medium leading-tight text-cfrq-deep">{titre}</h1>
        <p className="mt-3 text-[17px] leading-[1.6] text-cfrq-ink/80">{texte}</p>
        <Contact />
      </div>
    </Enveloppe>
  );
}

function Merci({ texte }: { texte: string }) {
  return (
    <Enveloppe>
      <div className={carte + " mt-2"} role="status">
        <p className="text-[13px] font-semibold uppercase tracking-[1.5px] text-cfrq-green">Sondage de satisfaction</p>
        <h1 className="mt-2 font-display text-[clamp(26px,4vw,34px)] font-medium leading-tight text-cfrq-deep">Merci !</h1>
        <p className="mt-3 text-[17px] leading-[1.6] text-cfrq-ink/80">{texte}</p>
        <p className="mt-3 text-[15px] leading-[1.6] text-cfrq-ink/70">
          Une question, ou quelque chose à ajouter ? Communiquez avec nous :
        </p>
        <Contact />
      </div>
    </Enveloppe>
  );
}

function Contact() {
  return (
    <p className="mt-4 text-[15px] leading-[1.6] text-cfrq-ink/70">
      CFRQ : <a className="font-medium text-cfrq-leaf underline underline-offset-2" href={site.telHref}>{site.tel}</a> ·{" "}
      <a className="font-medium text-cfrq-leaf underline underline-offset-2" href={`mailto:${site.courriel}`}>{site.courriel}</a>
    </p>
  );
}

function Enveloppe({ children }: { children: React.ReactNode }) {
  return (
    <section style={{ background: "linear-gradient(160deg,#EAF4E0,#F7F5EE 40%)" }}>
      <div className="mx-auto max-w-[760px] px-[18px] pb-16 pt-10 sm:pt-14">{children}</div>
    </section>
  );
}

// --- Les questions ------------------------------------------------------------------
function Questions({ c, essai, jeton, apresReponse }: {
  c: Contenu; essai: boolean; jeton: string; apresReponse: (merci?: string) => void;
}) {
  const [reponses, setReponses] = useState<Record<string, string>>({});
  const [manques, setManques] = useState<string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const boiteManques = useRef<HTMLDivElement>(null);

  const obligatoires = c.questions.filter((q) => (q.type ?? "choix") !== "texte" && !q.facultatif);
  const quiManque = (r: Record<string, string>) =>
    obligatoires.filter((q) => !r[q.cle]).map((q) => q.cle);
  const poser = (cle: string, valeur: string) => {
    const r = { ...reponses, [cle]: valeur };
    setReponses(r);
    if (manques.length) setManques(quiManque(r));
  };

  const repondre = async () => {
    const m = quiManque(reponses);
    setManques(m);
    setErreur(null);
    if (m.length) { setTimeout(() => boiteManques.current?.focus(), 0); return; }
    setEnvoi(true);
    try {
      const propres: Record<string, string> = {};
      for (const q of c.questions) {
        const v = (reponses[q.cle] ?? "").trim();
        if (v) propres[q.cle] = v;
      }
      const { statut, donnees } = await appeler({ action: "repondre", jeton, reponses: propres });
      if (statut === 200 && donnees.ok) { apresReponse(donnees.merci); return; }
      if (donnees.etat === "deja_repondu") { apresReponse(); return; }
      if (donnees.etat === "invalide" && Array.isArray(donnees.manque) && donnees.manque.length) {
        setManques(donnees.manque);
        setTimeout(() => boiteManques.current?.focus(), 0);
        return;
      }
      setErreur(
        donnees.etat === "expire" ? "Ce lien est expiré : vos réponses n'ont pas pu être enregistrées. Écrivez-nous si vous souhaitez nous donner votre avis."
        : "Vos réponses n'ont pas pu être enregistrées. Réessayez dans un moment ; si le problème persiste, communiquez avec nous.",
      );
    } catch {
      setErreur("Vos réponses n'ont pas pu partir : vérifiez votre connexion Internet, puis cliquez de nouveau sur « Envoyer mes réponses ».");
    } finally {
      setEnvoi(false);
    }
  };

  const numero = (q: Question) => c.questions.indexOf(q) + 1;
  return (
    <Enveloppe>
      {essai && (
        <p className="mb-4 rounded-[10px] bg-amber-100 px-4 py-2 text-[14px] font-semibold text-amber-900">
          Essai interne de CFRQ : ces réponses ne comptent dans aucun chiffre.
        </p>
      )}
      <div className={carte}>
        <p className="text-[13px] font-semibold uppercase tracking-[1.5px] text-cfrq-green">Sondage de satisfaction</p>
        <h1 className="mt-2 font-display text-[clamp(26px,4vw,36px)] font-medium leading-tight text-cfrq-deep">{c.titre}</h1>
        {c.intro && <p className="mt-3 text-[17px] leading-[1.6] text-cfrq-ink/80">{c.intro}</p>}
        {c.service && (
          <p className="mt-2 text-[15px] leading-[1.6] text-cfrq-ink/70">
            Ce sondage porte sur <strong className="font-semibold text-cfrq-deep">{c.service}</strong>.
          </p>
        )}
      </div>

      <form className="mt-5 space-y-4" onSubmit={(ev) => { ev.preventDefault(); repondre(); }} noValidate>
        {c.questions.map((q) => (
          <fieldset key={q.cle} className={carte + (manques.includes(q.cle) ? " border-amber-500" : "")}>
            <legend className="sr-only">{q.texte}</legend>
            <p className="text-[17px] font-semibold leading-snug text-cfrq-deep" aria-hidden="true">
              <span className="mr-1.5 text-cfrq-green">{numero(q)}.</span>{q.texte}
              {(q.type === "texte" || q.facultatif) && (
                <span className="ml-1.5 text-[14px] font-normal text-cfrq-ink/60">(facultatif)</span>
              )}
            </p>
            {(q.type ?? "choix") === "texte" ? (
              <textarea
                className="mt-3 min-h-[120px] w-full rounded-[10px] border border-black/15 bg-white px-4 py-3 text-[16px] outline-none focus:border-cfrq-green focus:shadow-[0_0_0_3px_rgba(90,189,42,.18)]"
                maxLength={3000}
                value={reponses[q.cle] ?? ""}
                onChange={(ev) => poser(q.cle, ev.target.value)}
                aria-label={q.texte}
              />
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={q.texte}>
                {(q.choix ?? []).map((choix) => {
                  const pris = reponses[q.cle] === choix;
                  return (
                    <label
                      key={choix}
                      className={"flex cursor-pointer items-center gap-3 rounded-[10px] border px-4 py-3 text-[16px] transition-colors " +
                        (pris ? "border-cfrq-green bg-[#EAF4E0] font-semibold text-cfrq-deep" : "border-black/15 bg-white hover:border-cfrq-green/60")}
                    >
                      <input
                        type="radio"
                        name={q.cle}
                        value={choix}
                        checked={pris}
                        onChange={() => poser(q.cle, choix)}
                        className="h-4 w-4 accent-[#5ABD2A]"
                      />
                      {choix}
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        ))}

        {manques.length > 0 && (
          <div ref={boiteManques} tabIndex={-1} className="rounded-[12px] border border-amber-400 bg-amber-50 px-5 py-4 text-[15px] text-amber-900 outline-none">
            Il reste {manques.length === 1 ? "une question" : `${manques.length} questions`} sans réponse :{" "}
            {manques.map((k) => {
              const q = c.questions.find((x) => x.cle === k);
              return q ? numero(q) : null;
            }).filter((n) => n !== null).join(", ")}.
          </div>
        )}
        {erreur && (
          <div role="alert" className="rounded-[12px] border border-red-300 bg-red-50 px-5 py-4 text-[15px] text-red-900">{erreur}</div>
        )}

        <div className={carte}>
          {c.confidentialite && <p className="text-[14px] leading-[1.6] text-cfrq-ink/70">{c.confidentialite}</p>}
          <button
            type="submit"
            disabled={envoi}
            className="mt-4 inline-flex items-center rounded-[10px] bg-cfrq-green px-7 py-3.5 text-[16px] font-bold text-[#123005] transition-opacity disabled:opacity-60"
          >
            {envoi ? "Envoi en cours…" : "Envoyer mes réponses"}
          </button>
        </div>
      </form>
    </Enveloppe>
  );
}
