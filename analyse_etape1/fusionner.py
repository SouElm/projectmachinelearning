"""Fusionne la dataset simulée (user_id 1-300) et les réponses réelles (user_id >= 1001)."""
import sys
import pandas as pd

sim, reel, sortie = sys.argv[1:4]
s, r = pd.read_csv(sim), pd.read_csv(reel)
assert list(s.columns) == list(r.columns), "colonnes différentes"
assert s.user_id.max() < 1001 <= r.user_id.min(), "plages d'identifiants qui se chevauchent"
df = pd.concat([s, r], ignore_index=True)
df.to_csv(sortie, index=False)
print(f"{len(s)} simulées + {len(r)} réelles = {len(df)} lignes -> {sortie}")
