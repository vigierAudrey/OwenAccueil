// Page d'accueil commune : Owen choisit Français, Maths ou Anglais.
// Les 3 applis sont servies sous la même adresse (owen.blobsurf.com/<App>/), donc cette page
// peut lire leurs sauvegardes locales (localStorage) et partage avec elles le lien de l'appareil
// ('owen-auth', voir js/core/sync.js des applis).

import { h } from './dom.js';

const APPS = [
  { id: 'francais', key: 'francaisowen', path: 'FrancaisOwen/', name: 'Français', mascot: '🦜', friend: 'Plume', icon: 'FrancaisOwen/icons/icon-192.png' },
  { id: 'maths', key: 'mathsowen', path: 'MathsOwen/', name: 'Maths', mascot: '🦉', friend: 'Pilou', icon: 'MathsOwen/icons/icon-192.png' },
  { id: 'anglais', key: 'anglaisowen', path: 'AnglaisOwen/', name: 'Anglais', mascot: '🐶', friend: 'Biscuit', icon: 'AnglaisOwen/icons/icon-192.png' },
];
const AUTH_KEY = 'owen-auth';

// ── Données ──────────────────────────────────────────────────────────────────

function readJSON(store, key) {
  try {
    return JSON.parse(store.getItem(key)) || null;
  } catch {
    return null;
  }
}

const getAuth = () => readJSON(localStorage, AUTH_KEY);
const isLinked = () => {
  const a = getAuth();
  return !!(a?.token && !a.invalid);
};

async function api(method, path, body, token) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.message || res.statusText), { status: res.status });
  return json;
}

// Sauvegardes du serveur (pour afficher les étoiles sur un appareil tout juste relié).
let remote = {};
async function loadRemote() {
  const a = getAuth();
  if (!isLinked()) return;
  try {
    const list = await api('GET', `/collections/saves/records?filter=${encodeURIComponent(`child="${a.child.id}"`)}&perPage=10`, undefined, a.token);
    remote = Object.fromEntries(list.items.map((s) => [s.app, s.data || {}]));
    // Prolonge le jeton de l'appareil (valable 1 an après la dernière utilisation).
    if (!a.refreshed || Date.now() - a.refreshed > 7 * 864e5) {
      const r = await api('POST', '/collections/children/auth-refresh', undefined, a.token);
      localStorage.setItem(AUTH_KEY, JSON.stringify({ ...a, token: r.token, refreshed: Date.now() }));
    }
    render();
  } catch (e) {
    if (e.status === 401 || e.status === 403) {
      localStorage.setItem(AUTH_KEY, JSON.stringify({ ...a, invalid: true }));
      render();
    }
  }
}

