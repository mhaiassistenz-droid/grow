// Wie beim Gym-Trainer: Die App startet sofort aus der Kopie auf dem Handy. Neues wird im Hintergrund geholt
// und nur komplett übernommen, danach lädt sich die Seite einmal neu.
const CACHE = 'grow';
const DATEIEN = ['./', 'index.html', 'style.css', 'konto.css', 'zugang.js', 'konto.js', 'bausteine.js', 'schrift.js', 'lager.js', 'film.js', 'kraft.js', 'rueckblick.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png'];
const FEST = ['supabase-2.121.0.js', 'mediabunny-1.66.8.js'];   // groß und mit Version im Namen: nur laden, wenn sie noch fehlt
const hole = async (d) => {
  const r = await fetch(`${d}?${Date.now()}`, { cache: 'no-store' }); // Zeitstempel, damit kein Zwischenspeicher antwortet
  if (!r.ok) throw new Error(d);
  return [d, r];
};
const holen = async () => {
  const c = await caches.open(CACHE), fehlt = [];
  for (const d of FEST) if (!(await c.match(d))) fehlt.push(d);
  return Promise.all([...DATEIEN, ...fehlt].map(hole));
};
const ablegen = async (neu) => { const c = await caches.open(CACHE); await Promise.all(neu.map(([d, r]) => c.put(d, r))); };
async function erneuern() {
  const neu = await holen(), c = await caches.open(CACHE);
  const gleich = await Promise.all(neu.map(async ([d, r]) => { const alt = await c.match(d); return !!alt && (await alt.text()) === (await r.clone().text()); }));
  if (gleich.every(Boolean)) return;
  await ablegen(neu);
  await melden();
}
// Beim Öffnen und immer, wenn die App aus dem Hintergrund zurückkommt (Nachricht „pruefe“): Auf dem Home-Bildschirm
// liegt sie oft tagelang offen, ohne je neu zu starten.
let sucht = null;
const suchen = () => (sucht ||= erneuern().catch(() => {}).finally(() => { sucht = null; }));
self.addEventListener('message', (e) => { if (e.data === 'pruefe') e.waitUntil(suchen()); });
const melden = async () => (await self.clients.matchAll()).forEach((k) => k.postMessage('neu'));
// Hat sich diese Datei selbst geändert, war die neue Fassung oft schon abgelegt, bevor erneuern() verglichen hat.
// Dann sagt sie hier Bescheid, sonst käme das Neue erst beim übernächsten Öffnen.
let ersetzt = false;
self.addEventListener('install', (e) => e.waitUntil((async () => {
  ersetzt = !!(await (await caches.open(CACHE)).match('index.html'));
  await ablegen(await holen());
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim().then(() => ersetzt && melden())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (/\/demo[^/]*$/.test(new URL(e.request.referrer || e.request.url).pathname)) return;   // die Vorschau kommt immer frisch aus dem Netz, nie gemischt mit der Kopie
  const kopie = caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }));
  e.respondWith(kopie.then((k) => k || fetch(e.request)));
  if (e.request.mode === 'navigate') e.waitUntil(kopie.then((k) => k && suchen()).catch(() => {}));
});
