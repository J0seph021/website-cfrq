// Vue employé de l'espace client : un employé CFRQ (courriel @cfrq.ca) ouvre le
// dossier d'un client et voit EXACTEMENT ce que le client voit, pour l'accompagner
// au téléphone. Rien n'est simulé côté navigateur : la sélection est posée en base
// (portail_voir_client) et c'est current_producteur_id(), au coeur de chaque
// politique RLS, qui redirige la lecture vers le dossier choisi. La vue expire
// d'elle-même après 12 h et chaque ouverture est journalisée.
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import Logo from "./Logo";

export type ClientPortail = {
  id: number;
  nom: string | null;
  no_prod: string | null;
  municipalite: string | null;
  nb_documents: number;
  a_carte: boolean;
  a_compte: boolean;
};

// Rôle dans le dossier affiché : le sien (titulaire), celui qu'un titulaire a
// partagé avec la personne (invite), ou celui qu'un employé consulte.
export type RoleDossier = "titulaire" | "invite" | "employe";
export type DossierAccessible = { id: number; nom: string | null; no_prod: string | null; role: "titulaire" | "invite" };

export type Moi = {
  employe: boolean;
  producteur_id: number | null;
  vue_employe: boolean;
  client: { id: number; nom: string | null; no_prod: string | null } | null;
  role?: RoleDossier | null;
  dossiers?: DossierAccessible[];
};

const nfEnt = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });

// indices : pourquoi le dossier est proposé (lot, no_producteur, nom ou nom_partiel, courriel,
// municipalite), calculés par portail_demandes_acces. Les champs suivants (courriel au dossier,
// lots, municipalités, superficie, documents) viennent de la migration
// 20261218200000_demandes_acces_pourquoi.sql : absents avant elle, l'écran s'en passe.
export type SuggestionDossier = {
  id: number; nom: string | null; no_prod: string | null; municipalite: string | null;
  a_compte: boolean; score: number; indices?: string[];
  // Le courriel inscrit à ce dossier dans PlaniLogix, comparé à celui du compte :
  // même nom avant le @ (autre domaine), un autre courriel, ou aucun.
  courriel?: "meme_nom" | "autre" | "aucun";
  courriel_domaines?: string[];
  lots_dossier?: { lot: string; demande: boolean }[];
  municipalites?: string[];
  superficie?: number | null;
  nb_documents?: number;
};
export type DossierChoisi = { id: number; nom: string | null };
type DossierNomme = { id: number; nom: string | null };
export type DemandeAccesEmploye = {
  id: number;
  courriel: string;
  nom: string;
  municipalite: string;
  telephone: string | null;
  no_producteur: string | null;
  lots?: string | null;
  cree_le: string;
  suggestions: SuggestionDossier[];
  // Dossiers dont le courriel est EXACTEMENT celui du compte : la synchro des
  // courriels les relie d'elle-même (15 min au plus).
  courriel_dossiers?: DossierNomme[];
  // Chaque lot nommé par le client, et les dossiers de l'espace client qui l'ont.
  lots_demande?: { lot: string; dossiers: DossierNomme[] }[];
};

/* ------------------------------------------------------------------ */
/* Demandes d'accès : un client s'est inscrit mais son compte n'est    */
/* relié à aucun dossier. On relie à la main, jamais automatiquement.   */
/* Un client peut avoir plusieurs dossiers (à son nom, avec un         */
/* conjoint, sa compagnie) : on les coche tous et on relie d'un coup.  */
/* ------------------------------------------------------------------ */

const LIBELLES_INDICES: Record<string, string> = {
  lot: "le lot",
  no_producteur: "le nº de producteur",
  nom: "le nom",
  nom_partiel: "une partie du nom",
  courriel: "le courriel (même nom avant le @)",
  municipalite: "la municipalité",
};

const nfHa = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 });

// « 6282067 » s'écrit « 6 282 067 », comme dans PlaniLogix.
function formatLot(lot: string): string {
  const c = lot.replace(/\s/g, "");
  return /^\d{7}$/.test(c) ? `${c[0]} ${c.slice(1, 4)} ${c.slice(4)}` : lot;
}

