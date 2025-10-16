const CACHE_NAME = 'ipod-classic-v1';
const FILES = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/idb.js',
  '/manifest.json'
];

self.addEventListener('install', evt=>{
  evt.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', evt=>{
  evt.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', evt=>{
  if(evt.request.method !== 'GET') return;
  evt.respondWith(caches.match(evt.request).then(resp=>resp || fetch(evt.request)));
});
