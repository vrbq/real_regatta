# Offshore 2D — Spécifications Complètes

## Vision & Objectif
Application complète **Offshore 2D** : clone 2D de *Virtual Regatta Offshore*, 100 % fair-play sans pay-to-win, auto-hébergeable via Docker, **jouable sur téléphone et sur ordinateur** avec un **système de compte simplifié derrière VPN** permettant de retrouver instantanément sa partie sur n'importe quel appareil.

---

## Critères d'arrêt stricts (Definition of Done globale)
- Les 5 skills existent dans `.agent/skills/<nom>/SKILL.md`.
- Tous les tests backend `pytest` passent avec **0 échec** (interpolation météo U/V y compris passage 359°/1°, polaires, TWA/VMG, géodésie, collisions côtières, ordres programmés, bots, et continuité de partie multi-appareils / comptes simplifiés).
- Le frontend compile proprement (`npm run build` exit code 0, 0 erreur TypeScript) et utilise exclusivement des URLs relatives `/api/...` (aucun `localhost` codé en dur, compatible accès VPN sur téléphone et ordinateur).
- `docker compose build` réussit et les services démarrent avec `/api/health` retournant `200 OK` via le reverse proxy Nginx.
- Les polaires `imoca.csv` et `class40.csv` ainsi que les 3 parcours préconfigurés sont chargés et fonctionnels.
- `git status` est propre et tout est poussé sur `origin`.

---

## Exigences clés : Multi-appareils (Téléphone & Ordi) + Comptes simplifiés derrière VPN
- **Accès réseau privé / VPN** :
  - Zéro `localhost` codé en dur dans le frontend : tous les appels passent par `/api/...` (et `/ws/...` si WebSocket), proxifiés par Nginx sur le même port/hôte que le frontend (aucun problème CORS sur téléphone).
  - Authentification compatible HTTP et HTTPS : token JWT longue durée (30 jours) transmis via header `Authorization: Bearer <token>` (stocké en `localStorage`), évitant les blocages de cookies `Secure`/`SameSite` sur IP VPN en HTTP.
- **Création de compte ultra-simplifiée** :
  - Sans email, sans SMTP, sans OAuth : inscription et connexion via **Pseudo + Code PIN / mot de passe court** (4 caractères minimum, hashé côté serveur avec bcrypt/argon2).
  - Bouton « Changer de compte / Déconnexion » discret et écran d'accueil permettant de rejoindre ou reprendre sa course active en un tap.
- **Continuité de partie 100 % côté serveur** :
  - Tout l'état du joueur (courses rejointes, bateau actif, cap/TWA, voile, ordres programmés, dernière course consultée `last_race_id`) est persisté en base SQLite côté serveur et lié au `user_id`.
  - Se connecter sur téléphone puis ordinateur affiche immédiatement exactement la même partie ; changement de cap sur téléphone reflété au prochain rafraîchissement sur ordinateur (et re-sync immédiat sur `visibilitychange` / focus).
- **Ergonomie Téléphone & Ordinateur (Mobile-First + Desktop)** :
  - **Ordinateur** (`>= 768px`) : Carte plein écran avec panneau latéral/HUD complet, raccourcis clavier pour ajuster le cap (`±1°` / `±5°`), survol précis.
  - **Téléphone** (`< 768px`) : Interface tactile pensée pour le pouce — barre d'instruments compacte en haut, **tiroir inférieur repliable (bottom sheet)** pour le compas, la polaire, les ordres et le classement, zones cliquables ≥ 44×44 px, gestion propre du `100dvh` et du `touch-action` sur la carte MapLibre.
  - **PWA légère** : `manifest.webmanifest` et balises meta mobile (`apple-mobile-web-app-capable`, `theme-color`).

---

## Skills à créer dans `.agent/skills/`
1. `.agent/skills/weather-gfs-pipeline/SKILL.md`
   - Source Open-Meteo (NOAA GFS 0.25°/0.5°, gratuit sans clé) + fallback synthétique réaliste si hors-ligne/rate-limited.
   - Jamais d'appel Open-Meteo depuis le frontend ni à chaque tick bateau.
   - Téléchargement périodique (6h) d'une grille `wind_speed_10m` et `wind_direction_10m` sur la bounding box (5 jours, pas 3h), mise en cache local.
   - Conversion en composantes vectorielles `U` (Est-Ouest) et `V` (Nord-Sud) avant interpolation.
   - Interpolation bilinéaire spatiale (4 points) puis linéaire temporelle sur `U/V`, reconversion en `TWS` (nœuds) et `TWD` (degrés, 0° = Nord).
2. `.agent/skills/sailing-physics-engine/SKILL.md`
   - Polaires CSV standards (`TWA` 0°..180° en lignes, `TWS` en nœuds en colonnes, valeurs = `BSP` en nœuds).
   - Calcul `TWA` dans `[0°, 180°]` avec gestion d'amure (bâbord/tribord) pour le mode `TWA` fixe.
   - Interpolation bilinéaire dans la table de polaires + gestion *no-go zone* (vitesse fortement réduite si `TWA < angle_mini`).
   - Gestion des voiles (auto/manuel) avec pénalité configurable lors d'un changement (ex: -30 % pendant 5 min simulées).
   - Déplacement géodésique exact à chaque tick `dt * time_scale` via `pyproj` ou Haversine/Vincenty direct.
   - Tests unitaires `pytest` obligatoires pour chaque fonction mathématique.