// Même format que les applis (date locale AAAA-MM-JJ).
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Jours joués d'affilée, toutes matières confondues (aujourd'hui ou hier compris).
function streak(days) {
  const set = new Set(days);
  const d = new Date();
  if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

// ── Accueil ──────────────────────────────────────────────────────────────────

function render() {
  const a = getAuth();
  const saves = APPS.map((app) => {
    const local = readJSON(localStorage, app.key);
    const srv = remote[app.id];
    return srv && (srv.stars || 0) > (local?.stars || 0) ? { ...srv, settings: local?.settings } : local;
  });
  const name = (isLinked() && a.child.name) || saves.find((s) => s?.settings?.childName)?.settings.childName || 'Owen';
  const stars = saves.reduce((t, s) => t + (s?.stars || 0), 0);
  const days = streak(saves.flatMap((s) => s?.days || []));

  const tiles = APPS.map((app, i) =>
    h(
      'a',
      { class: `tile tile-${app.id}`, href: app.path },
      h('img', { class: 'tile-icon', src: app.icon, alt: '' }),
      h('span', { class: 'tile-name' }, app.name),
      h('span', { class: 'tile-friend' }, `${app.mascot} avec ${app.friend}`),
      h('span', { class: 'tile-stars' }, `⭐ ${saves[i]?.stars || 0}`)
    )
  );

  let foot;
  if (isLinked()) {
    foot = h('footer', { class: 'foot' }, h('span', { class: 'muted' }, '☁️ Ta progression est sauvegardée'), h('button', { class: 'link', onclick: () => parentLogin(parentPanel) }, '👤 Parents'));
  } else {
    foot = h(
      'footer',
      { class: 'foot card' },
      h('p', {}, a?.invalid ? '⚠️ Cet appareil n’est plus relié. Un parent doit le relier à nouveau.' : 'Parents : reliez cet appareil au profil de votre enfant pour retrouver sa progression partout.'),
      h('button', { class: 'btn', onclick: () => parentLogin(linkDevice) }, '🔗 Relier cet appareil')
    );
  }

  document.getElementById('app').replaceChildren(
    h(
      'header',
      { class: 'hello' },
      h('div', { class: 'mascots', 'aria-hidden': 'true' }, isLinked() && a.child.avatar ? a.child.avatar : '🦜 🦉 🐶'),
      h('h1', {}, `Bonjour ${name} !`),
      h('p', {}, 'À quoi on joue aujourd’hui ?'),
      h(
        'div',
        { class: 'badges' },
        h('span', { class: 'badge' }, `⭐ ${stars} étoiles`),
        days > 0 && h('span', { class: 'badge' }, `🔥 ${days} jour${days > 1 ? 's' : ''} de suite`)
      )
    ),
    h('nav', { class: 'tiles' }, tiles),
    foot
  );
}

// ── Fenêtres ─────────────────────────────────────────────────────────────────

function modal(...kids) {
  const close = () => bg.remove();
  const bg = h('div', { class: 'modal-bg', onclick: (e) => e.target === bg && close() }, h('div', { class: 'modal' }, ...kids));
  document.body.append(bg);
  return close;
}

function toast(text) {
  const el = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(el);
  setTimeout(() => el.remove(), 4000);
}

/** Connexion d'un parent (e-mail + mot de passe). Le jeton parent n'est jamais gardé sur l'appareil. */
function parentLogin(next) {
  const email = h('input', { type: 'email', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', placeholder: 'E-mail', 'aria-label': 'E-mail' });
  const pass = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Mot de passe', 'aria-label': 'Mot de passe' });
  const eye = h('button', { type: 'button', class: 'eye', 'aria-label': 'Afficher le mot de passe', onclick: () => {
    const show = pass.type === 'password';
    pass.type = show ? 'text' : 'password';
    eye.textContent = show ? '🙈' : '👁️';
    eye.setAttribute('aria-label', show ? 'Cacher le mot de passe' : 'Afficher le mot de passe');
  } }, '👁️');
  const err = h('div', { class: 'err' });
  const submit = h('button', { type: 'submit', class: 'btn' }, 'Entrer');
  let close;
  const form = h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        submit.disabled = true;
        try {
          const res = await api('POST', '/collections/users/auth-with-password', { identity: email.value.trim(), password: pass.value });
          close();
          next(res);
        } catch (e) {
          err.textContent = e.status === 429 ? 'Trop d’essais : patientez un peu.' : e.status ? 'E-mail ou mot de passe incorrect.' : 'Pas de connexion internet.';
          pass.value = '';
        } finally {
          submit.disabled = false;
        }
      },
    },
    h('h2', {}, '👤 Espace parents'),
    h('p', { class: 'muted' }, 'Avec votre compte parent (pas le compte administrateur).'),
    email,
    h('div', { class: 'pass' }, pass, eye),
    err,
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => close() }, 'Annuler'), submit)
  );
  close = modal(form);
  setTimeout(() => email.focus(), 50);
}

async function linkDevice(parent) {
  try {
    const kids = await api('GET', '/collections/children/records?sort=name', undefined, parent.token);
    if (!kids.items.length) return toast('Aucun enfant n’est relié à ce compte.');
    const link = async (kid) => {
      const r = await api('POST', '/owen/link', { child: kid.id }, parent.token);
      localStorage.setItem(AUTH_KEY, JSON.stringify({ token: r.token, child: r.child, refreshed: Date.now() }));
      // Nouvelle liaison : les applis repartent de la sauvegarde du serveur.
      APPS.forEach((app) => localStorage.removeItem(`owen-sync:${app.id}`));
      toast(`✔ Appareil relié au profil de ${r.child.name}`);
      loadRemote();
      render();
    };
    if (kids.items.length === 1) return link(kids.items[0]);
    let close;
    close = modal(
      h('h2', {}, 'Quel enfant ?'),
      kids.items.map((k) => h('button', { class: 'btn wide', onclick: () => (close(), link(k)) }, `${k.avatar || '🙂'} ${k.name}`))
    );
  } catch {
    toast('Impossible de relier l’appareil. Réessayez.');
  }
}

