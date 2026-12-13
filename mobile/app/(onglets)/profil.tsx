/** Étape 2 — Profil financier : uniquement les variables lues par les modèles, et le compte. */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Switch, Text, View } from 'react-native';

import { creerClientApi } from '../../src/api/client';
import { messageErreur } from '../../src/api/erreurs';
import { useApp } from '../../src/etat/ContexteApp';
import { lireNombre } from '../../src/format';
import { AUTRES_VILLES, libelleStatut, libelleVille } from '../../src/libelles';
import {
  Bouton,
  Carte,
  Champ,
  confirmer,
  Ecran,
  ListeDeroulante,
  Message,
  Pastilles,
  Texte,
  styles,
} from '../../src/ui/composants';
import { couleurs } from '../../src/ui/theme';

const STATUTS = ['salarie', 'etudiant'] as const;
/** Bornes acceptées par l'API (application/api.py). */
const ENFANTS_MAX = 15;

export default function EcranProfil() {
  const { profil, enregistrerProfil, sante, adresse, adresseEstParDefaut, changerAdresse, utilisateur, deconnecter, supprimerCompte } =
    useApp();
  const router = useRouter();
  const premiereSaisie = !profil;

  const [salaire, setSalaire] = useState(profil ? String(profil.salaire) : '');
  const [statut, setStatut] = useState<(typeof STATUTS)[number]>(profil?.profil ?? 'salarie');
  const [enfants, setEnfants] = useState(profil ? String(profil.enfants) : '0');
  const [ville, setVille] = useState(profil?.ville ?? '');
  const [villePrecise, setVillePrecise] = useState<string | null>(profil?.ville_precise ?? null);
  const [logeFamille, setLogeFamille] = useState(profil?.loge_famille ?? false);
  const [tentative, setTentative] = useState(false);
  const [enregistre, setEnregistre] = useState(false);

  const villes = sante.etat === 'ok' ? sante.donnees.villes : ville ? [ville] : [];

  const salaireNb = lireNombre(salaire);
  const enfantsNb = lireNombre(enfants);
  const erreurSalaire =
    salaireNb === null ? 'Saisissez votre revenu mensuel en DH.' : salaireNb <= 0 ? 'Le revenu doit être positif.' : null;
  const erreurEnfants =
    enfantsNb === null || !Number.isInteger(enfantsNb) || enfantsNb < 0
      ? 'Saisissez un nombre entier (0 si aucun).'
      : enfantsNb > ENFANTS_MAX
        ? `${ENFANTS_MAX} au maximum.`
        : null;
  const erreurVille = !ville
    ? 'Choisissez une ville.'
    : ville === 'Autre' && !villePrecise
      ? 'Choisissez votre ville dans la liste.'
      : null;
  const valide = !erreurSalaire && !erreurEnfants && !erreurVille;

  // Toute modification efface le message « Profil enregistré ».
  useEffect(() => setEnregistre(false), [salaire, statut, enfants, ville, villePrecise, logeFamille]);

  async function enregistrer() {
    setTentative(true);
    if (!valide) return;
    await enregistrerProfil({
      salaire: salaireNb!,
      profil: statut,
      enfants: enfantsNb!,
      ville,
      ...(ville === 'Autre' && villePrecise ? { ville_precise: villePrecise } : {}),
      loge_famille: logeFamille,
    });
    setEnregistre(true);
    // Première fois : on enchaîne sur l'étape suivante du parcours, la saisie des dépenses.
    if (premiereSaisie) router.replace('/depenses');
  }

  return (
    <Ecran>
      {premiereSaisie ? (
        <Message
          type="info"
          icone="person-outline"
          titre={`Bienvenue${utilisateur ? `, ${utilisateur.nom.split(' ')[0]}` : ''}`}
          texte="Renseignez votre profil financier : ce sont les informations utilisées par les modèles pour estimer votre budget."
        />
      ) : null}

      <Carte titre="Profil financier">
        <Champ
          libelle="Revenu mensuel total (DH)"
          aide="Salaire et aides éventuelles (bourse, aide familiale)."
          erreur={tentative ? erreurSalaire : null}
          keyboardType="numeric"
          inputMode="decimal"
          placeholder="ex. 6000"
          value={salaire}
          onChangeText={setSalaire}
        />

        <Text style={styles.libelle}>Statut</Text>
        <Pastilles options={STATUTS} valeur={statut} onChange={setStatut} libelle={libelleStatut} />

        <Text style={styles.libelle}>Ville</Text>
        {villes.length > 0 ? (
          <Pastilles options={villes} valeur={ville} onChange={setVille} libelle={libelleVille} />
        ) : (
          <Texte secondaire>Chargement de la liste des villes…</Texte>
        )}
        {ville === 'Autre' ? (
          <ListeDeroulante options={AUTRES_VILLES} valeur={villePrecise} onChange={setVillePrecise} invite="Choisissez votre ville" />
        ) : null}
        {tentative && erreurVille ? <Text style={styles.erreurChamp}>{erreurVille}</Text> : null}
      </Carte>

      <Carte titre="Situation familiale">
        <Champ
          libelle="Enfants à charge"
          erreur={tentative ? erreurEnfants : null}
          keyboardType="number-pad"
          inputMode="numeric"
          value={enfants}
          onChangeText={setEnfants}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 4 }}>
          <Text style={[styles.texte, { flex: 1 }]}>Je vis chez ma famille (pas de loyer)</Text>
          <Switch
            value={logeFamille}
            onValueChange={setLogeFamille}
            trackColor={{ true: couleurs.bleu }}
            accessibilityLabel="Je vis chez ma famille (pas de loyer)"
          />
        </View>
      </Carte>

      {tentative && !valide ? (
        <Message type="danger" icone="alert-circle-outline" titre="Profil incomplet" texte="Corrigez les champs signalés." />
      ) : null}
      {enregistre && !premiereSaisie ? (
        <Message type="succes" icone="checkmark-circle-outline" titre="Profil enregistré">
          <Bouton titre="Voir le tableau de bord" icone="grid-outline" variante="secondaire" onPress={() => router.navigate('/tableau-de-bord')} />
        </Message>
      ) : null}
      <Bouton
        titre={premiereSaisie ? 'Enregistrer et saisir mes dépenses' : 'Enregistrer le profil'}
        icone="save-outline"
        onPress={enregistrer}
      />

      {utilisateur ? (
        <Carte titre="Mon compte">
          <Text style={styles.texte}>{utilisateur.nom}</Text>
          <Text style={[styles.texte, { color: couleurs.texteSecondaire }]}>{utilisateur.email}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Bouton
              titre="Se déconnecter"
              icone="log-out-outline"
              variante="secondaire"
              onPress={deconnecter /* la disposition des onglets renvoie alors vers la connexion */}
            />
            <Bouton
              titre="Supprimer mon compte"
              icone="trash-outline"
              variante="danger"
              onPress={() =>
                confirmer('Supprimer mon compte', 'Le compte, le profil et toutes les dépenses enregistrées sur cet appareil seront supprimés.', supprimerCompte)
              }
            />
          </View>
        </Carte>
      ) : null}

      {/* Réglage technique utile seulement sur téléphone : masqué sur le site. */}
      {Platform.OS === 'web' ? null : <ReglageAdresse adresse={adresse} parDefaut={adresseEstParDefaut} onChanger={changerAdresse} />}
    </Ecran>
  );
}

