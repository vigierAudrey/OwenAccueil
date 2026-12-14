# Les applis d'Owen — accueil et serveur

Porte d'entrée commune des 3 applis d'Owen (7 ans, CE1) : **FrancaisOwen**, **MathsOwen**,
**AnglaisOwen** (dépôts séparés dans `../`). Mêmes principes que les applis : public enfant,
tutoiement, typographie française, gros éléments tactiles, aucune dépendance ni build,
jamais d'`innerHTML` (utiliser `h()` de `www/js/dom.js`).

## Adresse et hébergement

- En ligne : **https://owen.blobsurf.com/** (accueil) et `/FrancaisOwen/`, `/MathsOwen/`, `/AnglaisOwen/`.
- Serveur Hetzner (`ssh blob-vps`), dossier **`~/owen-app/`** = clone de ce dépôt.
  Les 3 applis y sont clonées dans `www/<App>/` (ignorées par Git ici).
- **PocketBase** (conteneur `owen-pocketbase`, `deploy/`) sert `www/` et gérera comptes et progression.
  Base dans `~/owen-app/pb_data/` (jamais dans Git). Admin : https://owen.blobsurf.com/_/
- **Caddy** de la stack Blob (conteneur `blobconnect-vps-caddy-1`) : la config est
  `deploy/owen.caddy`, copiée dans `~/arcadia-app/deploy/caddy/` (voir l'en-tête du fichier).
  Ne jamais modifier le dépôt Blob ni ArcadiA.
- DNS : Cloudflare, enregistrement A `owen` → 46.224.144.57, **DNS only** (nuage gris).

## Déploiement : `git push` suffit

`deploy/update.sh` tourne par cron toutes les 2 minutes sur le serveur : il aligne ce dépôt et
les 3 applis sur `origin/main` (journal : `~/owen-app/logs/update.log`).
- Modifier une appli → incrémenter `VERSION` dans son `sw.js` → push → en ligne en ≤ 2 min.
- Les applis installées se mettent à jour seules à l'ouverture (`js/core/update.js` de chaque
  appli, identique dans les 3 : recharge seulement sur un écran de menu).
- Modifier l'accueil (`www/`) → incrémenter `VERSION` dans `www/sw.js`.
- Modifier `deploy/owen.caddy` ou `deploy/docker-compose.yml` : le pull ne suffit pas, il faut
  recopier/valider/recharger Caddy ou `docker compose up -d --build` (commandes en tête des fichiers).

## Sauvegardes locales

Même origine pour tout : chaque appli a sa clé localStorage (`francaisowen`, `mathsowen`,
`anglaisowen`). Ne jamais réutiliser une de ces clés ailleurs. L'accueil les lit (étoiles, série).

## Feuille de route

1. **(fait)** Hébergement sur le serveur, accueil commun, mise à jour automatique.
2. Comptes (parents, profil enfant avec code simple) et synchronisation de la progression.
3. Réglages des exercices partagés entre appareils, suivi des 3 matières dans un espace parents commun.
