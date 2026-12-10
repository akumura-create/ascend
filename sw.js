// Offline support: pre-cache the whole app, serve cache-first. Bump VERSION on every deploy.
const VERSION = 'ascend-v9';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/neo.css',
  'vendor/fonts/chakra-petch-latin-500-normal.woff2', 'vendor/fonts/chakra-petch-latin-600-normal.woff2', 'vendor/fonts/chakra-petch-latin-700-normal.woff2',
  'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs',
  'js/core/body.js', 'js/core/muscles.js', 'js/core/news.js', 'js/core/calendar.js', 'js/core/zip.js', 'js/core/epub.js', 'js/core/pages.js', 'js/core/spotify.js',
  'js/ui/hud.js', 'js/ui/news.js', 'js/ui/bodymap.js', 'js/ui/files.js', 'js/ui/import.js', 'js/ui/reader.js', 'js/ui/spotify.js',
  'js/main.js',
  'js/core/dates.js', 'js/core/program.js', 'js/core/progression.js', 'js/core/xp.js', 'js/core/quests.js',
  'js/core/store.js', 'js/core/timer.js', 'js/core/quotes.js', 'js/core/water.js', 'js/core/habits.js', 'js/core/reading.js', 'js/core/schedule.js', 'js/core/system.js', 'js/core/insights.js', 'js/core/assistant.js', 'js/core/missions.js', 'js/core/notes.js', 'js/core/cards.js', 'js/core/groq.js', 'js/core/analytics.js',
  'js/ui/dom.js', 'js/ui/sound.js', 'js/ui/moments.js', 'js/ui/greeting.js', 'js/ui/setup.js', 'js/ui/backup.js',
  'js/ui/today.js', 'js/ui/train.js', 'js/ui/bag.js', 'js/ui/todo.js', 'js/ui/progress.js', 'js/ui/settings.js', 'js/ui/plates.js', 'js/ui/water.js', 'js/ui/habits.js', 'js/ui/forms.js', 'js/ui/schedule.js', 'js/ui/notes.js', 'js/ui/reading.js', 'js/ui/goals.js', 'js/ui/research.js', 'js/ui/more.js', 'js/ui/system.js', 'js/ui/yukino.js', 'js/ui/quests-edit.js', 'js/ui/missions.js', 'js/ui/analytics.js', 'js/ui/reflect.js', 'js/ui/focus.js', 'js/ui/companion.js', 'js/ui/reminders.js',
  'assets/icons/icon-180.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  ...['e', 'd', 'c', 'b', 'a', 's'].map((r) => `assets/warrior/rank-${r}.jpg`),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))) /* skip the HTTP cache so a deploy is never half old */));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