function ReglageAdresse({
  adresse,
  parDefaut,
  onChanger,
}: {
  adresse: string;
  parDefaut: boolean;
  onChanger: (a: string | null) => Promise<void>;
}) {
  const [saisie, setSaisie] = useState(adresse);
  const [test, setTest] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => setSaisie(adresse), [adresse]);

  async function tester() {
    setEnCours(true);
    setTest(null);
    try {
      const s = await creerClientApi(saisie, 5000).sante();
      setTest({ ok: true, texte: `Statut « ${s.statut} » — ${s.modele_repartition}, ${s.modele_risque}, ${s.nombre_profils} profils.` });
    } catch (e) {
      setTest({ ok: false, texte: messageErreur(e) });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Carte
      titre="Adresse de l'API"
      sousTitre={
        parDefaut
          ? 'Adresse détectée automatiquement. Émulateur Android : http://10.0.2.2:8000. Téléphone réel : http://<IP du PC>:8000 (même Wi-Fi).'
          : 'Adresse choisie manuellement.'
      }
    >
      <Champ
        libelle="Adresse"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        value={saisie}
        onChangeText={setSaisie}
        placeholder="http://192.168.1.20:8000"
      />
      {test ? (
        <Message
          type={test.ok ? 'succes' : 'danger'}
          icone={test.ok ? 'checkmark-circle-outline' : 'close-circle-outline'}
          titre={test.ok ? "L'API répond" : "L'API ne répond pas"}
          texte={test.texte}
        />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Bouton titre={enCours ? 'Test…' : 'Tester'} icone="pulse-outline" variante="secondaire" desactive={enCours} onPress={tester} />
        <Bouton titre="Utiliser cette adresse" icone="save-outline" onPress={() => onChanger(saisie.trim() || null)} />
        {!parDefaut ? (
          <Bouton titre="Adresse automatique" icone="refresh" variante="secondaire" onPress={() => onChanger(null)} />
        ) : null}
      </View>
    </Carte>
  );
}