3. `.agent/skills/geo-collision-and-routing/SKILL.md`
   - `shapely` + index spatial `STRtree` sur polygones côtiers GeoJSON (Natural Earth 50m/10m, téléchargés via script reproductible + fichier léger prêt à l'emploi).
   - Test d'intersection du **segment** `[pos_t, pos_t+1]` avec les terres.
   - Échouage : `is_grounded = true`, vitesse à `0` (ou `10 %` en mode dégagement si le cap pointe hors du polygone terrestre).
   - Classement par distance orthodromique restante (**DTF**) via les portes/bouées restantes.
4. `.agent/skills/maplibre-2d-nautical-ui/SKILL.md`
   - MapLibre GL JS (WebGL, style nautique sombre) + couche animée de particules de vent (WebGL/Canvas alimentée par grille `U/V` backend).
   - Double ergonomie Mobile (`< 768px`, bottom sheet) & Desktop (`>= 768px`, panneau latéral), `100dvh`, cibles ≥ 44px, compas tactile + clavier/souris, `manifest.webmanifest`.
   - Isolation des sources/layers MapLibre de l'état React (éviter re-renders 60 FPS).
   - Affichage : bateau joueur, trace passée, projection future 24h (météo + ordres programmés), portes/bouées, ligne d'arrivée, flotte concurrente.
   - HUD : `HDG`, `BSP`, `TWS`, `TWD`, `TWA`, voile active, classement, DTF, compas interactif (`HDG`/`TWA`), slider temporel météo (`T+0h` à `T+120h`), graphique polaire temps réel (`PolarChart` avec courbe du vent actuel et repères VMG près/portant).
5. `.agent/skills/docker-selfhost-ops/SKILL.md`
   - Déploiement via `docker compose up --build`, accessible via IP VPN (HTTP) ou reverse proxy (HTTPS).
   - Point d'entrée HTTP unique Nginx (frontend statique + proxy `/api/` -> backend:8000).
   - Volumes persistants SQLite (WAL) + cache météo, `.env.example` documenté, script de seed idempotent.

---

## Stack Technique & Architecture
- **Frontend** : React 18+, TypeScript, Vite, Tailwind CSS, MapLibre GL JS, PWA `manifest.webmanifest`.
- **Backend** : Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy, SQLite (mode WAL), `pyproj`, `shapely`, `numpy`, `httpx`, `bcrypt`, `PyJWT`, `pytest`.
- **Temps réel & Sync multi-appareils** : Polling REST léger (5–15s + re-fetch immédiat sur `visibilitychange`/focus).

### Modèle de données
- `User` : `id`, `username` (unique, insensible à la casse), `pin_hash`, `last_race_id` (nullable), `created_at`
- `Race` : `id`, `name`, `start_time`, `time_scale`, `boat_class`, `bounds_geojson`, `checkpoints_geojson`, `status`
- `Boat` : `id`, `user_id` (nullable pour bots), `is_bot`, `race_id`, `name`, `lat`, `lon`, `heading`, `mode` (`HDG` | `TWA`), `target_value`, `current_sail`, `sail_penalty_until`, `speed`, `is_grounded`, `next_checkpoint_idx`, `dtf_nm`, `last_update`, `finish_time`
- `TrackPoint` : `id`, `boat_id`, `timestamp`, `lat`, `lon`, `speed`, `tws`, `twa`, `heading`
- `ScheduledOrder` : `id`, `boat_id`, `order_type` (`TIME` | `WAYPOINT`), `execute_at`, `waypoint_lat`, `waypoint_lon`, `mode` (`HDG` | `TWA`), `target_value`, `executed`

---

## Plan des 6 Étapes
1. **Étape 1** : Socle, 5 Skills, Compte simplifié VPN (`/api/auth/*`, `/api/health`), Carte 2D Mobile/Desktop, Nginx + Docker Compose.
2. **Étape 2** : Pipeline Météo GFS Open-Meteo + fallback synthétique, interpolation U/V (`pytest`), `/api/weather/grid` & `/api/weather/point`, particules de vent sur MapLibre + slider `T+0h..T+120h`.
3. **Étape 3** : Polaires `imoca.csv` & `class40.csv`, moteur physique (`TWA`, `BSP`, no-go, voiles + pénalité, géodésie `pyproj`), worker simulation + `TrackPoint` + projection 24h, compas tactile/desktop + trace + projection.
4. **Étape 4** : Côtes Natural Earth GeoJSON + `shapely`/`STRtree` intersection de segment + dégagement, portes/bouées séquentielles, arrivée, DTF, classement, affichage flotte et parcours.
5. **Étape 5** : Ordres programmés (`TIME` & `WAYPOINT`) + intégration projection 24h, `PolarChart` avec VMG près/portant, voile auto/manuel, continuité multi-appareils (`last_race_id`, `visibilitychange`, test 2 clients `pytest`).
6. **Étape 6** : Bots navigateurs VMG, seed idempotent 3 courses (*Sprint Manche / Bretagne*, *Transat Atlantique*, *Tour du Monde*), audit responsive mobile/desktop + PWA, `README.md`, validation finale `pytest` + `npm run build` + `docker compose build` + smoke test `/api/health` via Nginx.
