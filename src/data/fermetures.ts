// Fermeture du bureau annoncée sur le site, dans un bandeau au-dessus de
// l'en-tête de toutes les pages publiques (src/components/AvisFermeture.astro).
//
// Pour la prochaine fermeture (vacances de la construction, fêtes 2027) :
// changer le titre et les quatre dates, rien d'autre. Le texte du bandeau est
// écrit à partir des dates, et le bandeau apparaît puis disparaît tout seul,
// sans nouvelle mise en ligne : la date du jour est lue dans le navigateur du
// visiteur, à l'heure du Québec.
//
// Pour voir le bandeau avant sa date d'affichage (sur preview.cfrq.ca, par
// exemple), ajouter à l'adresse ?avis-fermeture=avant ou ?avis-fermeture=pendant.
//
// Dates au format AAAA-MM-JJ.
export const fermeture = {
  /** En tête du bandeau. */
  titre: "Horaire des fêtes",
  /** Premier jour où le bandeau s'affiche (il annonce alors la fermeture à venir). */
  afficherDes: "2026-12-14",
  /** Premier jour de fermeture : le bandeau passe au présent (« sont fermés »). */
  premierJourFerme: "2026-12-23",
  /** Dernier jour de fermeture, inclus. */
  dernierJourFerme: "2027-01-03",
  /** Jour du retour : le bandeau ne s'affiche plus à partir de ce jour-là. */
  retour: "2027-01-04",
};
