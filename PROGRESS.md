# Offshore 2D — Suivi d'avancement (PROGRESS.md)

## Checklist globale
- [x] **Étape 1** : Socle, 5 Skills, Compte Simplifié VPN & Carte 2D Mobile/Desktop
  - [x] `SPEC.md` et `PROGRESS.md` créés
  - [x] 5 skills créés dans `.agent/skills/<nom>/SKILL.md`
  - [x] Backend FastAPI + SQLite WAL + `/api/health` + `/api/auth/{register,login,me}`
  - [x] Frontend React/Vite/Tailwind/MapLibre + `AuthGate` + layout responsive `100dvh` + `manifest.webmanifest`
  - [x] `docker-compose.yml` + `frontend/nginx.conf` + `.env.example`
  - [x] Validation Étape 1 (`pytest`, `npm run build`) + commit & push
- [ ] **Étape 2** : Pipeline Météo GFS & Particules de Vent
  - [ ] Client Open-Meteo GFS + cache local + fallback synthétique
  - [ ] Interpolation bilinéaire spatiale + linéaire temporelle sur U/V + tests `pytest` (dont 359°/1°)
  - [ ] Endpoints `/api/weather/grid` et `/api/weather/point`
  - [ ] Couche particules de vent animées MapLibre + slider temporel `T+0h` à `T+120h`
  - [ ] Validation Étape 2 + commit & push
- [ ] **Étape 3** : Moteur Physique, Polaires & Pilotage Tactile/Desktop
  - [ ] Polaires `imoca.csv` et `class40.csv`
  - [ ] Moteur physique (`TWA`, `BSP`, no-go, voiles + pénalité, géodésie `pyproj`) + tests `pytest`
  - [ ] Worker simulation (`time_scale`) + `TrackPoint` + projection 24h
  - [ ] Compas interactif (`HDG`/`TWA`, tactile + clavier) + trace passée + projection 24h
  - [ ] Validation Étape 3 + commit & push
- [ ] **Étape 4** : Côtes, Échouage, Parcours & Flotte
  - [ ] Traits de côte Natural Earth GeoJSON + script reproductible + `shapely`/`STRtree` segment intersection + dégagement
  - [ ] Portes/bouées séquentielles, arrivée, DTF, classement
  - [ ] Affichage portes, ligne d'arrivée, flotte concurrente et panneau classement
  - [ ] Validation Étape 4 + commit & push
- [ ] **Étape 5** : Navigation Fair-Play Avancée & Continuité Multi-Appareils
  - [ ] Ordres programmés (`TIME` & `WAYPOINT`) backend (tick + projection 24h) & frontend
  - [ ] `PolarChart` temps réel (courbe vent actuel, bateau, VMG près/portant)
  - [ ] Sélection voile auto/manuel + `last_race_id` + re-sync `visibilitychange`/focus
  - [ ] Test d'intégration `pytest` multi-appareils (2 clients indépendants même compte)
  - [ ] Validation Étape 5 + commit & push
- [ ] **Étape 6** : Bots, 3 Courses Préconfigurées, Finition Mobile/Desktop & Docker Final
  - [ ] Bot navigateur VMG (évitement no-go zone)
  - [ ] Seed idempotent 3 courses (*Sprint Manche / Bretagne*, *Transat Atlantique*, *Tour du Monde*)
  - [ ] Audit responsive mobile/desktop + PWA + `README.md` complet (section VPN mobile)
  - [ ] Vérification finale : `pytest`, `npm run build`, `docker compose build`, smoke test `/api/health` via Nginx
  - [ ] Commit final & push

## Journal des décisions et blocages
- Initialisation du projet dans `/home/antigravity/vrbq/real_regatta`.
