// L'entente de service préliminaire à remplir et signer en ligne (page /entente/).
//
// Tout le texte (demandes, frais, grille de l'agence) vient de l'entente en base,
// copiée du formulaire de l'agence au moment de l'envoi : la page n'en écrit
// aucun, elle le met en forme. Le client corrige ses coordonnées, coche ses
// demandes, signe du doigt ou de la souris (ou en tapant son nom), et reçoit sa
// copie. Une entente signée se relit au même lien, en lecture seule, et
// s'imprime.
import { useCallback, useEffect, useRef, useState } from "react";
import { site } from "../data/site";

const FONCTION_PROD =
  import.meta.env.PUBLIC_ENTENTE_URL ||
  "https://bpxzznykbikbqbvraqxj.supabase.co/functions/v1/entente-client";
// En développement seulement (npm run dev), ?fonction=http://localhost:8787
// essaie la page contre une doublure locale ; le build l'élimine.
const fonction = () =>
  (import.meta.env.DEV && new URLSearchParams(window.location.search).get("fonction")) || FONCTION_PROD;

// --- Ce que la base envoie -------------------------------------------------------
type Ligne = { libelle: string; montant?: string; details?: string[] };
type Frais = { titre: string; texte?: string; montant?: string; puces?: string[]; lignes?: Ligne[] };
type Tableau = {
  intro?: string;
  colonnes: string[];
  unite?: string;
  lignes: { traitement: string; valeurs: string[] }[];
};
type Contenu = {
  titre: string;
  version?: string;
  periode?: string;
  agence?: { code?: string; nom?: string; sigle?: string };
  objet?: string;
  demandes: { cle: string; texte: string }[];
  mandat?: string[];
  frais_intro?: string;
  frais?: Frais[];
  aide?: string;
  section_agence?: {
    tableaux?: Tableau[];
    execution?: { intro?: string; lignes?: Ligne[]; paragraphes?: { gras?: string; texte: string }[] };
  };
  consentement?: string;
  mention_signature?: string;
};
type Prerempli = {
  nom?: string;
  adresse?: string;
  telephone?: string;
  demandes?: string[];
  details?: string;
  remarques?: string;
  lots?: string;
  propriete?: string;
  date?: string;
  cfrq_signataire?: string;
};
type Reponses = { nom: string; adresse: string; telephone: string; demandes: string[]; details: string };
type Entente = {
  etat: "a_signer" | "signee";
  contenu: Contenu;
  prerempli: Prerempli;
  courriel?: string;
  expire_le?: string;
  essai?: boolean;
  signee_le?: string | null;
  reponses?: Reponses | null;
  signataire_nom?: string | null;
  signataire_titre?: string | null;
  signature_image?: string | null;
  empreinte?: string | null;
};
type Etat = "chargement" | "sans_lien" | "introuvable" | "expiree" | "annulee" | "erreur" | "pret";

// --- Petits outils ----------------------------------------------------------------
const dateFr = (iso?: string | null) =>
  iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" }) : "";
const heureFr = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" }) : "";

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

const champ =
  "w-full rounded-[10px] border border-black/15 bg-white px-4 py-3 text-[16px] outline-none transition-shadow focus:border-cfrq-green focus:shadow-[0_0_0_3px_rgba(90,189,42,.18)] disabled:bg-black/[.03] disabled:text-cfrq-ink/80";
const etiquette = "mb-1.5 block text-[14px] font-semibold text-cfrq-deep";
const carte = "feuille min-w-0 rounded-[16px] border border-black/10 bg-white p-5 sm:p-7 shadow-[0_1px_2px_rgba(0,0,0,.04)]";