function listeNoms(noms: string[]): string {
  return noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}` : noms[0] ?? "";
}

function domaineDe(courriel: string): string {
  return courriel.split("@")[1]?.toLowerCase() ?? "";
}

// Apple : une adresse me.com ou mac.com a aussi son icloud.com, au même nom.
const DOMAINES_APPLE = new Set(["me.com", "mac.com", "icloud.com"]);

// Ce que le courriel inscrit au dossier dit, comparé à celui du compte.
function phraseCourriel(s: SuggestionDossier, courrielCompte: string): string | null {
  if (!s.courriel) return null;
  const compte = domaineDe(courrielCompte);
  const domaines = (s.courriel_domaines ?? []).filter(Boolean);
  if (s.courriel === "aucun") return "Aucun courriel à ce dossier dans PlaniLogix.";
  if (s.courriel === "autre") {
    return domaines.length > 0
      ? `Un autre courriel est inscrit à ce dossier (chez ${listeNoms(domaines)}).`
      : "Un autre courriel est inscrit à ce dossier.";
  }
  const ailleurs = domaines.filter((x) => x !== compte);
  let phrase = `Même nom avant le @ que le compte${ailleurs.length > 0 ? `, mais chez ${listeNoms(ailleurs)} (le compte : ${compte})` : ""} : très probablement la même personne.`;
  if (DOMAINES_APPLE.has(compte) && ailleurs.some((x) => DOMAINES_APPLE.has(x))) {
    phrase += " Chez Apple, une adresse me.com ou mac.com a aussi son icloud.com, au même nom.";
  }
  return phrase;
}

// Pourquoi le compte ne s'est pas relié tout seul.
function phrasePourquoi(d: DemandeAccesEmploye): string {
  const exacts = d.courriel_dossiers ?? [];
  if (exacts.length > 0) {
    return `Le courriel de ce compte est déjà celui ${exacts.length > 1 ? "des dossiers" : "du dossier"} ${nomsDossiers(exacts)} : l'accès s'ouvrira tout seul d'ici 15 minutes, sans rien faire.`;
  }
  return `Pourquoi ce n'est pas automatique : l'espace client relie tout seul un compte seulement quand son courriel est exactement celui d'un dossier dans PlaniLogix. Le courriel de ce compte (@${domaineDe(d.courriel)}) n'est inscrit à aucun dossier. Le nom, la municipalité ou le lot n'y changent rien.`;
}

// Les lots que le client a nommés, et où ils sont.
function phraseLot(l: { lot: string; dossiers: DossierNomme[] }): string {
  const lot = `Lot ${formatLot(l.lot)}`;
  if (l.dossiers.length === 0) return `${lot} : dans aucun dossier de l'espace client.`;
  if (l.dossiers.length === 1) return `${lot} : au dossier ${nomsDossiers(l.dossiers)}.`;
  return `${lot} : dans ${l.dossiers.length} dossiers, ${nomsDossiers(l.dossiers)}. Vente ou doublon : vérifiez dans PlaniLogix lequel est le bon.`;
}

const LOTS_MONTRES = 8;

function phraseIndices(indices?: string[]): string | null {
  const l = (indices ?? []).map((i) => LIBELLES_INDICES[i]).filter(Boolean);
  if (l.length === 0) return null;
  const fin = l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}` : l[0];
  return `Correspond par ${fin}.`;
}

function nomsDossiers(dossiers: DossierChoisi[]): string {
  const n = dossiers.map((x) => `« ${x.nom ?? "Dossier " + x.id} »`);
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} et ${n[n.length - 1]}` : n[0] ?? "";
}

