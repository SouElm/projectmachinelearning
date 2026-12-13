"""Génère la dataset simulée v5 : 300 personnes x 12 mois de 2026, en montants DH.

v5 (corrections après comparaison avec le formulaire réel) :
- logé par la famille : logement nul (la v4 faisait payer 300 à 800 DH à une personne sur deux) ;
- 7 % des étudiants ont des enfants (alimentation, école publique, santé en conséquence) ;
- 7 % des salariés gagnent moins que le SMIG (temps partiel, informel, stage).

Principe : chaque dépense est calculée en DH selon la ville, la situation et le mois,
puis convertie en part du revenu. L'épargne est ce qui reste (revenu - dépenses) ;
si les dépenses dépassent le revenu, l'épargne vaut 0 et les parts sont calculées
sur le total des dépenses (même règle que pour le formulaire).

Repères 2026 utilisés :
- SMIG 2026 : 17,92 DH/h, environ 3 420 DH brut / 3 190 DH net par mois.
- Ramadan du 19 février au 20 mars, Aïd al-Fitr le 21 mars, Aïd al-Adha le 27 mai.
- Mouton de l'Aïd : 3 000 à 10 000 DH selon la bête (marchés de Fès et Casablanca).
- Loyer d'un appartement économique (données ouvertes, 2022) : ~3 460 DH à Casablanca,
  ~3 190 DH à Marrakech, revalorisé pour 2026.
- HCP (ENNVM 2022, milieu urbain) : alimentation ~35 % de la consommation, habitation
  ~25 % (loyers fictifs des propriétaires compris), transport ~6 %, santé ~6 %.

Usage : python generer_dataset.py <sortie.csv> [graine]
"""
import sys
import numpy as np
import pandas as pd

CATS = ["alimentation", "logement", "transport", "ecole", "sante",
        "communication", "shopping", "epargne", "autres"]
MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet",
        "aout", "septembre", "octobre", "novembre", "decembre"]
N_USERS = 300
SMIG_NET = 3200

# Par ville : poids, salaire médian salarié, loyer appartement familial, chambre
# étudiante (colocation), scolarité privée par enfant, coût du transport public
VILLES = {
    #              poids  sal_med  loyer  chambre  ecole_priv  transp
    "Casablanca": (0.20,  8000,    3800,  1300,    1800,       380),
    "Rabat":      (0.12,  8500,    3600,  1200,    1700,       350),
    "Tanger":     (0.10,  6500,    3300,  1000,    1400,       300),
    "Marrakech":  (0.11,  6000,    3400,  1000,    1400,       300),
    "Agadir":     (0.08,  5800,    2800,   900,    1300,       280),
    "Fes":        (0.11,  5500,    2600,   750,    1200,       250),
    "Meknes":     (0.09,  5300,    2400,   700,    1100,       230),
    "Oujda":      (0.08,  5000,    2200,   650,    1000,       220),
    "Autre":      (0.11,  4800,    2000,   600,     900,       200),
}

# Probabilité d'être un haut revenu (sièges sociaux, administrations, tourisme)
P_HAUT_REVENU = {"Casablanca": 0.15, "Rabat": 0.14, "Tanger": 0.09, "Marrakech": 0.09,
                 "Agadir": 0.06, "Fes": 0.05, "Meknes": 0.04, "Oujda": 0.04, "Autre": 0.03}

# Jours de Ramadan dans le mois (2026) et fêtes
JOURS_RAMADAN = {2: 10, 3: 20}


