"""Prototype Streamlit — Gestion et analyse des dépenses personnelles (Maroc 2026).

Lancement :  streamlit run app.py
L'application appelle l'API (API_URL, par défaut http://localhost:8000). Si l'API n'est pas
lancée, elle utilise directement les modèles du dossier modeles/ (même résultat).
"""
from __future__ import annotations

import os
from datetime import datetime
from pathlib import Path

import altair as alt
import pandas as pd
import requests
import streamlit as st

import service as S

API_URL = os.getenv("API_URL", "http://localhost:8000")
HISTORIQUE = Path(__file__).resolve().parent / "donnees_utilisateur" / "historique.csv"
BLEU, ORANGE, AQUA, GRIS = "#257de0", "#f47230", "#00b894", "#9c9c9c"

st.set_page_config(page_title="Mon budget — Maroc 2026", page_icon="💰", layout="wide")


# ----------------------------------------------------------------------------- accès API
@st.cache_data(ttl=30, show_spinner=False)
def api_disponible(url: str) -> bool:
    try:
        return requests.get(f"{url}/sante", timeout=2).ok
    except requests.RequestException:
        return False


def appeler(chemin: str, donnees: dict) -> dict:
    """Appelle l'API si elle répond, sinon les modèles locaux."""
    if api_disponible(API_URL):
        r = requests.post(f"{API_URL}{chemin}", json=donnees, timeout=10)
        r.raise_for_status()
        return r.json()
    p = {k: donnees[k] for k in ("salaire", "profil", "enfants", "ville", "loge_famille")}
    if chemin == "/predire":
        return S.predire(**p, mois=donnees["mois"])
    if chemin == "/predire_annee":
        return S.predire_annee(**p)
    return S.analyser(**p, mois=donnees["mois"], depenses_dh=donnees["depenses"], budgets_dh=donnees.get("budgets"))


def dh(x: float) -> str:
    return f"{x:,.0f} DH".replace(",", " ")


# ----------------------------------------------------------------------------- profil
with st.sidebar:
    st.header("Mon profil")
    salaire = st.number_input("Revenu mensuel total (DH)", min_value=300, max_value=200000, value=6000, step=100,
                              help="Salaire + aides éventuelles (bourse, aide familiale)")
    profil = st.radio("Statut", ["salarie", "etudiant"], format_func=lambda s: "Salarié(e)" if s == "salarie" else "Étudiant(e)",
                      horizontal=True)
    enfants = st.number_input("Enfants à charge", min_value=0, max_value=10, value=2 if profil == "salarie" else 0)
    ville = st.selectbox("Ville", S.VILLES, index=S.VILLES.index("Fes"),
                         format_func=lambda v: {"Fes": "Fès", "Meknes": "Meknès", "Autre": "Autre ville"}.get(v, v))
    loge_famille = st.toggle("Je vis chez ma famille (pas de loyer)", value=False)
    mois = st.selectbox("Mois", range(1, 13), index=datetime.now().month - 1,
                        format_func=lambda m: S.MOIS[m - 1].capitalize() + (" ★" if m in S.EVENEMENTS_2026 else ""))
    st.divider()
    st.caption(("🟢 Connecté à l'API " if api_disponible(API_URL) else "🟡 API non lancée : modèles locaux ") + f"({API_URL})")

PROFIL = {"salaire": float(salaire), "profil": profil, "enfants": int(enfants), "ville": ville,
          "loge_famille": bool(loge_famille)}
conseil = appeler("/predire", PROFIL | {"mois": mois})

st.title("💰 Mon budget")
st.markdown("**Conseil de répartition du salaire et alerte épargne — Maroc 2026**")
st.caption("Répartition **typique des profils comme le vôtre**, apprise sur des données marocaines 2026 (simulées, "
           "calibrées sur le HCP et un formulaire). Indicatif : ce n'est pas un conseil financier personnalisé.")

onglets = st.tabs(["📊 Conseil du mois", "🧾 Mes dépenses et budgets", "📅 Effet du calendrier", "👥 Mon profil", "🗂️ Historique"])

