---
name: docker-selfhost-ops
description: Conteneurisation Docker Compose, reverse proxy Nginx mono-port VPN-friendly et persistance SQLite WAL.
---

# Docker Self-Host Ops Skill

## Règles obligatoires
1. **Point d'entrée unique** :
   - Le conteneur `frontend` (Nginx) sert le bundle Vite statique sur `/` et proxifie `/api/` vers `http://backend:8000/api/` (avec headers `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`).
   - Un seul port exposé par défaut (`APP_PORT=8080:80`) : zéro problème CORS, accès direct depuis un téléphone ou ordinateur sur le VPN via `http://<ip-vpn>:8080` ou derrière un reverse proxy HTTPS.
2. **Persistance** :
   - Volume nommé Docker pour SQLite en mode WAL (`/data/offshore.db`).
   - Volume nommé Docker pour le cache météo (`/data/weather_cache`).
3. **Configuration** :
   - Fichier `.env.example` documenté (`APP_PORT`, `JWT_SECRET`, `SIM_TICK_SECONDS`, `WEATHER_REFRESH_HOURS`, etc.).
   - Script de seed idempotent exécuté automatiquement au démarrage du backend (crée les 3 courses et les bots si absents).
4. **Santé & Smoke Tests** :
   - Endpoint `/api/health` retournant `200 OK` + état DB/météo.
   - Validation obligatoire : `docker compose build` + démarrage des conteneurs + `curl -f http://localhost:<port>/api/health` passant par Nginx.
