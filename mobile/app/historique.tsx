/** Écran 6 — Historique : mois enregistrés sur l'appareil et évolution de l'épargne réelle. */
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';

import { useApp } from '../src/etat/ContexteApp';
import { dh, pct, pctSimple } from '../src/format';
import { MOIS_COURTS, libelleCategorie, nomMois } from '../src/libelles';
import type { EntreeHistorique } from '../src/stockage';
import { Bouton, Carte, confirmer, Ecran, Message, Texte } from '../src/ui/composants';
import { Courbes } from '../src/ui/graphiques';
import { couleurs } from '../src/ui/theme';

export default function EcranHistorique() {
  const { historique, supprimerHistorique, viderHistorique, sante } = useApp();
  const router = useRouter();
  const seuil = sante.etat === 'ok' ? sante.donnees.seuil_risque_pct : 5;

  if (historique.length === 0) {
    return (
      <Ecran>
        <Message
          type="info"
          icone="time-outline"
          titre="Aucun mois enregistré"
          texte="Saisissez vos dépenses dans l'écran Dépenses, lancez l'analyse puis touchez « Enregistrer ce mois dans l'historique »."
        >
          <Bouton titre="Saisir mes dépenses" icone="receipt-outline" onPress={() => router.navigate('/depenses')} />
        </Message>
      </Ecran>
    );
  }

  const aRisque = historique.filter((h) => h.moisARisqueReel).length;
  const moyenne = historique.reduce((t, h) => t + h.epargneReellePct, 0) / historique.length;

  return (
    <Ecran>
      <Texte secondaire>
        {historique.length} mois enregistré{historique.length > 1 ? 's' : ''} sur cet appareil · épargne réelle moyenne {pct(moyenne)} ·{' '}
        {aRisque} mois sous {pctSimple(seuil)}
      </Texte>

      <Carte titre="Évolution de l'épargne réelle (% du revenu)">
        <Courbes
          etiquettes={historique.map((h) => MOIS_COURTS[h.mois - 1])}
          series={[{ cle: 'epargne', libelle: 'Épargne réelle', couleur: couleurs.bleu, valeurs: historique.map((h) => h.epargneReellePct) }]}
          ligneRepere={{ valeur: seuil, libelle: `Seuil de risque (${pctSimple(seuil)})` }}
          formatY={(v) => `${v} %`}
          hauteur={200}
        />
      </Carte>

      {historique.map((h) => (
        <CarteMois key={h.mois} h={h} seuil={seuil} onSupprimer={() => confirmer('Supprimer ce mois', `Supprimer ${h.nomMois} de l'historique ?`, () => supprimerHistorique(h.mois))} />
      ))}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {Platform.OS !== 'web' ? (
          <Bouton titre="Partager (CSV)" icone="share-outline" variante="secondaire" onPress={() => Share.share({ message: enCsv(historique) })} />
        ) : null}
        <Bouton
          titre="Effacer l'historique"
          icone="trash-outline"
          variante="danger"
          onPress={() => confirmer("Effacer l'historique", 'Tous les mois enregistrés sur cet appareil seront supprimés.', viderHistorique)}
        />
      </View>
    </Ecran>
  );
}

function CarteMois({ h, seuil, onSupprimer }: { h: EntreeHistorique; seuil: number; onSupprimer: () => void }) {
  const etat = h.depassementSalaire
    ? { icone: 'alert-circle' as const, couleur: couleurs.danger, texte: 'Dépenses supérieures au revenu' }
    : h.moisARisqueReel
      ? { icone: 'warning' as const, couleur: couleurs.alerte, texte: `Épargne sous ${pctSimple(seuil)} : mois à risque` }
      : { icone: 'checkmark-circle' as const, couleur: couleurs.succes, texte: 'Épargne suffisante' };
  const depasses = Object.entries(h.budgetsDh)
    .filter(([c, b]) => c !== 'epargne' && (h.reelDh[c] ?? 0) > b)
    .map(([c]) => libelleCategorie(c));
  return (
    <Carte titre={`${nomMois(h.mois)} 2026`} sousTitre={`Enregistré le ${new Date(h.enregistreLe).toLocaleDateString('fr-FR')} · revenu ${dh(h.salaire)}`}>
      <View style={s.ligne}>
        <Ionicons name={etat.icone} size={18} color={etat.couleur} />
        <Text style={[s.etat, { color: etat.couleur }]}>{etat.texte}</Text>
      </View>
      <Text style={s.chiffres}>
        Dépenses {dh(h.totalDepensesDh)} · Épargne {dh(h.epargneReelleDh)} ({pct(h.epargneReellePct)})
      </Text>
      {depasses.length ? <Text style={s.detail}>⚠ Budget dépassé : {depasses.join(', ')}</Text> : null}
      <Text style={s.detail}>Profil d'après les dépenses : {h.groupeSelonDepenses}</Text>
      <Bouton titre="Supprimer" icone="trash-outline" variante="secondaire" onPress={onSupprimer} />
    </Carte>
  );
}

function enCsv(historique: EntreeHistorique[]): string {
  const cats = Object.keys(historique[0]?.reelDh ?? {});
  const entete = ['mois', 'enregistre_le', 'salaire', 'total_depenses_dh', 'epargne_reelle_dh', 'epargne_reelle_pct', ...cats.map((c) => `reel_${c}`)];
  const lignes = historique.map((h) =>
    [h.nomMois, h.enregistreLe, h.salaire, h.totalDepensesDh, h.epargneReelleDh, h.epargneReellePct, ...cats.map((c) => h.reelDh[c] ?? '')].join(';'),
  );
  return [entete.join(';'), ...lignes].join('\n');
}

const s = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  etat: { fontSize: 14, fontWeight: '700' },
  chiffres: { fontSize: 14, color: couleurs.texte },
  detail: { fontSize: 13, color: couleurs.texteSecondaire, marginTop: 3 },
});
