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
import { construireRecommandations } from '../src/conseils';
import { dh, pct, probabilite } from '../src/format';
import { CATEGORIES, CATEGORIES_DEPENSES } from '../src/libelles';
import { corpsProfil } from '../src/profil';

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

  // ---- Cohérence des variables et des catégories entre l'application et l'API
  verifier("Catégories : liste de l'application = /sante (même ordre)", isDeepStrictEqual([...CATEGORIES], sante.categories), CATEGORIES.join(', '));
  const schemas = JSON.parse(readFileSync(join(EXEMPLES, '..', 'openapi.json'), 'utf-8')).components.schemas;
  verifier(
    "Dépenses saisies = champs de « Depenses » de l'API (épargne calculée)",
    isDeepStrictEqual([...CATEGORIES_DEPENSES].sort(), Object.keys(schemas.Depenses.properties).sort()),
  );
  const corps = corpsProfil({ ...PROFIL, ville: 'Autre', ville_precise: 'Kénitra' });
  verifier(
    "Profil envoyé = variables « Profil » de l'API, sans le nom précis de la ville",
    isDeepStrictEqual(Object.keys(corps).sort(), Object.keys(schemas.Profil.properties).sort()) && corps.ville === 'Autre',
    Object.keys(corps).join(', '),
  );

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

  // ---- Conseils : construits uniquement à partir des sorties de l'API
  const conseilMai = await api.predire({ ...PROFIL, mois: 5 });
  const anneeProfil = await api.predireAnnee(PROFIL);
  const sansReel = construireRecommandations({ conseil: conseilMai, annee: anneeProfil, analyse: null, seuil: sante.seuil_risque_pct });
  verifier(
    "Conseils sans dépenses : aucun conseil « réel » ni « comparaison » à part l'invitation à saisir",
    sansReel.every((r) => r.source === 'estimation' || r.id === 'saisir'),
    sansReel.map((r) => r.id).join(', '),
  );
  const avecReel = construireRecommandations({ conseil: conseilMai, annee: anneeProfil, analyse, seuil: sante.seuil_risque_pct });
  verifier(
    "Conseils avec dépenses : constat réel et événement de mai, pas d'estimation du risque d'un mois déjà saisi",
    ['reel-ok', 'reel-risque', 'reel-depassement'].some((id) => avecReel.some((r) => r.id === id)) &&
      !avecReel.some((r) => r.id === 'estimation-risque' || r.id === 'estimation-sans-risque') &&
      avecReel.some((r) => r.id === 'estimation-evenement'),
    avecReel.map((r) => r.id).join(', '),
  );
  const surchargeShopping = await api.analyser({ ...PROFIL, mois: 5, depenses: { ...DEP, shopping: 1500 } });
  const postes = construireRecommandations({ conseil: conseilMai, annee: anneeProfil, analyse: surchargeShopping, seuil: sante.seuil_risque_pct })
    .find((r) => r.id === 'comparaison-postes');
  verifier(
    'Conseils : écart signalé sur un poste bien prédit, jamais sur logement, transport ou école',
    !!postes && postes.texte.includes('Shopping') && !/Logement|Transport|École/.test(postes.texte),
    postes?.texte.split('\n')[0],
  );

  // ---- Risque d'après les dépenses saisies (/risque_personnalise, notebook 05)
  const econome = { alimentation: 1500, logement: 1200, transport: 200, communication: 100 }; // épargne 50 %
  const serre = { alimentation: 2300, logement: 2000, transport: 500, ecole: 400, sante: 200, communication: 150, shopping: 300, autres: 150 };
  const rEconome = await api.risquePersonnalise({ ...PROFIL, mois_saisis: [{ mois: 11, depenses: econome }] });
  const rSerre = await api.risquePersonnalise({ ...PROFIL, mois_saisis: [{ mois: 11, depenses: serre }] });
  const estimes = (r: typeof rEconome) => r.mois.filter((m) => m.source === 'estimation').map((m) => m.probabilite_risque ?? 0);
  verifier(
    'Risque personnalisé : mois saisi = réel, 11 autres mois estimés',
    rEconome.mois[10].source === 'reel' && rEconome.mois[10].probabilite_risque === null && estimes(rEconome).length === 11,
    `novembre : épargne réelle ${rEconome.mois[10].epargne_pct} %`,
  );
  verifier(
    "Risque personnalisé : même profil, il suit les dépenses (épargne 50 % → faible, 0 % → élevé)",
    Math.max(...estimes(rEconome)) < 0.2 && Math.min(...estimes(rSerre)) > 0.5,
    `max ${probabilite(Math.max(...estimes(rEconome)))} contre min ${probabilite(Math.min(...estimes(rSerre)))}`,
  );
  const conseilJanv = await api.predire({ ...PROFIL, mois: 1 });
  const avecPerso = construireRecommandations({ conseil: conseilJanv, annee: anneeProfil, analyse: null, seuil: sante.seuil_risque_pct, perso: rEconome });
  verifier(
    "Conseils : le risque d'après vos dépenses remplace celui des profils comme le vôtre",
    avecPerso.some((r) => r.id === 'perso-sans-risque') && !avecPerso.some((r) => r.id.startsWith('estimation-risque') || r.id === 'estimation-autres-mois'),
    avecPerso.map((r) => r.id).join(', '),
  );

  if (process.env.DETAIL) {
    for (const r of avecReel) console.log(`   [${r.source}] ${r.titre}\n     ${r.texte.replace(/\n/g, '\n     ')}`);
  }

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
