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

## Comptes et synchronisation (étape 2)

- Base (`pb_migrations/`) : `users` = parents (**aucune inscription publique**, comptes créés dans
  l'admin), `children` = profils (pas de connexion par mot de passe ; `editors` modifient les
  réglages, `viewers` consultent), `saves` = une sauvegarde par enfant et par appli
  (`data` = progression, `settings` = réglages, `rev` = version).
- Décision : la maman est **editor**, le papa **viewer** (lecture seule).
- `pb_hooks/owen.pb.js` : `POST /api/owen/link` (un parent relie l'appareil → jeton enfant 1 an),
  `POST /api/owen/revoke` (editor : déconnecte tous les appareils), contrôle de version `rev`
  dans une transaction (deux envois simultanés : le second reçoit 409 et refusionne).
- Côté applis : `js/core/sync.js` (identique dans les 3) — fusion à 3 voies, réglages imposés
  par le serveur sauf parent editor connecté, synchro seulement sur un écran de menu.
  Le service worker des applis ne doit **jamais** mettre `/api/` en cache.
- Accueil : relier l'appareil, espace parents commun (résumé des 3 matières, délier,
  déconnecter tous les appareils).
- Importer des exports : `tools/import-saves.py` (voir son en-tête ; identifiants superuser en
  variables d'environnement).
- Tests : `node tools/sync-test.mjs` (fusion) et `tools/local/` (PocketBase local, règles,
  concurrence, deux appareils dans Chromium) — voir l'en-tête de `tools/local/run.sh`.
- Une migration ou un hook modifié : après le pull, `docker restart owen-pocketbase` sur le serveur.

## Sauvegardes locales

Même origine pour tout : chaque appli a sa clé localStorage (`francaisowen`, `mathsowen`,
`anglaisowen`). Ne jamais réutiliser une de ces clés ailleurs. L'accueil les lit (étoiles, série).

## Feuille de route

1. **(fait)** Hébergement sur le serveur, accueil commun, mise à jour automatique.
2. **(fait)** Comptes parents, appareils reliés au profil d'Owen, synchronisation de la progression
   et des réglages, espace parents commun.
3. À venir : enregistrements de voix du parent synchronisés (aujourd'hui locaux, IndexedDB),
   plusieurs enfants, sauvegarde automatique de `pb_data`.