# ----------------------------------------------------------------------------- 1. conseil
with onglets[0]:
    p = conseil["parts_pct"]; m = conseil["montants_dh"]
    c1, c2, c3 = st.columns(3)
    c1.metric("Revenu du mois", dh(salaire))
    c2.metric(f"Épargne typique ({p['epargne']:.1f} % du revenu)", dh(m["epargne"]))
    c3.metric("Probabilité de mois à risque", f"{conseil['probabilite_risque']:.0%}")
    if conseil["evenement"]:
        st.info(f"📅 **{S.MOIS[mois - 1].capitalize()} 2026 : {conseil['evenement']}.** Les dépenses changent ce mois-ci.")
    if conseil["alerte_epargne"]:
        st.error(f"⚠️ **Mois à risque pour l'épargne.** Pour ce profil, l'épargne passe souvent sous 5 % du revenu "
                 f"({S.MOIS[mois - 1]}). Prévoyez une réserve ou réduisez le shopping et les sorties.")
    else:
        st.success("✅ Mois sans risque particulier : une épargne d'au moins 5 % est atteignable.")
    if not conseil.get("ville_reconnue", True):
        st.warning("Ville non reconnue : la prédiction ignore l'effet de la ville.")

    tab = pd.DataFrame({"Catégorie": [S.LIBELLES[c] for c in S.CATEGORIES],
                        "Part (%)": [p[c] for c in S.CATEGORIES], "Montant (DH)": [m[c] for c in S.CATEGORIES]})
    g, d = st.columns([1.4, 1])
    with g:
        barres = alt.Chart(tab).mark_bar(cornerRadiusEnd=4, color=BLEU).encode(
            x=alt.X("Montant (DH):Q", title="DH par mois", axis=alt.Axis(format=".0f")), y=alt.Y("Catégorie:N", sort="-x", title=None),
            tooltip=["Catégorie", "Part (%)", "Montant (DH)"])
        texte = barres.mark_text(align="left", dx=4, color="#555").encode(text=alt.Text("Montant (DH):Q", format=".0f"))
        st.altair_chart((barres + texte).properties(height=320, title="Répartition conseillée en DH"), width="stretch")
    with d:
        st.dataframe(tab, hide_index=True, width="stretch",
                     column_config={"Part (%)": st.column_config.NumberColumn(format="%.1f %%"),
                                    "Montant (DH)": st.column_config.NumberColumn(format="%d DH")})

