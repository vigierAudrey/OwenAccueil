/// <reference path="../pb_data/types.d.ts" />
// Routes propres aux applis d'Owen.

// Relier un appareil au profil d'un enfant : un parent connecté (editor ou viewer de l'enfant)
// reçoit un jeton au nom de l'enfant, que l'appareil garde. Le parent n'y reste pas connecté :
// l'enfant n'a donc jamais accès au compte du parent.
routerAdd(
  'POST',
  '/api/owen/link',
  (e) => {
    const id = String(e.requestInfo().body.child || '');
    let child;
    try {
      child = e.app.findRecordById('children', id);
    } catch {
      throw new NotFoundError('Profil introuvable.');
    }
    const uid = e.auth.id;
    if (!child.getStringSlice('editors').includes(uid) && !child.getStringSlice('viewers').includes(uid)) {
      throw new ForbiddenError('Ce profil n’est pas relié à ton compte.');
    }
    return e.json(200, {
      token: child.newAuthToken(),
      child: { id: child.id, name: child.getString('name'), avatar: child.getString('avatar') },
    });
  },
  $apis.requireAuth('users')
);

// Déconnecter tous les appareils d'un enfant (téléphone perdu…) : réservé aux editors.
routerAdd(
  'POST',
  '/api/owen/revoke',
  (e) => {
    const id = String(e.requestInfo().body.child || '');
    let child;
    try {
      child = e.app.findRecordById('children', id);
    } catch {
      throw new NotFoundError('Profil introuvable.');
    }
    if (!child.getStringSlice('editors').includes(e.auth.id)) {
      throw new ForbiddenError('Seul un parent qui gère les réglages peut faire ça.');
    }
    child.refreshTokenKey();
    e.app.save(child);
    return e.json(200, { ok: true });
  },
  $apis.requireAuth('users')
);

// Deux appareils qui envoient en même temps : le second, basé sur une version dépassée, est refusé
// (409) et refusionne. Toute modification de data doit incrémenter rev de 1.
// Vérification + écriture dans une même transaction : les écritures de PocketBase passent par une
// seule connexion, donc deux envois simultanés ne peuvent pas lire la même version.
onRecordUpdateRequest((e) => {
  if (e.record.getString('data') === e.record.original().getString('data')) return e.next();
  e.app.runInTransaction((txApp) => {
    const current = txApp.findRecordById('saves', e.record.id);
    if (e.record.getInt('rev') !== current.getInt('rev') + 1) {
      throw new ApiError(409, 'Version dépassée.', { rev: current.getInt('rev') });
    }
    e.app = txApp;
    e.next();
  });
}, 'saves');
