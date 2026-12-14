// Test de bout en bout : deux appareils (maman, papa) sur le PocketBase local.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const pwDir = fs.readdirSync('/home/audrey/.npm/_npx').map((d) => `/home/audrey/.npm/_npx/${d}/node_modules/playwright-core`).find((p) => fs.existsSync(p));
const { chromium } = require(pwDir);

const B = process.env.BASE || 'http://127.0.0.1:8091';
const OUT = '/tmp/owen-pb/shots/';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
let fails = 0;
const ok = (label, cond, extra = '') => {
  console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${label} ${extra}`);
  if (!cond) fails++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try {
      const v = await fn();
      if (v) return v;
    } catch {}
    await sleep(300);
  }
  return null;
}

let browser;
try {
  browser = await chromium.launch();
} catch {
  const exe = fs.readdirSync('/home/audrey/.cache/ms-playwright').filter((d) => d.startsWith('chromium-')).sort().pop();
  browser = await chromium.launch({ executablePath: `/home/audrey/.cache/ms-playwright/${exe}/chrome-linux64/chrome` });
}

async function device(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'fr-FR' });
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`[${name}] ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`[${name}] ${e.message}`));
  page.on('dialog', (d) => d.accept());
  if (process.env.TRACE) {
    page.on('request', (r) => {
      if (!r.url().includes('/api/collections/saves')) return;
      const b = r.postData() ? JSON.parse(r.postData()) : null;
      console.log('     ', name, r.method(), b ? `envoie stars=${b.data?.stars} rev=${b.rev}` : '');
    });
    page.on('response', async (r) => {
      if (!r.url().includes('/api/collections/saves') || r.request().method() !== 'GET') return;
      try { const j = await r.json(); const it = j.items?.find((i) => i.app === 'francais'); it && console.log('     ', name, '  reçoit stars=' + it.data?.stars, 'rev=' + it.rev); } catch {}
    });
    page.on('response', (r) => r.url().includes('/api/') && r.status() >= 300 && console.log('     ', name, '->', r.status(), r.url().split('/api/')[1].slice(0, 60)));
  }
  return page;
}

async function login(page, email, pw) {
  await page.fill('.modal input[type=email]', email);
  await page.fill('.modal input[type=password]', pw);
  await page.click('.modal button[type=submit]');
}