def tirer_personnes(rng):
    villes = list(VILLES)
    poids = np.array([VILLES[v][0] for v in villes])
    personnes = []
    for uid in range(1, N_USERS + 1):
        ville = str(rng.choice(villes, p=poids / poids.sum()))
        _, sal_med, *_ = VILLES[ville]
        p = dict(user_id=uid, ville=ville)
        if rng.random() < 0.36:
            p["profil"] = "etudiant"
            # v5 : quelques étudiants sont parents (2 répondants sur 24 dans le formulaire)
            if rng.random() < 0.07:
                p["enfants"] = int(rng.choice([1, 2], p=[0.7, 0.3]))
                p["adultes"] = 2 if rng.random() < 0.5 else 1
            else:
                p["enfants"] = 0
                p["adultes"] = 1
            f_ville = 1.15 if ville in ("Casablanca", "Rabat") else 1.0
            # bourse (Minhaty) + aide familiale + petits boulots
            revenu = np.clip(rng.lognormal(np.log(1800), 0.5), 600, 6000) * f_ville
            p["prive"] = rng.random() < 0.08          # école supérieure privée
            if p["prive"]:
                revenu += rng.uniform(2500, 4500)      # la famille paie les frais
            r = rng.random()
            p["statut_log"] = "famille" if r < 0.50 else ("cite_u" if r < 0.56 else "locataire")
        else:
            p["profil"] = "salarie"
            p["enfants"] = int(rng.choice(5, p=[0.36, 0.20, 0.25, 0.14, 0.05]))
            p["adultes"] = 2 if p["enfants"] > 0 or rng.random() < 0.35 else 1
            if rng.random() < P_HAUT_REVENU.get(ville, 0.05):   # cadres supérieurs, libéraux
                revenu = np.clip(rng.lognormal(np.log(32000), 0.4), 18000, 90000)
            elif rng.random() < 0.07:
                # v5 : temps partiel, emploi informel ou stage, sous le SMIG (2 répondants à 1 000 DH)
                revenu = rng.uniform(1000, SMIG_NET)
            else:
                revenu = np.clip(rng.lognormal(np.log(sal_med), 0.55), SMIG_NET, 40000)
            if p["adultes"] == 2 and rng.random() < 0.35:   # deuxième revenu dans le foyer
                revenu *= rng.uniform(1.4, 1.9)
            p["prive"] = False
            if p["enfants"] == 0 and p["adultes"] == 1:
                p_famille = 0.35 if revenu < 7000 else 0.10
            else:
                p_famille = 0.03
            if rng.random() < p_famille:
                p["statut_log"] = "famille"
            else:
                p_proprio = np.clip(0.20 + (revenu - 5000) / 30000, 0.15, 0.65)
                if rng.random() < p_proprio:
                    p["statut_log"] = "proprio_credit" if rng.random() < 0.55 else "proprio"
                else:
                    p["statut_log"] = "locataire"
            p["voiture"] = rng.random() < np.clip((revenu - 5000) / 18000, 0.05, 0.85)
            p["credit_conso"] = rng.random() < 0.25
            p["ecole_privee"] = rng.random() < np.clip(0.05 + (revenu - 7000) / 25000, 0.05, 0.85)
            p["vacances"] = rng.random() < np.clip(0.25 + revenu / 30000, 0.25, 0.90)
        p["revenu_ref"] = float(revenu)
        p["loge_famille"] = int(p["statut_log"] == "famille")
        # Traits stables de la personne (dépensier, économe…)
        p["k"] = {c: rng.lognormal(0, 0.15) for c in CATS if c != "epargne"}
        personnes.append(p)
    return personnes


