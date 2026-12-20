---
name: weather-gfs-pipeline
description: Pipeline météo GFS (Open-Meteo + fallback synthétique), cache local et interpolation vectorielle U/V.
---

# Weather GFS Pipeline Skill

## Règles obligatoires
1. **Source** : API **Open-Meteo** (modèle NOAA GFS 0.25°/0.5°, gratuit sans clé API) + générateur synthétique réaliste en mode fallback si le réseau est indisponible ou rate-limited.
2. **Isolation réseau** : Ne jamais appeler Open-Meteo depuis le frontend ni dans la boucle de tick bateau.
3. **Cache périodique** : Télécharger toutes les 6h une grille `wind_speed_10m` et `wind_direction_10m` sur la bounding box de la course (5 jours = 120h, pas de 3h) et persister dans le cache local (`WEATHER_CACHE_DIR`).
4. **Représentation vectorielle U/V** : Convertir impérativement `(TWS, TWD)` en composantes `(U, V)` avant toute interpolation :
   - `TWD` est la direction *d'où vient le vent* (convention météorologique, 0° = Nord, 90° = Est).
   - Vecteur flux de vent : `u = -tws * sin(rad(twd))`, `v = -tws * cos(rad(twd))`.
   - Ne jamais interpoler linéairement sur des angles en degrés (évite les artefacts 359° -> 1°).
5. **Interpolation** :
   - Interpolation bilinéaire spatiale sur les 4 nœuds encadrants `(lat, lon)` sur `U` et `V`.
   - Interpolation linéaire temporelle entre les deux pas de 3h encadrants sur `U` et `V`.
   - Reconversion : `tws = sqrt(u^2 + v^2)`, `twd = (degrees(atan2(-u, -v)) + 360) % 360`.
6. **Tests** : Tests unitaires `pytest` obligatoires couvrant le passage 359°/1°, l'interpolation bilinéaire spatiale, temporelle et le fallback synthétique.