// --- La page ----------------------------------------------------------------------
export default function EntentePreliminaire() {
  const [etat, setEtat] = useState<Etat>("chargement");
  const [jeton, setJeton] = useState<string | null>(null);
  const [e, setE] = useState<Entente | null>(null);
  // Vrai juste après la signature, si le courriel de la copie est parti.
  const [copieEnvoyee, setCopieEnvoyee] = useState(false);

  // garderSiEchec : juste après la signature, la page montre déjà la copie
  // signée ; une relecture ratée ne la remplace pas par un message d'erreur.
  const charger = useCallback(async (j: string, garderSiEchec = false) => {
    try {
      const { statut, donnees } = await appeler({ action: "lire", jeton: j });
      if (statut === 200 && donnees.ok) {
        setE(donnees as Entente);
        setEtat("pret");
      } else if (garderSiEchec) {
        return;
      } else if (["introuvable", "expiree", "annulee"].includes(donnees.etat)) {
        setEtat(donnees.etat);
      } else {
        setEtat("erreur");
      }
    } catch {
      if (!garderSiEchec) setEtat("erreur");
    }
  }, []);

  useEffect(() => {
    const j = lireJeton();
    if (!j) { setEtat("sans_lien"); return; }
    setJeton(j);
    charger(j);
  }, [charger]);

  // Un autre lien d'entente ouvert dans le même onglet ne change que le # :
  // le navigateur ne recharge pas la page, on le fait (sinon l'entente
  // d'avant resterait affichée).
  useEffect(() => {
    const surLien = () => window.location.reload();
    window.addEventListener("hashchange", surLien);
    return () => window.removeEventListener("hashchange", surLien);
  }, []);

  if (etat !== "pret" || !e || !jeton) return <Message etat={etat} />;
  // signee : ce que la page vient d'envoyer, montré tout de suite (le bouton
  // disparaît avec le formulaire : pas de second envoi) ; la relecture le
  // remplace par ce que la base a gardé. null : déjà signée ailleurs, on relit.
  const apresSignature = (signee: Partial<Entente> | null, envoyee: boolean) => {
    if (signee) {
      setE({ ...e, ...signee, etat: "signee" });
      setCopieEnvoyee(envoyee);
    }
    charger(jeton, Boolean(signee));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return e.etat === "signee"
    ? <Signee e={e} copieEnvoyee={copieEnvoyee} />
    : <ASigner e={e} jeton={jeton} apresSignature={apresSignature} />;
}

// --- Les messages (pas de lien, lien mort, erreur) ----------------------------------
function Message({ etat }: { etat: Etat }) {
  if (etat === "chargement") {
    return (
      <Enveloppe>
        <p className="py-16 text-center text-[17px] text-cfrq-ink/70" role="status">Chargement de votre entente…</p>
      </Enveloppe>
    );
  }
  const textes: Record<string, [string, string]> = {
    sans_lien: ["Ouvrez le lien de votre courriel", "Cette page affiche l'entente que CFRQ vous a envoyée par courriel. Ouvrez-la à partir du bouton « Lire et signer l'entente » de ce courriel."],
    introuvable: ["Nous ne trouvons pas cette entente", "Le lien est peut-être incomplet : ouvrez-le directement à partir du courriel reçu, sans le recopier."],
    expiree: ["Ce lien est expiré", "Pour votre sécurité, le lien d'une entente ne dure qu'un temps. Écrivez-nous ou appelez-nous : nous vous enverrons un nouveau lien."],
    annulee: ["Cette entente a été annulée", "CFRQ a annulé cette entente, souvent pour vous en envoyer une version corrigée. Vérifiez vos courriels, ou communiquez avec nous."],
    erreur: ["L'entente ne se charge pas pour l'instant", "Vérifiez votre connexion Internet et réessayez dans quelques minutes. Si le problème persiste, communiquez avec nous."],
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
    <section className="page-entente" style={{ background: "linear-gradient(160deg,#EAF4E0,#F7F5EE 40%)" }}>
      <div className="mx-auto max-w-[820px] px-[18px] pb-16 pt-10 sm:pt-14">{children}</div>
    </section>
  );
}

// --- À signer -----------------------------------------------------------------------
function ASigner({ e, jeton, apresSignature }: {
  e: Entente; jeton: string; apresSignature: (signee: Partial<Entente> | null, copieEnvoyee: boolean) => void;
}) {
  const c = e.contenu;
  const p = e.prerempli || {};
  const [nom, setNom] = useState(p.nom ?? "");
  const [adresse, setAdresse] = useState(p.adresse ?? "");
  const [telephone, setTelephone] = useState(p.telephone ?? "");
  const [demandes, setDemandes] = useState<Set<string>>(new Set(p.demandes ?? []));
  const [details, setDetails] = useState(p.details ?? "");
  const [signataire, setSignataire] = useState(p.nom ?? "");
  const [signataireTouche, setSignataireTouche] = useState(false);
  const [titre, setTitre] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [accepte, setAccepte] = useState(false);
  const [manques, setManques] = useState<string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const boiteManques = useRef<HTMLDivElement>(null);

  // Le nom de la personne qui signe suit le nom du client tant qu'on ne l'a pas changé.
  useEffect(() => { if (!signataireTouche) setSignataire(nom.slice(0, 120)); }, [nom, signataireTouche]);

  const basculer = (cle: string) =>
    setDemandes((s) => { const n = new Set(s); n.has(cle) ? n.delete(cle) : n.add(cle); return n; });

  const quiManque = () => {
    const m: string[] = [];
    if (nom.trim().length < 2) m.push("votre nom (section 1)");
    if (!adresse.trim()) m.push("votre adresse (section 1)");
    if (demandes.size === 0 && !details.trim()) m.push("au moins une demande, ou une description dans « Détails » (section 2)");
    if (signataire.trim().length < 2) m.push("le nom de la personne qui signe");
    if (!signature) m.push("votre signature");
    if (!accepte) m.push("la case « J'ai lu la présente entente »");
    return m;
  };
  // Après un premier essai, la liste de ce qui manque se met à jour à mesure.
  const [essaye, setEssaye] = useState(false);
  useEffect(() => { if (essaye) setManques(quiManque()); },
    [essaye, nom, adresse, demandes, details, signataire, signature, accepte]); // eslint-disable-line react-hooks/exhaustive-deps

  const signer = async () => {
    const m = quiManque();
    setEssaye(true);
    setManques(m);
    setErreur(null);
    // Le lecteur d'écran lit la liste quand on y amène l'attention, une fois ;
    // elle n'est pas une zone « live » (elle change à chaque touche).
    if (m.length) { setTimeout(() => boiteManques.current?.focus(), 0); return; }
    setEnvoi(true);
    try {
      const reponses: Reponses = {
        nom: nom.trim(), adresse: adresse.trim(), telephone: telephone.trim(),
        demandes: c.demandes.map((d) => d.cle).filter((k) => demandes.has(k)), details: details.trim(),
      };
      const { statut, donnees } = await appeler({
        action: "signer", jeton, reponses, accepte: true,
        signataire_nom: signataire.trim(), signataire_titre: titre.trim(), signature,
      });
      if (statut === 200 && donnees.ok) {
        apresSignature({
          reponses, signataire_nom: signataire.trim(), signataire_titre: titre.trim() || null,
          signature_image: signature, signee_le: donnees.signee_le, empreinte: donnees.empreinte,
        }, donnees.courriels === "envoyes");
        return;
      }
      if (donnees.etat === "deja_signee") { apresSignature(null, false); return; }
      setErreur(
        donnees.etat === "expiree" ? "Ce lien est expiré : communiquez avec nous pour en recevoir un nouveau."
        : donnees.etat === "annulee" ? "Cette entente a été annulée par CFRQ entre-temps : communiquez avec nous."
        : donnees.error || "La signature n'a pas pu être enregistrée. Réessayez dans un moment ; si le problème persiste, communiquez avec nous.",
      );
    } catch {
      setErreur("La signature n'a pas pu partir : vérifiez votre connexion Internet, puis cliquez de nouveau sur « Signer l'entente ».");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Enveloppe>
      {e.essai && <BandeauEssai />}
      <p className="text-[12.5px] font-semibold uppercase tracking-[0.2em] text-cfrq-leaf">{c.titre}</p>
      <h1 className="mt-3 font-display text-[clamp(32px,5.5vw,46px)] font-medium leading-[1.05] tracking-[-0.02em] text-cfrq-deep text-balance">
        Votre entente avec CFRQ
      </h1>
      <p className="mt-4 max-w-[640px] text-[18px] leading-[1.55] text-cfrq-ink/75">
        {p.cfrq_signataire ? <>Préparée par {p.cfrq_signataire}{p.date ? <>, le {dateFr(p.date)}</> : null}. </> : null}
        Vérifiez vos coordonnées, cochez ce que vous demandez, puis signez au bas de la page. Environ trois minutes.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-5">
        {/* 1. Coordonnées */}
        <div className={carte}>
          <Titre n={1}>Vos coordonnées</Titre>
          <p className="mt-1 text-[15px] text-cfrq-ink/65">Corrigez-les au besoin.</p>
          <div className="mt-5 grid gap-4">
            <div>
              <label className={etiquette} htmlFor="e-nom">Nom</label>
              <input id="e-nom" className={champ} value={nom} onChange={(ev) => setNom(ev.target.value)} autoComplete="name" maxLength={200} />
            </div>
            <div>
              <label className={etiquette} htmlFor="e-adresse">Adresse</label>
              <textarea id="e-adresse" className={champ + " min-h-[92px]"} value={adresse} onChange={(ev) => setAdresse(ev.target.value)} autoComplete="street-address" maxLength={400} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={etiquette} htmlFor="e-tel">Téléphone</label>
                <input id="e-tel" type="tel" className={champ} value={telephone} onChange={(ev) => setTelephone(ev.target.value)} autoComplete="tel" maxLength={40} />
              </div>
              <div>
                <span className={etiquette}>Courriel</span>
                <p className="rounded-[10px] bg-black/[.03] px-4 py-3 text-[16px] text-cfrq-ink/80 break-all">{e.courriel}</p>
              </div>
            </div>
          </div>
          <Propriete p={p} c={c} />
        </div>

        {/* 2. Demandes */}
        <div className={carte}>
          <Titre n={2}>Ce que vous demandez à CFRQ</Titre>
          {c.objet && <p className="mt-1 text-[15px] text-cfrq-ink/65">{c.objet}.</p>}
          <fieldset className="mt-4">
            <legend className="sr-only">Demande(s) du client</legend>
            <div className="grid gap-2">
              {c.demandes.map((d) => (
                <label key={d.cle} className={`flex cursor-pointer items-start gap-3 rounded-[12px] border px-4 py-3.5 transition-colors ${demandes.has(d.cle) ? "border-cfrq-green bg-cfrq-tint/60" : "border-black/10 hover:border-black/25"}`}>
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#2e7016]" checked={demandes.has(d.cle)} onChange={() => basculer(d.cle)} />
                  <span className="text-[16px] leading-[1.45] text-cfrq-ink">{d.texte}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-5">
            <label className={etiquette} htmlFor="e-details">Détails additionnels</label>
            <textarea id="e-details" className={champ + " min-h-[110px]"} value={details} onChange={(ev) => setDetails(ev.target.value)} maxLength={2000}
              placeholder="Par exemple : secteur à visiter, peuplements à regarder, moment qui vous convient…" />
          </div>
        </div>

        <Conditions c={c} remarques={p.remarques} />

        {/* Signature */}
        <div className={carte} id="signature">
          <Titre n={c.section_agence ? 5 : 4}>Signature</Titre>
          {p.cfrq_signataire && (
            <p className="mt-3 rounded-[10px] bg-cfrq-tint/50 px-4 py-3 text-[15px] text-cfrq-deep">
              <strong>Pour CFRQ :</strong> {p.cfrq_signataire}{p.date ? <>, le {dateFr(p.date)}</> : null}
            </p>
          )}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={etiquette} htmlFor="e-signataire">Nom de la personne qui signe</label>
              <input id="e-signataire" className={champ} value={signataire} maxLength={120}
                onChange={(ev) => { setSignataireTouche(true); setSignataire(ev.target.value); }} />
            </div>
            <div>
              <label className={etiquette} htmlFor="e-titre">Titre <span className="font-normal text-cfrq-ink/70">(si vous signez pour une entreprise)</span></label>
              <input id="e-titre" className={champ} value={titre} maxLength={120} onChange={(ev) => setTitre(ev.target.value)} placeholder="Ex. : présidente" />
            </div>
          </div>
          <div className="mt-5">
            <span className={etiquette}>Votre signature</span>
            <PadSignature onChange={setSignature} nom={signataire} />
          </div>
          <label className="mt-5 flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#2e7016]" checked={accepte} onChange={(ev) => setAccepte(ev.target.checked)} />
            <span className="text-[16px] leading-[1.5] text-cfrq-ink">{c.consentement || "J'ai lu la présente entente et j'en accepte les conditions."}</span>
          </label>

          {manques.length > 0 && (
            <div ref={boiteManques} tabIndex={-1} className="mt-5 rounded-[12px] border border-[#d9822b]/40 bg-[#fff6eb] px-4 py-3 text-[15px] text-[#7a3f00] outline-none focus:ring-2 focus:ring-[#d9822b]/50">
              Il manque encore :
              <ul className="mt-1 list-disc pl-5">{manques.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
          )}
          {erreur && (
            <p className="mt-5 rounded-[12px] border border-[#c0392b]/30 bg-[#fdecea] px-4 py-3 text-[15px] text-[#8a1f12]" role="alert">{erreur}</p>
          )}

          <button type="button" onClick={signer} disabled={envoi}
            className="mt-6 w-full rounded-[10px] border border-cfrq-green bg-cfrq-green px-7 py-4 text-[17px] font-semibold text-[#123005] transition-colors hover:bg-cfrq-green-hover disabled:opacity-60 sm:w-auto">
            {envoi ? "Signature en cours…" : "Signer l'entente"}
          </button>
          {c.mention_signature && <p className="mt-4 text-[13.5px] leading-[1.55] text-cfrq-ink/70">{c.mention_signature}</p>}
          {e.expire_le && <p className="mt-2 text-[13.5px] text-cfrq-ink/70">Ce lien est valide jusqu'au {dateFr(e.expire_le)}.</p>}
        </div>
      </div>
    </Enveloppe>
  );
}

// --- Signée ---------------------------------------------------------------------------
function Signee({ e, copieEnvoyee }: { e: Entente; copieEnvoyee: boolean }) {
  const bandeau = useRef<HTMLDivElement>(null);
  useEffect(() => { bandeau.current?.focus({ preventScroll: true }); }, []);
  const c = e.contenu;
  const p = e.prerempli || {};
  const r: Reponses = e.reponses ?? { nom: p.nom ?? "", adresse: p.adresse ?? "", telephone: p.telephone ?? "", demandes: [], details: "" };
  const coche = new Set(r.demandes ?? []);
  return (
    <Enveloppe>
      {e.essai && <BandeauEssai />}
      <div ref={bandeau} tabIndex={-1} role="status" className="pas-imprimer mb-6 flex flex-wrap items-center gap-3 rounded-[14px] border border-cfrq-green/40 bg-cfrq-tint px-5 py-4 outline-none">
        <span className="text-[17px] font-semibold text-cfrq-deep">✓ Entente signée le {dateFr(e.signee_le)} à {heureFr(e.signee_le)}.</span>
        <span className="text-[15px] text-cfrq-ink/70">{copieEnvoyee ? "Une copie vous a été envoyée par courriel. " : ""}Ce lien mène en tout temps à votre copie signée.</span>
        <button type="button" onClick={() => window.print()}
          className="ml-auto rounded-[10px] border border-cfrq-deep/20 bg-white px-4 py-2.5 text-[15px] font-semibold text-cfrq-deep hover:border-cfrq-deep/40">
          Imprimer ou enregistrer en PDF
        </button>
      </div>
      <p className="text-[12.5px] font-semibold uppercase tracking-[0.2em] text-cfrq-leaf">Conseillers Forestiers de la Région de Québec inc.</p>
      <h1 className="mt-2 font-display text-[clamp(30px,5vw,42px)] font-medium leading-[1.06] text-cfrq-deep">{c.titre}</h1>

      <div className="mt-6 grid grid-cols-1 gap-5">
        <div className={carte}>
          <Titre n={1}>Client</Titre>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-[16px] sm:grid-cols-[150px_1fr]">
            <dt className="text-cfrq-ink/70">Nom</dt><dd className="font-medium">{r.nom}</dd>
            <dt className="text-cfrq-ink/70">Adresse</dt><dd className="whitespace-pre-line">{r.adresse}</dd>
            {r.telephone && <><dt className="text-cfrq-ink/70">Téléphone</dt><dd>{r.telephone}</dd></>}
            <dt className="text-cfrq-ink/70">Courriel</dt><dd className="break-all">{e.courriel}</dd>
          </dl>
          <Propriete p={p} c={c} />
        </div>
        <div className={carte}>
          <Titre n={2}>Demande(s) du client</Titre>
          <ul className="mt-3 grid gap-1.5">
            {c.demandes.map((d) => (
              <li key={d.cle} className={`flex items-start gap-2.5 text-[16px] ${coche.has(d.cle) ? "text-cfrq-ink" : "text-cfrq-ink/70"}`}>
                <span aria-hidden className="mt-[1px] inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-black/30 text-[14px] font-bold text-cfrq-leaf">{coche.has(d.cle) ? "✓" : ""}</span>
                <span><span className="sr-only">{coche.has(d.cle) ? "Demandé : " : "Non demandé : "}</span>{d.texte}</span>
              </li>
            ))}
          </ul>
          {r.details && (<><p className="mt-4 text-[14px] font-semibold text-cfrq-deep">Détails additionnels</p><p className="mt-1 whitespace-pre-line text-[16px]">{r.details}</p></>)}
        </div>
        <Conditions c={c} remarques={p.remarques} />
        <div className={carte}>
          <Titre n={c.section_agence ? 5 : 4}>Signatures</Titre>
          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-[14px] font-semibold text-cfrq-deep">CFRQ</p>
              <p className="mt-2 text-[16px]">{p.cfrq_signataire || "Conseillers Forestiers de la Région de Québec inc."}</p>
              {p.date && <p className="text-[14px] text-cfrq-ink/70">Date : {dateFr(p.date)}</p>}
            </div>
            <div>
              <p className="text-[14px] font-semibold text-cfrq-deep">Client</p>
              {e.signature_image && <img src={e.signature_image} alt={`Signature de ${e.signataire_nom}`} className="mt-1 h-[90px] w-auto max-w-full border-b border-black/30 object-contain object-left" />}
              <p className="mt-1 text-[16px]">{e.signataire_nom}{e.signataire_titre ? `, ${e.signataire_titre}` : ""}</p>
              <p className="text-[14px] text-cfrq-ink/70">Date : {dateFr(e.signee_le)} à {heureFr(e.signee_le)}</p>
            </div>
          </div>
          <p className="mt-6 text-[12.5px] leading-[1.5] text-cfrq-ink/70">
            Signée électroniquement sur cfrq.ca. Empreinte de vérification (SHA-256) : <span className="break-all font-mono">{e.empreinte}</span>
          </p>
        </div>
      </div>
      <div className="pas-imprimer"><Contact /></div>
    </Enveloppe>
  );
}

// --- Morceaux communs -------------------------------------------------------------------
function BandeauEssai() {
  return (
    <p className="mb-5 rounded-[10px] bg-[#fff3cd] px-4 py-2.5 text-[14px] font-semibold text-[#6b4e00]">
      Entente d'essai : elle ne vaut rien et ne sera pas traitée.
    </p>
  );
}

function Titre({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 font-display text-[22px] font-medium leading-tight text-cfrq-deep">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cfrq-deep font-body text-[15px] font-semibold text-white">{n}</span>
      {children}
    </h2>
  );
}

function Propriete({ p, c }: { p: Prerempli; c: Contenu }) {
  if (!p.lots && !p.propriete && !c.agence?.nom) return null;
  return (
    <dl className="mt-5 grid gap-x-6 gap-y-1.5 rounded-[12px] bg-cfrq-cream px-4 py-3.5 text-[15px] sm:grid-cols-[150px_1fr]">
      {p.lots && <><dt className="text-cfrq-ink/70">N° de lot</dt><dd className="font-medium">{p.lots}</dd></>}
      {p.propriete && <><dt className="text-cfrq-ink/70">N° de propriété</dt><dd className="font-medium">{p.propriete}</dd></>}
      {c.agence?.nom && <><dt className="text-cfrq-ink/70">Agence</dt><dd>{c.agence.nom}{c.agence.sigle ? ` (${c.agence.sigle})` : ""}</dd></>}
    </dl>
  );
}

function Conditions({ c, remarques }: { c: Contenu; remarques?: string }) {
  const sa = c.section_agence;
  return (
    <>
      <div className={carte}>
        <Titre n={3}>Les frais de CFRQ</Titre>
        {(c.mandat ?? []).map((t, i) => <p key={i} className="mt-4 text-[16px] leading-[1.6] text-cfrq-ink/85">{t}</p>)}
        {c.frais_intro && <p className="mt-5 text-[16px] font-semibold text-cfrq-deep">{c.frais_intro}</p>}
        <div className="mt-3 grid gap-3">
          {(c.frais ?? []).map((f, i) => (
            <div key={i} className="rounded-[12px] border border-black/10 px-4 py-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-[16px] font-semibold text-cfrq-deep">{f.titre}</p>
                {f.montant && <p className="text-[16px] font-semibold text-cfrq-leaf">{f.montant}</p>}
              </div>
              {f.texte && <p className="mt-1.5 text-[15px] leading-[1.55] text-cfrq-ink/80">{f.texte}</p>}
              {f.puces && <ul className="mt-1.5 list-disc pl-5 text-[15px] leading-[1.55] text-cfrq-ink/80">{f.puces.map((x, j) => <li key={j}>{x}</li>)}</ul>}
              {f.lignes && <Lignes lignes={f.lignes} />}
            </div>
          ))}
        </div>
        {c.aide && <p className="mt-4 rounded-[12px] bg-cfrq-tint/50 px-4 py-3 text-[15px] leading-[1.55] text-cfrq-deep">{c.aide}</p>}
      </div>

      {sa && (
        <div className={carte}>
          <Titre n={4}>Travaux avec l'aide de l'agence</Titre>
          {c.agence?.nom && <p className="mt-1 text-[15px] text-cfrq-ink/65">{c.agence.nom}{c.periode ? `, tarifs ${c.periode}` : ""}</p>}
          {(sa.tableaux ?? []).map((t, i) => <TableauAgence key={i} t={t} />)}
          {sa.execution && (
            <div className="mt-6">
              {sa.execution.intro && <p className="text-[16px] leading-[1.6] text-cfrq-ink/85">{sa.execution.intro}</p>}
              {sa.execution.lignes && <Lignes lignes={sa.execution.lignes} />}
              {(sa.execution.paragraphes ?? []).map((x, i) => (
                <p key={i} className="mt-3 text-[15px] leading-[1.6] text-cfrq-ink/80">{x.gras && <strong className="text-cfrq-deep">{x.gras} </strong>}{x.texte}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {remarques && (
        <div className={carte}>
          <h2 className="font-display text-[20px] font-medium text-cfrq-deep">Remarques de CFRQ</h2>
          <p className="mt-2 whitespace-pre-line text-[16px] leading-[1.6] text-cfrq-ink/85">{remarques}</p>
        </div>
      )}
    </>
  );
}

function Lignes({ lignes }: { lignes: Ligne[] }) {
  return (
    <dl className="mt-2 grid gap-2">
      {lignes.map((l, i) => (
        <div key={i}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-dashed border-black/10 pb-1">
            <dt className="text-[15px] text-cfrq-ink/85">{l.libelle}</dt>
            {l.montant && <dd className="text-[15px] font-semibold text-cfrq-deep">{l.montant}</dd>}
          </div>
          {(l.details ?? []).map((d, j) => <p key={j} className="mt-1 text-[14px] leading-[1.5] text-cfrq-ink/65">{d}</p>)}
        </div>
      ))}
    </dl>
  );
}

function TableauAgence({ t }: { t: Tableau }) {
  const n = t.colonnes.length;
  return (
    <div className="mt-5">
      {t.intro && <p className="text-[16px] leading-[1.6] text-cfrq-ink/85">{t.intro}</p>}
      {/* Téléphone : une fiche par traitement (un tableau à quatre colonnes y défilerait de côté). */}
      <div className="mt-3 divide-y divide-black/[.07] rounded-[12px] border border-black/10 sm:hidden">
        {t.unite && <p className="bg-cfrq-cream px-3 py-2 text-[13px] text-cfrq-ink/65">{t.unite}</p>}
        {t.lignes.map((l, i) => (
          <div key={i} className="px-3 py-2.5">
            <p className="text-[15px] font-semibold text-cfrq-deep">{l.traitement}</p>
            {l.valeurs.length === 1
              ? <p className="mt-0.5 text-[15px] tabular-nums text-cfrq-ink">{l.valeurs[0]}, peu importe la superficie</p>
              : (
                <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-[14.5px]">
                  {l.valeurs.map((v, j) => (
                    <div key={j} className="contents">
                      <dt className="text-cfrq-ink/70">{t.colonnes[j]}</dt>
                      <dd className="text-right tabular-nums text-cfrq-ink">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
          </div>
        ))}
      </div>
      <div className="mt-3 hidden overflow-x-auto rounded-[12px] border border-black/10 sm:block">
        <table className="w-full border-collapse text-[13px] sm:text-[14.5px]">
          <thead>
            <tr className="bg-cfrq-cream text-left text-cfrq-deep">
              <th className="px-2 py-2.5 font-semibold sm:px-3" rowSpan={t.unite ? 2 : 1}>Traitement</th>
              {t.colonnes.map((col) => <th key={col} className="px-1.5 py-2.5 text-center font-semibold sm:px-3">{col}</th>)}
            </tr>
            {t.unite && (
              <tr className="bg-cfrq-cream text-cfrq-ink/65">
                <th colSpan={n} className="px-3 pb-2 text-center text-[13px] font-normal">{t.unite}</th>
              </tr>
            )}
          </thead>
          <tbody>
            {t.lignes.map((l, i) => (
              <tr key={i} className="border-t border-black/[.07]">
                <td className="px-2 py-2 text-cfrq-ink sm:px-3">{l.traitement}</td>
                {l.valeurs.length === 1
                  ? <td colSpan={n} className="px-1.5 py-2 text-center tabular-nums sm:px-3">{l.valeurs[0]}</td>
                  : l.valeurs.map((v, j) => <td key={j} className="whitespace-nowrap px-1.5 py-2 text-center tabular-nums sm:px-3">{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- Le cadre de signature ----------------------------------------------------------------
// Du doigt, du stylet ou de la souris ; ou en tapant son nom (écrit en cursive).
// Rend une image PNG (data URL) ou null quand le cadre est vide.
function PadSignature({ onChange, nom }: { onChange: (png: string | null) => void; nom: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const trace = useRef(false);
  const doigt = useRef<number | null>(null); // le seul pointeur suivi (un 2e doigt est ignoré)
  const points = useRef<{ x: number; y: number }[]>([]);
  const encre = useRef(0); // longueur tracée : un simple point n'est pas une signature
  const [mode, setMode] = useState<"dessin" | "texte">("dessin");
  const [vide, setVide] = useState(true);
  const [texteSig, setTexteSig] = useState("");
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const texteRef = useRef(texteSig);
  texteRef.current = texteSig;
  const ecrireRef = useRef<(t: string) => void>(() => {});

  const contexte = () => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    return { c, ctx };
  };

  const preparer = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    c.width = Math.round(c.clientWidth * ratio);
    c.height = Math.round(c.clientHeight * ratio);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#14331a";
    ctx.fillStyle = "#14331a";
  }, []);

  const effacer = useCallback(() => {
    preparer();
    encre.current = 0;
    setVide(true);
    onChange(null);
  }, [onChange, preparer]);

  // Un cadre qui change de largeur (téléphone qu'on tourne) : un nom tapé se
  // réécrit ; un tracé se vide, on ne déforme jamais une signature.
  useEffect(() => {
    preparer();
    let largeur = ref.current?.clientWidth ?? 0;
    const surRedim = () => {
      const l = ref.current?.clientWidth ?? 0;
      if (l === largeur) return;
      largeur = l;
      if (modeRef.current === "texte") ecrireRef.current(texteRef.current);
      else effacer();
    };
    window.addEventListener("resize", surRedim);
    return () => window.removeEventListener("resize", surRedim);
  }, [preparer, effacer]);

  const position = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };

  const debut = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode !== "dessin" || trace.current) return;
    ev.preventDefault();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    doigt.current = ev.pointerId;
    trace.current = true;
    const pt = position(ev);
    points.current = [pt];
    const { ctx } = contexte();
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
  };
  const bouger = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!trace.current || ev.pointerId !== doigt.current) return;
    ev.preventDefault();
    const pts = points.current;
    pts.push(position(ev));
    const [p0, p1] = pts.slice(-2);
    encre.current += Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const { ctx } = contexte();
    ctx.beginPath();
    if (pts.length === 2) {
      // Du point de départ au milieu du premier segment : la courbe suivante part de là.
      const [a, b] = pts;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2);
    } else {
      const [a, b, d] = pts.slice(-3);
      ctx.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
      ctx.quadraticCurveTo(b.x, b.y, (b.x + d.x) / 2, (b.y + d.y) / 2);
    }
    ctx.stroke();
  };
  const fin = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    if (!trace.current || ev.pointerId !== doigt.current) return;
    trace.current = false;
    doigt.current = null;
    // Le dernier demi-segment, jusqu'au point où le doigt s'est levé.
    const pts = points.current;
    if (pts.length >= 2) {
      const [b, d] = pts.slice(-2);
      const { ctx } = contexte();
      ctx.beginPath();
      ctx.moveTo((b.x + d.x) / 2, (b.y + d.y) / 2);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }
    const assez = encre.current >= 25;
    setVide(!assez);
    onChange(assez ? ref.current!.toDataURL("image/png") : null);
  };

  const ecrire = (t: string) => {
    setTexteSig(t);
    preparer();
    const { c, ctx } = contexte();
    const w = c.clientWidth, h = c.clientHeight;
    if (!t.trim()) { setVide(true); onChange(null); return; }
    let taille = 46;
    ctx.font = `italic ${taille}px "Segoe Script", "Brush Script MT", "Lucida Handwriting", "Apple Chancery", cursive`;
    while (ctx.measureText(t).width > w - 32 && taille > 18) {
      taille -= 2;
      ctx.font = `italic ${taille}px "Segoe Script", "Brush Script MT", "Lucida Handwriting", "Apple Chancery", cursive`;
    }
    ctx.textBaseline = "middle";
    ctx.fillText(t, 16, h / 2);
    setVide(false);
    onChange(c.toDataURL("image/png"));
  };
  ecrireRef.current = ecrire;

  const changerMode = (m: "dessin" | "texte") => {
    if (m === mode) return; // l'onglet déjà choisi n'efface rien
    setMode(m);
    effacer();
    if (m === "texte") setTimeout(() => ecrire(texteSig || nom), 0);
  };

  return (
    <div>
      <div className="mb-2 inline-flex rounded-[10px] border border-black/15 p-0.5 text-[15px]" role="group" aria-label="Façon de signer">
        <button type="button" aria-pressed={mode === "dessin"} onClick={() => changerMode("dessin")}
          className={`min-h-[44px] rounded-[8px] px-4 font-medium ${mode === "dessin" ? "bg-cfrq-deep text-white" : "text-cfrq-deep"}`}>Dessiner</button>
        <button type="button" aria-pressed={mode === "texte"} onClick={() => changerMode("texte")}
          className={`min-h-[44px] rounded-[8px] px-4 font-medium ${mode === "texte" ? "bg-cfrq-deep text-white" : "text-cfrq-deep"}`}>Taper mon nom</button>
      </div>
      {mode === "texte" && (
        <input className={champ + " mb-2"} value={texteSig} onChange={(ev) => ecrire(ev.target.value)} placeholder="Tapez votre nom complet" aria-label="Signature tapée" maxLength={80} />
      )}
      <div className="relative">
        <canvas
          ref={ref}
          className={`block h-[170px] w-full rounded-[12px] border-2 border-dashed bg-white ${vide ? "border-black/20" : "border-cfrq-green"} ${mode === "dessin" ? "cursor-crosshair" : ""}`}
          style={{ touchAction: "none" }}
          onPointerDown={debut}
          onPointerMove={bouger}
          onPointerUp={fin}
          onPointerCancel={fin}
          aria-label="Cadre de signature : signez avec le doigt ou la souris"
          role="img"
        />
        {vide && mode === "dessin" && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px] text-cfrq-ink/70">Signez ici avec le doigt ou la souris</span>
        )}
        <span className="pointer-events-none absolute bottom-9 left-5 right-5 border-b border-black/20" aria-hidden />
      </div>
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={() => { setTexteSig(""); effacer(); }} className="min-h-[44px] px-3 text-[15px] font-medium text-cfrq-leaf underline underline-offset-2">Effacer</button>
      </div>
    </div>
  );
}
