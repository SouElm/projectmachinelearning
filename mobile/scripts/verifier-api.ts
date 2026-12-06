/**
 * Vérifie, contre l'API réelle, ce que les écrans affichent et les critères d'acceptation du HANDOFF.
 * Utilise le même client et les mêmes formats que l'application.
 *
 *   npm run verifier                     (API sur http://localhost:8000)
 *   npm run verifier -- http://192.168.1.20:8000
 */
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';

import { creerClientApi } from '../src/api/client';
import { ErreurApi } from '../src/api/erreurs';
import type { Categorie, Depenses } from '../src/api/types';
import { dh, pct, probabilite } from '../src/format';

const adresse = process.argv[2] ?? 'http://localhost:8000';
const api = creerClientApi(adresse);
const EXEMPLES = join(__dirname, '..', '..', 'application', 'docs', 'exemples');
const PROFIL = { salaire: 6000, profil: 'salarie' as const, enfants: 2, ville: 'Fes', loge_famille: false };
const DEP: Depenses = { alimentation: 2000, logement: 1800, transport: 400, ecole: 300, sante: 200, communication: 150, shopping: 400, autres: 250 };
const ecart = (s: string) => s.replace(/ /g, ' ');

let echecs = 0;
function verifier(nom: string, ok: boolean, detail = '') {
  if (!ok) echecs++;
  console.log(`${ok ? '✔' : '✘'} ${nom}${detail ? ` — ${detail}` : ''}`);
}
const exemple = (f: string) => JSON.parse(readFileSync(join(EXEMPLES, f), 'utf-8'));

async function attendreErreur(appel: () => Promise<unknown>): Promise<ErreurApi | null> {
  try {
    await appel();
    return null;
  } catch (e) {
    return e instanceof ErreurApi ? e : null;
  }
}

async function main() {
  console.log(`API : ${api.adresse}\n`);

  // ---- /sante (démarrage)
  const sante = await api.sante();
  verifier('/sante répond', sante.statut === 'ok', `${sante.villes.length} villes, ${sante.categories.length} catégories, seuil ${sante.seuil_risque_pct} %`);
  const cats = sante.categories as Categorie[];

  // ---- Conseil : somme des montants ≈ revenu, pour les 12 mois
  let pireEcart = 0;
  for (let mois = 1; mois <= 12; mois++) {
    const r = await api.predire({ ...PROFIL, mois });
    pireEcart = Math.max(pireEcart, Math.abs(cats.reduce((t, c) => t + r.montants_dh[c], 0) - PROFIL.salaire));
  }
  verifier('Somme des montants = revenu à quelques DH près (12 mois)', pireEcart <= 9, `écart maximal ${pireEcart} DH`);

  // ---- Mars, mai, septembre : événement + alerte (salarié, Fès, 6 000 DH, 2 enfants)
  for (const mois of [3, 5, 9]) {
    const r = await api.predire({ ...PROFIL, mois });
    verifier(
      `${r.nom_mois} : événement et alerte`,
      !!r.evenement && r.alerte_epargne,
      `« ${r.evenement} », risque ${probabilite(r.probabilite_risque)}`,
    );
  }

  // ---- Réponses identiques aux exemples documentés
  verifier('/predire (mai) = docs/exemples/predire_reponse.json', isDeepStrictEqual(await api.predire({ ...PROFIL, mois: 5 }), exemple('predire_reponse.json')));
  verifier('/predire_annee = docs/exemples/predire_annee_reponse.json', isDeepStrictEqual(await api.predireAnnee(PROFIL), exemple('predire_annee_reponse.json')));
  verifier('/profils = docs/exemples/profils.json', isDeepStrictEqual(await api.profils(), exemple('profils.json')));
  const analyse = await api.analyser({ ...PROFIL, mois: 5, depenses: DEP, budgets: { alimentation: 1800, epargne: 600 } });
  verifier('/analyser = docs/exemples/analyser_reponse.json', isDeepStrictEqual(analyse, exemple('analyser_reponse.json')));

  // ---- Écran Dépenses : valeurs affichées
  verifier(
    'Dépenses : total, épargne réelle, budgets dépassés',
    analyse.total_depenses_dh === 5500 && analyse.epargne_reelle_dh === 500 && analyse.detail.filter((l) => l.budget_depasse).length === 1,
    `${ecart(dh(analyse.total_depenses_dh))}, ${ecart(dh(analyse.epargne_reelle_dh))} (${ecart(pct(analyse.epargne_reelle_pct))})`,
  );
  const depasse = await api.analyser({ ...PROFIL, mois: 5, depenses: { alimentation: 7000 } });
  verifier('Dépenses : dépassement du salaire détecté', depasse.depassement_salaire && depasse.mois_a_risque_reel && depasse.epargne_reelle_dh === 0);

  // ---- Groupe K-Means : bascule sur groupe_selon_depenses
  const sansLoyer = await api.analyser({
    ...PROFIL,
    mois: 5,
    depenses: { alimentation: 1200, logement: 0, transport: 300, ecole: 200, sante: 150, communication: 100, shopping: 900, autres: 800 },
  });
  verifier(
    'Groupe : groupe_selon_depenses calculé sur les dépenses saisies',
    sansLoyer.groupe_selon_depenses.source === 'dépenses réelles saisies' && sansLoyer.groupe_selon_depenses.id !== sansLoyer.groupe_selon_profil.id,
    `profil → « ${sansLoyer.groupe_selon_profil.nom} », dépenses → « ${sansLoyer.groupe_selon_depenses.nom} »`,
  );

  // ---- Erreurs : 422 et API injoignable
  const e422 = await attendreErreur(() => api.predire({ ...PROFIL, mois: 13 }));
  verifier('Erreur 422 traduite (mois = 13)', e422?.type === 'validation' && e422.details[0] === 'Mois : doit être inférieur ou égal à 12', e422?.details[0]);
  const e422b = await attendreErreur(() => api.predire({ ...PROFIL, enfants: 20, mois: 1 }));
  verifier('Erreur 422 traduite (20 enfants)', e422b?.type === 'validation', e422b?.details[0]);
  const eReseau = await attendreErreur(() => creerClientApi('http://127.0.0.1:8999', 3000).sante());
  verifier('API injoignable : message clair', eReseau?.type === 'injoignable', eReseau?.message.slice(0, 60) + '…');

  // ---- Formats
  verifier('Format « 6 000 DH »', ecart(dh(6000)) === '6 000 DH');
  verifier('Format « 59,9 % »', ecart(pct(59.9)) === '59,9 %');
  verifier('Probabilité 0,495 → « 49 % » (pas d\'alerte)', ecart(probabilite(0.495)) === '49 %');

  console.log(echecs ? `\n${echecs} vérification(s) en échec.` : '\nToutes les vérifications passent.');
  process.exit(echecs ? 1 : 0);
}

main().catch((e) => {
  console.error(e instanceof ErreurApi ? e.message : e);
  process.exit(1);
});