def depenses_mois(p, m, revenu, rng):
    """Montants en DH des 8 postes de dépense pour la personne p au mois m."""
    _, sal_med, loyer_f, chambre, ecole_priv, transp = VILLES[p["ville"]]
    d = {}
    etu = p["profil"] == "etudiant"
    personnes = p["adultes"] + p["enfants"]
    uc = 1 + 0.5 * (p["adultes"] - 1) + 0.3 * p["enfants"]

    # --- Logement (loyer ou mensualité + eau/électricité/gaz)
    st = p["statut_log"]
    if st == "famille":
        # v5 : logé par la famille = pas de loyer ni de charges (définition de loge_famille).
        # La v4 faisait participer une personne sur deux (300 à 800 DH) : le formulaire réel
        # donne un logement nul dans 98 % des mois (16 répondants logés par leur famille).
        d["logement"] = 0.0
    elif st == "cite_u":
        d["logement"] = rng.uniform(100, 200)
    elif etu:
        d["logement"] = chambre * p["k"]["logement"] + rng.uniform(100, 200)
    else:
        taille = 0.75 if personnes == 1 else 1 + 0.08 * p["enfants"]
        loyer = loyer_f * taille * (p["revenu_ref"] / sal_med) ** 0.45 * p["k"]["logement"]
        loyer = min(loyer, 0.45 * p["revenu_ref"])     # on choisit un logement qu'on peut payer
        charges = 250 + 60 * personnes
        if st == "locataire":
            d["logement"] = loyer + charges
        elif st == "proprio_credit":
            d["logement"] = 0.9 * loyer + charges
        else:
            d["logement"] = charges

    # --- Alimentation (loi d'Engel : la part baisse quand le revenu par UC monte)
    if etu:
        base = 950 * (revenu / 2000) ** 0.4 if st != "famille" else rng.uniform(300, 600)
        base *= uc                                     # v5 : étudiant parent, foyer plus grand
    else:
        base = 1650 * uc * (revenu / uc / 4000) ** 0.4
        if st == "famille":
            base *= 0.55                               # repas pris en famille
    jr = JOURS_RAMADAN.get(m, 0)
    base *= 1 + 0.30 * jr / 30                         # Ramadan : ftour, dattes, chebakia
    if m in (7, 8):
        base *= 1.05                                   # invités, MRE
    d["alimentation"] = base * p["k"]["alimentation"]
    if m == 5 and not etu and st != "famille":         # Aïd al-Adha : mouton + charbon
        d["alimentation"] += np.clip(rng.lognormal(np.log(4300), 0.25)
                                     * (revenu / 8000) ** 0.25, 3000, 10000) + rng.uniform(250, 500)

    # --- Transport
    if etu:
        t = rng.uniform(100, 300)
    elif p["voiture"]:
        t = 700 + 0.035 * revenu
    else:
        t = transp * p["adultes"]
    if not etu and p["ecole_privee"] and p["enfants"]:
        t += 150 * p["enfants"]                        # transport scolaire
    if m in (7, 8):
        t *= 1.25                                      # voyages d'été
    if m in (3, 5):
        t *= 1.15                                      # visites familiales des Aïd
    d["transport"] = min(t, 3500) * p["k"]["transport"]

    # --- École
    if etu:
        e = rng.uniform(2500, 4500) if p["prive"] else rng.uniform(30, 120)
        if m in (7, 8):
            e = 0.0
        if m == 9:
            e += rng.uniform(200, 500)                 # inscription, polycopiés
        if p["enfants"] and m not in (7, 8):           # v5 : enfants d'étudiant, école publique
            e += p["enfants"] * (rng.uniform(80, 150) + (rng.uniform(400, 900) if m == 9 else 0))
    elif p["enfants"]:
        frais = (ecole_priv * (revenu / sal_med) ** 0.3 if p["ecole_privee"]
                 else rng.uniform(80, 150))
        e = frais * p["enfants"]
        if m in (7, 8):
            e = 0.0                                    # pas de scolarité l'été
        if m == 9:
            e += p["enfants"] * (rng.uniform(400, 900) + (0.5 * frais if p["ecole_privee"] else 0))
    else:
        e = rng.uniform(100, 300) if p["user_id"] % 5 == 0 else 0.0   # formation, langues
    d["ecole"] = e * p["k"]["ecole"]

    # --- Santé (reste à charge après AMO)
    s = (rng.uniform(50, 200) + 80 * p["enfants"] if etu else 100 + 0.025 * revenu + 80 * p["enfants"])
    d["sante"] = s * p["k"]["sante"]

    # --- Communication (forfaits mobiles, internet)
    c = (rng.uniform(60, 150) if etu
         else (0 if st == "famille" or revenu < 4500 else 220) + 70 * p["adultes"])
    d["communication"] = c * (1.05 if jr else 1) * p["k"]["communication"]

    # --- Shopping (vêtements, hygiène, équipement)
    sh = (0.16 if st == "famille" else 0.12) * revenu if etu else 0.05 * revenu + 100 * personnes
    if not etu and st == "famille":
        sh += 0.05 * revenu                            # jeune actif chez ses parents
    if m == 3:
        sh *= 1.6                                      # habits de l'Aïd al-Fitr
    if m == 9:
        sh *= 1.3                                      # rentrée
    if m in (7, 8):
        sh *= 1.15
    d["shopping"] = sh * p["k"]["shopping"]

    # --- Autres (loisirs, sorties, dons, crédits)
    a = (0.06 if etu else 0.05) * revenu
    if st == "famille":
        a += 0.08 * revenu                             # sorties, cafés, voyages
    if not etu and p["credit_conso"]:
        a += 0.12 * p["revenu_ref"]
    if jr:
        a += 30 * personnes + 0.01 * revenu * jr / 30  # zakat al-fitr, sadaqa
    if m in (7, 8) and not etu and p["vacances"]:
        a += rng.uniform(0.10, 0.25) * revenu          # vacances
    if m in (7, 8) and etu:
        a *= 1.4
    d["autres"] = a * p["k"]["autres"]

    # bruit du mois
    return {c: max(0.0, v * rng.lognormal(0, 0.06)) for c, v in d.items()}