const stars = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}').stars, key);
// Lecture directe du serveur en superuser (hors navigateur, pour ne pas perturber l'appareil).
let SU = null;
async function serverSave(_page, app) {
  if (!SU) SU = (await (await fetch(B + '/api/collections/_superusers/auth-with-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity: 'test@local.test', password: 'testtest1234' }) })).json()).token;
  const r = await fetch(B + `/api/collections/saves/records?filter=${encodeURIComponent(`app="${app}"`)}`, { headers: { Authorization: SU } });
  return (await r.json()).items[0];
}

console.log('Appareil de maman (neuf)');
const mom = await device('maman');
await mom.goto(B + '/');
await mom.screenshot({ path: OUT + '1-accueil-non-relie.png', fullPage: true });
ok('accueil : bouton « Relier cet appareil »', await mom.isVisible('text=Relier cet appareil'));
await mom.click('text=Relier cet appareil');
await mom.screenshot({ path: OUT + '2-connexion.png' });
await login(mom, 'mom@local.test', 'mommommom1234');
ok('appareil relié', await until(() => mom.evaluate(() => !!JSON.parse(localStorage.getItem('owen-auth'))?.token)));
await until(async () => (await mom.textContent('.tile-francais')).includes('452'));
await mom.screenshot({ path: OUT + '3-accueil-relie.png', fullPage: true });
ok('accueil : étoiles du serveur affichées', (await mom.textContent('.tile-maths')).includes('612'));

await mom.click('.tile-francais');
ok('Français : progression récupérée (452)', await until(async () => (await stars(mom, 'francaisowen')) === 452), `→ ${await stars(mom, 'francaisowen')}`);
await sleep(800);
await mom.screenshot({ path: OUT + '4-francais-accueil.png' });
ok('Français : lien 🏠 vers l’accueil', await mom.isVisible('.owen-home'));
const qps = await mom.evaluate(() => JSON.parse(localStorage.getItem('francaisowen')).settings.questionsPerSession);

// Owen gagne 10 étoiles chez maman.
await mom.evaluate(async () => (await import('/FrancaisOwen/js/core/store.js')).update((s) => (s.stars += 10)));
ok('envoi au serveur (462)', await until(async () => (await serverSave(mom, 'francais')).data.stars === 462));

console.log('Appareil de papa (neuf)');
const dad = await device('papa');
await dad.goto(B + '/');
await dad.click('text=Relier cet appareil');
await login(dad, 'dad@local.test', 'daddaddad1234');
await until(() => dad.evaluate(() => !!JSON.parse(localStorage.getItem('owen-auth'))?.token));
await dad.goto(B + '/FrancaisOwen/');
ok('Français chez papa : 462', await until(async () => (await stars(dad, 'francaisowen')) === 462), `→ ${await stars(dad, 'francaisowen')}`);
await dad.evaluate(async () => (await import('/FrancaisOwen/js/core/store.js')).update((s) => (s.stars += 5)));
await mom.evaluate(async () => (await import('/FrancaisOwen/js/core/store.js')).update((s) => (s.stars += 3)));
ok('les deux appareils fusionnent (470)', await until(async () => (await serverSave(dad, 'francais')).data.stars === 470, 20000), `→ ${(await serverSave(dad, 'francais')).data.stars}`);
await mom.reload();
ok('maman voit 470 après rechargement', await until(async () => (await stars(mom, 'francaisowen')) === 470));

console.log('Espace parents');
await dad.click('text=👤 Parents');
await login(dad, 'dad@local.test', 'daddaddad1234');
ok('papa : bandeau lecture seule', !!(await until(() => dad.isVisible('.owen-banner.viewer'))));
await dad.screenshot({ path: OUT + '5-parents-papa.png' });
await dad.evaluate(async () => (await import('/FrancaisOwen/js/core/store.js')).update((s) => (s.settings.questionsPerSession = 20)));
await sleep(4500);
ok('papa : son changement de réglage est annulé', (await dad.evaluate(() => JSON.parse(localStorage.getItem('francaisowen')).settings.questionsPerSession)) === qps);

await mom.click('text=👤 Parents');
await login(mom, 'mom@local.test', 'mommommom1234');
ok('maman : bandeau éditrice', !!(await until(() => mom.isVisible('.owen-banner.editor'))));
await mom.screenshot({ path: OUT + '6-parents-maman.png' });
await mom.evaluate(async () => (await import('/FrancaisOwen/js/core/store.js')).update((s) => (s.settings.questionsPerSession = 5)));
ok('maman : réglage envoyé au serveur', await until(async () => (await serverSave(mom, 'francais')).settings?.questionsPerSession === 5));
await dad.goto(B + '/FrancaisOwen/');
ok('papa reçoit le réglage de maman', await until(async () => (await dad.evaluate(() => JSON.parse(localStorage.getItem('francaisowen')).settings.questionsPerSession)) === 5));

console.log('Maths et Anglais');
await dad.goto(B + '/MathsOwen/');
ok('Maths chez papa : 612', await until(async () => (await stars(dad, 'mathsowen')) === 612));
await dad.screenshot({ path: OUT + '7-maths-accueil.png' });
await dad.goto(B + '/AnglaisOwen/');
ok('Anglais chez papa : 47', await until(async () => (await stars(dad, 'anglaisowen')) === 47));

console.log('Accueil : espace parents commun');
await mom.goto(B + '/');
await mom.click('text=👤 Parents');
await login(mom, 'mom@local.test', 'mommommom1234');
await until(() => mom.isVisible('.stat'));
await mom.screenshot({ path: OUT + '8-accueil-parents.png', fullPage: true });
ok('résumé des 3 matières', (await mom.$$('.stat')).length === 3);

console.log(errors.length ? `Erreurs console :\n  ${errors.join('\n  ')}` : 'Aucune erreur console');
console.log(fails ? `${fails} échec(s)` : 'Tout est ok');
await browser.close();
process.exit(fails ? 1 : 0);