export function DemandesAccesVue({
  demandes,
  occupe,
  ajouts = {},
  onRelier,
  onChercher,
  onRefuser,
  onVoir,
}: {
  demandes: DemandeAccesEmploye[];
  occupe: number | null;
  // Dossiers trouvés par « Chercher un autre dossier », par demande : ils s'ajoutent,
  // déjà cochés, sous les suggestions.
  ajouts?: Record<number, SuggestionDossier[]>;
  onRelier: (d: DemandeAccesEmploye, dossiers: DossierChoisi[]) => void;
  onChercher: (d: DemandeAccesEmploye) => void;
  onRefuser: (d: DemandeAccesEmploye) => void;
  // Ouvre le dossier tel que le client le verra (vue employé) ; « Changer de
  // client » ramène ici.
  onVoir?: (s: SuggestionDossier) => void;
}) {
  // Cases cochées ou décochées par l'employé ; sans choix, une suggestion est
  // décochée et un dossier ajouté par la recherche est coché.
  const [etat, setEtat] = useState<Record<string, boolean>>({});
  if (demandes.length === 0) return null;
  return (
    <section className="mb-6 rounded-2xl border border-cfrq-green/30 bg-white p-5">
      <h2 className="font-display text-[19px] font-medium text-cfrq-deep">
        Demandes d'accès <span className="ml-1 rounded-full bg-cfrq-green px-2.5 py-0.5 align-middle text-[13px] font-semibold text-[#123005]">{demandes.length}</span>
      </h2>
      <p className="mt-1 text-[14px] text-cfrq-ink/60">
        Ces clients ont créé leur compte. Cochez le ou les dossiers de chacun (à son nom, avec un conjoint, sa compagnie) puis reliez : il recevra un courriel l'avisant que son espace est prêt, et passera d'un dossier à l'autre en haut de son espace. Au moindre doute, appelez-le d'abord.
      </p>
      <ul className="mt-4 space-y-3">
        {demandes.map((d) => {
          const deja = new Set(d.suggestions.map((s) => s.id));
          const liste = [
            ...d.suggestions.map((s) => ({ s, ajout: false })),
            ...(ajouts[d.id] ?? []).filter((s) => !deja.has(s.id)).map((s) => ({ s, ajout: true })),
          ];
          const coche = (id: number, ajout: boolean) => etat[`${d.id}:${id}`] ?? ajout;
          const choisis = liste.filter((x) => coche(x.s.id, x.ajout)).map((x) => x.s);
          const enCours = occupe === d.id;
          return (
            <li key={d.id} className="rounded-xl border border-black/[.07] bg-cfrq-cream/50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-cfrq-deep">{d.nom} <span className="font-normal text-cfrq-ink/60">· {d.municipalite}</span></p>
                  <p className="mt-0.5 text-[13.5px] text-cfrq-ink/60">
                    {[d.courriel, d.telephone, d.no_producteur ? `nº ${d.no_producteur}` : null, d.lots ? `lot(s) ${d.lots}` : null,
                      `reçue le ${new Date(d.cree_le).toLocaleDateString("fr-CA", { day: "numeric", month: "long" })}`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <button onClick={() => onRefuser(d)} disabled={enCours} className="text-[13px] text-cfrq-ink/50 underline-offset-2 hover:text-red-700 hover:underline">
                  Refuser
                </button>
              </div>
              <p className="mt-2.5 rounded-lg bg-[#fff6dc] px-3.5 py-2 text-[13px] leading-relaxed text-[#6b4e00]">{phrasePourquoi(d)}</p>
              {(d.lots_demande ?? []).length > 0 && (
                <ul className="mt-2 space-y-0.5 text-[13px] text-cfrq-ink/70">
                  {(d.lots_demande ?? []).map((l) => (
                    <li key={l.lot} className={l.dossiers.length > 1 ? "text-[#6b4e00]" : undefined}>{phraseLot(l)}</li>
                  ))}
                </ul>
              )}
              {liste.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {liste.map(({ s, ajout }) => {
                    const indices = phraseIndices(s.indices);
                    const courriel = phraseCourriel(s, d.courriel);
                    const lots = s.lots_dossier ?? [];
                    const propriete = [
                      (s.municipalites ?? []).length > 0 ? `Propriété${(s.municipalites ?? []).length > 1 ? "s" : ""} à ${listeNoms(s.municipalites ?? [])}` : null,
                      s.superficie ? `${nfHa.format(s.superficie)} ha` : null,
                      s.nb_documents !== undefined ? (s.nb_documents > 0 ? `${nfEnt.format(s.nb_documents)} document${s.nb_documents > 1 ? "s" : ""}` : "aucun document") : null,
                    ].filter(Boolean).join(" · ");
                    return (
                      <li key={s.id} className="flex items-start gap-2 rounded-lg bg-white transition-colors hover:bg-cfrq-tint/40">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 px-3.5 py-2.5">
                          <input
                            type="checkbox"
                            checked={coche(s.id, ajout)}
                            disabled={enCours}
                            onChange={(e) => setEtat((x) => ({ ...x, [`${d.id}:${s.id}`]: e.target.checked }))}
                            className="mt-[3px] h-[18px] w-[18px] shrink-0 accent-[#5abd2a]"
                          />
                          <span className="min-w-0 text-[14.5px]">
                            <span className="font-medium text-cfrq-deep">{s.nom ?? "Dossier " + s.id}</span>
                            <span className="text-cfrq-ink/55"> · {[s.no_prod, s.municipalite].filter(Boolean).join(" · ")}</span>
                            {s.a_compte && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-[#fff6dc] px-2 py-0.5 text-[12px] text-[#6b4e00]">a déjà un compte</span>}
                            {ajout && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-cfrq-tint px-2 py-0.5 text-[12px] text-cfrq-leaf">ajouté par la recherche</span>}
                            {indices && <span className="mt-0.5 block text-[12.5px] text-cfrq-ink/50">{indices}</span>}
                            {lots.length > 0 && (
                              <span className="mt-0.5 block text-[12.5px] text-cfrq-ink/60">
                                {lots.length > 1 ? "Lots : " : "Lot : "}
                                {lots.slice(0, LOTS_MONTRES).map((l, i) => (
                                  <span key={l.lot}>
                                    {i > 0 && ", "}
                                    {l.demande ? <strong className="font-semibold text-cfrq-deep">{formatLot(l.lot)} ✓</strong> : formatLot(l.lot)}
                                  </span>
                                ))}
                                {lots.length > LOTS_MONTRES && ` et ${lots.length - LOTS_MONTRES} autres`}
                              </span>
                            )}
                            {propriete && <span className="mt-0.5 block text-[12.5px] text-cfrq-ink/60">{propriete}</span>}
                            {courriel && (
                              <span className={`mt-0.5 block text-[12.5px] ${s.courriel === "meme_nom" ? "font-medium text-cfrq-leaf" : "text-cfrq-ink/60"}`}>
                                {courriel}
                              </span>
                            )}
                          </span>
                        </label>
                        {onVoir && (
                          <button
                            type="button"
                            onClick={() => onVoir(s)}
                            disabled={enCours}
                            title="Ouvre l'espace de ce dossier tel que le client le verra. « Changer de client » vous ramène ici."
                            className="mr-3 mt-2.5 shrink-0 whitespace-nowrap text-[13px] font-medium text-cfrq-leaf underline-offset-2 hover:underline disabled:opacity-50"
                          >
                            Voir ce dossier →
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-3 text-[14px] text-cfrq-ink/60">Aucun dossier ne ressemble à cette demande. Cherchez-le ci-dessous.</p>
              )}
              {choisis.some((s) => s.a_compte) && (
                <p className="mt-2.5 text-[13px] text-[#6b4e00]">
                  Un dossier coché a déjà un compte : ce client y aura accès lui aussi, en plus de l'autre compte.
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <button onClick={() => onChercher(d)} className="text-[13.5px] font-medium text-cfrq-leaf underline-offset-2 hover:underline">
                  Chercher un autre dossier →
                </button>
                <button
                  onClick={() => onRelier(d, choisis.map((s) => ({ id: s.id, nom: s.nom })))}
                  disabled={enCours || choisis.length === 0}
                  className="rounded-full bg-cfrq-green px-4 py-2 text-[13.5px] font-semibold text-[#123005] transition-colors hover:bg-cfrq-green-hover disabled:opacity-50"
                >
                  {enCours ? "…" : choisis.length > 1 ? `Relier aux ${choisis.length} dossiers` : choisis.length === 1 ? "Relier au dossier coché" : "Cochez un dossier"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Sélecteur de dossier (page pleine ou fenêtre modale).               */
/* ------------------------------------------------------------------ */

export function ChoixClient({
  courriel,
  enModal = false,
  clientActuel = null,
  onFermer,
  onDeconnexion,
}: {
  courriel?: string | null;
  enModal?: boolean;
  clientActuel?: number | null;
  onFermer?: () => void;
  onDeconnexion?: () => void;
}) {
  const [recherche, setRecherche] = useState("");
  const [clients, setClients] = useState<ClientPortail[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState("");
  const [ouverture, setOuverture] = useState<number | null>(null);
  const champRef = useRef<HTMLInputElement>(null);
  // Demandes d'accès en attente, et celle pour laquelle on cherche un dossier à la main.
  const [demandes, setDemandes] = useState<DemandeAccesEmploye[]>([]);
  const [demandeActive, setDemandeActive] = useState<DemandeAccesEmploye | null>(null);
  const [occupe, setOccupe] = useState<number | null>(null);
  const [annonce, setAnnonce] = useState("");
  const [ajouts, setAjouts] = useState<Record<number, SuggestionDossier[]>>({});

  useEffect(() => {
    supabase.rpc("portail_demandes_acces").then(({ data }) => {
      if (Array.isArray(data)) setDemandes(data as DemandeAccesEmploye[]);
    });
  }, []);

  async function relier(d: DemandeAccesEmploye, dossiers: DossierChoisi[]) {
    if (occupe || dossiers.length === 0) return;
    setOccupe(d.id);
    setErreur("");
    const { error } = await supabase.rpc("portail_relier_dossiers", {
      p_demande_id: d.id,
      p_producteur_ids: dossiers.map((x) => x.id),
    });
    if (error) {
      setErreur("Le compte n'a pas pu être relié. Réessayez.");
      setOccupe(null);
      return;
    }
    const avis = await supabase.functions
      .invoke("notifier-acces", { body: { type: "acces_pret", demande_id: d.id, origine: window.location.origin } })
      .catch(() => ({ error: true }));
    setDemandes((liste) => liste.filter((x) => x.id !== d.id));
    setAjouts((a) => { const n = { ...a }; delete n[d.id]; return n; });
    setDemandeActive(null);
    setOccupe(null);
    const plusieurs = dossiers.length > 1;
    setAnnonce(
      `Compte ${d.courriel} relié ${plusieurs ? "aux dossiers" : "au dossier"} ${nomsDossiers(dossiers)}. ` +
        (avis?.error ? "Le courriel au client n'a pas pu partir : prévenez-le vous-même. " : "Le client a été avisé par courriel. ") +
        `Pensez à ajouter ce courriel à ${plusieurs ? "ses dossiers" : "son dossier"} dans PlaniLogix.`,
    );
  }

  async function refuser(d: DemandeAccesEmploye) {
    if (occupe || !window.confirm(`Refuser la demande de ${d.nom} ? Le client pourra en déposer une nouvelle.`)) return;
    setOccupe(d.id);
    await supabase.rpc("portail_refuser_demande", { p_demande_id: d.id });
    setDemandes((liste) => liste.filter((x) => x.id !== d.id));
    setOccupe(null);
  }

  function chercher(d: DemandeAccesEmploye) {
    setDemandeActive(d);
    setRecherche(d.nom.split(/\s+/).find((m) => m.length >= 3) ?? "");
    champRef.current?.focus();
  }

  useEffect(() => {
    champRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!enModal || !onFermer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enModal, onFermer]);

  // Recherche différée : la frappe ne déclenche qu'un appel une fois la saisie posée.
  useEffect(() => {
    let vivant = true;
    setChargement(true);
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc("portail_clients", {
        recherche: recherche.trim(),
        limite: 40,
      });
      if (!vivant) return;
      setErreur(error ? "La liste des dossiers n'a pas pu être chargée." : "");
      setClients((data as ClientPortail[]) ?? []);
      setChargement(false);
    }, recherche ? 250 : 0);
    return () => { vivant = false; clearTimeout(t); };
  }, [recherche]);

  // Dossiers déjà proposés ou ajoutés pour la demande en cours de recherche.
  const dejaAjoutes = new Set(
    demandeActive ? [...demandeActive.suggestions, ...(ajouts[demandeActive.id] ?? [])].map((s) => s.id) : [],
  );

  async function ouvrir(c: ClientPortail) {
    // En recherche pour une demande d'accès : cliquer un dossier l'ajoute, coché, à la
    // demande ; on relie ensuite d'un seul clic, avec les autres dossiers cochés.
    if (demandeActive) {
      if (dejaAjoutes.has(c.id)) return;
      const ajout: SuggestionDossier = { id: c.id, nom: c.nom, no_prod: c.no_prod, municipalite: c.municipalite, a_compte: c.a_compte, score: 0 };
      setAjouts((a) => ({ ...a, [demandeActive.id]: [...(a[demandeActive.id] ?? []), ajout] }));
      return;
    }
    await voirDossier(c.id);
  }

  // Ouvre un dossier dans la vue employé : depuis la liste, ou « Voir ce dossier »
  // d'une demande d'accès (pour vérifier avant de relier).
  async function voirDossier(id: number) {
    if (ouverture) return;
    setOuverture(id);
    const { error } = await supabase.rpc("portail_voir_client", { p_producteur_id: id });
    if (error) {
      setErreur("Ce dossier n'a pas pu être ouvert. Réessayez.");
      setOuverture(null);
      return;
    }
    // Rechargement complet : toutes les requêtes du tableau de bord repartent
    // sur le dossier choisi, carte comprise.
    window.location.reload();
  }

  const liste = (
    <>
      {annonce && (
        <p className="mb-4 rounded-xl border border-cfrq-green/30 bg-cfrq-tint px-4 py-3 text-[14.5px] leading-relaxed text-cfrq-deep" role="status">
          ✓ {annonce}
        </p>
      )}
      <DemandesAccesVue
        demandes={demandes}
        occupe={occupe}
        ajouts={ajouts}
        onRelier={relier}
        onChercher={chercher}
        onRefuser={refuser}
        onVoir={(s) => voirDossier(s.id)}
      />
      {demandeActive && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fff6dc] px-4 py-3 text-[14px] text-[#6b4e00]">
          <span>
            Cliquez ci-dessous le ou les dossiers à ajouter à la demande de <strong>{demandeActive.nom}</strong> ({demandeActive.courriel}).
            Ils s'ajoutent, cochés, à sa demande plus haut : il restera à cliquer « Relier ».
          </span>
          <button onClick={() => setDemandeActive(null)} className="font-medium underline-offset-2 hover:underline">Terminé</button>
        </div>
      )}
      <div className="relative">
        <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-cfrq-ink/40">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
        </span>
        <input
          ref={champRef}
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Nom, numéro de producteur ou municipalité"
          aria-label="Rechercher un dossier client"
          className="h-[52px] w-full rounded-[12px] border border-black/15 bg-white pl-12 pr-4 text-[16px] outline-none transition-shadow focus:border-cfrq-green focus:shadow-[0_0_0_3px_rgba(90,189,42,.18)]"
        />
      </div>

      {erreur && <p className="mt-3 text-[14px] text-red-600" role="alert">{erreur}</p>}

      <div className="mt-4 overflow-hidden rounded-2xl border border-black/5 bg-white">
        {chargement ? (
          <p className="px-5 py-8 text-center text-[15px] text-cfrq-ink/55">Chargement des dossiers…</p>
        ) : clients.length === 0 ? (
          <p className="px-5 py-8 text-center text-[15px] text-cfrq-ink/55">
            {recherche ? "Aucun dossier ne correspond à votre recherche." : "Aucun dossier accessible."}
          </p>
        ) : (
          <ul className="divide-y divide-black/5">
            {clients.map((c) => {
              const actuel = c.id === clientActuel;
              return (
                <li key={c.id}>
                  <button
                    onClick={() => ouvrir(c)}
                    disabled={!!ouverture}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-cfrq-tint/60 disabled:opacity-60"
                  >
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-medium text-cfrq-deep">{c.nom ?? "Dossier " + c.id}</span>
                        {actuel && (
                          <span className="rounded-full bg-cfrq-green/20 px-2.5 py-0.5 text-[12px] font-medium text-cfrq-leaf">Dossier ouvert</span>
                        )}
                        {c.a_compte && (
                          <span className="rounded-full bg-cfrq-tint px-2.5 py-0.5 text-[12px] font-medium text-cfrq-leaf">Compte actif</span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[13.5px] text-cfrq-ink/55">
                        {[
                          c.no_prod,
                          c.municipalite,
                          c.a_carte ? "carte" : null,
                          c.nb_documents > 0 ? `${nfEnt.format(c.nb_documents)} document${c.nb_documents > 1 ? "s" : ""}` : null,
                        ].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {demandeActive ? (
                      <span className="shrink-0 text-[13px] font-medium text-cfrq-leaf">
                        {dejaAjoutes.has(c.id) ? "Dans la demande ✓" : "Ajouter"}
                      </span>
                    ) : (
                      <span aria-hidden className="shrink-0 text-cfrq-leaf">
                        {ouverture === c.id ? "…" : "→"}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {clients.length === 40 && (
        <p className="mt-3 text-[13px] text-cfrq-ink/50">40 premiers dossiers affichés. Précisez votre recherche pour trouver les autres.</p>
      )}
      <p className="mt-3 text-[13px] text-cfrq-ink/50">
        Chaque ouverture de dossier est journalisée. La vue se referme d'elle-même après 12 h.
      </p>
    </>
  );

  if (enModal) {
    return (
      <div
        className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/40 px-5 py-10"
        role="dialog"
        aria-modal="true"
        aria-label="Choisir un dossier client"
        onClick={onFermer}
      >
        <div
          className="w-full max-w-[640px] rounded-2xl bg-cfrq-cream p-6 shadow-[0_30px_70px_rgba(0,0,0,.35)]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-[22px] font-medium text-cfrq-deep">Changer de dossier</h2>
              <p className="mt-1 text-[14px] text-cfrq-ink/60">Vous verrez l'espace du client tel qu'il le voit.</p>
            </div>
            <button
              onClick={onFermer}
              aria-label="Fermer"
              className="shrink-0 rounded-full border border-black/15 px-3 py-1.5 text-[13px] text-cfrq-leaf transition-colors hover:bg-cfrq-tint"
            >
              Fermer
            </button>
          </div>
          {liste}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cfrq-cream">
      <header className="border-b border-black/[.07] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-[11px]">
          <div className="flex items-center gap-3">
            <span className="flex items-center text-cfrq-ink">
              <Logo className="h-8 w-auto" />
            </span>
            <span className="border-l border-black/10 pl-3 text-[14px] text-cfrq-ink/60">Vue employé</span>
          </div>
          {onDeconnexion && (
            <button
              onClick={onDeconnexion}
              className="rounded-full border border-black/15 px-3.5 py-2 text-[13px] text-cfrq-leaf transition-colors hover:bg-cfrq-tint"
            >
              Déconnexion
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="font-display text-[clamp(24px,6vw,30px)] font-medium text-cfrq-deep">Quel dossier voulez-vous voir ?</h1>
        <p className="mt-1.5 text-[15.5px] leading-relaxed text-cfrq-ink/65">
          Ouvrez l'espace d'un client pour voir sa page exactement comme lui : ses cartes, ses documents, ses travaux.
          Pratique pour le guider au téléphone.{courriel ? ` Connecté comme ${courriel}.` : ""}
        </p>
        <div className="mt-6">{liste}</div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Barre de rappel, fixée en bas : le haut de la page reste identique  */
/* à ce que voit le client.                                            */
/* ------------------------------------------------------------------ */

export function BarreEmploye({
  vue,
  client,
  onChanger,
  onQuitter,
}: {
  vue: boolean;
  client: { nom: string | null; no_prod: string | null } | null;
  onChanger: () => void;
  onQuitter: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-cfrq-green/30 bg-cfrq-deep/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-2.5">
        <p className="min-w-0 text-[14px] text-cfrq-cream">
          <span className="mr-2 inline-block rounded-full bg-cfrq-green px-2.5 py-0.5 text-[12px] font-semibold text-[#123005]">
            {vue ? "Vue employé" : "Employé CFRQ"}
          </span>
          {vue ? (
            <>
              Vous voyez l'espace de{" "}
              <strong className="font-semibold">{client?.nom ?? "ce client"}</strong>
              {client?.no_prod ? <span className="text-cfrq-cream/60"> ({client.no_prod})</span> : null}
            </>
          ) : (
            "Vous voyez votre propre espace."
          )}
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            onClick={onChanger}
            className={
              vue
                ? "rounded-full border border-cfrq-cream/30 px-3.5 py-1.5 text-[13px] font-medium text-cfrq-cream transition-colors hover:bg-white/10"
                : "rounded-full bg-cfrq-green px-3.5 py-1.5 text-[13px] font-semibold text-[#123005] transition-colors hover:bg-cfrq-green-hover"
            }
          >
            {vue ? "Changer de client" : "Voir l'espace d'un client"}
          </button>
          {vue && (
            <button
              onClick={onQuitter}
              className="rounded-full bg-cfrq-green px-3.5 py-1.5 text-[13px] font-semibold text-[#123005] transition-colors hover:bg-cfrq-green-hover"
            >
              Quitter la vue
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
