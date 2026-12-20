---
name: geo-collision-and-routing
description: Détection de collisions côtières par segment (shapely/STRtree), échouage/dégagement, portes et calcul DTF.
---

# Geo Collision and Routing Skill

## Règles obligatoires
1. **Données côtières** : Polygones côtiers GeoJSON (Natural Earth 50m/10m), téléchargeables via un script reproductible (`backend/data/geo/fetch_coastlines.py`) avec un fichier léger prêt à l'emploi versionné dans le dépôt.
2. **Indexation spatiale** : Charger les polygones dans un `shapely.STRtree` au démarrage pour des requêtes O(log N).
3. **Test d'intersection par segment** :
   - À chaque déplacement `[pos_t, pos_t+1]`, construire un `LineString([(lon1, lat1), (lon2, lat2)])` et tester l'intersection avec les polygones candidats du `STRtree`.
   - Empêche de sauter par-dessus une île ou une presqu'île en mode temps accéléré (`time_scale > 1`).
4. **Échouage & Dégagement** :
   - En cas d'intersection : `is_grounded = True`, position bloquée avant la côte, vitesse = `0`.
   - Si le bateau est déjà échoué et que son nouveau cap pointe hors du polygone terrestre (segment de dégagement libre), autoriser une sortie à vitesse réduite (`10 %` de la BSP) jusqu'à retrouver l'eau libre, puis `is_grounded = False`.
5. **Parcours, Portes & DTF** :
   - Parcours composé de portes/bouées séquentielles + ligne d'arrivée.
   - Franchissement validé par intersection de segment avec la porte ou passage dans le rayon de la marque.
   - **DTF (Distance To Finish)** : somme des distances orthodromiques (`pyproj.Geod.inv`, converties en milles nautiques `/ 1852`) depuis la position du bateau vers la prochaine porte puis jusqu'à la ligne d'arrivée.
   - Classement trié par : arrivés d'abord (`finish_time` croissant), puis par `next_checkpoint_idx` décroissant et `dtf_nm` croissant.
