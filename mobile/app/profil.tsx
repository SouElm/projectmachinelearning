/** Écran 1 — Profil : saisie enregistrée sur l'appareil, et adresse de l'API. */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { creerClientApi } from '../src/api/client';
import { messageErreur } from '../src/api/erreurs';
import { useApp } from '../src/etat/ContexteApp';
import { lireNombre, nombre } from '../src/format';
import { libelleStatut, libelleVille, nomMois } from '../src/libelles';
import {
  Bouton,
  Carte,
  Champ,
  Ecran,
  Message,
  Pastilles,
  Texte,
  styles,
} from '../src/ui/composants';
import { couleurs } from '../src/ui/theme';

const STATUTS = ['salarie', 'etudiant'] as const;
const MOIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
// Intervalle d'entraînement (HANDOFF §6) : au-delà, l'API ramène la valeur dans l'intervalle.
const SALAIRE_MIN = 600;
const SALAIRE_MAX = 84_100;
const ENFANTS_MAX_MODELE = 4;

export default function EcranProfil() {
  const { profil, enregistrerProfil, sante, adresse, adresseEstParDefaut, changerAdresse } = useApp();
  const router = useRouter();

  const [salaire, setSalaire] = useState(profil ? String(profil.salaire) : '');
  const [statut, setStatut] = useState<(typeof STATUTS)[number]>(profil?.profil ?? 'salarie');
  const [enfants, setEnfants] = useState(profil ? String(profil.enfants) : '0');
  const [ville, setVille] = useState(profil?.ville ?? '');
  const [logeFamille, setLogeFamille] = useState(profil?.loge_famille ?? false);
  const [mois, setMois] = useState<number>(profil?.mois ?? new Date().getMonth() + 1);
  const [tentative, setTentative] = useState(false);
  const [enregistre, setEnregistre] = useState(false);

  const villes = sante.etat === 'ok' ? sante.donnees.villes : ville ? [ville] : [];

  const salaireNb = lireNombre(salaire);
  const enfantsNb = lireNombre(enfants);
  const erreurSalaire =
    salaireNb === null ? 'Saisissez votre revenu mensuel en DH.' : salaireNb <= 0 ? 'Le revenu doit être positif.' : null;
  const erreurEnfants =
    enfantsNb === null || !Number.isInteger(enfantsNb) || enfantsNb < 0 ? "Saisissez un nombre entier (0 si aucun)." : null;
  const erreurVille = ville ? null : 'Choisissez une ville.';
  const valide = !erreurSalaire && !erreurEnfants && !erreurVille;

  // Toute modification efface le message « Profil enregistré ».
  useEffect(() => setEnregistre(false), [salaire, statut, enfants, ville, logeFamille, mois]);

  async function enregistrer() {
    setTentative(true);
    if (!valide) return;
    await enregistrerProfil({
      salaire: salaireNb!,
      profil: statut,
      enfants: enfantsNb!,
      ville,
      loge_famille: logeFamille,
      mois,
    });
    setEnregistre(true);
    router.navigate('/conseil');
  }

  return (
    <Ecran>
      <Carte titre="Mon profil" sousTitre="Ces informations restent sur cet appareil. Elles servent à interroger l'API.">
        <Champ
          libelle="Revenu mensuel total (DH)"
          aide="Salaire + aides éventuelles (bourse, aide familiale)."
          erreur={tentative ? erreurSalaire : null}
          keyboardType="numeric"
          inputMode="decimal"
          placeholder="ex. 6000"
          value={salaire}
          onChangeText={setSalaire}
        />
        {salaireNb !== null && salaireNb > 0 && (salaireNb < SALAIRE_MIN || salaireNb > SALAIRE_MAX) ? (
          <Message
            type="info"
            icone="information-circle-outline"
            titre="Revenu hors de l'intervalle appris"
            texte={`Le modèle a été appris entre ${nombre(SALAIRE_MIN)} et ${nombre(SALAIRE_MAX)} DH : l'API utilisera la valeur la plus proche de cet intervalle pour estimer les parts.`}
          />
        ) : null}

        <Text style={styles.libelle}>Statut</Text>
        <Pastilles options={STATUTS} valeur={statut} onChange={setStatut} libelle={libelleStatut} />

        <Champ
          libelle="Enfants à charge"
          erreur={tentative ? erreurEnfants : null}
          aide={enfantsNb !== null && enfantsNb > ENFANTS_MAX_MODELE ? `Le modèle a été appris jusqu'à ${ENFANTS_MAX_MODELE} enfants : l'API utilisera ${ENFANTS_MAX_MODELE}.` : undefined}
          keyboardType="number-pad"
          inputMode="numeric"
          value={enfants}
          onChangeText={setEnfants}
        />

        <Text style={styles.libelle}>Ville</Text>
        {villes.length > 0 ? (
          <Pastilles options={villes} valeur={ville} onChange={setVille} libelle={libelleVille} />
        ) : (
          <Texte secondaire>La liste des villes vient de l'API : elle s'affichera dès que l'API répondra.</Texte>
        )}
        {tentative && erreurVille ? <Text style={styles.erreurChamp}>{erreurVille}</Text> : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 8 }}>
          <Text style={[styles.texte, { flex: 1 }]}>Je vis chez ma famille (pas de loyer)</Text>
          <Switch
            value={logeFamille}
            onValueChange={setLogeFamille}
            trackColor={{ true: couleurs.bleu }}
            accessibilityLabel="Je vis chez ma famille (pas de loyer)"
          />
        </View>

        <Text style={styles.libelle}>Mois</Text>
        <Pastilles options={MOIS} valeur={mois} onChange={setMois} libelle={(m) => nomMois(m)} />

        {tentative && !valide ? (
          <Message type="danger" icone="alert-circle-outline" titre="Profil incomplet" texte="Corrigez les champs signalés." />
        ) : null}
        {enregistre ? <Message type="succes" icone="checkmark-circle-outline" titre="Profil enregistré sur cet appareil" /> : null}
        <Bouton titre="Enregistrer et voir le conseil" icone="save-outline" onPress={enregistrer} />
      </Carte>

      <ReglageAdresse adresse={adresse} parDefaut={adresseEstParDefaut} onChanger={changerAdresse} />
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
