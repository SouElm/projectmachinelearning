/**
 * Logo de l'application : un anneau découpé en parts (la répartition du revenu),
 * dont la part verte, l'épargne, est légèrement détachée.
 * Les icônes de assets/ (icon, favicon, splash, Android) reprennent exactement ce dessin.
 */
import Svg, { Path, Rect } from 'react-native-svg';

import { couleurs } from './theme';

/** Parts de l'anneau : [début, fin] en degrés (0 = en haut, sens horaire), couleur, décalage vers l'extérieur. */
export const PARTS_LOGO: { debut: number; fin: number; couleur: string; decalage: number }[] = [
  { debut: 4, fin: 122, couleur: '#ffffff', decalage: 0 }, // logement
  { debut: 128, fin: 228, couleur: '#a9d1ff', decalage: 0 }, // alimentation
  { debut: 234, fin: 284, couleur: '#d6e9ff', decalage: 0 }, // autres postes
  { debut: 290, fin: 356, couleur: '#3ddc97', decalage: 5 }, // épargne, détachée
];

const CENTRE = 50;
const RAYON = 25;
export const EPAISSEUR_LOGO = 15;

/** Arc de cercle (tracé centré sur le rayon) entre deux angles. */
export function arcLogo(debut: number, fin: number, decalage: number): string {
  const milieu = ((debut + fin) / 2 - 90) * (Math.PI / 180);
  const cx = CENTRE + decalage * Math.cos(milieu);
  const cy = CENTRE + decalage * Math.sin(milieu);
  const point = (a: number) => {
    const r = (a - 90) * (Math.PI / 180);
    return `${(cx + RAYON * Math.cos(r)).toFixed(2)} ${(cy + RAYON * Math.sin(r)).toFixed(2)}`;
  };
  return `M ${point(debut)} A ${RAYON} ${RAYON} 0 ${fin - debut > 180 ? 1 : 0} 1 ${point(fin)}`;
}

export function Logo({ taille = 32, fond = true }: { taille?: number; fond?: boolean }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 100 100" accessibilityLabel="Logo Mon budget">
      {fond ? <Rect x={0} y={0} width={100} height={100} rx={24} fill={couleurs.bleu} /> : null}
      {PARTS_LOGO.map((p) => (
        <Path key={p.debut} d={arcLogo(p.debut, p.fin, p.decalage)} stroke={p.couleur} strokeWidth={EPAISSEUR_LOGO} fill="none" />
      ))}
    </Svg>
  );
}
