"""Transforme les réponses Google Forms en lignes (personne, mois) au format de la dataset.

Règles de lecture des colonnes « changement » (validées avec l'équipe) :
- case vide (ou bloc entièrement vide) -> même montant que le mois normal ;
- valeur signée (+/-)  -> montant du mois normal + variation ;
- valeur sans signe    -> nouveau montant total du poste ;
- si la personne a utilisé des signes dans un bloc, ses valeurs sans signe de ce
  bloc sont lues comme des variations (ex. « 0 » = pas de changement).
Blocs (hypothèse, ordre du formulaire) : mois normal -> novembre,
bloc 1 -> Ramadan (février), bloc 2 -> Aïd (mai), bloc 3 -> rentrée (septembre).
"""
import sys
import numpy as np
import pandas as pd

CATS = ["alimentation", "logement", "transport", "ecole", "sante",
        "communication", "shopping", "epargne", "autres"]
BLOCS = [("novembre", 11, 5), ("fevrier", 2, 14), ("mai", 5, 23), ("septembre", 9, 32)]
VILLES = {"Fès": "Fes", "Meknès": "Meknes", "Autre ville": "Autre"}
RATIO_MIN, RATIO_MAX = 0.3, 2.0   # total déclaré / revenu acceptable


def lire_bloc(base, brut):
    """Renvoie les 9 montants d'un bloc à partir des montants du mois normal."""
    textes = ["" if pd.isna(v) else str(v).strip() for v in brut]
    signe_utilise = any(t[:1] in "+-" and t not in ("", "-") for t in textes)
    sortie = []
    for b, t in zip(base, textes):
        if t == "":
            sortie.append(b)
        elif t[0] in "+-" or signe_utilise:
            sortie.append(b + float(t))
        else:
            sortie.append(float(t))
    return [max(0.0, v) for v in sortie]


def calendrier(m):
    return dict(ramadan=int(m in (2, 3)), aid=int(m in (3, 5)),
                rentree=int(m == 9), ete=int(m in (7, 8)))


def main(src, dst, journal):
    raw = pd.read_csv(src, header=None, skiprows=1, dtype=str)
    lignes, rejets = [], []
    for i, r in raw.iterrows():
        uid = 1001 + i
        revenu = float(r[4])
        profil = "etudiant" if r[1].startswith("Étudiant") else "salarie"
        ville = VILLES.get(r[2], r[2])
        enfants = int(r[3])
        base = [float(x) if str(x).strip() not in ("", "nan") else 0.0 for x in r[5:14]]
        loge_famille = int(base[1] == 0)
        if revenu <= 0:
            rejets.append((uid, "tous", f"revenu = {revenu:.0f} DH"))
            continue
        for mois, mnum, col in BLOCS:
            brut = r[col:col + 9].tolist()
            montants = base if mnum == 11 else lire_bloc(base, brut)
            total = sum(montants)
            ratio = total / revenu
            if total == 0 or not RATIO_MIN <= ratio <= RATIO_MAX:
                rejets.append((uid, mois, f"total déclaré {total:.0f} DH pour revenu {revenu:.0f} DH (ratio {ratio:.2f})"))
                continue
            pct = np.round(np.array(montants) / total * 100, 1)
            pct[int(np.argmax(pct))] += round(100 - pct.sum(), 1)   # somme exacte = 100
            ligne = dict(user_id=uid, mois=mois, mois_num=mnum, salaire=int(revenu), profil=profil,
                         enfants=enfants, ville=ville, loge_famille=loge_famille, **calendrier(mnum))
            ligne.update({f"pct_{c}": round(float(p), 1) for c, p in zip(CATS, pct)})
            ligne["risque_epargne"] = int(ligne["pct_epargne"] < 5)
            lignes.append(ligne)
    df = pd.DataFrame(lignes)
    df.to_csv(dst, index=False)
    pd.DataFrame(rejets, columns=["user_id", "mois", "motif"]).to_csv(journal, index=False)
    print(f"{len(raw)} réponses -> {df.user_id.nunique()} personnes, {len(df)} lignes ; {len(rejets)} rejets")


if __name__ == "__main__":
    main(*sys.argv[1:4])
