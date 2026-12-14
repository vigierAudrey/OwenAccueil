/// <reference path="../pb_data/types.d.ts" />
// Structure de la base des applis d'Owen.
//
//  users     (parents)  comptes créés UNIQUEMENT par l'administratrice (pas d'inscription publique)
//  children  (enfants)  profils ; on ne s'y connecte jamais par mot de passe : un parent « relie »
//                       un appareil (route /api/owen/link, pb_hooks/owen.pb.js) qui reçoit alors un
//                       jeton valable 1 an, révocable.
//                       editors = parents qui choisissent les exercices, viewers = parents qui consultent.
//  saves                une sauvegarde par enfant et par appli : data (progression, écrite par
//                       l'appareil de l'enfant) et settings (réglages, écrits par un editor seulement).

const CHILD_SELF = '@request.auth.collectionName = "children" && @request.auth.id = child';
const PARENT_OF = '@request.auth.collectionName = "users" && (child.editors.id ?= @request.auth.id || child.viewers.id ?= @request.auth.id)';
const EDITOR_OF = '@request.auth.collectionName = "users" && child.editors.id ?= @request.auth.id';
const KEEP_KEYS = '@request.body.child:isset = false && @request.body.app:isset = false';

migrate(
  (app) => {
    // ── Parents ──────────────────────────────────────────────────────────────
    const users = app.findCollectionByNameOrId('users');
    users.createRule = null; // personne ne peut créer de compte (sauf l'admin)
    users.deleteRule = null;
    users.listRule = 'id = @request.auth.id';
    users.viewRule = 'id = @request.auth.id';
    users.updateRule = 'id = @request.auth.id';
    users.oauth2.enabled = false;
    app.save(users);

    // ── Enfants ──────────────────────────────────────────────────────────────
    const children = new Collection({
      type: 'auth',
      name: 'children',
      listRule: `(@request.auth.collectionName = "children" && @request.auth.id = id) || (@request.auth.collectionName = "users" && (editors.id ?= @request.auth.id || viewers.id ?= @request.auth.id))`,
      viewRule: `(@request.auth.collectionName = "children" && @request.auth.id = id) || (@request.auth.collectionName = "users" && (editors.id ?= @request.auth.id || viewers.id ?= @request.auth.id))`,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      authRule: '',
      passwordAuth: { enabled: false },
      authToken: { duration: 31536000 }, // 1 an (prolongé à chaque utilisation)
      fields: [
        { name: 'name', type: 'text', required: true, max: 40 },
        { name: 'avatar', type: 'text', max: 16 },
        { name: 'editors', type: 'relation', collectionId: users.id, maxSelect: 10 },
        { name: 'viewers', type: 'relation', collectionId: users.id, maxSelect: 10 },
      ],
    });
    app.save(children);
    // Un enfant n'a pas d'e-mail (le champ système n'existe qu'après le premier enregistrement).
    const saved = app.findCollectionByNameOrId('children');
    saved.fields.getByName('email').required = false;
    app.save(saved);

    // ── Sauvegardes ──────────────────────────────────────────────────────────
    const saves = new Collection({
      type: 'base',
      name: 'saves',
      listRule: `(${CHILD_SELF}) || (${PARENT_OF})`,
      viewRule: `(${CHILD_SELF}) || (${PARENT_OF})`,
      createRule: '@request.auth.collectionName = "children" && @request.auth.id = @request.body.child && @request.body.settings:isset = false',
      updateRule: `(${CHILD_SELF} && ${KEEP_KEYS} && @request.body.settings:isset = false) || (${EDITOR_OF} && ${KEEP_KEYS})`,
      deleteRule: null,
      fields: [
        { name: 'child', type: 'relation', collectionId: children.id, required: true, maxSelect: 1, cascadeDelete: true },
        { name: 'app', type: 'select', values: ['francais', 'maths', 'anglais'], required: true, maxSelect: 1 },
        { name: 'data', type: 'json', maxSize: 2000000 },
        { name: 'settings', type: 'json', maxSize: 200000 },
        // Numéro de version de data : un appareil qui envoie une progression basée sur une version
        // dépassée est refusé (pb_hooks/owen.pb.js), il refusionne puis renvoie. Rien ne se perd.
        { name: 'rev', type: 'number', onlyInt: true, min: 0 },
        { name: 'created', type: 'autodate', onCreate: true },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE UNIQUE INDEX idx_saves_child_app ON saves (child, app)'],
    });
    app.save(saves);

    // ── Réglages généraux ────────────────────────────────────────────────────
    const s = app.settings();
    s.meta.appName = 'Les applis d’Owen';
    s.meta.appURL = 'https://owen.blobsurf.com';
    s.meta.hideControls = false;
    // Caddy remplace X-Forwarded-For par la vraie IP du visiteur : on peut s'y fier.
    s.trustedProxy.headers = ['X-Forwarded-For'];
    // Limite le nombre d'essais (connexions, requêtes) par adresse IP.
    s.rateLimits.enabled = true;
    app.save(s);
  },
  (app) => {
    for (const name of ['saves', 'children']) {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch {}
    }
  }
);
