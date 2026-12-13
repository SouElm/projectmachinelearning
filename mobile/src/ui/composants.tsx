/** Composants d'interface communs aux écrans. */
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { useApp } from '../etat/ContexteApp';
import { couleurs, espace } from './theme';

type NomIcone = ComponentProps<typeof Ionicons>['name'];

/** Conteneur d'écran : défilement, tirer pour actualiser, bandeau si l'API ne répond pas. */
export function Ecran({
  children,
  onActualiser,
  actualisation = false,
}: {
  children: ReactNode;
  onActualiser?: () => void;
  actualisation?: boolean;
}) {
  return (
    <ScrollView
      style={styles.ecran}
      contentContainerStyle={styles.contenu}
      keyboardShouldPersistTaps="handled"
      refreshControl={onActualiser ? <RefreshControl refreshing={actualisation} onRefresh={onActualiser} /> : undefined}
    >
      <BandeauApi />
      {children}
    </ScrollView>
  );
}

/** Bandeau affiché tant que /sante ne répond pas. */
export function BandeauApi() {
  const { sante, verifierSante } = useApp();
  if (sante.etat !== 'erreur') return null;
  return (
    <Message type="danger" icone="cloud-offline-outline" titre="Service indisponible" texte={sante.message}>
      <Bouton titre="Réessayer" icone="refresh" variante="secondaire" onPress={verifierSante} />
    </Message>
  );
}

export function Carte({ titre, sousTitre, children }: { titre?: string; sousTitre?: string; children: ReactNode }) {
  return (
    <View style={styles.carte}>
      {titre ? <Text style={styles.titreCarte}>{titre}</Text> : null}
      {sousTitre ? <Text style={styles.sousTitre}>{sousTitre}</Text> : null}
      {children}
    </View>
  );
}

const STYLES_MESSAGE = {
  danger: { fond: couleurs.dangerFond, texte: couleurs.danger },
  alerte: { fond: couleurs.alerteFond, texte: couleurs.alerte },
  succes: { fond: couleurs.succesFond, texte: couleurs.succes },
  info: { fond: couleurs.infoFond, texte: couleurs.info },
};

/** Message avec icône ET texte : l'information ne repose jamais sur la couleur seule. */
export function Message({
  type,
  icone,
  titre,
  texte,
  children,
}: {
  type: keyof typeof STYLES_MESSAGE;
  icone: NomIcone;
  titre: string;
  texte?: string;
  children?: ReactNode;
}) {
  const s = STYLES_MESSAGE[type];
  return (
    <View style={[styles.message, { backgroundColor: s.fond, borderLeftColor: s.texte }]} accessibilityRole="alert">
      <Ionicons name={icone} size={22} color={s.texte} style={{ marginRight: espace.s }} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.titreMessage, { color: s.texte }]}>{titre}</Text>
        {texte ? <Text style={styles.texteMessage}>{texte}</Text> : null}
        {children}
      </View>
    </View>
  );
}

export function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return (
    <View style={styles.chargement}>
      <ActivityIndicator color={couleurs.bleu} />
      <Text style={styles.sousTitre}>{texte}</Text>
    </View>
  );
}

export function ErreurAvecReessai({ message, onReessayer }: { message: string; onReessayer: () => void }) {
  const { sante } = useApp();
  // Inutile de répéter le bandeau « API injoignable » affiché en haut de l'écran.
  if (sante.etat === 'erreur' && sante.message === message) return null;
  return (
    <Message type="danger" icone="alert-circle-outline" titre="La demande n'a pas abouti" texte={message}>
      <Bouton titre="Réessayer" icone="refresh" variante="secondaire" onPress={onReessayer} />
    </Message>
  );
}

/** Affiché par les écrans qui ont besoin d'un profil enregistré. */
export function ProfilRequis() {
  const router = useRouter();
  return (
    <Ecran>
      <Message
        type="info"
        icone="person-add-outline"
        titre="Commencez par votre profil"
        texte="Saisissez votre revenu, votre statut et votre ville : ils sont enregistrés sur cet appareil."
      >
        <Bouton titre="Saisir mon profil" icone="arrow-forward" onPress={() => router.navigate('/profil')} />
      </Message>
    </Ecran>
  );
}

