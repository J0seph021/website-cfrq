import { useState } from "react";
import { DashboardView } from "./EspaceClient";
import { DemandeRecue, FormulaireAcces } from "./DemandeAcces";
import { DemandesAccesVue, type DemandeAccesEmploye } from "./VueEmploye";
import { dossierDemo } from "../data/dossierDemo";

// Démonstration locale (serveur de développement seulement) : les vrais écrans de
// l'espace client, nourris de données inventées, sans compte ni appel à la base.
const DEMANDES_DEMO: DemandeAccesEmploye[] = [
  {
    id: 1, courriel: "pierre.gagnon@exemple.test", nom: "Pierre Gagnon", municipalite: "Saint-Raymond",
    telephone: "418 555-0142", no_producteur: null, lots: "5 612 384", cree_le: new Date().toISOString(),
    // Deux dossiers pour les mêmes lots (le sien et celui qu'il a avec sa conjointe) :
    // on coche les deux et on relie d'un seul clic.
    // Le lot est dans deux dossiers ; le premier a le même nom de courriel chez un
    // autre fournisseur (ce qui empêchait la liaison automatique).
    lots_demande: [{ lot: "5612384", dossiers: [{ id: 101, nom: "GAGNON PIERRE" }, { id: 103, nom: "GAGNON PIERRE ET LUCIE" }] }],
    courriel_dossiers: [],
    suggestions: [
      { id: 101, nom: "GAGNON PIERRE", no_prod: "000000041234", municipalite: "Saint-Raymond", a_compte: false, score: 230,
        indices: ["lot", "nom", "courriel", "municipalite"], courriel: "meme_nom", courriel_domaines: ["exemple.ca"],
        lots_dossier: [{ lot: "5612384", demande: true }, { lot: "5612390", demande: false }, { lot: "5612391", demande: false }],
        municipalites: ["Saint-Raymond"], superficie: 42.7, nb_documents: 6 },
      { id: 103, nom: "GAGNON PIERRE ET LUCIE", no_prod: "GAGP00009012", municipalite: "Saint-Raymond", a_compte: false, score: 190,
        indices: ["lot", "nom", "municipalite"], courriel: "aucun", courriel_domaines: [],
        lots_dossier: [{ lot: "5612384", demande: true }], municipalites: ["Saint-Raymond"], superficie: 18.2, nb_documents: 2 },
      { id: 102, nom: "GAGNON PIERRE-LUC", no_prod: "GAGP00005678", municipalite: "Pont-Rouge", a_compte: true, score: 60,
        indices: ["nom"], courriel: "autre", courriel_domaines: ["exemple.org"],
        lots_dossier: [{ lot: "4011220", demande: false }], municipalites: ["Pont-Rouge"], superficie: 9.5, nb_documents: 0 },
    ],
  },
  {
    id: 2, courriel: "boises.lachance@exemple.test", nom: "Boisés Lachance inc.", municipalite: "Lyster",
    telephone: null, no_producteur: "LACB00009911", cree_le: new Date(Date.now() - 86400000).toISOString(),
    lots_demande: [], courriel_dossiers: [],
    suggestions: [],
  },
];

const ONGLETS = [
  { cle: "tableau", titre: "Tableau de bord" },
  { cle: "invite", titre: "Personne invitée" },
  { cle: "non_relie", titre: "Compte non relié" },
  { cle: "employe", titre: "Vue employé : demandes d'accès" },
] as const;

export default function EspaceClientDemo() {
  const [onglet, setOnglet] = useState<(typeof ONGLETS)[number]["cle"]>("tableau");
  const [envoye, setEnvoye] = useState(false);
  const [demandes, setDemandes] = useState(DEMANDES_DEMO);

  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-2 bg-[#fff6dc] px-4 py-2 text-[13px] text-[#6b4e00]">
        <span className="font-medium">Démonstration locale, données fictives :</span>
        {ONGLETS.map((o) => (
          <button key={o.cle} onClick={() => setOnglet(o.cle)}
            className={`rounded-full px-3 py-1 ${onglet === o.cle ? "bg-[#6b4e00] text-white" : "border border-[#6b4e00]/30"}`}>
            {o.titre}
          </button>
        ))}
      </div>

      {onglet === "tableau" && <DashboardView d={dossierDemo} courriel="demo@exemple.test" apercu />}

      {/* Le dossier de Jean Tremblay, vu par une personne à qui il l'a partagé et qui a
          aussi son propre dossier : sélecteur de dossier, lecture seule. */}
      {onglet === "invite" && (
        <DashboardView
          d={dossierDemo} courriel="marie.tremblay@exemple.test" apercu role="invite"
          dossiers={[
            { id: 0, nom: "TREMBLAY JEAN", no_prod: "DEMO-2041", role: "invite" },
            { id: -1, nom: "LAROCHE MARIE", no_prod: "DEMO-3310", role: "titulaire" },
          ]}
        />
      )}

      {onglet === "non_relie" && (
        <div className="flex min-h-screen items-start justify-center bg-cfrq-cream px-5 py-10">
          <div className="w-full max-w-[560px] rounded-3xl border border-black/[.07] bg-white p-[clamp(26px,5vw,42px)]">
            <h1 className="font-display text-[clamp(23px,4.5vw,30px)] font-medium leading-[1.15] text-cfrq-deep">
              Il reste à relier votre espace à votre dossier forestier
            </h1>
            {envoye ? (
              <DemandeRecue
                demande={{ id: 1, statut: "en_attente", nom: "Pierre Gagnon", municipalite: "Saint-Raymond", telephone: null, no_producteur: null }}
                courriel="pierre.gagnon@exemple.test"
                onModifier={() => setEnvoye(false)}
              />
            ) : (
              <FormulaireAcces envoi={false} onEnvoyer={() => setEnvoye(true)} />
            )}
          </div>
        </div>
      )}

      {onglet === "employe" && (
        <main className="mx-auto min-h-screen max-w-3xl bg-cfrq-cream px-5 py-10">
          <DemandesAccesVue
            demandes={demandes}
            occupe={null}
            onRelier={(d) => setDemandes((l) => l.filter((x) => x.id !== d.id))}
            onChercher={() => {}}
            onRefuser={(d) => setDemandes((l) => l.filter((x) => x.id !== d.id))}
            onVoir={() => {}}
          />
          {demandes.length === 0 && <p className="text-[15px] text-cfrq-ink/60">Plus aucune demande en attente.</p>}
        </main>
      )}
    </>
  );
}
