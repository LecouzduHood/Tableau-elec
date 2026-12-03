/* MonTableauElec : cache hors ligne. Ne touche jamais au stockage local (les tableaux restent dans le téléphone). */
const CACHE = "mte-v48";
const OCR = "mte-lecteur-v1";   // lecteur de photos (30 Mo) : gardé à part pour ne pas le retélécharger à chaque mise à jour
const FILES = ["./", "index.html", "app.css", "app.js", "modules.js", "manifest.json", "icon.svg", "jspdf.umd.min.js", "tb-ocr.js", "tb-norme.js", "catalogue.json", "pdfjs/pdf.min.js", "pdfjs/pdf.worker.min.js"];   // modele/ (reconnaissance à l'aspect) : pas encore livré, mis en cache au 1er usage quand il le sera
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("mte-") && k !== CACHE && k !== OCR).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.includes("/ocr/")) {
    e.respondWith(caches.open(OCR).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }))));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
