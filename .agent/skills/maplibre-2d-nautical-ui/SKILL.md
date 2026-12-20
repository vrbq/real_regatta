---
name: maplibre-2d-nautical-ui
description: Interface nautique 2D MapLibre GL JS, particules de vent, HUD responsive Mobile/Desktop et PWA.
---

# MapLibre 2D Nautical UI Skill

## Règles obligatoires
1. **Carte & Rendu** :
   - **MapLibre GL JS** avec style nautique sombre (océan profond, terres contrastées, graticule / repères lisibles sans clé API payante).
   - Couche animée de particules de vent (Canvas 2D / WebGL synchronisé sur le viewport MapLibre) alimentée par la grille `U/V` du backend (`/api/weather/grid`).
   - Isoler les sources/layers MapLibre et la boucle `requestAnimationFrame` des particules de l'état React pour ne jamais déclencher de re-renders React à 60 FPS.
2. **Ergonomie Mobile & Desktop (VPN-Ready)** :
   - Viewport `100dvh` (`h-dvh w-screen overflow-hidden`) pour éviter les bugs de barre d'adresse mobile.
   - **Desktop (`>= 768px`)** : carte plein écran + panneau latéral complet + raccourcis clavier (`ArrowLeft`/`ArrowRight` ±1°, `Shift` ±5°).
   - **Mobile (`< 768px`)** : barre d'instruments compacte en haut + **bottom sheet repliable** en bas pour Compas, Polaire, Ordres et Classement.
   - Zones tactiles ≥ 44×44 px (`min-h-[44px] min-w-[44px]`).
   - `manifest.webmanifest` + balises meta PWA (`apple-mobile-web-app-capable`, `theme-color`).
3. **Couches nautiques** :
   - Bateau joueur (icône orientée selon `HDG`), trace passée (`LineString`), projection future 24h (météo + ordres programmés), portes/bouées, ligne d'arrivée, flotte concurrente.
4. **HUD & Composants** :
   - Instruments : `HDG`, `BSP`, `TWS`, `TWD`, `TWA`, voile active, classement, `DTF`.
   - Compas interactif (`HDG`/`TWA`) utilisable au doigt (`±1°`, `±10°`, drag circulaire) et au clavier/souris.
   - Slider temporel météo `T+0h` à `T+120h`.
   - `PolarChart` (SVG/Canvas) : courbe polaire au vent actuel, vecteur bateau, repères VMG près et portant.
5. **Réseau** : Exclusivement des URLs relatives `/api/...` (zéro `localhost` codé en dur).
