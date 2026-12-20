# Offshore 2D — Suivi d'avancement (PROGRESS.md)

## Checklist globale
- [x] **Étape 1** : Socle, 5 Skills, Compte Simplifié VPN & Carte 2D Mobile/Desktop
  - [x] `SPEC.md` et `PROGRESS.md` créés
  - [x] 5 skills créés dans `.agent/skills/<nom>/SKILL.md`
  - [x] Backend FastAPI + SQLite WAL + `/api/health` + `/api/auth/{register,login,me}`
  - [x] Frontend React/Vite/Tailwind/MapLibre + `AuthGate` + layout responsive `100dvh` + `manifest.webmanifest`
  - [x] `docker-compose.yml` + `frontend/nginx.conf` + `.env.example`
  - [x] Validation Étape 1 (`pytest`, `npm run build`) + commit & push
- [x] **Étape 2** : Pipeline Météo GFS & Particules de Vent
  - [x] Client Open-Meteo GFS + cache local + fallback synthétique
  - [x] Interpolation bilinéaire spatiale + linéaire temporelle sur U/V + tests `pytest` (dont 359°/1°)
  - [x] Endpoints `/api/weather/grid` et `/api/weather/point`
  - [x] Couche particules de vent animées MapLibre + slider temporel `T+0h` à `T+120h`
  - [x] Validation Étape 2 + commit & push
- [x] **Étape 3** : Moteur Physique, Polaires & Pilotage Tactile/Desktop
  - [x] Polaires `imoca.csv` et `class40.csv`
  - [x] Moteur physique (`TWA`, `BSP`, no-go, voiles + pénalité, géodésie `pyproj`) + tests `pytest`
  - [x] Worker simulation (`time_scale`) + `TrackPoint` + projection 24h
  - [x] Compas interactif (`HDG`/`TWA`, tactile + clavier) + trace passée + projection 24h
  - [x] Validation Étape 3 + commit & push
- [x] **Étape 4** : Côtes, Échouage, Parcours & Flotte
  - [x] Traits de côte Natural Earth GeoJSON + script reproductible + `shapely`/`STRtree` segment intersection + dégagement
  - [x] Portes/bouées séquentielles, arrivée, DTF, classement
  - [x] Affichage portes, ligne d'arrivée, flotte concurrente et panneau classement
  - [x] Validation Étape 4 + commit & push
- [x] **Étape 5** : Navigation Fair-Play Avancée & Continuité Multi-Appareils
  - [x] Ordres programmés (`TIME` & `WAYPOINT`) backend (tick + projection 24h) & frontend
  - [x] `PolarChart` temps réel (courbe vent actuel, bateau, VMG près/portant)
  - [x] Sélection voile auto/manuel + `last_race_id` + re-sync `visibilitychange`/focus
  - [x] Test d'intégration `pytest` multi-appareils (2 clients indépendants même compte)
  - [x] Validation Étape 5 + commit & push
- [x] **Étape 6** : Bots, 3 Courses Préconfigurées, Finition Mobile/Desktop & Docker Final
  - [x] Bot navigateur VMG (évitement no-go zone et côtes)
  - [x] Seed idempotent 3 courses (*Sprint Manche / Bretagne*, *Transat Atlantique*, *Tour du Monde*)
  - [x] Audit responsive mobile/desktop + PWA + `README.md` complet (section VPN mobile)
  - [x] Vérification finale : `pytest` (18 passed), `npm run build` (0 erreurs TS), `docker compose build` + smoke test `/api/health` (`200 OK`) via Nginx
  - [x] Commit final & push

## Journal des décisions et blocages
- Initialisation directe sur la branche `main` (dépôt initialement vide).
- Utilisation de `bcrypt` direct + `PyJWT` (token Bearer 30 jours en `localStorage`) pour éviter les blocages de cookies `Secure`/`SameSite` sur IP VPN en HTTP.
- Couche de particules de vent isolée sur un `<canvas>` 2D synchronisé avec le viewport MapLibre (`requestAnimationFrame` hors état React pour 60 FPS fluides sur mobile et desktop).
- Générateur météo synthétique synoptique (alizés, dépressions mobiles, westerlies) utilisé comme fallback transparent si Open-Meteo est hors-ligne ou rate-limited.
- Traits de côte légers versionnés dans `backend/data/geo/coastlines.geojson` + script `backend/data/geo/fetch_coastlines.py` pour télécharger Natural Earth complet à la demande.
