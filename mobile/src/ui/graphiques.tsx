/** Graphiques simples : barres en Views, courbes en SVG (react-native-svg). */
import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as TexteSvg } from 'react-native-svg';

import { couleurs, espace } from './theme';

export type Barre = { cle: string; libelle: string; valeur: number; texte: string; couleur?: string };

/** Barres horizontales, dans l'ordre donné (triez avant d'appeler). */
export function BarresHorizontales({ barres, max }: { barres: Barre[]; max?: number }) {
  const plusGrand = max ?? Math.max(1, ...barres.map((b) => b.valeur));
  return (
    <View style={{ gap: 10 }}>
      {barres.map((b) => (
        <View key={b.cle} accessible accessibilityLabel={`${b.libelle} : ${b.texte}`}>
          <View style={s.ligneTexte}>
            <Text style={s.libelle}>{b.libelle}</Text>
            <Text style={s.valeur}>{b.texte}</Text>
          </View>
          <View style={s.piste}>
            <View
              style={[
                s.barre,
                { width: `${Math.max(0, Math.min(100, (100 * b.valeur) / plusGrand))}%`, backgroundColor: b.couleur ?? couleurs.bleu },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export type Paire = { cle: string; libelle: string; a: number; b: number; texteA: string; texteB: string; note?: string };

/** Deux barres par ligne (ex. réel / conseillé), avec légende. */
export function BarresAppariees({
  paires,
  legendeA,
  legendeB,
  couleurA = couleurs.orange,
  couleurB = couleurs.bleu,
}: {
  paires: Paire[];
  legendeA: string;
  legendeB: string;
  couleurA?: string;
  couleurB?: string;
}) {
  const max = Math.max(1, ...paires.flatMap((p) => [p.a, p.b]));
  const largeur = (v: number) => `${Math.max(0, Math.min(100, (100 * v) / max))}%` as const;
  return (
    <View style={{ gap: 12 }}>
      <Legende elements={[{ libelle: legendeA, couleur: couleurA }, { libelle: legendeB, couleur: couleurB }]} />
      {paires.map((p) => (
        <View
          key={p.cle}
          accessible
          accessibilityLabel={`${p.libelle} : ${legendeA} ${p.texteA}, ${legendeB} ${p.texteB}${p.note ? `, ${p.note}` : ''}`}
        >
          <View style={s.ligneTexte}>
            <Text style={s.libelle}>{p.libelle}</Text>
            {p.note ? <Text style={[s.valeur, { color: couleurs.danger }]}>{p.note}</Text> : null}
          </View>
          <View style={s.ligneAppariee}>
            <View style={s.pisteFine}>
              <View style={[s.barreFine, { width: largeur(p.a), backgroundColor: couleurA }]} />
            </View>
            <Text style={s.valeurPetite}>{p.texteA}</Text>
          </View>
          <View style={s.ligneAppariee}>
            <View style={s.pisteFine}>
              <View style={[s.barreFine, { width: largeur(p.b), backgroundColor: couleurB }]} />
            </View>
            <Text style={s.valeurPetite}>{p.texteB}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Legende({ elements }: { elements: { libelle: string; couleur: string; pointille?: boolean }[] }) {
  return (
    <View style={s.legende}>
      {elements.map((e) => (
        <View key={e.libelle} style={s.elementLegende}>
          <View
            style={[
              s.pastilleLegende,
              e.pointille
                ? { backgroundColor: 'transparent', borderTopWidth: 2, borderStyle: 'dashed', borderColor: e.couleur, height: 0 }
                : { backgroundColor: e.couleur },
            ]}
          />
          <Text style={s.texteLegende}>{e.libelle}</Text>
        </View>
      ))}
    </View>
  );
}

export type Serie = { cle: string; libelle: string; couleur: string; valeurs: (number | null)[] };

/**
 * Courbes sur un axe X de catégories (mois…). Chaque série est aussi identifiable par sa forme
 * de point (rond, carré…), pas seulement par sa couleur.
 */
export function Courbes({
  etiquettes,
  series,
  hauteur = 220,
  formatY = (v: number) => String(Math.round(v)),
  ligneRepere,
  minY = 0,
}: {
  etiquettes: string[];
  series: Serie[];
  hauteur?: number;
  formatY?: (v: number) => string;
  ligneRepere?: { valeur: number; libelle: string };
  minY?: number;
}) {
  const [largeur, setLargeur] = useState(0);
  const margeG = 52;
  const margeD = 18;
  const margeH = 10;
  const margeB = 26;

  const valeurs = series.flatMap((x) => x.valeurs.filter((v): v is number => v !== null));
  if (ligneRepere) valeurs.push(ligneRepere.valeur);
  const maxBrut = Math.max(1, ...valeurs);
  const pas = pasRond(maxBrut / 4);
  const maxY = Math.ceil(maxBrut / pas) * pas;
  const graduations = Array.from({ length: Math.round((maxY - minY) / pas) + 1 }, (_, i) => minY + i * pas);

  const zoneL = Math.max(1, largeur - margeG - margeD);
  const zoneH = hauteur - margeH - margeB;
  const x = (i: number) => margeG + (etiquettes.length <= 1 ? zoneL / 2 : (i * zoneL) / (etiquettes.length - 1));
  const y = (v: number) => margeH + zoneH - ((v - minY) / (maxY - minY || 1)) * zoneH;
  const pasEtiquette = largeur && largeur < 420 && etiquettes.length > 6 ? 2 : 1;

  return (
    <View>
      <Legende elements={[...series.map((x) => ({ libelle: x.libelle, couleur: x.couleur })), ...(ligneRepere ? [{ libelle: ligneRepere.libelle, couleur: couleurs.texte, pointille: true }] : [])]} />
      <View onLayout={(e: LayoutChangeEvent) => setLargeur(e.nativeEvent.layout.width)} style={{ height: hauteur }}>
        {largeur > 0 ? (
          <Svg width={largeur} height={hauteur}>
            {graduations.map((g) => (
              <Line key={`g${g}`} x1={margeG} x2={largeur - margeD} y1={y(g)} y2={y(g)} stroke={couleurs.bordure} strokeWidth={1} />
            ))}
            {graduations.map((g) => (
              <TexteSvg key={`t${g}`} x={margeG - 6} y={y(g) + 4} fontSize={10} fill={couleurs.texteSecondaire} textAnchor="end">
                {formatY(g)}
              </TexteSvg>
            ))}
            {etiquettes.map((e, i) =>
              i % pasEtiquette === 0 ? (
                <TexteSvg key={`x${e}`} x={x(i)} y={hauteur - 8} fontSize={10} fill={couleurs.texteSecondaire} textAnchor="middle">
                  {e}
                </TexteSvg>
              ) : null,
            )}
            {ligneRepere ? (
              <Line
                x1={margeG}
                x2={largeur - margeD}
                y1={y(ligneRepere.valeur)}
                y2={y(ligneRepere.valeur)}
                stroke={couleurs.texte}
                strokeDasharray="5,4"
                strokeWidth={1.5}
              />
            ) : null}
            {series.map((serie, k) => {
              const pts = serie.valeurs
                .map((v, i) => (v === null ? null : `${x(i)},${y(v)}`))
                .filter((p): p is string => p !== null)
                .join(' ');
              return (
                <Polyline key={serie.cle} points={pts} fill="none" stroke={serie.couleur} strokeWidth={2} />
              );
            })}
            {series.map((serie, k) =>
              serie.valeurs.map((v, i) =>
                v === null ? null : k % 2 === 0 ? (
                  <Circle key={`${serie.cle}${i}`} cx={x(i)} cy={y(v)} r={3.5} fill={serie.couleur} />
                ) : (
                  <Rect key={`${serie.cle}${i}`} x={x(i) - 3.5} y={y(v) - 3.5} width={7} height={7} fill={serie.couleur} />
                ),
              ),
            )}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

function pasRond(brut: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(brut || 1)));
  const n = brut / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

const s = StyleSheet.create({
  ligneTexte: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4, gap: espace.s },
  libelle: { fontSize: 14, color: couleurs.texte, fontWeight: '600' },
  valeur: { fontSize: 13, color: couleurs.texteSecondaire },
  valeurPetite: { fontSize: 12, color: couleurs.texteSecondaire, width: 82, textAlign: 'right' },
  piste: { height: 12, backgroundColor: '#edf0f4', borderRadius: 6, overflow: 'hidden' },
  barre: { height: 12, borderRadius: 6 },
  ligneAppariee: { flexDirection: 'row', alignItems: 'center', gap: espace.s, marginBottom: 3 },
  pisteFine: { flex: 1, height: 9, backgroundColor: '#edf0f4', borderRadius: 5, overflow: 'hidden' },
  barreFine: { height: 9, borderRadius: 5 },
  legende: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.m, marginBottom: espace.s },
  elementLegende: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pastilleLegende: { width: 14, height: 10, borderRadius: 2 },
  texteLegende: { fontSize: 12, color: couleurs.texte },
});
