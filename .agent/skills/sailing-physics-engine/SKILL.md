---
name: sailing-physics-engine
description: Moteur physique nautique, polaires CSV, calcul TWA/VMG, gestion des voiles et géodésie exacte.
---

# Sailing Physics Engine Skill

## Règles obligatoires
1. **Polaires CSV** : Format standard (`TWA` 0°..180° en lignes, `TWS` en nœuds en colonnes, valeurs = vitesse bateau `BSP` en nœuds). Classes fournies : `imoca.csv` et `class40.csv`.
2. **Calcul TWA & Amure** :
   - `signed_twa = ((hdg - twd + 540) % 360) - 180` dans `[-180°, +180°]` (positif = tribord amure / vent venant de droite si convention, ou signe cohérent conservé).
   - `abs_twa = abs(signed_twa)` dans `[0°, 180°]`.
   - En mode `TWA` fixe : le cap `HDG = (twd + target_twa) % 360` suit les rotations du vent en conservant l'amure.
3. **Interpolation polaire & No-Go Zone** :
   - Interpolation bilinéaire sur `(abs_twa, tws)` dans la table polaire.
   - Si `abs_twa < min_twa` (ex: 32°), appliquer un facteur de perte de vitesse (*no-go zone*, vitesse fortement réduite vers 0–15 %).
   - Calcul VMG : `VMG = bsp * cos(rad(twa))`, détection des angles VMG optimaux au près (max VMG) et au portant (min VMG / max -VMG).
4. **Voiles & Pénalité** :
   - Sélection automatique (meilleure voile selon TWA/TWS : Jib, Light Jib, Code 0, Gennaker, Spi) ou manuelle.
   - Changement de voile applique une pénalité configurable (`-30 %` sur la vitesse pendant 5 minutes simulées).
5. **Déplacement géodésique exact** :
   - Utiliser `pyproj.Geod(ellps="WGS84")` (méthode `fwd` / `inv`) pour déplacer le bateau de `distance_m = bsp * 1852 * (dt_sim_seconds / 3600)` selon le cap `HDG`.
   - Jamais d'addition naïve en degrés lat/lon.
6. **Tests** : Tests `pytest` obligatoires pour chaque fonction mathématique (TWA, polaires, VMG, pénalité voile, géodésie).
