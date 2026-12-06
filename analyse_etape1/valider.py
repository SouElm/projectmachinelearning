"""Contrôles de qualité et comparaison simulé / réel / HCP."""
import sys
import pandas as pd

pd.set_option("display.width", 250)
pd.set_option("display.max_columns", 30)
s = pd.read_csv(sys.argv[1]); r = pd.read_csv(sys.argv[2])
P = [c for c in s if c.startswith("pct_")]
for nom, d in (("simulé", s), ("réel", r)):
    print(nom, d.shape, "NA", d.isna().sum().sum(), "doublons", d.duplicated(["user_id", "mois"]).sum(),
          "somme≠100", ((d[P].sum(axis=1) - 100).abs() > 0.05).sum(), "négatifs", (d[P] < 0).sum().sum(),
          "risque incohérent", ((d.pct_epargne < 5).astype(int) != d.risque_epargne).sum())
print("risque", s.risque_epargne.mean().round(3), "| salaire quantiles", s.salaire.quantile([0, .1, .5, .9, 1]).round(0).tolist(),
      "| personnes >30000", s[s.salaire > 30000].user_id.nunique())
c = s[P].drop(columns="pct_epargne"); c = c.div(c.sum(axis=1), axis=0) * 100
print("structure consommation simulée (hors épargne)", c.mean().round(1).to_dict())
print(pd.concat({"sim": s.groupby("profil")[P + ["risque_epargne"]].mean(),
                 "reel": r.groupby("profil")[P + ["risque_epargne"]].mean()}).round(1).T)
b = pd.cut(s.salaire, [0, 2000, 3500, 6000, 10000, 20000, 40000, 1e6])
print(s.groupby(b, observed=True).agg(n=("salaire", "size"), epargne=("pct_epargne", "mean"),
      alim=("pct_alimentation", "mean"), logement=("pct_logement", "mean"), risque=("risque_epargne", "mean")).round(2))
print(s.groupby("mois_num")[["pct_alimentation", "pct_shopping", "pct_ecole", "pct_autres", "pct_epargne", "risque_epargne"]].mean().round(1).T)
print(s.groupby("ville")[["salaire", "pct_logement", "pct_transport", "pct_epargne"]].mean().round(1).T)
print(s.groupby(["profil", "loge_famille"])[["pct_logement", "pct_alimentation", "pct_epargne"]].mean().round(1))