const fmtDate = (t) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

async function parentPanel(parent) {
  const a = getAuth();
  let kid, saves;
  try {
    kid = await api('GET', `/collections/children/records/${a.child.id}`, undefined, parent.token);
    saves = await api('GET', `/collections/saves/records?filter=${encodeURIComponent(`child="${kid.id}"`)}&perPage=10`, undefined, parent.token);
  } catch {
    return toast('Ce compte n’est pas relié au profil de cet appareil.');
  }
  const editor = (kid.editors || []).includes(parent.record.id);
  const weekAgo = Date.now() - 7 * 864e5;
  const rows = APPS.map((app) => {
    const d = saves.items.find((s) => s.app === app.id)?.data || {};
    const hist = d.history || [];
    const week = hist.filter((s) => s.t > weekAgo);
    const ok = week.reduce((t, s) => t + (s.correct || 0), 0);
    const asked = week.reduce((t, s) => t + (s.asked || 0), 0);
    return h(
      'div',
      { class: `stat stat-${app.id}` },
      h('strong', {}, `${app.mascot} ${app.name}`),
      h('span', {}, `⭐ ${d.stars || 0} étoiles · ${Object.keys(d.progress || {}).length} éléments travaillés`),
      h('span', {}, `Cette semaine : ${week.length} séance${week.length > 1 ? 's' : ''}${asked ? ` · ${Math.round((100 * ok) / asked)} % de bonnes réponses` : ''}`),
      h('span', { class: 'muted' }, hist[0] ? `Dernière séance : ${fmtDate(hist[0].t)}` : 'Pas encore de séance')
    );
  });
  let close;
  close = modal(
    h('h2', {}, `${kid.avatar || '🙂'} ${kid.name}`),
    h('p', { class: 'muted' }, editor ? `Connecté(e) : ${parent.record.name || parent.record.email} · réglages modifiables dans chaque appli (👤 Parents).` : `Connecté(e) : ${parent.record.name || parent.record.email} · lecture seule.`),
    rows,
    h('div', { class: 'actions' },
      h('button', {
        class: 'btn ghost',
        onclick: () => {
          if (!confirm('Délier cet appareil ? La progression reste sur le serveur.')) return;
          localStorage.removeItem(AUTH_KEY);
          APPS.forEach((app) => localStorage.removeItem(`owen-sync:${app.id}`));
          remote = {};
          close();
          render();
        },
      }, 'Délier cet appareil'),
      editor &&
        h('button', {
          class: 'btn danger',
          onclick: async () => {
            if (!confirm(`Déconnecter TOUS les appareils de ${kid.name} (téléphone perdu…) ? Il faudra les relier à nouveau. Celui-ci sera relié tout de suite.`)) return;
            try {
              await api('POST', '/owen/revoke', { child: kid.id }, parent.token);
              const r = await api('POST', '/owen/link', { child: kid.id }, parent.token);
              localStorage.setItem(AUTH_KEY, JSON.stringify({ token: r.token, child: r.child, refreshed: Date.now() }));
              toast('✔ Tous les autres appareils sont déconnectés.');
              close();
            } catch {
              toast('Ça n’a pas marché. Réessayez.');
            }
          },
        }, 'Déconnecter tous les appareils'),
      h('button', { class: 'btn', onclick: () => close() }, 'Fermer')
    )
  );
}

// ── Démarrage ────────────────────────────────────────────────────────────────

render();
loadRemote();
// Retour sur l'accueil depuis une appli : les étoiles ont pu changer.
window.addEventListener('pageshow', render);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && (render(), loadRemote()));

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