FLEXIBLES = {"shopping": 0.5, "autres": 0.6, "transport": 0.25, "alimentation": 0.2,
             "communication": 0.3, "sante": 0.2}
MOIS_EXCEPTIONNELS = (3, 5, 9)   # Aïd al-Fitr, Aïd al-Adha, rentrée


def adapter_budget(dep, revenu, m, rng):
    """Un mois ordinaire, on réduit les postes flexibles pour ne pas dépasser le revenu
    (avec une petite marge d'épargne). Les mois d'Aïd et de rentrée, le dépassement est
    accepté : l'épargne tombe à zéro (on puise dans l'épargne ou on emprunte)."""
    if m in MOIS_EXCEPTIONNELS:
        return dep
    plafond = revenu * (1 - rng.uniform(0.01, 0.10))
    exces = sum(dep.values()) - plafond
    if exces <= 0:
        return dep
    reductible = sum(dep[c] * f for c, f in FLEXIBLES.items())
    r = min(1.0, exces / reductible) if reductible else 0.0
    return {c: v * (1 - r * FLEXIBLES.get(c, 0)) for c, v in dep.items()}


def generer(seed=42):
    rng = np.random.default_rng(seed)
    lignes = []
    for p in tirer_personnes(rng):
        for m, mois in enumerate(MOIS, start=1):
            bruit = 0.015 if p["profil"] == "salarie" else 0.05
            revenu = int(round(p["revenu_ref"] * (1 + rng.normal(0, bruit)) / 50) * 50)
            dep = depenses_mois(p, m, revenu, rng)
            dep = adapter_budget(dep, revenu, m, rng)
            total = sum(dep.values())
            dep["epargne"] = max(0.0, revenu - total)
            base = max(revenu, total)
            pct = np.array([dep[c] / base * 100 for c in CATS])
            pct = np.round(pct, 1)
            pct[int(np.argmax(pct))] += round(100 - pct.sum(), 1)
            ligne = dict(user_id=p["user_id"], mois=mois, mois_num=m, salaire=revenu,
                         profil=p["profil"], enfants=p["enfants"], ville=p["ville"],
                         loge_famille=p["loge_famille"],
                         ramadan=int(m in (2, 3)), aid=int(m in (3, 5)),
                         rentree=int(m == 9), ete=int(m in (7, 8)))
            ligne.update({f"pct_{c}": round(float(v), 1) for c, v in zip(CATS, pct)})
            ligne["risque_epargne"] = int(ligne["pct_epargne"] < 5)
            lignes.append(ligne)
    return pd.DataFrame(lignes)


if __name__ == "__main__":
    sortie = sys.argv[1]
    graine = int(sys.argv[2]) if len(sys.argv) > 2 else 42
    df = generer(graine)
    df.to_csv(sortie, index=False)
    print(f"{len(df)} lignes, {df.user_id.nunique()} personnes -> {sortie}")
