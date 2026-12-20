# Offshore 2D — Régate Hauturière 100 % Fair-Play

Clone 2D open-source de *Virtual Regatta Offshore*, **sans pay-to-win**, auto-hébergeable en une commande Docker, jouable **sur téléphone et sur ordinateur** avec un **système de compte simplifié derrière VPN** pour retrouver instantanément sa partie sur n'importe quel appareil.

---

## Fonctionnalités clés

- **Météo GFS réelle + fallback synthétique** : récupération périodique (6h) sur Open-Meteo (NOAA GFS), cache local, interpolation bilinéaire spatiale + linéaire temporelle sur composantes vectorielles `U/V` (zéro artefact au passage 359°/1°), particule de vent animées 60 FPS sur MapLibre GL JS et slider temporel `T+0h` à `T+120h`.
- **Physique nautique & Polaires** : tables CSV réalistes (`imoca.csv`, `class40.csv`), calcul `TWA` / amure, *no-go zone*, gestion des voiles (`AUTO` / `MANUAL` : Jib, Light Jib, Code 0, Gennaker, Spi) avec pénalité de changement (`-30 %` pendant 5 min simulées), déplacement géodésique exact WGS84 (`pyproj`).
- **Côtes, Échouage & Parcours** : index spatial `shapely`/`STRtree` sur polygones côtiers GeoJSON, intersection de segment anti-téléportation, dégagement à 10 %, portes séquentielles, ligne d'arrivée, calcul DTF orthodromique et classement en direct.
- **Navigation avancée fair-play** : compas interactif tactile/clavier (`HDG` / `TWA`), graphique polaire temps réel (`PolarChart`) avec cibles VMG près/portant cliquables, trace passée, projection 24h intégrant la météo prévue et les ordres programmés (`TIME` et `WAYPOINT`).
- **3 courses préconfigurées avec bots VMG** :
  1. *Sprint Manche / Bretagne* (Class40, ×60)
  2. *Transat Atlantique* (IMOCA, ×10)
  3. *Tour du Monde (Vendée)* (IMOCA, ×1 temps réel)
- **Continuité multi-appareils & Compte simplifié VPN** :
  - Inscription/connexion en 5 secondes via **Pseudo + Code PIN** (hashé bcrypt, zéro email/SMTP).
  - Token JWT 30 jours via `Authorization: Bearer` (compatible HTTP sur IP VPN et HTTPS).
  - État complet (bateau, cap/TWA, voile, ordres, dernière course active `last_race_id`) persisté en SQLite WAL côté serveur + re-synchronisation immédiate au réveil de l'onglet (`visibilitychange` / `focus`).

---

## Version hébergée en ligne (Google Cloud Starter Tier — Gratuit)

- **Application en direct** : https://offshore-2d-34357895102.europe-west2.run.app
- **Projet GCP** : `exemplary-terminus-vm2sj` (région `europe-west2`, Starter Tier sans facturation)
- **Authentification & Données** : Google Sign-In + Firestore Enterprise (`offshore-2d-db`, `--free-tier-limited`), règles dans `firestore.rules` et schéma dans `firebase-blueprint.json`.

### Reprendre le développement sur un autre ordinateur
```bash
git clone https://github.com/vrbq/real_regatta.git
cd real_regatta
npm install && npm --prefix frontend install
npm --prefix frontend run build
npm start
```
Pour redéployer sur Cloud Run (`europe-west2`, Starter Tier) après modification :
```bash
npm --prefix frontend run build
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy offshore-2d \
  --project=exemplary-terminus-vm2sj --source . --no-build \
  --base-image=nodejs22 --run-upload --region=europe-west2 \
  --allow-unauthenticated --max=1 --no-cpu-boost \
  --labels=managed-by=antigravity --quiet
```

---

## Démarrage rapide auto-hébergé (Docker Compose / VPN)

```bash
cp .env.example .env
# (Optionnel) Modifier JWT_SECRET et APP_PORT dans .env
docker compose up --build -d
```

Vérification de santé via le reverse proxy Nginx :
```bash
curl http://localhost:8080/api/health
```

---

## Accès depuis un téléphone derrière un VPN (WireGuard / Tailscale / OpenVPN)

Offshore 2D est conçu nativement pour fonctionner sur un réseau privé / VPN sans configuration complexe :

1. **Port unique, zéro CORS** : Nginx sert le frontend React et proxifie tous les appels `/api/...` vers le backend FastAPI sur le même hôte/port (`APP_PORT`, par défaut `8080`). Aucune URL `localhost` n'est codée en dur.
2. **Connexion depuis le téléphone** :
   - Activez votre VPN (WireGuard, Tailscale, OpenVPN…).
   - Ouvrez le navigateur de votre téléphone (Safari iOS / Chrome Android) à l'adresse :
     `http://<IP-VPN-DE-VOTRE-SERVEUR>:8080` (ou votre domaine HTTPS interne).
   - Connectez-vous avec votre **Pseudo + Code PIN** : vous retrouvez immédiatement votre course active et votre bateau à l'identique de votre ordinateur.
3. **Installer sur l'écran d'accueil (PWA)** :
   - **iOS (Safari)** : bouton *Partager* → *Sur l'écran d'accueil*.
   - **Android (Chrome)** : menu `⋮` → *Ajouter à l'écran d'accueil*.
   - L'application s'ouvre plein écran (`100dvh`) avec barre d'instruments compacte en haut et tiroir tactile (bottom sheet) en bas.

---

## Développement local & Tests

### Backend (Python 3.12 / FastAPI)
```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/pytest -q
.venv/bin/uvicorn app.main:app --reload
```

### Frontend (React / Vite / TypeScript)
```bash
cd frontend
npm install
npm run dev    # Proxy automatique /api -> http://127.0.0.1:8000
npm run build  # Compilation TypeScript stricte + bundle production
```

### Mise à jour optionnelle des traits de côte Natural Earth
Un fichier léger `backend/data/geo/coastlines.geojson` est inclus par défaut. Pour télécharger la version Natural Earth 110m/50m complète :
```bash
python3 backend/data/geo/fetch_coastlines.py
```