# ----------------------------------------------------------------------------- 2. dépenses
with onglets[1]:
    st.subheader(f"Mes dépenses réelles — {S.MOIS[mois - 1]} 2026")
    st.caption("Saisissez vos dépenses du mois et, si vous voulez, un budget par catégorie. L'épargne réelle = revenu − dépenses.")
    cle = f"saisie_{mois}_{salaire}_{profil}_{enfants}_{ville}_{loge_famille}"
    if cle not in st.session_state:
        st.session_state[cle] = pd.DataFrame({
            "Catégorie": [S.LIBELLES[c] for c in S.CATEGORIES],
            "Dépense réelle (DH)": [0.0 if c == "epargne" else float(conseil["montants_dh"][c]) for c in S.CATEGORIES],
            "Budget (DH)": [float(conseil["montants_dh"][c]) for c in S.CATEGORIES]})
    saisie = st.data_editor(st.session_state[cle], hide_index=True, width="stretch", key=f"ed_{cle}",
                            disabled=["Catégorie"],
                            column_config={"Dépense réelle (DH)": st.column_config.NumberColumn(min_value=0, step=50, format="%d"),
                                           "Budget (DH)": st.column_config.NumberColumn(min_value=0, step=50, format="%d",
                                                                                        help="Pour l'épargne : objectif du mois")})
    st.caption("La ligne Épargne de la colonne « Dépense réelle » est ignorée : elle est calculée automatiquement.")
    dep = {c: float(saisie.loc[i, "Dépense réelle (DH)"] or 0) for i, c in enumerate(S.CATEGORIES) if c != "epargne"}
    bud = {c: float(saisie.loc[i, "Budget (DH)"] or 0) for i, c in enumerate(S.CATEGORIES)}
    an = appeler("/analyser", PROFIL | {"mois": mois, "depenses": dep, "budgets": bud})

    c1, c2, c3 = st.columns(3)
    c1.metric("Total des dépenses", dh(an["total_depenses_dh"]))
    c2.metric(f"Épargne réelle ({an['epargne_reelle_pct']:.1f} % du revenu)", dh(an["epargne_reelle_dh"]))
    depasses = [l["libelle"] for l in an["detail"] if l.get("budget_depasse")]
    c3.metric("Budgets dépassés", len(depasses))
    if an["depassement_salaire"]:
        st.error("🚨 Vos dépenses dépassent votre revenu ce mois-ci.")
    elif an["mois_a_risque_reel"]:
        st.warning(f"⚠️ Épargne réelle sous 5 % du revenu ({an['epargne_reelle_pct']:.1f} %).")
    else:
        st.success(f"✅ Épargne réelle de {an['epargne_reelle_pct']:.1f} % du revenu.")
    if depasses:
        st.warning("Budget dépassé pour : " + ", ".join(depasses))

    det = pd.DataFrame(an["detail"])
    long = pd.concat([det.assign(Série="Réel", DH=det.reel_dh), det.assign(Série="Conseillé", DH=det.conseille_dh)])
    graph = alt.Chart(long).mark_bar(cornerRadiusEnd=3).encode(
        y=alt.Y("libelle:N", title=None, sort=[S.LIBELLES[c] for c in S.CATEGORIES]),
        yOffset=alt.YOffset("Série:N", sort=["Réel", "Conseillé"]),
        x=alt.X("DH:Q", title="DH"),
        color=alt.Color("Série:N", scale=alt.Scale(domain=["Réel", "Conseillé"], range=[ORANGE, BLEU]), legend=alt.Legend(orient="top")),
        tooltip=["libelle", "Série", "DH"]).properties(height=380, title="Réel contre conseillé")
    g, d = st.columns([1.3, 1])
    g.altair_chart(graph, width="stretch")
    vue = det[["libelle", "reel_dh", "conseille_dh", "ecart_dh", "budget_dh"]].rename(columns={
        "libelle": "Catégorie", "reel_dh": "Réel", "conseille_dh": "Conseillé", "ecart_dh": "Écart", "budget_dh": "Budget"})
    vue["Statut"] = ["⚠️ dépassé" if l.get("budget_depasse") else ("✅" if l["categorie"] != "epargne" or l.get("objectif_epargne_atteint") else "⚠️ objectif non atteint")
                     for l in an["detail"]]
    d.dataframe(vue, hide_index=True, width="stretch")

    if st.button("💾 Enregistrer ce mois dans mon historique", type="primary"):
        HISTORIQUE.parent.mkdir(exist_ok=True)
        ligne = {"enregistre_le": datetime.now().isoformat(timespec="seconds"), "mois": mois, "nom_mois": S.MOIS[mois - 1]} | \
                {k: v for k, v in PROFIL.items()} | {f"reel_{c}": l["reel_dh"] for c, l in zip(S.CATEGORIES, an["detail"])} | \
                {f"conseille_{c}": conseil["montants_dh"][c] for c in S.CATEGORIES} | \
                {f"budget_{c}": bud[c] for c in S.CATEGORIES} | {"epargne_reelle_pct": an["epargne_reelle_pct"]}
        hist = pd.read_csv(HISTORIQUE) if HISTORIQUE.exists() else pd.DataFrame()
        pd.concat([hist, pd.DataFrame([ligne])], ignore_index=True).to_csv(HISTORIQUE, index=False)
        st.toast("Mois enregistré ✅")