export function Bouton({
  titre,
  onPress,
  icone,
  variante = 'primaire',
  desactive = false,
}: {
  titre: string;
  onPress: () => void;
  icone?: NomIcone;
  variante?: 'primaire' | 'secondaire' | 'danger';
  desactive?: boolean;
}) {
  const primaire = variante === 'primaire';
  const couleur = variante === 'danger' ? couleurs.danger : couleurs.bleu;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: desactive }}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.bouton,
        primaire ? { backgroundColor: couleur } : { borderColor: couleur, borderWidth: 1, backgroundColor: couleurs.carte },
        (pressed || desactive) && { opacity: 0.6 },
      ]}
    >
      {icone ? <Ionicons name={icone} size={18} color={primaire ? '#fff' : couleur} style={{ marginRight: 6 }} /> : null}
      <Text style={[styles.texteBouton, { color: primaire ? '#fff' : couleur }]}>{titre}</Text>
    </Pressable>
  );
}

function sansAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Liste déroulante : un champ qui s'ouvre sur une recherche et une petite liste qu'on fait défiler. */
export function ListeDeroulante({
  options,
  valeur,
  onChange,
  invite = 'Choisir…',
}: {
  options: readonly string[];
  valeur: string | null;
  onChange: (v: string) => void;
  invite?: string;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [recherche, setRecherche] = useState('');

  // Recherche sans tenir compte des accents ni des majuscules ; les noms qui commencent par la saisie d'abord.
  const q = sansAccents(recherche.trim());
  const filtrees = q
    ? options
        .filter((o) => sansAccents(o).includes(q))
        .sort((a, b) => Number(!sansAccents(a).startsWith(q)) - Number(!sansAccents(b).startsWith(q)))
    : options;

  function basculer() {
    setOuverte((o) => !o);
    setRecherche('');
  }

  return (
    <View style={{ marginBottom: espace.m }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: ouverte }}
        onPress={basculer}
        style={[styles.deroulant, ouverte && styles.deroulantOuvert]}
      >
        <Text style={[styles.texte, !valeur && { color: couleurs.texteSecondaire }]}>{valeur ?? invite}</Text>
        <Ionicons name={ouverte ? 'chevron-up' : 'chevron-down'} size={18} color={couleurs.texteSecondaire} />
      </Pressable>
      {ouverte ? (
        <View style={styles.listeDeroulante}>
          <View style={styles.rechercheListe}>
            <Ionicons name="search" size={15} color={couleurs.texteSecondaire} />
            <TextInput
              value={recherche}
              onChangeText={setRecherche}
              placeholder="Rechercher une ville…"
              placeholderTextColor={couleurs.texteSecondaire}
              autoFocus
              autoCorrect={false}
              accessibilityLabel="Rechercher une ville"
              style={styles.champRechercheListe}
            />
            {recherche ? (
              <Pressable accessibilityLabel="Effacer la recherche" onPress={() => setRecherche('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={couleurs.texteSecondaire} />
              </Pressable>
            ) : null}
          </View>
          <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {filtrees.length === 0 ? <Text style={styles.videListe}>Aucune ville trouvée</Text> : null}
            {filtrees.map((o) => {
              const actif = o === valeur;
              return (
                <Pressable
                  key={o}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: actif }}
                  onPress={() => {
                    onChange(o);
                    basculer();
                  }}
                  style={[styles.elementListe, actif && styles.elementListeActif]}
                >
                  <Text style={[styles.texteElementListe, actif && { color: couleurs.bleu, fontWeight: '600' }]}>
                    {actif ? '✓ ' : ''}
                    {o}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

/** Choix sous forme de pastilles (statut, ville, mois). */
export function Pastilles<T extends string | number>({
  options,
  valeur,
  onChange,
  libelle,
}: {
  options: readonly T[];
  valeur: T;
  onChange: (v: T) => void;
  libelle: (v: T) => string;
}) {
  return (
    <View style={styles.pastilles}>
      {options.map((o) => {
        const actif = o === valeur;
        return (
          <Pressable
            key={String(o)}
            accessibilityRole="radio"
            accessibilityState={{ selected: actif }}
            onPress={() => onChange(o)}
            style={[styles.pastille, actif && styles.pastilleActive]}
          >
            {actif ? <Ionicons name="checkmark" size={14} color="#fff" style={{ marginRight: 4 }} /> : null}
            <Text style={[styles.textePastille, actif && { color: '#fff' }]}>{libelle(o)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Champ({
  libelle,
  aide,
  erreur,
  ...props
}: TextInputProps & { libelle: string; aide?: string; erreur?: string | null }) {
  return (
    <View style={{ marginBottom: espace.m }}>
      <Text style={styles.libelle}>{libelle}</Text>
      <TextInput
        placeholderTextColor={couleurs.gris}
        {...props}
        style={[styles.champ, erreur ? { borderColor: couleurs.danger } : null, props.style]}
        accessibilityLabel={libelle}
      />
      {erreur ? (
        <Text style={styles.erreurChamp}>
          <Ionicons name="alert-circle" size={13} /> {erreur}
        </Text>
      ) : aide ? (
        <Text style={styles.aide}>{aide}</Text>
      ) : null}
    </View>
  );
}

/** Petit indicateur chiffré (« Épargne typique : 360 DH »). */
export function Indicateur({ libelle, valeur, detail }: { libelle: string; valeur: string; detail?: string }) {
  return (
    <View style={styles.indicateur}>
      <Text style={styles.libelleIndicateur}>{libelle}</Text>
      <Text style={styles.valeurIndicateur}>{valeur}</Text>
      {detail ? <Text style={styles.aide}>{detail}</Text> : null}
    </View>
  );
}

export function LigneIndicateurs({ children }: { children: ReactNode }) {
  return <View style={styles.ligneIndicateurs}>{children}</View>;
}

export function Titre({ children }: { children: ReactNode }) {
  return <Text style={styles.titre}>{children}</Text>;
}

export function Texte({ children, secondaire = false }: { children: ReactNode; secondaire?: boolean }) {
  return <Text style={secondaire ? styles.sousTitre : styles.texte}>{children}</Text>;
}

/** Confirmation avant une action destructrice (Alert natif, window.confirm sur le web). */
export function confirmer(titre: string, texte: string, action: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${titre}\n\n${texte}`)) action();
    return;
  }
  Alert.alert(titre, texte, [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Confirmer', style: 'destructive', onPress: action },
  ]);
}

export const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  contenu: { padding: espace.l, paddingBottom: espace.xl * 2, gap: espace.m },
  carte: {
    backgroundColor: couleurs.carte,
    borderRadius: 12,
    padding: espace.l,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  titreCarte: { fontSize: 17, fontWeight: '700', color: couleurs.texte, marginBottom: espace.xs },
  titre: { fontSize: 20, fontWeight: '700', color: couleurs.texte },
  texte: { fontSize: 15, color: couleurs.texte, lineHeight: 21 },
  sousTitre: { fontSize: 13, color: couleurs.texteSecondaire, marginBottom: espace.s, lineHeight: 18 },
  message: { flexDirection: 'row', padding: espace.m, borderRadius: 10, borderLeftWidth: 4 },
  titreMessage: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  texteMessage: { fontSize: 14, color: couleurs.texte, lineHeight: 20 },
  chargement: { alignItems: 'center', padding: espace.xl, gap: espace.s },
  bouton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: espace.l,
    borderRadius: 10,
    marginTop: espace.s,
  },
  texteBouton: { fontSize: 15, fontWeight: '600' },
  pastilles: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.s, marginBottom: espace.m },
  pastille: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    backgroundColor: couleurs.carte,
  },
  pastilleActive: { backgroundColor: couleurs.bleu, borderColor: couleurs.bleu },
  textePastille: { fontSize: 14, color: couleurs.texte },
  deroulant: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: couleurs.carte,
  },
  deroulantOuvert: { borderColor: couleurs.bleu, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  listeDeroulante: {
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: couleurs.bleu,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    backgroundColor: couleurs.carte,
  },
  rechercheListe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: couleurs.bordure,
  },
  champRechercheListe: { flex: 1, paddingVertical: 7, fontSize: 14, color: couleurs.texte },
  elementListe: { paddingVertical: 7, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: couleurs.fond },
  texteElementListe: { fontSize: 14, color: couleurs.texte },
  videListe: { paddingVertical: 8, paddingHorizontal: 12, fontSize: 13, color: couleurs.texteSecondaire },
  elementListeActif: { backgroundColor: couleurs.infoFond },
  libelle: { fontSize: 14, fontWeight: '600', color: couleurs.texte, marginBottom: 6 },
  champ: {
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: 8,
    paddingHorizontal: espace.m,
    paddingVertical: 9,
    fontSize: 16,
    color: couleurs.texte,
    backgroundColor: '#fff',
  },
  aide: { fontSize: 12, color: couleurs.texteSecondaire, marginTop: 4 },
  erreurChamp: { fontSize: 12, color: couleurs.danger, marginTop: 4 },
  indicateur: {
    flexGrow: 1,
    flexBasis: 140,
    backgroundColor: couleurs.carte,
    borderRadius: 10,
    padding: espace.m,
    borderWidth: 1,
    borderColor: couleurs.bordure,
  },
  libelleIndicateur: { fontSize: 12, color: couleurs.texteSecondaire },
  valeurIndicateur: { fontSize: 20, fontWeight: '700', color: couleurs.texte, marginTop: 2 },
  ligneIndicateurs: { flexDirection: 'row', flexWrap: 'wrap', gap: espace.s },
});
