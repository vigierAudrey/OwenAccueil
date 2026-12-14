// Page d'accueil commune : Owen choisit Français, Maths ou Anglais.
// Les 3 applis sont servies sous la même adresse (owen.blobsurf.com/<App>/), donc cette page
// peut lire leurs sauvegardes locales (localStorage) pour afficher les étoiles et la série.

import { h } from './dom.js';

const APPS = [
  { id: 'francais', key: 'francaisowen', path: 'FrancaisOwen/', name: 'Français', mascot: '🦜', friend: 'Plume', icon: 'FrancaisOwen/icons/icon-192.png' },
  { id: 'maths', key: 'mathsowen', path: 'MathsOwen/', name: 'Maths', mascot: '🦉', friend: 'Pilou', icon: 'MathsOwen/icons/icon-192.png' },
  { id: 'anglais', key: 'anglaisowen', path: 'AnglaisOwen/', name: 'Anglais', mascot: '🐶', friend: 'Biscuit', icon: 'AnglaisOwen/icons/icon-192.png' },
];

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) || null;
  } catch {
    return null;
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

function render() {
  const saves = APPS.map((a) => load(a.key));
  const name = saves.find((s) => s?.settings?.childName)?.settings.childName || 'Owen';
  const stars = saves.reduce((t, s) => t + (s?.stars || 0), 0);
  const days = streak(saves.flatMap((s) => s?.days || []));

  const tiles = APPS.map((a, i) =>
    h(
      'a',
      { class: `tile tile-${a.id}`, href: a.path },
      h('img', { class: 'tile-icon', src: a.icon, alt: '' }),
      h('span', { class: 'tile-name' }, a.name),
      h('span', { class: 'tile-friend' }, `${a.mascot} avec ${a.friend}`),
      h('span', { class: 'tile-stars' }, `⭐ ${saves[i]?.stars || 0}`)
    )
  );

  document.getElementById('app').replaceChildren(
    h(
      'header',
      { class: 'hello' },
      h('div', { class: 'mascots', 'aria-hidden': 'true' }, '🦜 🦉 🐶'),
      h('h1', {}, `Bonjour ${name} !`),
      h('p', {}, 'À quoi on joue aujourd’hui ?'),
      h(
        'div',
        { class: 'badges' },
        h('span', { class: 'badge' }, `⭐ ${stars} étoiles`),
        days > 0 && h('span', { class: 'badge' }, `🔥 ${days} jour${days > 1 ? 's' : ''} de suite`)
      )
    ),
    h('nav', { class: 'tiles' }, tiles)
  );
}

render();
// Retour sur l'accueil depuis une appli : les étoiles ont pu changer.
window.addEventListener('pageshow', render);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && render());

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