# ----------------------------------------------------------------------------- 3. calendrier
with onglets[2]:
    annee = appeler("/predire_annee", PROFIL)["mois"]
    COURTS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."]
    df_a = pd.DataFrame([{"Mois": COURTS[x["mois"] - 1], "n": x["mois"], "Risque (%)": 100 * x["probabilite_risque"],
                          "Événement": x["evenement"] or "—", **{S.LIBELLES[c]: x["montants_dh"][c] for c in S.CATEGORIES}}
                         for x in annee])
    ordre_mois = list(df_a["Mois"])
    st.subheader("Effet du Ramadan, de l'Aïd, de la rentrée et de l'été sur votre budget")
    risque = alt.Chart(df_a).mark_bar(cornerRadiusEnd=4).encode(
        x=alt.X("Mois:N", sort=ordre_mois, title=None, axis=alt.Axis(labelAngle=0)),
        y=alt.Y("Risque (%):Q", title="probabilité (%)", scale=alt.Scale(domain=[0, 100])),
        color=alt.condition(alt.datum["Risque (%)"] >= 50, alt.value(ORANGE), alt.value(BLEU)),
        tooltip=["Mois", "Événement", alt.Tooltip("Risque (%):Q", format=".0f")])
    seuil = alt.Chart(pd.DataFrame({"y": [50]})).mark_rule(strokeDash=[4, 4], color="#333").encode(y=alt.Y("y:Q", title=None))
    st.altair_chart((risque + seuil).properties(height=240, title="Probabilité que le mois soit à risque (orange : alerte)"),
                    width="stretch")
    postes = ["Alimentation", "Shopping", "École", "Épargne"]
    long = df_a.melt(id_vars=["Mois", "Événement"], value_vars=postes, var_name="Poste", value_name="DH")
    lignes = alt.Chart(long).mark_line(point=alt.OverlayMarkDef(size=60), strokeWidth=2).encode(
        x=alt.X("Mois:N", sort=ordre_mois, title=None, axis=alt.Axis(labelAngle=0)), y=alt.Y("DH:Q", axis=alt.Axis(format=".0f")),
        color=alt.Color("Poste:N", scale=alt.Scale(domain=postes, range=[BLEU, ORANGE, AQUA, "#f2a600"]), legend=alt.Legend(orient="top")),
        tooltip=["Mois", "Poste", alt.Tooltip("DH:Q", format=".0f"), "Événement"])
    st.altair_chart(lignes.properties(height=300, title="Montants conseillés des postes qui varient le plus (DH)"),
                    width="stretch")
    st.dataframe(df_a[df_a["Événement"] != "—"][["Mois", "Événement", "Risque (%)", "Alimentation", "Shopping", "École", "Épargne"]],
                 hide_index=True, width="stretch", column_config={"Risque (%)": st.column_config.NumberColumn(format="%.0f %%")})

# ----------------------------------------------------------------------------- 4. profil K-Means
with onglets[3]:
    g = conseil["groupe"]
    st.subheader(f"Votre budget ressemble au profil : {g['nom']}")
    st.write(g["description"])
    st.caption(f"Profil estimé à partir de vos caractéristiques ({g['source']}). "
               "Il devient plus fiable quand vous saisissez vos dépenses réelles (onglet 🧾).")
    if "an" in locals():
        gr = an["groupe_selon_depenses"]
        if gr["nom"] != g["nom"]:
            st.info(f"D'après les dépenses saisies, votre comportement ressemble plutôt au profil **{gr['nom']}**.")
    st.metric("Mois à risque dans ce profil", f"{g['taux_mois_a_risque']:.0%}")
    comp = pd.DataFrame({"Catégorie": [S.LIBELLES[c] for c in S.CATEGORIES],
                         "Votre conseil (%)": [conseil["parts_pct"][c] for c in S.CATEGORIES],
                         "Moyenne du profil (%)": [g["parts_moyennes_pct"][c] for c in S.CATEGORIES]})
    st.dataframe(comp, hide_index=True, width="stretch")
    with st.expander("Les 4 profils"):
        _, _, _, _, fiches = S.modeles()
        for f in fiches["groupes"].values():
            st.markdown(f"**{f['nom']}** — {f['description']} *(mois à risque : {f['taux_mois_a_risque']:.0%})*")

# ----------------------------------------------------------------------------- 5. historique
with onglets[4]:
    if HISTORIQUE.exists():
        hist = pd.read_csv(HISTORIQUE)
        st.dataframe(hist[["enregistre_le", "nom_mois", "salaire", "epargne_reelle_pct"] +
                          [f"reel_{c}" for c in S.CATEGORIES]], hide_index=True, width="stretch")
        st.altair_chart(alt.Chart(hist).mark_line(point=True, color=BLEU).encode(
            x=alt.X("enregistre_le:N", title="enregistrement"), y=alt.Y("epargne_reelle_pct:Q", title="épargne réelle (%)"),
            tooltip=["nom_mois", "epargne_reelle_pct"]).properties(height=220), width="stretch")
        c1, c2 = st.columns(2)
        c1.download_button("⬇️ Télécharger l'historique (CSV)", hist.to_csv(index=False).encode("utf-8"), "historique.csv")
        if c2.button("🗑️ Effacer l'historique"):
            HISTORIQUE.unlink(); st.rerun()
    else:
        st.info("Aucun mois enregistré. Saisissez vos dépenses dans l'onglet 🧾 puis cliquez sur « Enregistrer ce mois ».")
