/* Lecture du texte d'une photo, entièrement dans le téléphone : rien n'est envoyé ailleurs.
   Moteur ONNX Runtime (WebAssembly) + modèles PP-OCR (détection des zones de texte, puis lecture de chaque zone). */
(function(){
"use strict";
const S = {ort: null, det: null, rec: null, dict: null, pret: null};
const toile = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

function script(url){ return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = url; s.onload = ok; s.onerror = () => ko(new Error("script " + url)); document.head.appendChild(s); }); }
// Télécharge un fichier en suivant l'avancement (total connu d'avance : les serveurs n'annoncent pas toujours la taille)
async function fichier(url, total, suivi){
  const r = await fetch(url); if(!r.ok) throw new Error("fichier " + url + " " + r.status);
  if(!r.body || !r.body.getReader){ const b = new Uint8Array(await r.arrayBuffer()); suivi(b.length); return b; }
  const rd = r.body.getReader(), parts = []; let n = 0;
  for(;;){ const {done, value} = await rd.read(); if(done) break; parts.push(value); n += value.length; suivi(value.length); }
  const out = new Uint8Array(n); let o = 0; for(const p of parts){ out.set(p, o); o += p.length; } return out;
}
const POIDS = {wasm: 14848852, det: 4745517, rec: 10822323};
// Texte base64 (octets ASCII) → octets. Par morceaux d'1 Mo pour ne pas doubler la mémoire.
function b64(u){
  let n = u.length; while(n && (u[n - 1] === 10 || u[n - 1] === 13)) n--;
  const fin = (u[n - 1] === 61 ? 1 : 0) + (u[n - 2] === 61 ? 1 : 0), out = new Uint8Array(n / 4 * 3 - fin), dec = new TextDecoder("latin1"); let o = 0;
  for(let i = 0; i < n; i += 1048576){ const s = atob(dec.decode(u.subarray(i, Math.min(n, i + 1048576)))); for(let j = 0; j < s.length; j++) out[o++] = s.charCodeAt(j); }
  return out;
}
// opt.b64 : les deux modèles sont servis en texte (det.b64.txt, rec.b64.txt). C'est le cas dans l'aperçu Claude, qui ne sert pas les fichiers .onnx.
function charger(base, suivi, opt){
  if(S.pret) return S.pret;
  S.pret = (async () => {
    const tot = POIDS.wasm + POIDS.det + POIDS.rec; let fait = 0; const av = n => { fait += n; if(suivi) suivi(Math.min(1, fait / tot)); };
    if(typeof WebAssembly !== "object") throw new Error("wasm");
    if(!window.ort) await script(base + "ort.wasm.min.js");
    const ort = S.ort = window.ort;
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
    // si le serveur ne sert pas les .onnx (aperçu), on prend la version texte
    const enTexte = (nom, poids) => fichier(base + nom + ".b64.txt", poids, n => av(n * .75)).then(b64);
    const modele = (nom, poids) => opt && opt.b64 ? enTexte(nom, poids) : fichier(base + nom + ".onnx", poids, av).catch(() => enTexte(nom, poids));
    const [wasm, det, rec, dict] = await Promise.all([fichier(base + "ort-wasm-simd-threaded.wasm", POIDS.wasm, av), modele("det", POIDS.det),
      modele("rec", POIDS.rec), fetch(base + "dict.txt").then(r => { if(!r.ok) throw new Error("dict"); return r.text(); })]);
    ort.env.wasm.wasmBinary = wasm.buffer;
    ort.env.wasm.wasmPaths = {mjs: new URL(base + "ort-wasm-simd-threaded.js", location.href).href};
    const reglages = {executionProviders: ["wasm"], graphOptimizationLevel: "all"};
    S.det = await ort.InferenceSession.create(det, reglages);
    S.rec = await ort.InferenceSession.create(rec, reglages);
    S.dict = dict.replace(/\r/g, "").split("\n"); if(S.dict[S.dict.length - 1] === "") S.dict.pop(); S.dict.push(" ");
  })();
  S.pret.catch(() => { S.pret = null; });
  return S.pret;
}

/* ---- Détection : carte de probabilité « ici il y a du texte » → boîtes orientées ---- */
async function detecter(src, cote, opt){
  opt = opt || {};
  const k = cote / Math.max(src.width, src.height);
  const w = Math.max(32, Math.round(src.width * k / 32) * 32), h = Math.max(32, Math.round(src.height * k / 32) * 32);
  const c = toile(w, h), x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, n = w * h, f = new Float32Array(3 * n);
  for(let i = 0, j = 0; i < n; i++, j += 4){ f[i] = (d[j + 2] / 255 - .485) / .229; f[n + i] = (d[j + 1] / 255 - .456) / .224; f[2 * n + i] = (d[j] / 255 - .406) / .225; }
  const td = performance.now(); const out = await S.det.run({[S.det.inputNames[0]]: new S.ort.Tensor("float32", f, [1, 3, h, w])}); S.nd = (S.nd || 0) + 1; S.td = (S.td || 0) + performance.now() - td; S.pd = (S.pd || 0) + w * h;
  const p = out[S.det.outputNames[0]].data;
  return boites(p, w, h, src.width / w, src.height / h, opt);
}
function boites(p, w, h, sx, sy, opt){
  const seuil = opt.seuil || .3, mini = opt.score || .5, gonfle = opt.gonfle || 1.6;
  const n = w * h, vu = new Uint8Array(n), pile = new Int32Array(n), res = [];
  for(let s = 0; s < n; s++){
    if(vu[s] || p[s] <= seuil) continue;
    let top = 0, nb = 0, sp = 0, mx = 0, my = 0; pile[top++] = s; vu[s] = 1; const px = [];
    while(top){ const q = pile[--top], qx = q % w, qy = (q - qx) / w; px.push(q); nb++; sp += p[q]; mx += qx; my += qy;
      if(qx > 0 && !vu[q - 1] && p[q - 1] > seuil){ vu[q - 1] = 1; pile[top++] = q - 1; }
      if(qx < w - 1 && !vu[q + 1] && p[q + 1] > seuil){ vu[q + 1] = 1; pile[top++] = q + 1; }
      if(qy > 0 && !vu[q - w] && p[q - w] > seuil){ vu[q - w] = 1; pile[top++] = q - w; }
      if(qy < h - 1 && !vu[q + w] && p[q + w] > seuil){ vu[q + w] = 1; pile[top++] = q + w; } }
    if(nb < 10 || sp / nb < mini) continue;
    mx /= nb; my /= nb; let sxx = 0, syy = 0, sxy = 0;
    for(const q of px){ const dx = q % w - mx, dy = ((q / w) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    let a = .5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(a), sa = Math.sin(a);
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    const etend = () => { u0 = v0 = 1e9; u1 = v1 = -1e9; for(const q of px){ const dx = q % w - mx, dy = ((q / w) | 0) - my, u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
      if(u < u0) u0 = u; if(u > u1) u1 = u; if(v < v0) v0 = v; if(v > v1) v1 = v; } };
    etend();
    // Zone presque carrée (1 ou 2 caractères) : l'orientation calculée ne veut rien dire, on la prend droite
    if((u1 - u0 + 1) / (v1 - v0 + 1) < 1.5){ a = 0; ca = 1; sa = 0; etend(); }
    const L = u1 - u0 + 1, T = v1 - v0 + 1; if(Math.min(L, T) < 3) continue;
    const g = L * T * gonfle / (2 * (L + T)), uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
    const cx = mx + uc * ca - vc * sa + .5, cy = my + uc * sa + vc * ca + .5;
    res.push({cx: cx * sx, cy: cy * sy, w: (L + 2 * g) * sx, h: (T + 2 * g) * sy, a, s: sp / nb});
  }
  return res;
}

/* ---- Lecture d'une boîte ---- */
async function lireBoite(src, b, demiTour){
  const H = 48, W = Math.max(24, Math.min(1280, Math.round(b.w / b.h * H))), k = H / b.h;
  const c = toile(W, H), x = c.getContext("2d", {willReadFrequently: true});
  x.fillStyle = "#808080"; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = "high";
  x.translate(W / 2, H / 2); x.rotate(-b.a + (demiTour ? Math.PI : 0)); x.scale(k, k); x.drawImage(src, -b.cx, -b.cy);
  const d = x.getImageData(0, 0, W, H).data, n = W * H, f = new Float32Array(3 * n);
  for(let i = 0, j = 0; i < n; i++, j += 4){ f[i] = d[j + 2] / 127.5 - 1; f[n + i] = d[j + 1] / 127.5 - 1; f[2 * n + i] = d[j] / 127.5 - 1; }
  const tl = performance.now(); const out = await S.rec.run({[S.rec.inputNames[0]]: new S.ort.Tensor("float32", f, [1, 3, H, W])}); S.nl = (S.nl || 0) + 1; S.tl = (S.tl || 0) + performance.now() - tl;
  const o = out[S.rec.outputNames[0]], T = o.dims[1], K = o.dims[2], v = o.data;
  let txt = "", som = 0, nb = 0, prec = 0;
  for(let t = 0; t < T; t++){ let m = 0, mv = -1; const off = t * K; for(let q = 0; q < K; q++){ const z = v[off + q]; if(z > mv){ mv = z; m = q; } }
    if(m && m !== prec){ txt += S.dict[m - 1] || ""; som += mv; nb++; } prec = m; }
  return {t: txt, c: nb ? som / nb : 0};
}
// Lit une boîte ; un texte écrit de haut en bas ou de bas en haut est essayé dans les deux sens
async function lire(src, b){
  const debout = Math.abs(b.a) > Math.PI / 4;
  let r = await lireBoite(src, b, false);
  if(debout){ const r2 = await lireBoite(src, b, true); if(r2.c * Math.sqrt(r2.t.length) > r.c * Math.sqrt(r.t.length)) r = Object.assign(r2, {tour: true}); }
  return r;
}
/* ---- Photo entière : on repère d'abord où se trouve le tableau, puis on le relit de près, bande par bande ---- */
// Laisse l'écran se redessiner entre deux étapes (la lecture occupe le téléphone par à-coups)
const pause = () => new Promise(r => { let fait = false; const ok = () => { if(!fait){ fait = true; r(); } }; setTimeout(ok, 60); if(window.requestAnimationFrame) requestAnimationFrame(() => setTimeout(ok, 0)); });
const ARRET = () => Object.assign(new Error("arret"), {code: "cancelled"});
const cadre = b => { const c = Math.abs(Math.cos(b.a)), s = Math.abs(Math.sin(b.a)), w = b.w * c + b.h * s, h = b.w * s + b.h * c; return {x0: b.cx - w / 2, y0: b.cy - h / 2, x1: b.cx + w / 2, y1: b.cy + h / 2}; };
async function analyser(src, suivi, opt){
  opt = opt || {}; const dit = (p, m) => { if(suivi) suivi(p, m); }, stop = () => { if(opt.stop && opt.stop()) throw ARRET(); };
  dit(0, "repere"); await pause();
  const b1 = await detecter(src, opt.cote1 || 1280); await pause(); stop();
  let roi = {x: 0, y: 0, w: src.width, h: src.height};
  if(b1.length >= 3){ let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for(const b of b1){ const c = cadre(b); x0 = Math.min(x0, c.x0); y0 = Math.min(y0, c.y0); x1 = Math.max(x1, c.x1); y1 = Math.max(y1, c.y1); }
    const mx = (x1 - x0) * .1 + src.width * .02, my = (y1 - y0) * .1 + src.height * .02;
    x0 = Math.max(0, x0 - mx); y0 = Math.max(0, y0 - my); x1 = Math.min(src.width, x1 + mx); y1 = Math.min(src.height, y1 + my);
    if((x1 - x0) * (y1 - y0) < .8 * src.width * src.height) roi = {x: x0, y: y0, w: x1 - x0, h: y1 - y0}; }
  const cible = opt.cote2 || 2560, k = Math.min(opt.zoomMax || 3, cible / Math.max(roi.w, roi.h));
  const W = Math.round(roi.w * k), H = Math.round(roi.h * k), hb = opt.bande || 800, rec = 176;
  const nb = H <= hb ? 1 : Math.ceil((H - rec) / (hb - rec)); let bs = [];
  for(let i = 0; i < nb; i++){
    dit(.05 + .45 * i / nb, "zones"); await pause(); stop();
    const y0 = nb === 1 ? 0 : Math.min(i * (hb - rec), H - hb), h = Math.min(hb, H);
    const c = toile(W, h), x = c.getContext("2d", {willReadFrequently: true}); x.imageSmoothingQuality = "high";
    x.drawImage(src, roi.x, roi.y + y0 / k, roi.w, h / k, 0, 0, W, h);
    const r = await detecter(c, Math.max(W, h)); c.width = c.height = 1;
    for(const b of r){ b.cx = roi.x + b.cx / k; b.cy = roi.y + (y0 + b.cy) / k; b.w /= k; b.h /= k; bs.push(b); }
    await pause();
  }
  // Une même zone vue dans deux bandes : on garde la plus grande
  bs.sort((a, b) => b.w * b.h - a.w * a.h); const garde = [];
  for(const b of bs){ const c = cadre(b); let doublon = false;
    for(const g of garde){ const d = g.c, ix = Math.min(c.x1, d.x1) - Math.max(c.x0, d.x0), iy = Math.min(c.y1, d.y1) - Math.max(c.y0, d.y0);
      if(ix > 0 && iy > 0 && ix * iy > .5 * (c.x1 - c.x0) * (c.y1 - c.y0)){ doublon = true; break; } }
    if(!doublon){ b.c = c; garde.push(b); } }
  bs = garde;
  for(let i = 0; i < bs.length; i++){ const b = bs[i], r = await lire(src, b); b.t = r.t; b.conf = r.c; if(r.tour) b.a += b.a > 0 ? -Math.PI : Math.PI;
    if(i % 6 === 0){ dit(.5 + .5 * i / bs.length, "texte"); await pause(); stop(); } }
  dit(1, "fin");
  return {roi, k, boites: bs.map(b => ({cx: b.cx, cy: b.cy, w: b.w, h: b.h, a: b.a, s: b.s, t: b.t, c: b.conf}))};
}
/* ---- Marque devinée à la couleur, pour les appareils dont le nom de marque n'a pas pu être lu ----
   Logo vert : Schneider (les autres couleurs sont mesurées mais pas assez sûres pour décider). */
function couleurs(src, tab){
  if(!tab || !tab.rangees) return tab; const W = src.width, H = src.height;
  for(const r of tab.rangees) for(const m of r.mods){ if(m.marque || !m.z) continue;
    const x0 = m.z[4] * W, w = m.z[5] * W, y0 = m.z[1] * H, h = m.z[3] * H; if(w < 4 || h < 4) continue;
    const k = Math.min(1, 48 / w), cw = Math.max(4, Math.round(w * k)), ch = Math.max(4, Math.round(h * k));
    const c = toile(cw, ch), x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(src, x0, y0, w, h, 0, 0, cw, ch);
    const d = x.getImageData(0, 0, cw, ch).data, n = cw * ch, f = {orange: 0, vert: 0, rouge: 0, bleu: 0};
    for(let i = 0; i < d.length; i += 4){ const R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), s = mx ? (mx - mn) / mx : 0;
      if(s < .4 || mx < .35) continue; let hu = mx === mn ? 0 : mx === R ? 60 * (((G - B) / (mx - mn)) % 6) : mx === G ? 60 * ((B - R) / (mx - mn) + 2) : 60 * ((R - G) / (mx - mn) + 4); if(hu < 0) hu += 360;
      if(hu >= 18 && hu <= 40 && s > .55) f.orange++; else if(hu >= 95 && hu <= 165) f.vert++; else if((hu < 10 || hu > 350) && s > .55) f.rouge++; else if(hu >= 195 && hu <= 225) f.bleu++; }
    // Mesuré sur 14 vrais tableaux (02/12/2026) : seul le vert Schneider est fiable. L'orange se confond avec le ruban adhésif,
    // le rouge avec ABB, le bleu avec les fils de neutre : ces couleurs ne décident jamais seules (seuils hors d'atteinte).
    const seuil = {orange: 9, vert: .005, rouge: 9, bleu: 9}, nom = {orange: "Merlin Gerin", vert: "Schneider", rouge: "Legrand", bleu: "Hager"};
    const best = Object.keys(f).map(q => [q, f[q] / n / seuil[q]]).sort((a, b) => b[1] - a[1])[0];
    if(best[1] >= 1){ m.marque = nom[best[0]]; m.mqSrc = "couleur"; } c.width = c.height = 1; }
  return tab;
}
/* ---- Découpage à la forme (Yo, 03/12/2026 : « beaucoup d'erreurs viennent d'un mauvais découpage ») ----
   Sur chaque rangée, on cherche les joints verticaux entre appareils : des bords nets qui courent sur toute la hauteur de la face.
   Chaque appareil lu (calibre, intensité…) prend la case entre deux joints où il se trouve. La largeur de la case dit sa taille :
   1 place, 2 places (1P+N large, 2P, différentiel), 3-4 places (tri / tétra : plusieurs manettes reliées, un seul calibre).
   Deux lectures dans la même case = un seul appareil. Une rangée dont les joints ne collent pas avec les lectures n'est pas touchée. */
const LARGD = m => m.w || (/^id\d+t|^d\d+t$/.test(m.t) ? 4 : /^(id|dd)/.test(m.t) || ["horl", "dele", "para", "sect"].includes(m.t) ? 2 : m.t === "prise" ? 2.5 : 1);
const TETRA = [10, 16, 20, 25, 32];
function joints(src, X0, Y0, X1, Y1){
  const k = Math.min(1, 180 / Math.max(1, Y1 - Y0)), w = Math.max(8, Math.round((X1 - X0) * k)), h = Math.max(8, Math.round((Y1 - Y0) * k));
  const c = toile(w, h), x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(src, X0, Y0, X1 - X0, Y1 - Y0, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); c.width = c.height = 1;
  for(let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2];
  const gx = new Float32Array(w * h), hist = new Uint32Array(256);
  for(let y = 0; y < h; y++) for(let x2 = 1; x2 < w - 1; x2++){ const v = Math.abs(g[y * w + x2 + 1] - g[y * w + x2 - 1]); gx[y * w + x2] = v; hist[Math.min(255, v | 0)]++; }
  let n = 0, thr = 0; const tot = h * (w - 2); for(; thr < 255; thr++){ n += hist[thr]; if(n >= .85 * tot) break; }
  const prof = new Float32Array(w);
  for(let x2 = 1; x2 < w - 1; x2++){ let s = 0; for(let y = 0; y < h; y++) if(gx[y * w + x2] > thr) s++; prof[x2] = s / h; }
  const lis = prof.map((v, i) => (prof[Math.max(0, i - 1)] + v + prof[Math.min(w - 1, i + 1)]) / 3);
  return {prof: lis, k};
}
// Tableau ouvert (plastron retiré) ? Deux indices autour des appareils lus :
//  - des fils de couleur (bleu, rouge, marron, vert-jaune) entre les rangées, en traits fins (pas les étiquettes ni les gommettes) ;
//  - les bornes à vis visibles juste au-dessus et au-dessous de chaque appareil (trous sombres), au lieu du plastron lisse.
// Dans le doute : fermé (tab.ouvert = false). Réglé sur 77 photos : 0 tableau fermé pris pour ouvert, 34 ouverts sur 39 reconnus.
// (Peignes : pas encore lus sur la photo, le peigne posé par l'appli part de chaque différentiel.)
function ouvert(src, tab, boites){
  if(!tab || !tab.rangees) return tab;
  const rgs = tab.rangees.filter(r => r.mods.some(m => m.z && m.z.length === 6)); tab.ouvert = false; if(!rgs.length) return tab;
  const K = Math.min(1, 1000 / Math.max(src.width, src.height)), W = Math.max(1, Math.round(src.width * K)), H = Math.max(1, Math.round(src.height * K));
  const c = document.createElement("canvas"); c.width = W; c.height = H; const cx = c.getContext("2d", {willReadFrequently: true}); cx.drawImage(src, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H).data, N = W * H, g = new Float32Array(N), coul = [new Uint8Array(N), new Uint8Array(N), new Uint8Array(N), new Uint8Array(N)];   // bleu, rouge, marron, jaune
  for(let i = 0; i < N; i++){ const r = d[4 * i], v = d[4 * i + 1], b = d[4 * i + 2], mx = Math.max(r, v, b), mn = Math.min(r, v, b), s = (mx - mn) / (mx + 1); g[i] = (r + v + b) / 3;
    const fil = s > .35 && mx > 50;
    if(fil && b > r + 25 && b >= v - 10) coul[0][i] = 1;
    else if(fil && r > v + 50 && r > b + 40) coul[1][i] = 1;
    else if(s > .4 && r > v + 25 && v > b && mx < 160 && mx > 40) coul[2][i] = 1;
    else if(fil && r > b + 60 && v > b + 60 && Math.abs(r - v) < 60) coul[3][i] = 1; }
  // traits fins seulement : densité de la couleur sur 21×21 px < 55 % (une gommette ou un appareil coloré est plein)
  const k = 10, S = (W + 1) * (H + 1);
  coul.forEach(m => { const I = new Float64Array(S);
    for(let y = 0; y < H; y++){ let l = 0; for(let x = 0; x < W; x++){ l += m[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + l; } }
    const q = (x0, y0, x1, y1) => I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const i = y * W + x; if(!m[i]) continue;
      const x0 = Math.max(0, x - k), x1 = Math.min(W, x + k + 1), y0 = Math.max(0, y - k), y1 = Math.min(H, y + k + 1);
      if(q(x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0)) >= .55) m[i] = 2; } });
  // zones exclues : textes lus (étiquettes écrites à la main) et faces des appareils
  const ex = new Uint8Array(N), bouche = (x0, y0, x1, y1) => { x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
    for(let y = y0; y < y1; y++) ex.fill(1, y * W + x0, y * W + Math.max(x0, x1)); };
  (boites || []).forEach(b => { if(!b || !(b.w > 0) || !(b.h > 0)) return; const e = .6 * b.h;
    bouche((b.cx - b.w / 2 - e) * K, (b.cy - b.h / 2 - e) * K, (b.cx + b.w / 2 + e) * K, (b.cy + b.h / 2 + e) * K); });
  const Ur = r => { const ms = r.mods.filter(m => m.z && m.z.length === 6), l = ms.map(m => m.z[5] / Math.max(.5, m.w || 1)).sort((a, b) => a - b); return l[l.length >> 1] * W; };
  const yc = m => (m.z[1] + m.z[3] / 2) * H;
  rgs.forEach(r => { const U = Ur(r); r.mods.forEach(m => { if(m.z && m.z.length === 6) bouche(m.z[4] * W - .2 * U, yc(m) - 1.3 * U, (m.z[4] + m.z[5]) * W + .2 * U, yc(m) + 1.3 * U); }); });
  // 1) fils de couleur dans les bandes de 1,6 à 3,6 modules au-dessus et au-dessous de chaque rangée (entre les rangées en priorité)
  const ycs = rgs.map(r => { const l = r.mods.filter(m => m.z && m.z.length === 6).map(yc).sort((a, b) => a - b); return l[l.length >> 1]; });
  const ys = ycs.slice().sort((a, b) => a - b), bandes = [];
  rgs.forEach((r, ri) => { const U = Ur(r), ms = r.mods.filter(m => m.z && m.z.length === 6);
    const x0 = Math.max(0, Math.floor(Math.min(...ms.map(m => m.z[4])) * W)), x1 = Math.min(W - 1, Math.ceil(Math.max(...ms.map(m => m.z[4] + m.z[5])) * W));
    [-1, 1].forEach(sg => { let ya = Math.max(0, Math.floor(Math.min(ycs[ri] + sg * 1.6 * U, ycs[ri] + sg * 3.6 * U))), yb = Math.min(H - 1, Math.ceil(Math.max(ycs[ri] + sg * 1.6 * U, ycs[ri] + sg * 3.6 * U)));
      if(yb - ya < 4 || x1 - x0 < 4) return; let n = 0, tot = 0; const f = [0, 0, 0, 0];
      for(let y = ya; y < yb; y++) for(let x = x0; x < x1; x++){ const i = y * W + x; tot++; if(ex[i]) continue; n++; for(let j = 0; j < 4; j++) if(coul[j][i] === 1) f[j]++; }
      if(n < .25 * tot) return;
      const inter = ys.length > 1 && ((sg < 0 && ycs[ri] > ys[0] + 1e-6) || (sg > 0 && ycs[ri] < ys[ys.length - 1] - 1e-6));
      bandes.push({inter, c: f.map(v => v / n), t: f.reduce((a, v) => a + v, 0) / n}); }); });
  const bi = bandes.filter(b => b.inter).length ? bandes.filter(b => b.inter) : bandes;
  const med = l => { l = l.slice().sort((a, b) => a - b); return l.length ? (l.length % 2 ? l[l.length >> 1] : (l[l.length / 2 - 1] + l[l.length / 2]) / 2) : 0; };
  const fil = med(bi.map(b => b.t)), filMax = bi.length ? Math.max(...bi.map(b => b.t)) : 0, nc = [0, 1, 2, 3].filter(j => bi.some(b => b.c[j] >= .005)).length;
  // 2) bornes visibles : part de pixels sombres juste au-dessus et au-dessous de chaque appareil (plastron : ~0)
  const T = [];
  rgs.forEach(r => { const U = Ur(r); r.mods.forEach(m => { if(!(m.z && m.z.length === 6)) return;
    const xa = Math.max(0, Math.round(m.z[4] * W + .1 * U)), xb = Math.min(W, Math.round((m.z[4] + m.z[5]) * W - .1 * U)), y = yc(m); if(xb - xa < 3) return;
    const face = []; for(let yy = Math.max(0, Math.round(y - .8 * U)); yy < Math.min(H, Math.round(y + .8 * U)); yy++) for(let x = xa; x < xb; x++) face.push(g[yy * W + x]);
    if(face.length < 20) return; const ref = med(face);
    [-1, 1].forEach(sg => { const ya = Math.max(0, Math.round(Math.min(y + sg * 1.35 * U, y + sg * 2.4 * U))), yb = Math.min(H, Math.round(Math.max(y + sg * 1.35 * U, y + sg * 2.4 * U)));
      if(yb - ya < 3) return; let n = 0, tot = 0, s = 0;
      for(let yy = ya; yy < yb; yy++) for(let x = xa; x < xb; x++){ const i = yy * W + x, v = g[i]; tot++; if(ex[i]) continue; n++; if(v < .45 * ref) s++; }
      if(n >= .3 * tot) T.push(s / n); }); }); });
  const Tm = T.length ? med(T) : 0;
  tab.ouvert = nc >= 2 && ((Tm >= .08 && fil >= .005) || (Tm >= .2 && filMax >= .02));
  tab.indicesOuvert = {fil: +fil.toFixed(3), filMax: +filMax.toFixed(3), couleurs: nc, bornes: +Tm.toFixed(3)};
  return tab;
}
// Porte-fusibles : un texte de fusible (gG, aM, 10x38, « fusible ») lu dans la colonne d'un appareil en fait un porte-fusible (pfus),
// avec le calibre s'il est lu. Ils vont par rangées : sur une rangée qui en a au moins 2, les appareils non reconnus collés à eux
// et de même largeur deviennent aussi des porte-fusibles « à vérifier ». Jamais de calibre inventé.
function fusibles(src, tab, boites){
  if(!tab || !tab.rangees || !boites || !boites.length) return tab; const W = src.width, H = src.height, T = window.TBOCR || {};
  if(!T.classe) return tab; const cl = T.classe, inc = m => m.t === "autre" && (m.lib || "?") === "?";
  const lus = boites.map(b => ({b, k: cl(b.t || "")})).filter(x => x.k.fus);
  let n = 0;
  tab.rangees.forEach(r => {
    r.mods.forEach(m => { if(!(m.z && m.z.length === 6) || m.t === "pfus") return;
      const x0 = m.z[4] * W, x1 = (m.z[4] + m.z[5]) * W, y0 = m.z[1] * H, y1 = (m.z[1] + m.z[3]) * H;
      const ici = lus.filter(x => x.b.cx >= x0 && x.b.cx <= x1 && x.b.cy >= y0 && x.b.cy <= y1); if(!ici.length) return;
      // un vrai disjoncteur (calibre + courbe lus, ou différentiel) n'est pas changé
      if(/^(d\d|dd|id)/.test(m.t || "") && !(m.doute && m.doute.length)) return;
      const cal = boites.filter(b => b.cx >= x0 && b.cx <= x1 && b.cy >= y0 && b.cy <= y1).map(b => cl(b.t || "")).map(k => k.amp || k.cal).find(v => v);
      const w = m.w || 1; Object.keys(m).forEach(k => { if(!["z", "p", "nom", "marque", "mqSrc"].includes(k)) delete m[k]; });
      m.t = "pfus"; m.w = w; if(cal) m.a = cal; n++; });
    const ms = r.mods.filter(m => m.z && m.z.length === 6).sort((a, b) => a.z[4] - b.z[4]);
    if(ms.filter(m => m.t === "pfus").length < 2) return;
    const lf = ms.filter(m => m.t === "pfus").map(m => m.z[5]).sort((a, b) => a - b), larg = lf[lf.length >> 1];
    for(let passe = 0; passe < 2; passe++) ms.forEach((m, i) => { if(!inc(m)) return;
      const voisin = [ms[i - 1], ms[i + 1]].some(v => v && v.t === "pfus"); if(!voisin || Math.abs(m.z[5] - larg) > .35 * larg) return;
      const w = m.w || 1; delete m.lib; m.t = "pfus"; m.w = w; m.doute = ["Porte-fusible probable (à côté d'autres porte-fusibles) : à vérifier"]; n++; });
  });
  if(n) tab.fusibles = n; return tab;
}
function decoupe(src, tab){
  if(!tab || !tab.rangees) return tab; const W = src.width, H = src.height; let touche = 0;
  const sur = m => m.t && !(m.t === "autre" && (m.lib || "?") === "?");
  for(const r of tab.rangees){ const ms = r.mods.filter(m => m.z); if(ms.length < 3 || r.places) continue;
    const Y0 = Math.min(...ms.map(m => (m.z[1] + .25 * m.z[3]) * H)), Y1 = Math.max(...ms.map(m => (m.z[1] + .75 * m.z[3]) * H));
    const X0 = Math.max(0, Math.min(...ms.map(m => m.z[0] * W))), X1 = Math.min(W, Math.max(...ms.map(m => (m.z[0] + m.z[2]) * W)));
    if(Y1 - Y0 < 8 || X1 - X0 < 20) continue;
    const {prof, k} = joints(src, X0, Y0, X1, Y1), pxl = v => (v * W - X0) * k;
    const U = [...ms].map(m => pxl(m.z[4] + m.z[5]) - pxl(m.z[4])).map((v, i) => v / LARGD(ms[i])).sort((a, b) => a - b)[ms.length >> 1];
    if(!(U > 6)) continue;
    // pics : maxima locaux nets (fenêtre 0,35 module), puis deux pics trop proches → le plus fort
    const moy = prof.reduce((s, v) => s + v, 0) / prof.length, et = Math.sqrt(prof.reduce((s, v) => s + (v - moy) ** 2, 0) / prof.length), seuil = moy + .8 * et;
    const win = Math.max(2, Math.round(.35 * U)); let pics = [];
    for(let i = 1; i < prof.length - 1; i++){ if(prof[i] < seuil) continue; let mx = true; for(let j = Math.max(0, i - win); j <= Math.min(prof.length - 1, i + win); j++) if(prof[j] > prof[i]){ mx = false; break; } if(mx) pics.push(i); }
    pics = pics.filter((p, i) => !(i && p - pics[i - 1] < 2));
    for(let i = pics.length - 1; i > 0; i--) if(pics[i] - pics[i - 1] < .45 * U){ if(prof[pics[i]] > prof[pics[i - 1]]) pics.splice(i - 1, 1); else pics.splice(i, 1); }
    const cases = []; for(let i = 1; i < pics.length; i++){ const l = pics[i] - pics[i - 1]; if(l >= .55 * U && l <= 8.5 * U) cases.push({a: pics[i - 1], b: pics[i], mods: []}); }
    if(cases.length < 2) continue;
    for(const m of ms){ const cx = pxl(m.z[4] + m.z[5] / 2), c = cases.find(c => cx >= c.a && cx < c.b); if(c) c.mods.push(m); }
    // garde-fou : la plupart des appareils lus doivent tomber seuls dans une case de la bonne taille
    const lus = ms.filter(sur), bien = lus.filter(m => { const c = cases.find(c => c.mods.includes(m)); if(!c || c.mods.filter(sur).length > 1) return false; const n = (c.b - c.a) / U, e = LARGD(m); return n > .6 * e && n < 1.7 * e + .3; });
    if(lus.length < 3 || bien.length < .6 * lus.length) continue;
    const retire = new Set(), cadre = new Map();   // cadre : appareil → [début, fin] en pixels de la bande
    for(let ci = 0; ci < cases.length; ci++){ const c = cases[ci]; if(!c.mods.length) continue; const n = (c.b - c.a) / U;
      const vrais = c.mods.filter(sur);
      // plusieurs disjoncteurs du même calibre dans une seule case : un seul appareil multipolaire (manettes reliées)
      const cals = vrais.map(m => /^d(\d+)$/.exec(m.t)).filter(Boolean);
      // (sur 2 places seulement, ce sont presque toujours deux disjoncteurs dont le joint n'a pas été vu : Yo, 03/12/2026, deux C10 fusionnés)
      if(vrais.length >= 2 && cals.length === vrais.length && cals.every(x => x[1] === cals[0][1]) && Math.round(n) >= 3 && vrais.length < Math.round(n)){
        const m = vrais[0], cal = +cals[0][1], p = Math.round(n);
        if(p >= 4 && TETRA.includes(cal)) m.t = "d" + cal + "t"; else { m.t = "autre"; m.lib = "Disj. " + p + "P " + cal + "A"; m.w = p; }
        c.mods.filter(x => x !== m).forEach(x => retire.add(x)); cadre.set(m, [c.a, c.b]); continue; }
      if(vrais.length >= 2) continue;   // deux appareils différents dans une case : un joint n'a pas été vu, on ne touche à rien
      // un « ? » qui double un appareil lu dans la même case : doublon
      const m = vrais[0] || c.mods[0]; c.mods.filter(x => x !== m).forEach(x => retire.add(x));
      const e = LARGD(m);
      if(Math.abs(n - e) < .45){ cadre.set(m, [c.a, c.b]); continue; }
      if(n < e){ // case trop étroite (joint intérieur : bouton test, manette) → on l'élargit avec les cases vides voisines
        let a = c.a, b = c.b, i = ci - 1, j = ci + 1;
        while((b - a) / U < e - .45){ const g = i >= 0 && !cases[i].mods.length && cases[i].b === a ? cases[i] : null, d = j < cases.length && !cases[j].mods.length && cases[j].a === b ? cases[j] : null;
          if(!g && !d) break; if(d && (!g || (b - a + d.b - d.a) / U <= e + .45)){ b = d.b; d.used = true; j++; } else { a = g.a; g.used = true; i--; } }
        if(Math.abs((b - a) / U - e) < .5) cadre.set(m, [a, b]); continue; }
      // case plus large : disjoncteur 2 places (1P+N large, 2P), tri / tétra (un seul calibre lu), ou « ? » de grande taille
      const p = Math.round(n * 2) / 2, d1 = /^d(\d+)$/.exec(m.t);
      // (Yo, 03/12/2026 : un C10 passé à 2 places alors qu'un joint n'avait pas été vu → on garde 1 place et on le signale)
      if(d1 && p <= 2.5){ (m.doute = m.doute || []).push("Place plus large que prévu : disjoncteur 2 places, ou appareil voisin pas vu. À vérifier"); cadre.set(m, [c.a, Math.min(c.b, c.a + U)]); }
      else if(d1 && p <= 4.5){ const cal = +d1[1], q = Math.round(n); if(q >= 4 && TETRA.includes(cal)) m.t = "d" + cal + "t"; else { m.t = "autre"; m.lib = "Disj. " + q + "P " + cal + "A"; m.w = q; } cadre.set(m, [c.a, c.b]); }
      else if(!sur(m) && p <= 4.5){ m.w = Math.max(1, p); cadre.set(m, [c.a, c.b]); } }
    // cases vides entre deux appareils lus : un appareil (ou un obturateur) que la lecture n'a pas vu
    const ancr = cases.filter(c => c.mods.some(m => cadre.has(m))), dbt = ancr.length ? ancr[0].a : 0, fn = ancr.length ? ancr[ancr.length - 1].b : 0, ajout = [];
    for(const c of cases){ if(c.mods.length || c.used || c.a < dbt || c.b > fn) continue; const n = (c.b - c.a) / U; if(n < .75 || n > 4.5) continue;
      const m = {t: "autre", lib: "?", w: Math.max(1, Math.round(n * 2) / 2), nom: "", doute: ["Appareil (ou obturateur) vu mais pas reconnu"]}; ajout.push(m); cadre.set(m, [c.a, c.b]); }
    if(!cadre.size) continue;
    r.mods = r.mods.filter(m => !retire.has(m)).concat(ajout);
    // cadres et positions recalculés depuis les joints
    const nx = v => (v / k + X0) / W, lim = v => Math.max(0, Math.min(1, v)), r4 = v => Math.round(v * 1e4) / 1e4;
    for(const [m, [a, b]] of cadre){ if(!r.mods.includes(m)) continue; const yz = m.z ? [m.z[1], m.z[3]] : [ms[0].z[1], ms[0].z[3]];
      const d0 = nx(a), d1 = nx(b), mg = 1.1 * U / k / W; m.z = [r4(lim(d0 - mg)), r4(yz[0]), r4(lim(d1 + mg) - lim(d0 - mg)), r4(yz[1]), r4(d0), r4(d1 - d0)]; m._a = a; }
    for(const m of r.mods) if(m._a === undefined && m.z) m._a = pxl(m.z[4]);
    r.mods.sort((u, v) => (u._a ?? 1e9) - (v._a ?? 1e9));
    const p0 = Math.min(...r.mods.filter(m => typeof m.p === "number").map(m => m.p)); let fin = -1e9, a0 = r.mods[0]._a;
    for(const m of r.mods){ const w = LARGD(m), p = m._a === undefined ? fin : Math.round(p0 + (m._a - a0) / U); m.p = Math.max(p, fin === -1e9 ? p0 : fin); fin = m.p + w; delete m._a; }
    touche++; }
  if(touche) tab.decoupe = touche;
  return tab;
}
/* ---- Rangées trouvées à l'image (Yo, 08/12/2026 : armoire métal à 6 rangées, 2 seulement trouvées par le texte) ----
   Une rangée d'appareils, c'est une bande où des joints verticaux se répètent tous les modules (≈ 18 mm), même si rien n'y est lisible.
   La largeur d'un module U vient des rangées déjà lues. On mesure, pour chaque hauteur de la photo, combien le profil des joints
   se répète au pas U ; les bandes nettement périodiques qui ne sont pas déjà des rangées sont des rangées candidates.
   Elles sont ensuite relues agrandies : une bande sans aucun texte d'appareil (calibre, I ON, marque…) est écartée
   (les bandeaux d'étiquettes, eux aussi rayés au pas du module, n'ont que de l'écriture à la main). */
const medv = l => { l = l.filter(v => isFinite(v)).sort((a, b) => a - b); return l.length ? l[l.length >> 1] : NaN; };
function moduleU(src, tab){
  const W = src.width, l = [];
  for(const r of tab.rangees || []) for(const m of r.mods) if(m.z && m.z.length === 6 && !(m.t === "autre" && (m.lib || "?") === "?")) l.push(m.z[5] * W / LARGD(m));
  return l.length >= 3 ? medv(l) : NaN;
}
function carteJoints(src, U){
  const K = Math.min(1, 12 / U), w = Math.max(16, Math.round(src.width * K)), h = Math.max(16, Math.round(src.height * K));
  const c = toile(w, h), x = c.getContext("2d", {willReadFrequently: true}); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); c.width = c.height = 1;
  for(let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2];
  const gx = new Float32Array(w * h), hist = new Uint32Array(256);
  for(let y = 0; y < h; y++) for(let i = 1; i < w - 1; i++){ const v = Math.abs(g[y * w + i + 1] - g[y * w + i - 1]); gx[y * w + i] = v; hist[Math.min(255, v | 0)]++; }
  let n = 0, thr = 0; const tot = h * (w - 2); for(; thr < 255; thr++){ n += hist[thr]; if(n >= .85 * tot) break; }
  // bord vertical qui dure : au moins 9 pixels « bord » sur 13 dans la colonne (±1 px de côté)
  const E = new Uint8Array(w * h); for(let i = 0; i < w * h; i++) E[i] = gx[i] > thr ? 1 : 0;
  const C = new Uint16Array((h + 1) * w);   // cumul par colonne de E élargi à ±1 px
  for(let i = 0; i < w; i++) for(let y = 0; y < h; y++){ const e = E[y * w + i] | (i ? E[y * w + i - 1] : 0) | (i < w - 1 ? E[y * w + i + 1] : 0); C[(y + 1) * w + i] = C[y * w + i] + e; }
  const CV = new Uint16Array((h + 1) * w);
  for(let i = 0; i < w; i++) for(let y = 0; y < h; y++){ const a = Math.max(0, y - 6), b = Math.min(h, y + 7), v = C[b * w + i] - C[a * w + i] >= 9 && E[y * w + i] ? 1 : 0; CV[(y + 1) * w + i] = CV[y * w + i] + v; }
  return {K, w, h, g, CV, u: U * K};
}
// profil des joints d'une bande (hauteur yc ± b, en pixels réduits)
function profilBande(J, yc, b){ const {w, h, CV} = J, a = Math.max(0, Math.round(yc - b)), z = Math.min(h, Math.round(yc + b)), p = new Float32Array(w), n = Math.max(1, z - a);
  const i0 = J.xa || 0, i1 = J.xb || w; for(let i = i0; i < i1; i++) p[i] = (CV[z * w + i] - CV[a * w + i]) / n; return p; }
function periodique(p, u){ let best = 0; const w = p.length;
  for(let L = Math.max(2, Math.round(.85 * u)); L <= Math.round(1.15 * u); L++){ let s = 0; for(let i = 0; i + L < w; i++) s += p[i] * p[i + L]; if(s > best) best = s; }
  return best; }
// joints nets d'un profil : maxima locaux (fenêtre 0,35 module), deux trop proches → le plus fort (comme decoupe)
function picsProfil(prof, U){
  const moy = prof.reduce((s, v) => s + v, 0) / prof.length, et = Math.sqrt(prof.reduce((s, v) => s + (v - moy) ** 2, 0) / prof.length), seuil = moy + .8 * et;
  const win = Math.max(2, Math.round(.35 * U)); let pics = [];
  for(let i = 1; i < prof.length - 1; i++){ if(prof[i] < seuil) continue; let mx = true; for(let j = Math.max(0, i - win); j <= Math.min(prof.length - 1, i + win); j++) if(prof[j] > prof[i]){ mx = false; break; } if(mx) pics.push(i); }
  pics = pics.filter((p, i) => !(i && p - pics[i - 1] < 2));
  for(let i = pics.length - 1; i > 0; i--) if(pics[i] - pics[i - 1] < .45 * U){ if(prof[pics[i]] > prof[pics[i - 1]]) pics.splice(i - 1, 1); else pics.splice(i, 1); }
  return pics;
}
// la plus longue chaîne de joints espacés de 0,55 à 4,5 modules ; « un » = nombre de cases d'un module
function chaine(pics, u){ let best = null, cur = pics.length ? [pics[0]] : [];
  const ferme = () => { if(cur.length >= 3){ const un = cur.slice(1).filter((x, i) => Math.abs((x - cur[i]) / u - 1) < .25).length; if(!best || un > best.un) best = {pts: cur.slice(), un}; } };
  for(let i = 1; i < pics.length; i++){ const g = (pics[i] - pics[i - 1]) / u; if(g >= .55 && g <= 4.5) cur.push(pics[i]); else { ferme(); cur = [pics[i]]; } }
  ferme(); return best; }
function rangeesImage(src, tab, opt){
  opt = opt || {}; const W = src.width, H = src.height, U = opt.U || moduleU(src, tab); if(!(U > 8)) return [];
  const J = carteJoints(src, U), u = J.u, b = Math.max(3, Math.round(.9 * u));
  // largeur utile : autour des rangées déjà lues (pas les câbles à côté de l'armoire)
  const mz = (tab.rangees || []).flatMap(r => r.mods.filter(m => m.z && m.z.length === 6 && !(m.t === "autre" && (m.lib || "?") === "?")));
  if(mz.length){ J.xa = Math.max(0, Math.round((Math.min(...mz.map(m => m.z[4])) * W - 8 * U) * J.K)); J.xb = Math.min(J.w, Math.round((Math.max(...mz.map(m => m.z[4] + m.z[5])) * W + 8 * U) * J.K)); }
  // pour chaque hauteur : la chaîne de joints réguliers la plus longue
  const un = new Float32Array(J.h), ch = [];
  for(let y = b; y < J.h - b; y += 2){ const c = chaine(picsProfil(profilBande(J, y, b), u), u); un[y] = un[y + 1] = c ? c.un : 0; ch[y] = ch[y + 1] = c; }
  // rangées déjà trouvées (au moins 3 appareils reconnus) : leur hauteur est prise
  const conn = (tab.rangees || []).map(r => r.mods.filter(m => m.z && m.z.length === 6 && !(m.t === "autre" && (m.lib || "?") === "?"))).filter(ms => ms.length >= 3)
    .map(ms => [Math.min(...ms.map(m => m.z[1] * H * J.K)) - .5 * u, Math.max(...ms.map(m => (m.z[1] + m.z[3]) * H * J.K)) + .5 * u]);
  if(opt.trace){ opt.trace.push({conn, u, K: J.K}); for(let y = 0; y < J.h; y += 4) opt.trace.push([Math.round(y / J.K), un[y]]); }
  // suites de hauteurs avec au moins 4 cases d'un module (trous de moins d'un module tolérés) ; dans chaque suite, la meilleure hauteur
  const out = [], min = opt.min || 4; let y = 0;
  while(y < J.h){ if(un[y] < min){ y++; continue; } let z = y, trou = 0;
    while(z + 1 < J.h && (un[z + 1] >= min || trou < u)){ z++; trou = un[z] >= min ? 0 : trou + 1; }
    z -= trou; const ya = y, yb = z; y = z + 1;
    if(conn.some(([c0, c1]) => yb > c0 - .5 * u && ya < c1 + .5 * u)) continue;
    let yy = ya; for(let k = ya; k <= yb; k++) if(un[k] > un[yy]) yy = k;
    // plusieurs hauteurs au maximum : le milieu
    const tops = []; for(let k = ya; k <= yb; k++) if(un[k] === un[yy]) tops.push(k); yy = tops[tops.length >> 1];
    const best = ch[yy]; if(!best) continue;
    out.push({yc: yy / J.K, ya: ya / J.K, yb: yb / J.K, U, x0: best.pts[0] / J.K, x1: best.pts[best.pts.length - 1] / J.K, joints: best.pts.map(x => x / J.K), un: best.un}); }
  // largeur à relire : toute la largeur occupée par les rangées (les appareils d'une rangée ne sont pas tous vus par les joints)
  const xs = out.map(o => [o.x0, o.x1]).concat((tab.rangees || []).flatMap(r => r.mods.filter(m => m.z && m.z.length === 6).map(m => [m.z[4] * W, (m.z[4] + m.z[5]) * W])));
  const lx0 = Math.min(...xs.map(v => v[0])), lx1 = Math.max(...xs.map(v => v[1]));
  out.forEach(o => { o.lx0 = Math.max(0, lx0 - 3 * U); o.lx1 = Math.min(W, lx1 + 3 * U); });
  return out;
}
// Haut et bas de la photo, au-dessus de la première rangée et sous la dernière : sur une armoire à plusieurs rangées,
// une rangée courte (2 différentiels de tête, appareils posés seuls) n'a pas assez de joints pour être vue : on y relit des bandes agrandies.
function bandesBords(src, tab, U){
  const W = src.width, H = src.height, rg = (tab.rangees || []).map(r => r.mods.filter(m => m.z && m.z.length === 6)).filter(ms => ms.length >= 2);
  if(rg.length < 2 || !(U > 8)) return [];
  const all = rg.flat(), y0 = Math.min(...all.map(m => m.z[1])) * H, y1 = Math.max(...all.map(m => m.z[1] + m.z[3])) * H;
  const lx0 = Math.max(0, Math.min(...all.map(m => m.z[4])) * W - 3 * U), lx1 = Math.min(W, Math.max(...all.map(m => m.z[4] + m.z[5])) * W + 3 * U), out = [];
  for(let y = y0 - 2.4 * U; y - 2.6 * U > -2 * U; y -= 4.6 * U) out.push({yc: y, U, lx0, lx1, bord: 1});
  for(let y = y1 + 2.4 * U; y + 2.6 * U < H + 2 * U; y += 4.6 * U) out.push({yc: y, U, lx0, lx1, bord: 1});
  return out;
}
// Relit une bande agrandie (un module ≈ 230 px) : toutes les inscriptions, pour que TBOCR.tableau en refasse une rangée
async function lireBande(src, r, opt, deja){
  const W = src.width, H = src.height, U = r.U, x0 = r.lx0 ?? Math.max(0, r.x0 - 1.5 * U), x1 = r.lx1 ?? Math.min(W, r.x1 + 1.5 * U), dh = r.bord ? 3.3 : 2.6, y0 = Math.max(0, r.yc - dh * U), y1 = Math.min(H, r.yc + dh * U);   // (bande du bord : plus haute, la rangée peut y être décalée)
  const k = Math.max(1, Math.min(5, ((opt && opt.zoomBande) || 230) / U)), pw = 1400, n = Math.max(1, Math.ceil((x1 - x0) * k / pw)), nouv = [];
  // bande du bord : d'abord un coup d'œil à petite échelle ; rien qui ressemble à une inscription → pas de relecture agrandie (mur, capot nu)
  if(r.bord && !(opt && opt.tousBords)){ const k0 = Math.min(k, 90 / U), c0 = toile(Math.round((x1 - x0) * k0), Math.round((y1 - y0) * k0)), g0 = c0.getContext("2d", {willReadFrequently: true}); g0.imageSmoothingQuality = "high";
    g0.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c0.width, c0.height); const b0 = await detecter(c0, Math.max(c0.width, c0.height), {score: .5}); c0.width = c0.height = 1;
    // les inscriptions aperçues sont lues sur la photo : il en faut au moins une qui dise un appareil (I ON, calibre, marque…)
    let app = 0; const cl = window.TBOCR && window.TBOCR.classe;
    for(const b of b0.slice(0, 40)){ b.cx = x0 + b.cx / k0; b.cy = y0 + b.cy / k0; b.w /= k0; b.h /= k0; if(Math.max(b.w, b.h) > 3 * U || Math.min(b.w, b.h) < 2) continue;
      const q = await lire(src, b); if(q.t && q.c >= .5 && cl && cl(q.t).app){ app++; break; } }
    if(opt && opt.trace) opt.trace.push(`cases bord ${Math.round(r.yc)} : ${b0.length} inscriptions au coup d'œil, appareil ${app}`); if(!app) return nouv; }
  for(let j = 0; j < n; j++){ if(opt && opt.stop && opt.stop()) throw ARRET();
    const cx0 = x0 + j * (x1 - x0) / n - (j ? U : 0), cw = (x1 - x0) / n + (j ? U : 0) + (j < n - 1 ? U : 0), ch = y1 - y0;
    const c = toile(Math.round(cw * k), Math.round(ch * k)), x = c.getContext("2d", {willReadFrequently: true}); x.imageSmoothingQuality = "high";
    x.drawImage(src, cx0, y0, cw, ch, 0, 0, c.width, c.height);
    const bs = await detecter(c, Math.max(c.width, c.height), {score: .55}); c.width = c.height = 1; await pause();
    for(const b of bs){ b.cx = cx0 + b.cx / k; b.cy = y0 + b.cy / k; b.w /= k; b.h /= k;
      // déjà lu (sur la photo entière ou une bande voisine) : centre dans la boîte de l'autre, ou l'inverse
      const dans = (p, q) => Math.abs(p.cx - q.cx) < .65 * Math.max(q.w, q.h, 6) && Math.abs(p.cy - q.cy) < .65 * Math.max(Math.min(q.w, q.h), 6);
      if(Math.max(b.w, b.h) > 3 * U || Math.min(b.w, b.h) < 2 || nouv.concat(deja || []).some(o => dans(b, o) || dans(o, b))) continue;
      const q = await lire(src, b); if(!q.t || q.c < .5) continue; if(q.tour) b.a += b.a > 0 ? -Math.PI : Math.PI;
      // bandes du haut et du bas : seulement ce qui dit un appareil (les étiquettes à la main y feraient de fausses rangées)
      if(r.bord && !(window.TBOCR && window.TBOCR.classe && window.TBOCR.classe(q.t).app)) continue;
      nouv.push({cx: b.cx, cy: b.cy, w: b.w, h: b.h, a: b.a, s: b.s, t: q.t, c: q.c, bande: 1}); } }
  return nouv;
}
/* ---- Chaque rangée refaite case par case (Yo, 08/12/2026 : tableau de référence, rendu « quasi parfait » attendu) ----
   La face des appareils est repérée par la ligne des calibres (C16…) et des « I ON ». Sur cette face, les joints donnent
   les cases ; chaque case reçoit les inscriptions lues dedans (calibre, intensité, 30 mA, type, I ON, marque).
   Une case sans inscription est relue seule, agrandie. Une case lisse (aucun bord dedans) est une place vide (obturateur). */
function texture(src, x0, y0, x1, y1){
  const w = Math.max(4, Math.round(Math.min(60, x1 - x0))), h = Math.max(4, Math.round(w * (y1 - y0) / Math.max(1, x1 - x0)));
  const c = toile(w, h), x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data; c.width = c.height = 1; let n = 0, s = 0, m = 0;
  const g = i => .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2];
  for(let y = 1; y < h - 1; y++) for(let i = 1; i < w - 1; i++){ const p = (y * w + i) * 4; m += g(p); const v = Math.abs(g(p + 4) - g(p - 4)) + Math.abs(g(p + 4 * w) - g(p - 4 * w)); if(v > 40) s++; n++; }
  return {bords: n ? s / n : 0, lum: n ? m / n : 0};
}
// deux calibres collés par la lecture (« C16c16 », « C20C16 ») : le premier
function calColle(t){ const N = String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); if(N.length > 8) return 0;
  const m = /^[A-Z]?([BCD])(\d{1,2})[BCD]\d{1,2}$/.exec(N); return m && [2, 6, 10, 16, 20, 25, 32, 40, 50, 63].includes(+m[2]) ? +m[2] : 0; }
function moduleDeCase(lu, w){
  const cal = lu.cal, amp = lu.amp, ma = lu.ma, ty = lu.type;
  // intensité seule, ni 40 ni 63 A, sans 30 mA ni calibre : contacteur (heures creuses, 25 A…)
  if(amp && !ma && !cal && ![40, 63].includes(amp)) return {t: "cont", doute: ["Contacteur " + amp + " A ? (aucun « 30 mA » lu)"]};
  if(amp && (ma || w >= 1.75) && [40, 63].includes(amp) && ma !== 300){ const t = ty || "ac"; return ["ac", "a"].includes(t) || (t === "f" && amp === 40) ? {t: "id" + amp + t} : {t: "autre", lib: "ID " + amp + "A", w: 2}; }
  if(amp && (ma || w >= 1.75)) return {t: "autre", lib: "ID " + amp + "A" + (ma ? " " + ma + "mA" : ""), w: Math.max(2, w)};
  if(ma && cal) return ma === 30 && (cal === 16 || cal === 20) ? {t: "dd" + cal} : {t: "autre", lib: "DD " + cal + "A " + ma + "mA", w: Math.max(2, w)};
  if(cal && w >= 2.75) return w >= 3.75 && TETRA.includes(cal) ? {t: "d" + cal + "t"} : {t: "autre", lib: "Disj. " + Math.round(w) + "P " + cal + "A", w: Math.round(w)};
  if(cal) return [2, 10, 16, 20, 25, 32, 40].includes(cal) ? (w >= 1.75 ? {t: "d" + cal, w: 2} : {t: "d" + cal}) : {t: "autre", lib: "Disj. " + cal + "A", w: Math.max(1, w)};
  if(amp && ![40, 63].includes(amp)) return {t: "cont", w: Math.max(1, w), doute: ["Contacteur " + amp + " A ? (aucun « 30 mA » lu)"]};
  if(amp) return {t: "sect", a: amp};
  // 2 places, une manette « I ON », aucun calibre : différentiel de tête dont l'étiquette est illisible
  if(lu.levier && w >= 1.75 && w <= 2.5) return {t: "autre", lib: "Inter. diff.", w: 2, doute: ["Différentiel probable (2 places, aucun calibre lu) : intensité et type à vérifier"]};
  return null;
}
/* ---- Fin de la rangée : après le dernier appareil, les caches (obturateurs) sont une bande claire et unie jusqu'au bord
   de la fenêtre du plastron (Yo, 08/12/2026 : nombre exact de places). On avance tant que la teinte reste celle du cache ;
   un trait fin (joint entre deux caches) est passé. Rend l'abscisse de la fin, x0 s'il n'y a pas de cache, -1 si on ne sait pas. */
function finRangee(src, x0, y0, y1, U){
  const W = src.width, x1 = Math.min(W, x0 + 14 * U); if(x1 - x0 < U || y1 - y0 < 4) return x0;
  const k = Math.min(1, 12 / U), w = Math.max(4, Math.round((x1 - x0) * k)), h = Math.max(4, Math.round((y1 - y0) * k));
  const c = toile(w, h), x = c.getContext("2d", {willReadFrequently: true}); x.imageSmoothingQuality = "high"; x.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data; c.width = c.height = 1; const m = new Float32Array(w), s = new Float32Array(w);
  for(let i = 0; i < w; i++){ let a = 0, q = 0; for(let y = 0; y < h; y++){ const p = (y * w + i) * 4, v = .3 * d[p] + .59 * d[p + 1] + .11 * d[p + 2]; a += v; q += v * v; } m[i] = a / h; s[i] = Math.sqrt(Math.max(0, q / h - m[i] * m[i])); }
  const u = U * k, n0 = Math.max(2, Math.round(.8 * u)), deb = Math.min(w - 1, Math.max(1, Math.round(.15 * u)));
  const Lb = medv(Array.from(m.slice(deb, deb + n0))), tex = medv(Array.from(s.slice(deb, deb + n0)));
  if(!(tex < 14) || !(Lb > 90)) return x0;   // pas un cache uni et clair
  let ref = Lb, mauvais = 0, fin = 0, coupe = false;
  for(let i = deb; i < w; i++){ if(Math.abs(m[i] - ref) < 16 && s[i] < 24){ mauvais = 0; fin = i + 1; ref = .9 * ref + .1 * m[i]; } else if(++mauvais >= .35 * u){ coupe = true; break; } }
  if(!coupe) return x1 >= W - 1 ? -1 : -1;
  return fin < .5 * u ? x0 : x0 + fin / k;
}
async function lireCase(src, x0, y0, x1, y1, U){
  const k = Math.max(1, Math.min(6, 230 / U)), c = toile(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)), x = c.getContext("2d", {willReadFrequently: true});
  x.imageSmoothingQuality = "high"; x.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  const bs = await detecter(c, Math.max(c.width, c.height), {score: .5}); c.width = c.height = 1; const out = [];
  for(const b of bs){ b.cx = x0 + b.cx / k; b.cy = y0 + b.cy / k; b.w /= k; b.h /= k; if(Math.min(b.w, b.h) < 2) continue;
    const q = await lire(src, b); if(q.t && q.c >= .5) out.push({cx: b.cx, cy: b.cy, w: b.w, h: b.h, a: b.a, s: b.s, t: q.t, c: q.c, cas: 1}); }
  return out;
}
/* ---- Calibre pâle (gris clair sur blanc, face surexposée) : la zone est agrandie et son contraste renforcé avant d'y chercher le texte ---- */
async function lireFort(src, x0, y0, x1, y1, U){
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(src.width, x1); y1 = Math.min(src.height, y1); if(x1 - x0 < 4 || y1 - y0 < 4) return [];
  const k = Math.max(1, Math.min(8, 300 / U)), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k), c = toile(w, h), x = c.getContext("2d", {willReadFrequently: true});
  x.imageSmoothingQuality = "high"; x.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
  const im = x.getImageData(0, 0, w, h), d = im.data, hist = new Uint32Array(256);
  for(let i = 0; i < d.length; i += 4) hist[(.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]) | 0]++;
  const pc = q => { let n = 0; for(let v = 0; v < 256; v++){ n += hist[v]; if(n >= q * w * h) return v; } return 255; }, lo = pc(.02), hi = pc(.97);
  if(hi - lo < 12){ c.width = c.height = 1; return []; }
  const lut = new Uint8ClampedArray(256); for(let v = 0; v < 256; v++) lut[v] = 255 * Math.pow(Math.min(1, Math.max(0, (v - lo) / (hi - lo))), 2.5);
  for(let i = 0; i < d.length; i += 4){ d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
  x.putImageData(im, 0, 0);
  const bs = await detecter(c, Math.max(w, h), {score: .45}), out = [];
  for(const b of bs){ if(Math.min(b.w, b.h) < 6) continue; const q = await lire(c, b);
    if(q.t && q.c >= .5) out.push({cx: x0 + b.cx / k, cy: y0 + b.cy / k, w: b.w / k, h: b.h / k, a: b.a, s: b.s, t: q.t, c: q.c, cas: 1, fort: 1}); }
  c.width = c.height = 1; return out;
}
async function relitCases(src, tab, boites, opt){
  opt = opt || {}; const T = window.TBOCR || {}, W = src.width, H = src.height, U = moduleU(src, tab);
  if(!(U > 8) || !T.classe || !tab || !tab.rangees) return {tab, nouv: []};
  const K = boites.concat(opt.orph || []).map(b => ({b, k: T.classe(b.t || "")})), r4 = v => Math.round(v * 1e4) / 1e4, nouv = [];
  const sur = m => m.t && !(m.t === "autre" && (m.lib || "?") === "?");
  let refaites = 0; const debuts = [];
  // rangée courte jamais assemblée (2 différentiels de tête, appareils posés seuls) : des « I ON », intensités ou 30 mA lus
  // hors de toute rangée, alignés → rangée à essayer case par case
  const zr = tab.rangees.map(r => r.mods.filter(m => m.z && m.z.length === 6)).filter(ms => ms.length).map(ms => [Math.min(...ms.map(m => m.z[1])) * H - U, Math.max(...ms.map(m => m.z[1] + m.z[3])) * H + U]);
  const seuls = K.filter(x => (x.k.levier || x.k.amp || x.k.ma) && !zr.some(([a, b]) => x.b.cy > a && x.b.cy < b)).sort((p, q) => p.b.cy - q.b.cy), groupes = [];
  for(const x of seuls){ const g = groupes.find(g => Math.abs(g.y - x.b.cy) < 1.5 * U); if(g){ g.l.push(x); g.y = medv(g.l.map(v => v.b.cy)); } else groupes.push({y: x.b.cy, l: [x]}); }
  const pseudos = groupes.filter(g => g.l.some(x => x.k.levier) && g.l.length >= 1).map(g => ({mods: [], _pseudo: {x0: Math.min(...g.l.map(x => x.b.cx)) - 3 * U, x1: Math.max(...g.l.map(x => x.b.cx)) + 3 * U, y0: Math.min(...g.l.map(x => x.b.cy)) - 2 * U, y1: Math.max(...g.l.map(x => x.b.cy)) + 2 * U}}));
  if(opt.trace) opt.trace.push(`cases : ${pseudos.length} rangée(s) à essayer hors du texte`);
  const aFaire = tab.rangees.concat(pseudos), gardees = [];
  for(let ri = 0; ri < aFaire.length; ri++){ const r = aFaire[ri], ps = r._pseudo;
    if(opt.stop && opt.stop()) throw ARRET();
    const ms = r.mods.filter(m => m.z && m.z.length === 6); if(ms.length < 2 && !ps) continue;
    const mx0 = ps ? ps.x0 : Math.min(...ms.map(m => m.z[4])) * W, mx1 = ps ? ps.x1 : Math.max(...ms.map(m => m.z[4] + m.z[5])) * W, my0 = ps ? ps.y0 : Math.min(...ms.map(m => m.z[1])) * H, my1 = ps ? ps.y1 : Math.max(...ms.map(m => m.z[1] + m.z[3])) * H;
    const dans = x => x.b.cx > mx0 - 3 * U && x.b.cx < mx1 + 3 * U && x.b.cy > my0 - U && x.b.cy < my1 + U;
    const cals = K.filter(x => (x.k.cal || calColle(x.b.t)) && dans(x)).map(x => x.b.cy), ons = K.filter(x => x.k.levier && dans(x)).map(x => x.b.cy), mqs = K.filter(x => x.k.marque && dans(x)).map(x => x.b.cy);
    if(opt.trace) opt.trace.push(`cases rangée ${ri} : ${cals.length} calibres, ${ons.length} leviers, ${mqs.length} marques`);
    if(cals.length + ons.length < (ps ? 1 : 3) && mqs.length < 3) continue;
    // bas de la face : sous la ligne des calibres (ou sous les « I ON », ou 2,7 modules sous les logos)
    const yb = cals.length >= 3 ? medv(cals) + .4 * U : ons.length >= 3 || (ps && ons.length) ? medv(ons) + 1.2 * U : cals.length + ons.length >= 3 ? medv(cals.concat(ons)) + .8 * U : medv(mqs) + 2.7 * U, yh = yb - 2.7 * U;
    const X0 = Math.max(0, mx0 - 12 * U), X1 = Math.min(W, mx1 + 12 * U);
    const {prof, k} = joints(src, X0, yh + .6 * U, X1, yb - .7 * U), u = U * k;
    const pics = picsProfil(prof, u); let ch = chaine(pics, u);
    // rangée courte sans joints nets (ombre, photo floue) : un appareil par « I ON » lu, sa largeur = l'écart avec le suivant
    if(ps){
      const l = await lireCase(src, Math.max(0, mx0 - 4 * U), yh, Math.min(W, mx1 + 8 * U), yb + .2 * U, U); nouv.push(...l); K.push(...l.map(b => ({b, k: T.classe(b.t || "")})));
      const lv = l.concat(K.filter(x => x.k.levier && x.b.cy > yh && x.b.cy < yb + .3 * U && x.b.cx > mx0 - 4 * U && x.b.cx < mx1 + 8 * U).map(x => x.b)).filter(b => T.classe(b.t || "").levier).sort((p, q) => p.cx - q.cx)
        .filter((b, i, a) => !i || b.cx - a[i - 1].cx > .6 * U);
      if(opt.trace) opt.trace.push(`cases rangée ${ri} : ${lv.length} « I ON » lus (sans joints)`);
      if(!lv.length) continue;
      const ec = lv.slice(1).map((b, i) => b.cx - lv[i].cx), e0 = ec.length ? Math.min(...ec) : 2 * U, wl = Math.max(1, Math.round(e0 / U));
      const pts = [lv[0].cx - wl * U / 2]; lv.forEach((b, i) => pts.push(i < lv.length - 1 && ec[i] < (wl + .6) * U ? (b.cx + lv[i + 1].cx) / 2 : b.cx + wl * U / 2));
      ch = {pts: pts.map(x => (x - X0) * k), un: 0, leviers: true}; }
    if(!ch || (ch.un < 2 && !(ps && ch.pts.length >= 2))) continue;
    // la chaîne doit couvrir les appareils déjà lus
    const px = v => (v - X0) * k, xa = ch.pts[0], xz = ch.pts[ch.pts.length - 1];
    const lus = ms.filter(sur), couverts = lus.filter(m => { const c = px((m.z[4] + m.z[5] / 2) * W); return c > xa && c < xz; });
    if(opt.trace) opt.trace.push(`cases rangée ${ri} : chaîne ${ch.pts.length - 1} cases, couverts ${couverts.length}/${lus.length}`);
    if(lus.length && couverts.length < .7 * lus.length) continue;
    let cases = []; for(let i = 1; i < ch.pts.length; i++) cases.push({a: ch.pts[i - 1] / k + X0, b: ch.pts[i] / k + X0});
    // appareils déjà reconnus hors de la chaîne (joint pas vu au bout) : gardés avec leur place lue avant
    for(const m of lus){ const a = m.z[4] * W, b = (m.z[4] + m.z[5]) * W, cx = (a + b) / 2;
      if(cases.some(c => cx > c.a && cx < c.b) || cases.some(c => Math.min(b, c.b) - Math.max(a, c.a) > .5 * (b - a))) continue;
      cases.push({a: Math.max(a, ...cases.filter(c => c.b <= cx).map(c => c.b)), b: Math.min(b, ...cases.filter(c => c.a >= cx).map(c => c.a))}); }
    cases.sort((p, q) => p.a - q.a);
    const lit = l => { const o = {}; for(const x of l){ const q = x.k || T.classe(x.t || x.b.t || "");
      if(q.cal && !o.cal) o.cal = q.cal; if(!o.cal && !q.cal){ const v = calColle((x.b || x).t); if(v) o.cal = v; } if(q.amp && !o.amp) o.amp = q.amp; if(q.ma && !o.ma) o.ma = q.ma; if(q.type && !o.type) o.type = q.type;
      if(q.levier) o.levier = true; if(q.marque) o.marque = true; if(q.ref) o.ref = true; if(q.fus) o.fus = true; } return o; };
    const ancienDe = c => ms.filter(m => { const cx = (m.z[4] + m.z[5] / 2) * W; return cx > c.a && cx < c.b; });
    const preuve = c => c.o.cal || c.o.amp || c.o.ma || c.o.levier || c.o.marque || c.o.ref || c.o.fus || c.anc.some(sur);
    const remplit = async (c, relire) => { c.w = Math.round((c.b - c.a) / U * 2) / 2; c.anc = ancienDe(c);
      c.o = lit(K.filter(x => x.b.cx > c.a && x.b.cx < c.b && x.b.cy > yh - .3 * U && x.b.cy < yb + .3 * U));
      if(relire && !c.o.cal && !c.o.amp && !c.o.ma){ const l = (await lireCase(src, c.a - .8 * U, yh, c.b + .8 * U, yb + .3 * U, U)).filter(b => b.cx > c.a - .1 * U && b.cx < c.b + .1 * U); nouv.push(...l); c.l = l; Object.assign(c.o, lit(l.map(b => ({b, k: T.classe(b.t)}))), c.o); }
      c.tx = texture(src, c.a + .15 * (c.b - c.a), yh + .3 * U, c.b - .15 * (c.b - c.a), yb - .3 * U); };
    for(const c of cases) await remplit(c, false);
    // différentiel coupé en deux par son bouton test : deux cases d'un module, intensité ou 30 mA lus dans l'une, aucun calibre
    const fusionne = async (i) => { const c = {a: cases[i].a, b: cases[i + 1].b}; await remplit(c, true); cases.splice(i, 2, c); };
    for(let i = 0; i < cases.length - 1; i++){ const p = cases[i], q = cases[i + 1];
      if(p.w <= 1.25 && q.w <= 1.25 && !p.o.cal && !q.o.cal && (p.o.amp || p.o.ma || p.o.type || q.o.amp || q.o.ma || q.o.type)) await fusionne(i); }
    // appareil de tête jamais lu (différentiel de 2 places en début de rangée) : les deux cases avant le premier appareil lu, relues ensemble
    let f0 = cases.findIndex(preuve);
    if(f0 >= 2 && cases[f0 - 1].w <= 1.25 && cases[f0 - 2].w <= 1.25 && cases[f0 - 1].tx.bords >= .06){ await fusionne(f0 - 2); f0 = cases.findIndex(preuve); }
    // différentiel de tête juste avant la chaîne (son joint de gauche n'a pas été vu) : 2 modules à gauche relus
    if(f0 === 0 && cases.length && !/^(id|dd)/.test((moduleDeCase(cases[0].o, cases[0].w) || {}).t || "") && !(cases[0].o.amp || cases[0].o.ma)){
      const c = {a: Math.max(0, cases[0].a - 2 * U), b: cases[0].a}; await remplit(c, true); if((c.o.amp || c.o.ma) && !c.o.cal) cases.unshift(c); }
    // les autres cases vides de texte sont relues une à une
    for(const c of cases) if(!preuve(c) && c.tx.bords >= .06 && !c.l) await remplit(c, true);
    // case avec seulement le logo (calibre pas lu), ou calibre douteux (« K2 » lu C2 au lieu de C32) : relue agrandie
    for(const c of cases){ if(c.l || c.w > 1.25 || c.tx.bords < .06) continue; const dou = c.o.cal && c.o.cal <= 3;
      if((c.o.cal && !dou) || c.o.amp || c.o.ma || c.o.ref || c.o.fus) continue;
      // (lecture plus large que la case : le texte d'un module étroit se lit mal seul ; on ne garde que ce qui tombe dans la case)
      const av = c.o.cal; delete c.o.cal; const l = (await lireCase(src, c.a - .8 * U, yh, c.b + .8 * U, yb + .3 * U, U)).filter(b => b.cx > c.a - .1 * U && b.cx < c.b + .1 * U); nouv.push(...l); c.l = l;
      const o2 = lit(l.map(b => ({b, k: T.classe(b.t)}))); if(o2.cal) c.o.cal = o2.cal; else if(av){ c.o.cal = av; c.dou = av; }
      ["amp", "ma", "type", "levier", "ref"].forEach(k => { if(o2[k] && !c.o[k]) c.o[k] = o2[k]; }); }
    // calibre toujours pas lu (ou douteux) : bas de la face relu en contraste renforcé ; deux calibres côte à côte dans une case de 2 modules → deux appareils
    if(!opt.sansFort) for(let i = 0; i < cases.length; i++){ const c = cases[i]; if(c.tx.bords < .06 || c.w > 2.25) continue;
      if((c.o.cal && !c.dou) || c.o.amp || c.o.ma || c.o.ref || c.o.fus) continue;
      const l = (await lireFort(src, c.a - .3 * U, yb - 1.2 * U, c.b + .3 * U, yb + .6 * U, U)).filter(b => b.cx > c.a - .05 * U && b.cx < c.b + .05 * U);
      const cs = l.map(b => ({b, cal: T.classe(b.t).cal || calColle(b.t)})).filter(v => v.cal >= 6), o2 = lit(l.map(b => ({b, k: T.classe(b.t)})));
      if(opt.trace) opt.trace.push(`cases rangée ${ri} contraste [${Math.round(c.a)}-${Math.round(c.b)}] : ${l.map(b => b.t + "@" + b.c.toFixed(2)).join(" ")}`);
      const mi = (c.a + c.b) / 2, g = cs.filter(v => v.b.cx < mi), dr = cs.filter(v => v.b.cx >= mi);
      if(c.w >= 1.75 && g.length && dr.length && !o2.amp && !o2.ma){ const p = {a: c.a, b: mi}, q = {a: mi, b: c.b}; await remplit(p, false); await remplit(q, false);
        if(!p.o.cal){ p.o.cal = g[0].cal; p.pale = g[0].b.c; } if(!q.o.cal){ q.o.cal = dr[0].cal; q.pale = dr[0].b.c; } cases.splice(i, 1, p, q); i++; continue; }
      if(c.w >= 1.75 && (o2.amp || o2.ma)){ ["amp", "ma", "type"].forEach(k => { if(o2[k] && !c.o[k]) c.o[k] = o2[k]; }); continue; }
      if(cs.length){ c.o.cal = cs[0].cal; c.pale = cs[0].b.c; delete c.dou; } }
    // case de 2 modules qui ne porte qu'un appareil d'un module (joint du milieu pas vu) : coupée en deux, l'autre moitié relue
    const u1 = medv(cases.filter(c => c.w >= .75 && c.w <= 1.25).map(c => c.b - c.a)) || U;
    for(let i = 0; i < cases.length; i++){ const c = cases[i]; if(c.w < 1.75 || c.w > 2.25 || cases.filter(x => x.w <= 1.25).length < 4) continue;
      if(c.o.ma || /^(id|dd)/.test((moduleDeCase(c.o, c.w) || {}).t || "")) continue;
      const tx = K.filter(x => x.b.cx > c.a && x.b.cx < c.b && x.b.cy > yh - .3 * U && x.b.cy < yb + .3 * U && (x.k.cal || x.k.amp || x.k.levier)).map(x => x.b.cx)
        .concat((c.l || []).filter(b => { const q = T.classe(b.t || ""); return q.cal || q.amp || q.levier; }).map(b => b.cx));
      const mi = (c.a + c.b) / 2; if(!tx.length || !(tx.every(x => x < mi - .15 * u1) || tx.every(x => x > mi + .15 * u1))) continue;
      const p = {a: c.a, b: mi}, q = {a: mi, b: c.b}; await remplit(p, false); await remplit(q, false);
      for(const h of [p, q]) if(!(h.o.cal || h.o.amp) && h.tx.bords >= .06) await remplit(h, true);
      cases.splice(i, 1, p, q); i++; }
    // case de 2½ à 4 modules dans une rangée de modules simples (joints pas vus) : coupée en modules, gardée si au moins 2 calibres y sont lus
    for(let i = 0; i < cases.length; i++){ const c = cases[i], n = Math.round((c.b - c.a) / u1);
      if(n < 2 || (c.b - c.a) / u1 > 4.4 || ((c.b - c.a) / u1 < 2.25 && n === 2) || cases.filter(x => x.w <= 1.25).length < 4) continue;
      if(c.o.ma || /^(id|dd)/.test((moduleDeCase(c.o, c.w) || {}).t || "")) continue;
      const ss = []; for(let j = 0; j < n; j++){ const s = {a: c.a + j * (c.b - c.a) / n, b: c.a + (j + 1) * (c.b - c.a) / n}; await remplit(s, false); if(!(s.o.cal || s.o.amp) && s.tx.bords >= .06) await remplit(s, true); ss.push(s); }
      if(ss.filter(s => s.o.cal || s.o.amp).length < 2) continue;
      cases.splice(i, 1, ...ss); i += n - 1; }
    // appareils après le dernier joint vu : case par case vers la droite tant qu'un calibre est lu
    for(let n = 0; n < 6 && cases.length; n++){ const z = cases[cases.length - 1], c = {a: z.b, b: z.b + u1}; if(c.b > W) break; await remplit(c, false);
      if(c.tx.bords < .06) break; if(!(c.o.cal || c.o.amp)) await remplit(c, true); if(!(c.o.cal || c.o.amp)) break; cases.push(c); }
    // hors des appareils : à gauche rien (bord du plastron), à droite seulement les places vides (obturateurs)
    f0 = cases.findIndex(preuve);
    // différentiel de tête illisible : les rangées du dessus commencent par un différentiel, 2 modules plus à gauche (même plastron)
    if(f0 >= 0 && debuts.length >= 2 && debuts.every(d => d.id) && !/^(id|dd)/.test((moduleDeCase(cases[f0].o, cases[f0].w) || {}).t || "")){
      const [d1, d2] = debuts.slice(-2), att = d2.a + (d2.a - d1.a) / Math.max(1, d2.y - d1.y) * (yb - d2.y);
      // des appareils d'un module manquent aussi entre le différentiel et la chaîne : relus un par un vers la gauche
      for(let n = 0; n < 4 && cases[f0].a - att > 2.6 * u1 && cases[f0].a - att < 7 * u1; n++){ const c = {a: cases[f0].a - u1, b: cases[f0].a}; await remplit(c, true);
        if(c.tx.bords < .06 || c.o.amp || c.o.ma) break; cases.splice(f0, 0, c); }
      if(cases[f0].a - att > 1.5 * u1 && cases[f0].a - att < 2.6 * u1){ const c = {a: cases[f0].a - 2 * u1, b: cases[f0].a}; await remplit(c, true);
        if(c.tx.bords >= .06 && !c.o.cal){ c.id = true; cases.splice(f0, 0, c); } } }
    let f1 = cases.length - 1; while(f1 >= 0 && !preuve(cases[f1])) f1--;
    if(f0 < 0) continue;
    let fin1 = f1; while(fin1 + 1 < cases.length && !preuve(cases[fin1 + 1]) && cases[fin1 + 1].tx.bords < .06) fin1++;
    cases = cases.slice(f0, fin1 + 1);
    if(opt.trace) opt.trace.push(`cases rangée ${ri} détail : ` + cases.map(c => `[${Math.round(c.a)}-${Math.round(c.b)} w${c.w} ${Object.keys(c.o).map(k => k + (c.o[k] === true ? "" : c.o[k])).join(",")} b${c.tx.bords.toFixed(2)}]`).join(" "));
    const mods = []; let nLus = 0, nVides = 0;
    for(const c of cases){ const o = c.o, w = c.w, ancien = c.anc;
      let m; const garde = ancien.find(sur), neuf = moduleDeCase(o, w) || (c.id ? {t: "autre", lib: "Inter. diff.", w: 2, doute: ["Différentiel de tête probable (aligné sur les rangées du dessus) : intensité et type à vérifier"]} : null);
      // (un différentiel déjà reconnu ne devient pas un interrupteur ou un contacteur parce que sa case est mal coupée)
      if(garde && (!neuf || neuf.t === garde.t || (garde.ref && garde.t !== "autre") || (/^(id|dd)/.test(garde.t) && /^(sect|cont|autre|d\d+)$/.test(neuf.t)))) m = garde;
      else if(neuf){ m = Object.assign({nom: ""}, neuf); if(garde){ m.nom = garde.nom || ""; if(garde.marque){ m.marque = garde.marque; m.mqSrc = garde.mqSrc; } } }
      else if(!preuve(c) && c.tx.bords < .06){ nVides++; continue; }   // obturateur : place vide
      else { m = ancien[0] && !sur(ancien[0]) ? ancien[0] : {t: "autre", lib: "?", nom: ""}; m.t = "autre"; m.lib = "?"; m.w = Math.max(1, w); m.doute = ["Appareil vu mais pas reconnu"]; }
      if(!m.nom){ const n = ancien.find(a => a.nom); if(n) m.nom = n.nom; }
      if(c.dou) m.doute = (m.doute || []).concat(`Calibre ${c.dou}A lu une seule fois (C32 mal lu ?) : à vérifier`);
      if(c.pale && c.pale < .8 && m !== garde) m.doute = (m.doute || []).concat("Calibre pâle sur la photo : à vérifier");
      if(sur(m)) nLus++;
      const zy0 = Math.max(0, yh - .4 * U), zy1 = Math.min(H, yb + .3 * U), mg = 1.1 * U;
      m.z = [r4(Math.max(0, c.a - mg) / W), r4(zy0 / H), r4((Math.min(W, c.b + mg) - Math.max(0, c.a - mg)) / W), r4((zy1 - zy0) / H), r4(c.a / W), r4((c.b - c.a) / W)];
      if(w >= 1.75 && m.t === "autre" && !m.w) m.w = w;
      m._a = c.a; m._w = w; mods.push(m); }
    // bout de case (½ ou 1½ module) collé à un différentiel et rien lu dedans : morceau du différentiel mal coupé, pas un appareil
    for(let i = mods.length - 1; i >= 0; i--){ const m = mods[i]; if(!(m.t === "autre" && m.lib === "?" && m._w % 1)) continue;
      if([mods[i - 1], mods[i + 1]].some(v => v && /^(id|dd)/.test(v.t))) mods.splice(i, 1); }
    mods.forEach(m => delete m._w);
    // on garde la nouvelle rangée seulement si elle reconnaît au moins autant d'appareils
    if(opt.trace) opt.trace.push(`cases rangée ${ri} : lus avant ${lus.length}, après ${nLus}, ${mods.length} appareils, ${nVides} vides : ` + mods.map(m => m.t === "autre" ? m.lib : m.t).join(" "));
    if(nLus < lus.length - Math.max(1, Math.floor(.1 * lus.length)) || !mods.length || mods.length < .8 * ms.length || (ps && !nLus)) continue;
    // aucun appareil déjà reconnu ne doit disparaître (case mal coupée qui avale un voisin) ; un seul toléré si la relecture en apporte 3 de plus
    const perdus = lus.map(m => m.t).filter((t, i, a) => mods.filter(m => m.t === t).length < a.filter(x => x === t).length).filter((t, i, a) => a.indexOf(t) === i)
      .reduce((s, t) => s + lus.filter(m => m.t === t).length - mods.filter(m => m.t === t).length, 0);
    if(opt.trace && perdus) opt.trace.push(`cases rangée ${ri} : ${perdus} appareil(s) reconnu(s) perdu(s)`);
    if(perdus > (nLus >= lus.length + 3 ? 1 : 0)) continue;
    const a0 = mods[0]._a; let fin = 0;   // positions avec la largeur d'un module mesurée sur cette rangée (perspective)
    for(const m of mods){ m.p = Math.max(fin, Math.round((m._a - a0) / u1)); fin = m.p + LARGD(m); delete m._a; }
    r.mods = mods; r.places = Math.max(fin, Math.round((cases[cases.length - 1].b - cases[0].a) / u1));
    // nombre de places de la rangée : du premier appareil au bout des caches
    try{ const xe = finRangee(src, cases[cases.length - 1].b, yh + .4 * U, yb - .4 * U, u1); r._pl = xe > 0 ? Math.round((xe - cases[0].a) / u1) : 0;
      if(opt.trace) opt.trace.push(`cases rangée ${ri} : fin des caches ${Math.round(xe)}, ${r._pl} places (occupées ${r.places})`); }catch(e){}
    if(!ps) debuts.push({a: a0, y: yb, id: /^(id|dd)/.test(mods[0].t) || mods[0].lib === "Inter. diff."}); r.vides = nVides; refaites++; if(ps){ delete r._pseudo; r._y = yb; gardees.push(r); } }
  // rangées ajoutées, rangées dans l'ordre de la photo (de haut en bas)
  if(gardees.length){ const yr = r => r._y ?? medv(r.mods.filter(m => m.z).map(m => (m.z[1] + m.z[3]) * H)); tab.rangees = tab.rangees.concat(gardees).sort((a, b) => yr(a) - yr(b)); tab.rangees.forEach(r => delete r._y); tab.ajoutees = gardees.length; }
  if(refaites) tab.cases = refaites;
  // toutes les rangées d'un tableau ont la même largeur (Yo) : la largeur mesurée sur au moins 2 rangées (à 1 place près) vaut pour toutes
  const pl = tab.rangees.map(r => r._pl).filter(v => v > 0), occ = Math.max(0, ...tab.rangees.map(r => r.places || 0));
  let mes = 0, voix = 0; for(const v of pl){ const n = pl.filter(x => Math.abs(x - v) <= 1).length; if(n > voix || (n === voix && v > mes)){ voix = n; mes = v; } }
  if(voix >= 2 && mes >= occ && mes <= 26){ tab.places = mes; tab.rangees.forEach(r => { if(r.places) r.places = mes; });
    tab.larg = Math.max(tab.larg || 0, [13, 18, 24].find(n => n >= mes) || 24);
    if(![13, 18, 24].includes(mes)) tab.note = ((tab.note || "") + " " + mes + " places mesurées par rangée.").trim(); }
  tab.rangees.forEach(r => delete r._pl);
  return {tab, nouv};
}
/* ---- Reconnaissance à l'aspect : petit modèle entraîné sur les photos de modules (famille, marque, signature) ---- */
const MOD = {pret: null};
function chargerModele(base){
  if(MOD.pret) return MOD.pret;
  MOD.pret = (async () => { if(!S.ort) throw new Error("lecteur");
    const info = await (await fetch(base + "modules.json")).json();
    let buf; try{ const r = await fetch(base + "modules.onnx"); if(!r.ok) throw 0; buf = await r.arrayBuffer(); }
    catch(e){ const t = await (await fetch(base + "modules.b64.txt")).text(), b = atob(t.trim()), u = new Uint8Array(b.length); for(let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); buf = u.buffer; }
    MOD.s = await S.ort.InferenceSession.create(new Uint8Array(buf), {executionProviders: ["wasm"]}); MOD.info = info; })();
  MOD.pret.catch(() => { MOD.pret = null; }); return MOD.pret;
}
// Une image de module (toile ou image) → {famille: [[nom, proba]…], marque: [[nom, proba]…], sig: [128]}
async function aspect(c){
  const [H, W] = MOD.info.taille, t = toile(W, H), x = t.getContext("2d", {willReadFrequently: true}); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, n = W * H, f = new Float32Array(3 * n), mo = [.485, .456, .406], et = [.229, .224, .225];
  for(let i = 0, j = 0; i < n; i++, j += 4) for(let k = 0; k < 3; k++) f[k * n + i] = (d[j + k] / 255 - mo[k]) / et[k];
  const o = await MOD.s.run({image: new S.ort.Tensor("float32", f, [1, 3, H, W])});
  const tri = (v, noms) => noms.map((nm, i) => [nm, v[i]]).sort((a, b) => b[1] - a[1]);
  return {famille: tri(o.famille.data, MOD.info.familles), marque: tri(o.marque.data, MOD.info.marques), sig: Array.from(o.signature.data, v => Math.round(v * 1e4) / 1e4)};
}
// Découpe un appareil sur la photo (zone z donnée par TBOCR.tableau) et le reconnaît à l'aspect
async function aspectZone(src, z){ const W = src.width, H = src.height, x0 = z[4] * W, w = z[5] * W, y0 = z[1] * H, h = z[3] * H; if(w < 3 || h < 3) return null;
  const c = toile(Math.max(8, Math.round(w)), Math.max(8, Math.round(h))); c.getContext("2d").drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height); const r = await aspect(c); c.width = c.height = 1; return r; }
/* ---- Scan complet : lecture, assemblage, couleur ; relecture agrandie ×2 si la photo est prise de loin ----
   (photos de Yo du 02/12/2026 : de près tout est lu, de loin le texte fait 3 à 5 px et rien n'est trouvé) */
const reconnus = t => (t && t.rangees || []).reduce((s, r) => s + r.mods.filter(m => !(m.t === "autre" && m.lib === "?")).length, 0);
/* ---- Gros plan sur chaque rangée : les petites inscriptions (référence R9ERA263, « Type A », « DM C16 ») font 3 à 8 px
   sur la photo entière et ne sont pas trouvées. On redécoupe chaque rangée agrandie, on y cherche le texte,
   et on garde seulement ce qui dit l'appareil (référence, type, calibre « DM C16 ») et qui n'avait pas été vu. */
async function grosPlan(src, tab, boites, dit, opt){
  const T = window.TBOCR, W = src.width, H = src.height, nouv = [], rg = (tab.rangees || []).filter(r => r.mods.some(m => m.z));
  // zone déjà lue ET comprise (calibre, intensité, marque, levier, référence, type) : inutile de la relire
  const deja = b => boites.some(o => { if(!o.t) return false; const k = T.classe(o.t); if(!(k.cal || k.amp || k.marque || k.levier || k.ref || k.type || k.ma)) return false;
    const c = cadre(o), d = cadre(b), ix = Math.min(c.x1, d.x1) - Math.max(c.x0, d.x0), iy = Math.min(c.y1, d.y1) - Math.max(c.y0, d.y0);
    return ix > 0 && iy > 0 && ix * iy > .4 * Math.min((c.x1 - c.x0) * (c.y1 - c.y0), (d.x1 - d.x0) * (d.y1 - d.y0)); });
  for(let i = 0; i < rg.length; i++){ const ms = rg[i].mods.filter(m => m.z && m.t !== "vide"); if(!ms.length) continue;
    if(opt.stop && opt.stop()) throw ARRET(); dit(i / rg.length);
    const x0 = Math.min(...ms.map(m => m.z[4])) * W, x1 = Math.max(...ms.map(m => m.z[4] + m.z[5])) * W, y0 = Math.min(...ms.map(m => m.z[1])) * H, y1 = Math.max(...ms.map(m => m.z[1] + m.z[3])) * H;
    // rangée déjà relue agrandie (bande) : le gros plan referait le même travail
    if(!opt.tousGrosPlans){ const ici = boites.filter(b => b.cx > x0 && b.cx < x1 && b.cy > y0 && b.cy < y1); if(ici.length && ici.filter(b => b.bande).length >= .5 * ici.length) continue; }
    const larg = ms.reduce((s, m) => s + (m.w || (/^id\d+t|^d\d+t$/.test(m.t) ? 4 : /^(id|dd)|^(horl|dele|para|sect)$/.test(m.t) ? 2 : 1)), 0), pas = (x1 - x0) / Math.max(1, larg);
    // un module agrandi à ~230 px de large : la référence fait alors ~12 px de haut, lisible
    const k = Math.max(1, Math.min(5, 230 / pas)); if(opt.trace) opt.trace.push(`[rangée ${i} x ${Math.round(x0)}-${Math.round(x1)} y ${Math.round(y0)}-${Math.round(y1)} pas ${Math.round(pas)} k ${k.toFixed(1)}]`); if(k < 1.3) continue;
    const pw = 1400, n = Math.max(1, Math.ceil((x1 - x0) * k / pw));
    for(let j = 0; j < n; j++){ const cx0 = x0 + j * (x1 - x0) / n - (j ? pas : 0), cw = (x1 - x0) / n + (j ? pas : 0) + (j < n - 1 ? pas : 0), ch = y1 - y0;
      const c = toile(Math.round(cw * k), Math.round(ch * k)), x = c.getContext("2d", {willReadFrequently: true}); x.imageSmoothingQuality = "high";
      x.drawImage(src, cx0, y0, cw, ch, 0, 0, c.width, c.height);
      const bs = await detecter(c, Math.max(c.width, c.height), {score: .55}); c.width = c.height = 1; await pause();
      for(const b of bs){ b.cx = cx0 + b.cx / k; b.cy = y0 + b.cy / k; b.w /= k; b.h /= k;
        // (une zone déjà vue est relue quand même : en gros plan sa boîte est plus juste, et une référence mal lue devient lisible)
        if(Math.max(b.w, b.h) > 1.6 * pas || Math.min(b.w, b.h) < 2 || deja(b, true) || nouv.some(o => Math.abs(o.cx - b.cx) < b.h && Math.abs(o.cy - b.cy) < b.h)) continue;
        const r = await lire(src, b); if(opt.trace) opt.trace.push(r.t + "@" + r.c.toFixed(2) + " " + Math.round(b.cx) + "," + Math.round(b.cy) + " h" + Math.round(Math.min(b.w, b.h))); if(!r.t || r.c < .6) continue; const kl = T.classe(r.t), N = r.t.toUpperCase().replace(/\s+/g, "");
        // (calibres et intensités relus en gros plan : pas ajoutés, ils feraient des appareils en double)
        // (08/12/2026 : l'intensité et la sensibilité d'un différentiel de tête aussi, « 40A 30mA » trop petit sur la photo entière)
        if(((kl.ref || kl.type) && !kl.cal && !kl.amp && N.length >= 4) || ((kl.amp || kl.ma) && !kl.cal)){ if(r.tour) b.a += b.a > 0 ? -Math.PI : Math.PI; nouv.push({cx: b.cx, cy: b.cy, w: b.w, h: b.h, a: b.a, s: b.s, t: r.t, c: r.c, gp: 1}); } } } }
  return nouv;
}
async function scanner(src, suivi, opt){
  opt = opt || {}; const dit = (p, m) => { if(suivi) suivi(p, m); };
  const tps = {}, t0 = performance.now(); let tq = t0; const top = n => { const t = performance.now(); tps[n] = Math.round(t - tq); tq = t; tps[n + "_d"] = [S.nd | 0, Math.round(S.td || 0), S.nl | 0, Math.round(S.tl || 0)]; S.nd = S.td = S.nl = S.tl = 0; };
  const r1 = await analyser(src, (p, e) => dit(.55 * p, e), opt), T = window.TBOCR; top("lecture");
  let tab = T.tableau(r1.boites, src.width, src.height), boites = r1.boites;
  // Peu d'appareils reconnus : on relit le tableau deux fois plus grand (plus long, mais les petits calibres deviennent lisibles)
  if(reconnus(tab) < 6 && !opt.sansRelecture){
    const r2 = await analyser(src, (p, e) => dit(.55 + .3 * p, e === "texte" ? "relit" : e), Object.assign({}, opt, {cote2: 2 * (opt.cote2 || 2560), zoomMax: 6}));
    const tab2 = T.tableau(r2.boites, src.width, src.height);
    if(reconnus(tab2) > reconnus(tab)){ tab = tab2; boites = r2.boites; tab.relu = true; } }
  top("relecture");
  const orph = [];
  if(!opt.sansBandes && tab.rangees && tab.rangees.length) try{
    const bandes = rangeesImage(src, tab);
    // (bandes du bord : seulement là où la première lecture a vu au moins 3 inscriptions, même illisibles ; un mur ou un capot nu n'est pas relu)
    if(tab.rangees.length + bandes.length >= 3) bandes.push(...bandesBords(src, tab, moduleU(src, tab)));
    // deux rangées à la même hauteur = la même rangée lue deux fois : refusé
    const U0 = moduleU(src, tab), H0 = src.height, yc = r => { const l = r.mods.filter(m => m.z && m.z.length === 6 && !(m.t === "autre" && (m.lib || "?") === "?")).map(m => (m.z[1] + m.z[3] / 2) * H0); return l.length >= 2 ? medv(l) : NaN; };
    const doublon = t => { const ys = t.rangees.map(yc).filter(isFinite).sort((a, b) => a - b); return ys.some((y, i) => i && y - ys[i - 1] < 2.5 * U0); };
    const pleines = t => t.rangees.map(yc).filter(isFinite).length;
    // bande par bande : gardée seulement si elle apporte une rangée de plus, sans doublon
    let n = 0; const bordRefus = [];
    for(let i = 0; i < bandes.length; i++){ dit(.8 + .05 * i / bandes.length, "rangees");
      const plus = await lireBande(src, bandes[i], opt, boites); if(!plus.length) continue;
      const tab2 = T.tableau(boites.concat(plus), src.width, src.height);
      if(opt.trace) opt.trace.push(`cases bande ${Math.round(bandes[i].yc)}${bandes[i].bord ? " bord" : ""} : ${plus.map(b => b.t).join(" ")} → reconnus ${reconnus(tab)}→${reconnus(tab2)} pleines ${pleines(tab)}→${pleines(tab2)} doublon ${doublon(tab2)}`);
      if(reconnus(tab2) > reconnus(tab) && pleines(tab2) > pleines(tab) && !doublon(tab2)){ tab = Object.assign(tab2, {relu: tab.relu}); boites = boites.concat(plus); n++; }
      else { orph.push(...plus.filter(b => T.classe(b.t || "").app)); if(bandes[i].bord) bordRefus.push(...plus); } }   // gardés pour la lecture case par case (rangée courte)
    // rangée à cheval sur deux bandes du bord (logos dans l'une, calibres dans l'autre) : les deux ensemble
    if(bordRefus.length >= 4){ const tab2 = T.tableau(boites.concat(bordRefus), src.width, src.height);
      if(opt.trace) opt.trace.push(`cases bandes du bord ensemble → reconnus ${reconnus(tab)}→${reconnus(tab2)} pleines ${pleines(tab)}→${pleines(tab2)} doublon ${doublon(tab2)}`);
      if(reconnus(tab2) > reconnus(tab) && pleines(tab2) > pleines(tab) && !doublon(tab2)){ tab = Object.assign(tab2, {relu: tab.relu}); boites = boites.concat(bordRefus); n++;
        const s = new Set(bordRefus); for(let i = orph.length - 1; i >= 0; i--) if(s.has(orph[i])) orph.splice(i, 1); } }
    if(n) tab.bandes = n;
  }catch(e){ if(e && e.code === "cancelled") throw e; }
  top("bandes");
  if(!opt.sansGrosPlan && tab.rangees && tab.rangees.length){
    const plus = await grosPlan(src, tab, boites, p => dit(.85 + .14 * p, "detail"), opt);
    if(plus.length){ const tab2 = T.tableau(boites.concat(plus), src.width, src.height);
      const nb = t => t.rangees.reduce((s, r) => s + r.mods.length, 0);
      if(reconnus(tab2) >= reconnus(tab) && nb(tab2) <= nb(tab) + 1){ tab = Object.assign(tab2, {relu: tab.relu}); boites = boites.concat(plus); tab.grosPlan = plus.length; } } }
  top("grosPlan");
  if(!opt.sansCases) try{ const rc = await relitCases(src, tab, boites, Object.assign({}, opt, {orph})); boites = boites.concat(rc.nouv); }catch(e){ if(e && e.code === "cancelled") throw e; }
  top("cases");
  if(!opt.sansDecoupe) try{ decoupe(src, tab); }catch(e){}
  try{ fusibles(src, tab, boites); }catch(e){}   // porte-fusibles (texte gG / aM / 10x38, et leurs voisins)
  try{ ouvert(src, tab, boites); }catch(e){ tab.ouvert = false; }   // tableau ouvert vu sur la photo (fils, bornes)
  couleurs(src, tab); top("fin"); tab.temps = tps; dit(1, "fin");
  return {tab, boites};
}
window.TBOCR = {charger, detecter, lire, lireBoite, analyser, scanner, grosPlan, toile, couleurs, decoupe, ouvert, fusibles, rangeesImage, bandesBords, lireBande, moduleU, relitCases, chargerModele, aspect, aspectZone, etat: S};
})();
/* Du texte lu sur la photo (boîtes avec position) vers un tableau : rangées, modules, calibres, noms de circuits.
   Principe : les calibres imprimés sur les disjoncteurs (C10, C16, C20…) servent de repères. Ils sont alignés
   sur chaque rangée et espacés d'un module, ce qui donne les rangées, la largeur d'un module et la place de chacun. */
(function(){
"use strict";
const CAL = [2, 6, 10, 16, 20, 25, 32, 40, 50, 63], AMP = [25, 40, 63, 80, 100, 125];
const CONFUS = {CIO: 10, CI0: 10, C1O: 10, CTO: 10, CT0: 10, CLO: 10, C1G: 16, CIG: 16, CI6: 16, CT6: 16, CL6: 16, C2O: 20, C3Z: 32, CZO: 20, C1B: 16};
const MARQUES = ["SCHNEIDER", "ELECTRIC", "LEGRAND", "HAGER", "MERLINGERIN", "MERLIN", "GERIN", "RESI9", "MULTI9", "DECLIC", "EATON", "SIEMENS", "GEWISS", "LEXMAN", "DEBFLEX", "ACTI9", "EASY9"];
const med = a => { if(!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function lev(a, b){ const n = b.length; let p = Array.from({length: n + 1}, (_, i) => i);
  for(let i = 1; i <= a.length; i++){ const c = [i]; for(let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
// Le mot ressemble-t-il à une marque (ou à un morceau de marque, le logo étant souvent coupé) ?
function marque(N){ if(/^[EF]AT[.·\-]?[O0]?N$/.test(N)) return true; if(N.length < 4) return /^(ABB|AEG|XE|KE|ID|DM|OM)$/.test(N); const tol = N.length >= 7 ? 2 : 1;
  // un logo est souvent coupé d'un côté : on compare au début ou à la fin du nom de la marque
  for(const B of MARQUES) for(let l = Math.max(4, N.length - 1); l <= Math.min(B.length, N.length + 1); l++) if(lev(N, B.slice(0, l)) <= tol || lev(N, B.slice(-l)) <= tol) return true;
  return false; }
// Nom de la marque écrit sur l'appareil (logo souvent coupé ou mal lu) → nom propre, ou null
// (gammes courantes : Resi9, Easy9, Acti9/iC60, Domae = Schneider ; Multi9, C60, Déclic = Merlin Gerin ; DNX3, DX3, TX3 = Legrand)
const NOMS_MQ = [["Schneider", ["SCHNEIDER", "RESI9", "ACTI9", "DOMAE", "EASY9"]], ["Legrand", ["LEGRAND"]], ["Hager", ["HAGER"]], ["Merlin Gerin", ["MERLINGERIN", "MERLIN", "GERIN", "MULTI9", "DECLIC"]],
  ["Siemens", ["SIEMENS"]], ["Gewiss", ["GEWISS"]], ["Lexman", ["LEXMAN"]], ["Debflex", ["DEBFLEX"]], ["Schupa", ["SCHUPA"]], ["Thomson", ["THOMSON"]]];
function nomMarque(t){
  if(/^\s*F\s?[&8]\s?G\s*$/i.test(String(t || ""))) return "F&G";   // Felten & Guilleaume (vieux tableaux)
  const N = String(t || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if(N === "ABB") return "ABB"; if(N === "AEG") return "AEG"; if(/^(EATON|EAT0N|ETN|EATN|ETON)$/.test(N)) return "Eaton";
  if(/^(DX3|DX3ID|DNX|DNX3|DNX4|TX3|TX3ID)$/.test(N)) return "Legrand"; if(/^C60[NHL]$/.test(N)) return "Merlin Gerin"; if(/^(IC60[NHL]?|K60N?|IDT40[NKT]?|XE)$/.test(N)) return "Schneider";   // « XE » : logo vert des Resi9 XE
  if(N.length < 4) return null; const tol = N.length >= 7 ? 2 : 1; let best = null, bd = 9;
  for(const [nom, cles] of NOMS_MQ) for(const B of cles) for(let l = Math.max(4, N.length - 1); l <= Math.min(B.length, N.length + 1); l++){
    const d = Math.min(lev(N, B.slice(0, l)), lev(N, B.slice(-l))); if(d <= tol && d < bd){ bd = d; best = nom; } }
  return best; }
// Calibres qui existent au catalogue mais rares dans l'habitat (tertiaire) : acceptés seulement s'ils sont bien lus
const CAL_RARE = [1, 3, 4, 8, 13, 80, 100, 125];
// Classe un texte : calibre, différentiel, intensité, levier, marque…
function classe(t){
  const N = t.toUpperCase().replace(/\s+/g, ""), o = {};
  // courbes B, C, D (habitat) et Z, K, MA (tertiaire) ; « MA63 » = courbe MA, 63 A
  // 2e chiffre lu comme une lettre : « C1G » = C16, « C2O » = C20, « C3Z » = C32 (petits calibres mal lus, Yo 08/12/2026)
  const N1 = /^[BCD][123][GOQDZ]$/.test(N) ? N.slice(0, 2) + {G: "6", O: "0", Q: "0", D: "0", Z: "2"}[N[2]] : N;
  let m = /^(?:DM|OM|0M|DT40|DT4O)?[.\-]?(MA|[BCDZK])(\d{1,3})(.*)$/.exec(N1);
  if(m){ const d = m[2], reste = m[3]; let v = 0, rare = false;
    if(d.length >= 2 && CAL.includes(+d.slice(0, 2))) v = +d.slice(0, 2); else if(d.length === 1 && CAL.includes(+d)) v = +d;
    else if(CAL_RARE.includes(+d)){ v = +d; rare = true; } else if(d.length === 3 && CAL_RARE.includes(+d.slice(0, 2))){ v = +d.slice(0, 2); rare = true; }
    if(v && (reste.length <= 2 || /^[I1L]?[△ΔA]N|^[^A-Z0-9]/.test(reste))){ o.cal = v; o.courbe = m[1]; if(rare || /[ZKM]/.test(m[1])) o.rare = true; } }
  if(!o.cal && CONFUS[N]){ o.cal = CONFUS[N]; o.courbe = "C"; o.flou = true; }
  if(/(^|[^0-9])(30|300|10|500)MA/.test(N)) o.ma = +/(30|300|10|500)MA/.exec(N)[1] === 300 && !/(^|[^0-9])300MA/.test(N) ? 30 : +/(300|30|10|500)MA/.exec(N)[1];
  else if(/0[.,]0?30?A|[△Δ]N0[.,]03|[AΔ△]N[O0D][.,]?[O0D]3A|^[O0][O0D]3A$/.test(N)) o.ma = 30;
  else if(/0[.,]3A|[AΔ△]N[O0D][.,]?3A/.test(N)) o.ma = 300;
  // (« 40AA », « 40AC » : intensité suivie du type ; « B3A » : 83A, un 6 lu comme un 8 puis un B — Yo, 08/12/2026)
  const RA = /^(\d{2,3})A(?![BD-Z])|^(\d{2,3})A\d{2,3}MA?/;
  m = RA.exec(N.replace(/^B(\d)A/, "8$1A"));
  // « In 63A », « I63A », « In=63A » : le symbole In lu comme un I ou un 1 (« 163A » n'existe pas)
  if(!(m && AMP.includes(+(m[1] || m[2])))){ const n2 = RA.exec(N.replace(/^[I1L]N?[=:]?/, "")); if(n2 && AMP.includes(+(n2[1] || n2[2])) && /^[I1L]/.test(N)) m = n2; }
  if(m && AMP.includes(+(m[1] || m[2]))) o.amp = +(m[1] || m[2]);
  // « 83A » : un 6 lu comme un 8 (intensité qui n'existe pas)
  else if(m && /^8\d$/.test(m[1] || m[2]) && AMP.includes(+("6" + (m[1] || m[2])[1]))){ o.amp = +("6" + (m[1] || m[2])[1]); o.flou = true; }
  if(o.amp && !o.ma){ const k = /A(\d{2,3})M/.exec(N); if(k && [30, 300, 10, 500].includes(+k[1])) o.ma = +k[1]; }
  // référence d'un appareil (Legrand 6 chiffres, Schneider R9… / A9…, Hager MF…, CD…) : comparée au catalogue
  if(/^[0-9]{6}$|^[0-9]{5}$/.test(N) && /^4[01]/.test(N) || /^(R9|A9|EZ9|MF|MN|CD|NF|ND|NB|ETC|EPN|EGN|EHN|SPB|HDA)[A-Z0-9]{3,8}$/.test(N.replace(/[^A-Z0-9]/g, ""))) o.ref = N.replace(/[^A-Z0-9]/g, "");
  m = /^TY[POQ0]EA?(AC|A|F)$|^TY[POQ0]E(AC|A|F)/.exec(N); if(m) o.type = (m[1] || m[2]).toLowerCase();
  if(/^[IL1T][.\-·:]?O[NMH]I?$|^[0O][.\-·]?OFF$|^[.\-]O[NM]$/.test(N)) o.levier = true;
  if(/^G[G6]$|^AM$|^G[G6]\d{1,3}A?$|^AM\d{1,3}A?$|^\d{1,3}A?G[G6]$|(8[.,]5|10|14|22)X(31[.,]5|38|51|58)|FUSIBLE|^SP\d{2}$|^SPF/.test(N)) o.fus = true;
  if(marque(N)) o.marque = true;
  if(/^2[3O0][0O]V|^4[0O]{2}V|^[36]0{3}\d?$|^4500$|^10000$|^0{3}\d?$|EN6\d{4}|^R9[A-Z0-9]{3,}|^A9[A-Z0-9]{3,}|VIGI|TESTM/.test(N) || (!/[a-z]/.test(t) && /^[A-Z]{2,5}C[0-9O]{3}$|^R9[A-Z0-9]+$/.test(N))) o.divers = true;
  o.app = !!(o.cal || o.ma || o.amp || o.type || o.levier || o.marque || o.divers || o.ref || o.fus);
  return o;
}
/* ---- Catalogue : les appareils qui existent vraiment (fiches tirées des photos du catalogue des marques) ---- */
// Fiche : m marque, f famille (disj, dd, id, bloc, tele…), ref, g gamme, a calibre, c courbe, ma sensibilité, ty type, p pôles, w largeur en modules
let CAT = null;
// Lettres et chiffres que le lecteur confond : on compare les références après les avoir ramenées à une forme commune
const SOSIE = {O: "0", Q: "0", D: "0", I: "1", L: "1", T: "1", Z: "2", S: "5", B: "8", G: "6"};
const sosie = r => r.replace(/[OQDILTZSBG]/g, c => SOSIE[c]);
function catalogue(liste){
  if(!Array.isArray(liste) || !liste.length){ CAT = null; return 0; }
  const parRef = new Map(), parSosie = new Map(), refs = [];
  for(const f of liste){ if(!f || !f.ref) continue; const r = String(f.ref).toUpperCase().replace(/[^A-Z0-9]/g, ""); if(r.length < 5 || parRef.has(r)) continue;
    parRef.set(r, f); const s = sosie(r); if(!parSosie.has(s)) parSosie.set(s, []); parSosie.get(s).push(r); refs.push(r); }
  CAT = {liste, parRef, parSosie, refs}; return refs.length;
}
// Référence lue → fiche du catalogue (exacte, puis à une lettre près si une seule fiche correspond)
function chercheRef(lu){
  if(!lu) return null; const r = lu.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if(CAT){ if(CAT.parRef.has(r)) return {f: CAT.parRef.get(r), sur: true};
    const s = sosie(r), meme = CAT.parSosie.get(s); if(meme && meme.length === 1) return {f: CAT.parRef.get(meme[0]), sur: true};
    if(r.length >= 6){ let best = null, n = 0; for(const x of CAT.refs){ if(Math.abs(x.length - r.length) > 1) continue; if(lev(s, sosie(x)) <= 1){ n++; best = x; if(n > 1) break; } }
      if(n === 1) return {f: CAT.parRef.get(best), sur: false}; } }
  return decodeRef(r);
}
// Références dont on connaît la règle de fabrication, même hors catalogue
function decodeRef(r){
  const chif =x => x.replace(/[OQD]/g, "0").replace(/[ILT]/g, "1").replace(/Z/g, "2").replace(/S/g, "5").replace(/B/g, "8").replace(/G/g, "6");
  let m = /^MF[A-Z0-9]?([75])([0-9OQDILTZSBG]{2})$/.exec(r);   // Hager MFN716 / MFS716 : courbe C (7) ou B (5), calibre sur 2 chiffres
  if(m){ const a = +chif(m[2]); if(CAL.includes(a) || CAL_RARE.includes(a)) return {f: {m: "HAGER", f: "disj", a, c: m[1] === "7" ? "C" : "B", p: "1P+N", ref: r}, sur: false}; }
  m = /^CD[A-Z0-9]?7([46])([0-9OQDILTZSBG])F?$/.exec(r);       // Hager CDA742F : inter. différentiel 40 ou 63 A 30 mA
  if(m) return {f: {m: "HAGER", f: "id", a: m[1] === "4" ? 40 : 63, ma: 30, p: "2P", ref: r}, sur: false};
  m = /^R9[A-Z]{1,2}F([BCD])6([0-9OQDILTZSBG]{2})$/.exec(r);  // Schneider Resi9 R9EFC616 : disjoncteur Ph+N
  if(m){ const a = +chif(m[2]); if(CAL.includes(a)) return {f: {m: "SCHNEIDER", f: "disj", a, c: m[1], p: "1P+N", ref: r}, sur: false}; }
  m = /^EZ9F[0-9OQDILTZSBG]{3}([0-9OQDILTZSBG]{2})$/.exec(r);    // Schneider Easy9 EZ9F56216 : disjoncteur Ph+N, calibre à la fin
  if(m){ const a = +chif(m[1]); if(CAL.includes(a)) return {f: {m: "SCHNEIDER", f: "disj", a, c: "C", p: "1P+N", ref: r}, sur: false}; }
  m = /^R9[A-Z]{1,2}R([CAF])2([0-9OQDILTZSBG]{2})$/.exec(r);   // Schneider R9ERC263 / R9ERA263 : inter. différentiel 2P (C = type AC, A = type A)
  if(m && [25, 40, 63].includes(+chif(m[2]))) return {f: {m: "SCHNEIDER", f: "id", a: +chif(m[2]), ma: 30, ty: m[1] === "C" ? "AC" : m[1], p: "2P", ref: r}, sur: false};
  return null;
}
// Largeur (en modules) des types de l'appli
const LARG = t => /^id\d+t/.test(t) || /^d\d+t$/.test(t) ? 4 : /^(id|dd)/.test(t) || ["horl", "dele", "para", "sect"].includes(t) ? 2 : t === "prise" ? 2.5 : 1;
// Fiche du catalogue → module de l'appli (types connus de l'appli, sinon « autre » avec un libellé précis)
function versModule(f){
  const a = f.a, ty = (f.ty || "AC").toLowerCase(), tetra = /3P|4P/.test(f.p || ""), lib = (x, w) => ({t: "autre", lib: x.slice(0, 30), w: w || f.w || 1});
  if(f.f === "disj"){ if(!a) return lib("Disjoncteur");
    if(tetra) return [10, 16, 20, 25, 32].includes(a) && (f.p === "4P") ? {t: "d" + a + "t"} : lib("Disj. " + f.p + " " + (f.c || "") + a + "A", f.w || 4);
    return [2, 10, 16, 20, 25, 32, 40].includes(a) && (!f.c || f.c === "C") ? {t: "d" + a} : lib("Disj. " + (f.c || "") + a + "A", f.w || 1); }
  if(f.f === "dd"){ if(f.ma === 30 && (a === 16 || a === 20) && !tetra) return {t: "dd" + a}; return lib("DD " + (a ? a + "A " : "") + (f.ma ? f.ma + "mA" : ""), f.w || 2); }
  if(f.f === "id"){ if(f.ma === 30 && (a === 40 || a === 63)){
      if(tetra) return ty === "a" ? {t: "id" + a + "ta"} : ty === "ac" ? {t: a === 40 ? "id40t" : "id63t"} : lib("ID 4P " + a + "A " + f.ty, 4);
      if(ty === "ac" || ty === "a") return {t: "id" + a + ty}; if(ty === "f" && a === 40) return {t: "id40f"}; }
    return lib("ID " + (a ? a + "A " : "") + (f.ma ? f.ma + "mA " : "") + (f.ty || ""), f.w || (tetra ? 4 : 2)); }
  if(f.f === "fusible") return a ? {t: "pfus", a, w: f.w || 1} : {t: "pfus", w: f.w || 1};   // porte-fusible : toujours le même symbole, largeur en places
  if(f.f === "sectionneur" && (!f.p || /^(2P|1P\+N|1P)$/.test(f.p))) return a ? {t: "sect", a} : {t: "sect"};
  if(f.f === "sectionneur") return lib("Inter. sect. " + f.p + (a ? " " + a + "A" : ""), f.w || 4);
  const simple = {telerupteur: "tele", contacteur: "cont", horloge: "horl", delesteur: "dele", parafoudre: "para", prise: "prise", minuterie: "minu"}[f.f];
  if(simple) return {t: simple};
  // appareils peu courants (TGBT, tertiaire) : libellé précis tiré du catalogue
  const nom = {bloc: "Bloc diff.", branchement: "Disj. branchement", fusible: "Fusible", mesure: "Compteur", crepusculaire: "Inter. crépusc.", "disj-bm": "Disj. boîtier moulé", relais: "Relais", commande: "Commande", transfo: "Transfo"}[f.f] || "Module";
  return lib(nom + (f.g && nom.length + f.g.length < 28 ? " " + f.g : "") + (a && f.f !== "mesure" ? " " + a + "A" : ""), f.w || (f.f === "disj-bm" ? 5 : 0));
}
/* Petites corrections de français : le lecteur ne connaît pas bien les accents */
const ACCENTS = {sejour: "séjour", entree: "entrée", differentiel: "différentiel", lumiere: "lumière", lumieres: "lumières", eclairage: "éclairage", seche: "sèche", congelateur: "congélateur",
  refrigerateur: "réfrigérateur", general: "général", generale: "générale", reserve: "réserve", camera: "caméra", cameras: "caméras", exterieur: "extérieur", exterieure: "extérieure", interieur: "intérieur",
  etage: "étage", degagement: "dégagement", telecommande: "télécommande", securite: "sécurité", chaudiere: "chaudière", telerupteur: "télérupteur", piece: "pièce", pieces: "pièces",
  cuisiniere: "cuisinière", plafonnier: "plafonnier", electrique: "électrique", arriere: "arrière", bibliotheque: "bibliothèque", salle: "salle", ete: "été", television: "télévision",
  tele: "télé", telephone: "téléphone", reseau: "réseau", detecteur: "détecteur", fumee: "fumée", video: "vidéo", debarras: "débarras", veranda: "véranda", portail: "portail", sirene: "sirène",
  delesteur: "délesteur", gache: "gâche", facade: "façade", fenetre: "fenêtre", fenetres: "fenêtres", hote: "hôte", chauffe: "chauffe", vehicule: "véhicule", piscine: "piscine", lave: "lave"};
function accent(mot){ const k = mot.toLowerCase(), v = ACCENTS[k]; if(!v || v === k) return mot;
  if(mot === mot.toUpperCase() && mot.length > 1) return v.toUpperCase(); return mot[0] === mot[0].toUpperCase() ? v[0].toUpperCase() + v.slice(1) : v; }
function nomPropre(mots){
  let s = mots.join(" ").replace(/([A-Za-zÀ-ÿ])- (?=[a-zà-ÿ])/g, "$1-").replace(/\s+/g, " ").trim();
  s = s.replace(/[A-Za-zÀ-ÿ]+/g, accent).replace(/\bPC(?=[A-Z][a-zà-ÿ]|[A-Z]{3})/g, "PC ").replace(/^[\s.,;:|\-_]+|[\s,;:|\-_]+$/g, "");
  return s.slice(0, 80); }

function tableau(bs, W, H){
  const T = [];
  for(const b of bs){ const t = String(b.t || "").replace(/[^\x20-\x7EÀ-ÿ△Δ]/g, "").replace(/\s+/g, " ").trim(); if(!t) continue;
    const haut = Math.abs(b.a) > Math.PI / 4, eh = haut ? b.w : b.h;
    // Deux ou trois calibres lus d'un seul tenant (« C20C20 ») : autant de repères, répartis sur la largeur
    const coll = !haut && /^(?:[BCD]\d{2}){2,3}$/.test(t.replace(/\s/g, "").toUpperCase()) ? t.replace(/\s/g, "").toUpperCase().match(/[BCD]\d{2}/g) : null;
    if(coll){ coll.forEach((c, i) => T.push(Object.assign({}, b, {t: c, k: classe(c), haut, eh, w: b.w / coll.length, cx: b.cx + (i - (coll.length - 1) / 2) * b.w / coll.length * Math.cos(b.a), cy: b.cy + (i - (coll.length - 1) / 2) * b.w / coll.length * Math.sin(b.a)}))); continue; }
    T.push(Object.assign({}, b, {t, k: classe(t), haut, eh})); }
  for(const x of T) if(x.c >= .7 && !x.k.cal && !x.k.amp) x.mq = nomMarque(x.t);
  const vide = note => ({larg: 13, rangees: [], note});
  // Regroupe des textes alignés à la même hauteur et proches les uns des autres (une ligne peut pencher un peu)
  const aligne = toks => { const par = toks.map((_, i) => i), trouve = i => { while(par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for(let i = 0; i < toks.length; i++) for(let j = i + 1; j < toks.length; j++){ const a = toks[i], b = toks[j], hm = Math.max(a.eh, b.eh), dx = Math.abs(a.cx - b.cx), dy = Math.abs(a.cy - b.cy);
      if(dx <= 16 * hm && dy <= .55 * hm + .12 * dx) par[trouve(i)] = trouve(j); }
    const gr = {}; toks.forEach((x, i) => { (gr[trouve(i)] = gr[trouve(i)] || []).push(x); });
    return Object.values(gr).map(g => { g.sort((a, b) => a.cx - b.cx); const ec = [];
      for(let i = 1; i < g.length; i++){ const d = g[i].cx - g[i - 1].cx; if(d > 1.2 * Math.max(g[i].eh, g[i - 1].eh)) ec.push(d); }
      let pas = 0; if(ec.length >= 2){ const mn = Math.min(...ec); pas = med(ec.filter(d => d < 1.6 * mn)); }
      return {g, y: med(g.map(x => x.cy)), x0: g[0].cx, x1: g[g.length - 1].cx, pas, ec, h: med(g.map(x => x.eh))}; }); };
  // 1) Repères : calibres et intensités (sûrs), puis marques et leviers (moins sûrs, mais présents sur chaque appareil)
  // Références lues : comparées au catalogue (fiche exacte : type, calibre, courbe, sensibilité, largeur)
  // (une référence peut être imprimée de travers ou sur le flanc : on la prend dans tous les sens)
  for(const x of T) if(x.k.ref && x.c >= .6){ const r = chercheRef(x.k.ref); if(r){ x.fiche = r.f; x.ficheSure = r.sur; x.k.app = true; if(x.haut){ x.haut = false; x.eh = Math.min(x.w, x.h); } } }
  const durs = T.filter(x => (x.k.cal || x.k.amp) && x.c >= (x.k.flou ? .75 : x.k.rare ? .85 : .6) && !x.haut);
  const LD = aligne(durs); LD.forEach(l => l.dur = true);
  const LL = aligne(T.filter(x => x.k.levier && !x.k.cal && !x.k.amp && x.c >= .6 && !x.haut)).filter(l => l.g.length >= 3);
  const LM = aligne(T.filter(x => x.k.marque && !x.k.levier && !x.k.cal && !x.k.amp && x.c >= .7 && !x.haut && x.t.length >= 5)).filter(l => l.g.length >= 3);
  // une référence reconnue suffit à dire « il y a un appareil ici »
  const LR = aligne(T.filter(x => x.fiche && !x.k.cal && !x.k.amp)); LR.forEach(l => l.ref = true);
  const lignes = LD.concat(LL, LM, LR);
  if(!lignes.length) return vide("Je n'ai trouvé aucun calibre lisible (C10, C16, C20…) sur la photo. Rapproche-toi du tableau, bien en face, avec de la lumière.");
  // 2) Largeur d'un module sur la photo : l'écart le plus courant entre deux calibres voisins
  // (chaque ligne pèse selon son nombre de calibres : une ligne de 7 disjoncteurs dit mieux le pas qu'une ligne de 3 où un gros appareil s'intercale)
  const surs = l => [].concat(...l.filter(x => x.pas && x.g.length >= 3).map(x => Array(x.g.length).fill(x.pas)));
  let P = med(surs(LD)) || med(surs(LL)) || med(LM.map(l => med(l.ec)).filter(Boolean));
  if(!P){ const deux = LD.filter(l => l.ec.length).map(l => Math.min(...l.ec)); P = deux.length ? med(deux) : 3.4 * med((LD.length ? LD : lignes).map(l => l.h)); }
  lignes.forEach(l => { if(!l.dur || !l.pas || l.g.length < 3 || l.pas > 1.6 * P || l.pas < .6 * P) l.pas = P; });
  // 3) Rangées : les lignes proches en hauteur (marque en haut, calibre en bas d'un même disjoncteur) vont ensemble
  lignes.sort((a, b) => a.y - b.y); const rails = [];
  // (une référence peut être imprimée sur le flanc, plus loin du calibre : on lui laisse plus de marge)
  const marge = (l, r) => (l.ref || r.lignes.every(x => x.ref) ? 6 : 3) * P;
  for(const l of lignes){ const r = rails.find(r => l.y - r.yh < 2.9 * Math.max(P, l.pas) && l.x0 < r.x1 + marge(l, r) && l.x1 > r.x0 - marge(l, r));
    if(r){ r.lignes.push(l); r.yb = Math.max(r.yb, l.y); r.x0 = Math.min(r.x0, l.x0); r.x1 = Math.max(r.x1, l.x1); }
    else rails.push({lignes: [l], yh: l.y, yb: l.y, x0: l.x0, x1: l.x1}); }
  for(const r of rails){ const ps = r.lignes.filter(l => l.dur && l.g.length >= 3).map(l => l.pas); r.P = ps.length ? med(ps) : P;
    r.rep = [].concat(...r.lignes.filter(l => l.dur).map(l => l.g)); r.nb = r.lignes.reduce((s, l) => s + l.g.length, 0);
    // Pv : hauteur de référence. De gros appareils (3 ou 4 modules) sont plus espacés : on se fie alors à la taille du texte.
    r.Pv = r.rep.length ? Math.min(r.P, 5.5 * med(r.rep.map(x => x.eh))) : r.P; }
  // Une rangée faite d'un seul repère peu sûr est écartée
  let bons = rails.filter(r => r.nb >= 2 || r.rep.some(x => x.c >= .9 && !x.k.flou) || r.lignes.some(l => l.ref && l.g.some(x => x.ficheSure)));
  if(!bons.length) bons = rails;
  // Nombres seuls (« 20 », « 16 ») posés sur une ligne de calibres : le « C » n'a pas été lu
  for(const r of bons) for(const x of T){ if(x.k.app || x.haut || x.c < .9 || !/^\d{1,2}$/.test(x.t) || !CAL.includes(+x.t)) continue;
    for(const l of r.lignes){ if(!l.dur || l.g.length < 2) continue; const v = l.g.reduce((m, t) => Math.abs(t.cx - x.cx) < Math.abs(m.cx - x.cx) ? t : m);
      if(Math.abs(v.cx - x.cx) < 4 * r.P && Math.abs(v.cx - x.cx) > .6 * r.P && Math.abs(v.cy - x.cy) < .5 * v.eh + .12 * Math.abs(v.cx - x.cx) * .5){ x.k = {cal: +x.t, flou: true, app: true}; r.rep.push(x); r.x0 = Math.min(r.x0, x.cx); r.x1 = Math.max(r.x1, x.cx); break; } } }
  // 4) Bande occupée par les appareils de chaque rangée (tout texte dedans est du texte d'appareil, pas une étiquette)
  for(const r of bons){ const app = T.filter(x => x.k.app && x.cx > r.x0 - 4 * r.P && x.cx < r.x1 + 4 * r.P && x.cy > r.yb - 2.9 * r.Pv && x.cy < r.yh + 2.9 * r.Pv);
    r.app = app; let h = Math.min(r.yh, ...app.map(x => x.cy)), b = Math.max(r.yb, ...app.map(x => x.cy));
    // une seule ligne connue : le calibre est en général imprimé en bas de l'appareil, la marque en haut
    if(b - h < 1.2 * r.Pv){ if(r.rep.length) h = Math.min(h, b - 2.3 * r.Pv); else b = Math.max(b, h + 2.3 * r.Pv); }
    r.bh = Math.max(h - .45 * r.Pv, r.yb - 2.9 * r.Pv); r.bb = Math.min(b + .45 * r.Pv, r.yh + 2.9 * r.Pv); }
  // Deux bandes ne se chevauchent pas : on coupe au milieu
  bons.sort((a, b) => a.yh - b.yh);
  for(let i = 1; i < bons.length; i++){ const a = bons[i - 1], b = bons[i]; if(a.bb > b.bh && Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) - 2 * P){ const m = (a.yb + b.yh) / 2; a.bb = Math.min(a.bb, m); b.bh = Math.max(b.bh, m); a.app = a.app.filter(x => x.cy < m); b.app = b.app.filter(x => x.cy >= m); } }
  let nonLus = 0, diffs = 0;
  // 6) Appareils de chaque rangée
  for(const r of bons){ const Pr = r.P, cols = [];
    // colonnes de calibre
    for(const x of r.rep.filter(x => x.k.cal).sort((a, b) => a.cx - b.cx)){ const c = cols.find(c => Math.abs(c.x - x.cx) < .42 * Pr);
      if(c){ c.toks.push(x); c.x = c.toks.reduce((s, t) => s + t.cx, 0) / c.toks.length; } else cols.push({x: x.cx, toks: [x]}); }
    const apps = cols.map(c => { const voix = {}; c.toks.forEach(t => { voix[t.k.cal] = (voix[t.k.cal] || 0) + t.c * t.eh * (t.k.flou ? .5 : 1); });
      const cal = +Object.keys(voix).sort((a, b) => voix[b] - voix[a])[0], lus = c.toks.filter(t => t.k.cal === cal);
      return {x: c.x, cal, w: 1, y: med(c.toks.map(t => t.cy)), flou: lus.every(t => t.k.flou), conf: Math.max(...lus.map(t => t.c)), rare: lus.some(t => t.k.rare), autres: Object.keys(voix).length > 1}; });
    // intensités seules (40A, 63A) : interrupteurs différentiels le plus souvent
    for(const x of r.rep.filter(x => x.k.amp && !x.k.cal)){ if(apps.some(a => a.amp && Math.abs(a.x - x.cx) < 1.2 * Pr)) continue;
      const proche = apps.find(a => a.cal && Math.abs(a.x - x.cx) < .6 * Pr); if(proche) continue;
      apps.push({x: x.cx, amp: x.k.amp, w: 2, ma: x.k.ma || 0, y: x.cy, flou: !!x.k.flou, conf: x.c}); }
    // marques « 30 mA », « type A »… rattachées à l'appareil le plus proche
    // (cherchées un peu au-delà de la bande : sur un disjoncteur différentiel, « 30mA » est souvent imprimé loin du calibre)
    const sens = T.filter(x => (x.k.ma || x.k.type) && x.c >= .6 && x.cx > r.x0 - 4 * r.P && x.cx < r.x1 + 4 * r.P && x.cy > r.bh - 1.5 * r.Pv && x.cy < r.bb + 1.5 * r.Pv);
    // Le « 30 mA » appartient à l'appareil sur lequel il est imprimé :
    // - un interrupteur différentiel (intensité seule) le porte n'importe où sur ses 2 modules ;
    // - un disjoncteur différentiel le porte sur son calibre ou à DROITE de celui-ci (2e module),
    //   jamais à gauche : un « 30 mA » à gauche d'un calibre est celui de l'appareil voisin (photo 13 de Yo : faux « DD 32 »).
    for(const x of sens){ let best = null, bd = 1e9;
      for(const a of apps){ const d = (x.cx - a.x) / Pr, ok = a.amp ? Math.abs(d) < 1.4 : d > -.5 && d < 1.6; if(!ok) continue;
        const s = Math.abs(d) - (a.amp ? .6 : 0); if(s < bd){ bd = s; best = a; } }
      // un calibre posé pile sur le « 30 mA » (autre appareil) l'emporte sur un calibre plus loin à gauche
      const sur = apps.find(a => a.cal && a !== best && Math.abs(x.cx - a.x) < .45 * Pr); if(sur && best && !best.amp) best = sur;
      if(!best && apps.length === 1 && Math.abs(apps[0].x - x.cx) < 3 * Pr) best = apps[0];
      if(best){ if(x.k.ma && !best.ma) best.ma = x.k.ma; if(x.k.type) best.type = x.k.type;
        // disjoncteur différentiel 2 modules : le calibre est sur le module de gauche, l'appareil est centré entre les deux
        if(best.cal && x.k.ma && !best.ddw){ best.ddw = true; best.w = 2; if(x.cx - best.x > .5 * Pr) best.x += .5 * Pr; } } }
    // « ISW », « sectionneur » au-dessus d'une intensité : interrupteur-sectionneur, pas un différentiel
    for(const x of T.filter(x => x.c >= .6 && /^[I1L]?SW$|SECTION|^INS\d|^SW\d/i.test(x.t.replace(/\s/g, "")) && x.cy > r.bh - 1.5 * r.Pv && x.cy < r.bb + 1.5 * r.Pv)){
      const a = apps.filter(a => a.amp).sort((u, v) => Math.abs(u.x - x.cx) - Math.abs(v.x - x.cx))[0]; if(a && Math.abs(a.x - x.cx) < 1.2 * Pr) a.sect = true; }
    // Forme : une intensité sans « 30 mA » posée sur DEUX manettes côte à côte (deux « I ON ») est un interrupteur-sectionneur ;
    // un interrupteur différentiel n'a qu'une manette (et un bouton test).
    for(const a of apps.filter(a => a.amp && !a.ma && !a.sect)){
      const lev = T.filter(x => x.k.levier && x.c >= .6 && x.cx - a.x > -.6 * Pr && x.cx - a.x < 1.3 * Pr && x.cy > r.bh - .5 * r.Pv && x.cy < r.bb + .5 * r.Pv).sort((u, v) => u.cx - v.cx), cols = [];
      for(const x of lev) if(!cols.some(c => Math.abs(c - x.cx) < .6 * Pr)) cols.push(x.cx);
      if(cols.length === 2 && cols[1] - cols[0] > .7 * Pr && cols[1] - cols[0] < 1.3 * Pr) a.sect = true; }
    // appareils sans calibre lisible, repérés par leur marque ou leur levier
    const mous = [];
    for(const x of r.app.filter(x => (x.k.marque || x.k.levier) && !x.k.cal && !x.k.amp && x.c >= .6).sort((a, b) => a.cx - b.cx)){
      const c = mous.find(c => Math.abs(c.x - x.cx) < .42 * Pr); if(c){ c.n++; c.x = (c.x * (c.n - 1) + x.cx) / c.n; } else mous.push({x: x.cx, n: 1, y: x.cy}); }
    for(const c of mous){ if(apps.some(a => Math.abs(a.x - c.x) < (a.w / 2 + .38) * Pr)) continue; apps.push({x: c.x, w: 1, inconnu: true, y: c.y}); }
    apps.sort((a, b) => a.x - b.x);
    // deux inconnus collés (logo et levier d'un même gros appareil) : un seul
    for(let i = apps.length - 1; i > 0; i--) if(apps[i].inconnu && apps[i - 1].inconnu && apps[i].x - apps[i - 1].x < .8 * Pr) apps.splice(i, 1);
    // références reconnues au catalogue : rattachées à l'appareil en face, ou nouvel appareil
    const refs = T.filter(x => x.fiche && x.cx > r.x0 - 4 * Pr && x.cx < r.x1 + 4 * Pr && x.cy > r.bh - 1.5 * r.Pv && x.cy < r.bb + 1.5 * r.Pv);
    for(const x of refs){ let best = null, bd = 1e9;
      const dist = a => Math.abs(a.x - x.cx) / Pr - ((a.w || 1) - 1) / 2;
      // un appareil du même genre (différentiel / disjoncteur) et du même calibre passe avant le plus proche
      const meme = a => !a.fiche && (a.cal || a.amp) === x.fiche.a && (x.fiche.f === "id" ? !!a.amp : x.fiche.f === "disj" || x.fiche.f === "dd" ? !!a.cal : true);
      for(const a of apps.filter(meme)){ const d = dist(a); if(d < bd){ bd = d; best = a; } }
      if(!best || bd >= 6){ best = null; bd = 1e9; for(const a of apps){ const d = dist(a); if(d < bd){ bd = d; best = a; } } }
      // en face de l'appareil, ou un peu plus loin si le calibre concorde (référence imprimée sur le côté)
      const concorde = best && meme(best);
      if(best && (bd < .9 || (concorde && bd < 6) || (apps.length === 1 && bd < 3))){ if(!best.fiche || (x.ficheSure && !best.ficheSure)){ best.fiche = x.fiche; best.ficheSure = x.ficheSure; best.refLue = x.t; } }
      else apps.push({x: x.cx, w: x.fiche.w || 1, fiche: x.fiche, ficheSure: x.ficheSure, refLue: x.t, y: x.cy}); }
    apps.sort((a, b) => a.x - b.x);
    // un « inconnu » posé sur un appareil reconnu par sa référence fait doublon
    for(let i = apps.length - 1; i >= 0; i--) if(apps[i].inconnu && apps.some(a => a.fiche && a !== apps[i] && Math.abs(a.x - apps[i].x) < .9 * Pr)) apps.splice(i, 1);
    // marque écrite sur chaque appareil (logo au-dessus ou en dessous du calibre, dans la même colonne)
    const mqs = T.filter(x => x.mq && x.cx > r.x0 - 4 * Pr && x.cx < r.x1 + 4 * Pr && x.cy > r.bh - 1.5 * r.Pv && x.cy < r.bb + 1.0 * r.Pv);
    for(const x of mqs){ let best = null, bd = 1e9; for(const a of apps){ const d = Math.abs(a.x - x.cx) / Pr - ((a.w || 1) - 1) / 2; if(d < bd){ bd = d; best = a; } }
      if(best && bd < .7){ best.mqv = best.mqv || {}; best.mqv[x.mq] = (best.mqv[x.mq] || 0) + x.c; } }
    for(const a of apps) if(a.mqv){ a.marque = Object.keys(a.mqv).sort((u, v) => a.mqv[v] - a.mqv[u])[0]; a.mqSrc = "lu"; }
    // Pas de marque recopiée d'un appareil à l'autre : les vieux tableaux mélangent souvent les marques (Yo, 02/12/2026).
    // Un appareil dont la marque n'est pas lue reste « marque à vérifier ».
    r.apps = apps;
  }
  // Rangée fantôme : 1 ou 2 appareils qui doublent ceux d'une rangée voisine (référence ou étiquette lue un peu plus bas sur le même appareil)
  const val = a => a.amp || a.cal || (a.fiche && a.fiche.a) || 0;
  for(const r of bons){ if(!r.apps.length || r.apps.length > 2) continue;
    const o = bons.find(o => o !== r && o.apps.length > r.apps.length && Math.abs((o.yh + o.yb) / 2 - (r.yh + r.yb) / 2) < 3 * Math.max(o.Pv, r.Pv) && o.x1 > r.x0 - 2 * o.P && o.x0 < r.x1 + 2 * o.P);
    if(o && r.apps.every(a => o.apps.some(b => Math.abs(b.x - a.x) < Math.max(1, ((a.w || 1) + (b.w || 1)) / 2) * o.P && val(a) && val(a) === val(b)))) r.apps = []; }
  // 7) Étiquettes : texte hors des bandes d'appareils, rattaché à la rangée la plus proche puis à l'appareil en face
  // marquages du peigne et références (« 15FE01CE », « R9PFC616 ») : des chiffres et des lettres mêlés, ce ne sont pas des noms de circuits
  const codeRef = t => { const s = t.replace(/[\s*()（）.\-]/g, ""); return (s.match(/\d/g) || []).length >= 3 && /[A-Za-z]/.test(s) && /\d[A-Za-z]|[A-Za-z]\d/.test(s); };
  const etiq = T.filter(x => !x.k.app && x.c >= .65 && /[A-Za-zÀ-ÿ]{2}/.test(x.t) && !codeRef(x.t) && !bons.some(r => x.cy > r.bh && x.cy < r.bb && x.cx > r.x0 - 3 * r.P && x.cx < r.x1 + 3 * r.P));
  let poses = [];
  for(const x of etiq){ let best = null, bd = 1e9, dessus = false;
    for(const r of bons){ if(x.cx < r.x0 - 2.5 * r.P || x.cx > r.x1 + 2.5 * r.P) continue; const d = x.cy < r.bh ? r.bh - x.cy : x.cy - r.bb; if(d < bd){ bd = d; best = r; dessus = x.cy < r.bh; } }
    if(!best || bd > 2.7 * best.Pv) continue;
    let app = null, ad = 1e9; for(const a of best.apps){ const d = Math.abs(a.x - x.cx) - (a.w - 1) * best.P / 2; if(d < ad){ ad = d; app = a; } }
    if(!app || ad > .62 * best.P) continue;
    poses.push({x, app, dessus, d: bd, r: best}); }
  // Sur un tableau, les étiquettes sont du même côté pour toutes les rangées (au-dessus ou en dessous) : le côté minoritaire est écarté
  const nets = poses.filter(e => e.x.c >= .8), nd = nets.filter(e => e.dessus).length, ns = nets.length - nd;
  const cote = nets.length >= 4 && Math.max(nd, ns) >= .6 * nets.length ? (nd > ns ? "dessus" : "dessous") : "";
  if(cote) poses = poses.filter(e => e.dessus === (cote === "dessus"));
  // Pour chaque appareil : on part du texte le plus proche et on remonte tant que les lignes se suivent.
  // Un texte bien lu ouvre la série ; un texte moins net n'est gardé que s'il touche une ligne déjà gardée.
  const parApp = new Map(); poses.forEach(e => { if(!parApp.has(e.app)) parApp.set(e.app, []); parApp.get(e.app).push(e); });
  for(const [app, l] of parApp){ l.sort((a, b) => a.d - b.d); const garde = []; let dern = null;
    for(const e of l){ if(dern !== null && e.d - dern > 1.25 * e.r.Pv) break; garde.push(e); dern = e.d; }
    const ok = garde.filter(e => e.x.c >= .8); if(!ok.length) continue;
    app.etq = garde.filter(e => e.x.c >= .8 || ok.some(o => Math.abs(o.d - e.d) < 1.0 * e.r.Pv)).map(e => e.x); }
  // 8) Mise en forme
  const rangees = [];
  for(const r of bons){ if(!r.apps.length) continue; const mods = []; let pos = 0, prec = null;
    for(const a of r.apps){ const m = {};
      // calibre lu qui contredit une fiche peu sûre (référence à une lettre près) : on garde ce qui est lu
      if(a.fiche && !a.ficheSure && a.cal && a.fiche.a && a.fiche.a !== a.cal){ m.doute = (m.doute || []).concat("Référence " + a.refLue + " douteuse"); delete a.fiche; }
      if(a.fiche){ Object.assign(m, versModule(a.fiche)); m.ref = a.fiche.ref; if(a.fiche.m) m.marque = a.fiche.m;
        if(a.cal && a.fiche.a && a.cal !== a.fiche.a) m.doute = (m.doute || []).concat("Calibre lu " + a.cal + "A, référence " + a.fiche.ref + " = " + a.fiche.a + "A");
        // référence décodée telle quelle et qui confirme le calibre lu à côté : sûre
        const confirme = String(a.refLue || "").toUpperCase().replace(/[^A-Z0-9]/g, "") === a.fiche.ref && (a.cal || a.amp) === a.fiche.a;
        if(!a.ficheSure && !confirme) m.doute = (m.doute || []).concat("Référence lue « " + a.refLue + " » rapprochée de " + a.fiche.ref);
        // fiche relevée dans un catalogue dont les tableaux sont moins nets (Legrand 2026) : à confirmer
        if(a.fiche.dt) m.doute = (m.doute || []).concat("Appareil " + a.fiche.ref + " reconnu d'après le catalogue : à confirmer"); }
      else if(a.inconnu){ m.t = "autre"; m.lib = "?"; m.w = 1; nonLus++; }
      else if(a.amp && a.sect){ m.t = "sect"; m.a = a.amp; }   // intensité lue (40, 63 A…) gardée
      // intensité seule, ni 40 ni 63 A, sans « 30 mA » : contacteur (heures creuses…) bien plus probable qu'un différentiel
      else if(a.amp && !a.ma && ![40, 63].includes(a.amp)){ m.t = "cont"; m.doute = ["Contacteur " + a.amp + " A ? (aucun « 30 mA » lu)"]; }
      else if(a.amp){ diffs++; const ty = a.type || "ac", k = "id" + a.amp + ty; if(a.ma === 300 || ![40, 63].includes(a.amp) || !["ac", "a", "f"].includes(ty) || (ty === "f" && a.amp !== 40)){ m.t = "autre"; m.lib = "ID " + a.amp + "A" + (a.ma ? " " + a.ma + "mA" : ""); m.w = 2; } else m.t = k; }
      else if(a.ma){ if(a.ma === 30 && (a.cal === 16 || a.cal === 20)) m.t = "dd" + a.cal; else { m.t = "autre"; m.lib = "DD " + a.cal + "A " + a.ma + "mA"; m.w = 2; } }
      else if([2, 10, 16, 20, 25, 32, 40].includes(a.cal)) m.t = "d" + a.cal;
      else { m.t = "autre"; m.lib = "Disj. " + a.cal + "A"; m.w = 1; }
      // points douteux de la lecture elle-même
      const dt = x => { m.doute = (m.doute || []).concat(x); };
      if(a.inconnu && !a.fiche) dt("Appareil vu mais pas reconnu");
      else if(!a.fiche && m.t !== "sect" && m.t !== "cont"){
        if(a.cal && (a.flou || a.conf < .8)) dt("Calibre " + a.cal + " A mal lu");
        if(a.cal && a.autres) dt("Deux calibres différents lus sur cet appareil");
        if(a.cal && a.rare) dt("Calibre " + a.cal + " A inhabituel en habitat");
        if(a.amp && (a.flou || a.conf < .8)) dt("Intensité " + a.amp + " A mal lue");
        if(a.amp && !a.type) dt("Type du différentiel (AC, A, F) non lu");
        if(a.amp && !a.ma) dt("Sensibilité (30 mA ?) non lue"); }
      else if(m.t === "sect" && (a.flou || a.conf < .8)) dt("Intensité " + a.amp + " A mal lue");
      // marque : celle de la fiche du catalogue, sinon celle lue sur l'appareil ou sur sa rangée
      if(m.marque) m.marque = nomMarque(m.marque) || m.marque[0] + m.marque.slice(1).toLowerCase();
      else if(a.marque){ m.marque = a.marque; m.mqSrc = a.mqSrc; }
      const w = m.w || (m.t && m.t !== "autre" ? LARG(m.t) : 0) || a.w;
      if(prec){ const trou = Math.round((a.x - prec.x) / r.P - (w + prec.w) / 2); pos += prec.w + Math.max(0, Math.min(12, trou)); }
      m.p = pos; prec = {x: a.x, w};
      if(a.etq){ const mots = a.etq.sort((u, v) => Math.abs(u.cy - v.cy) > .5 * Math.min(u.eh, v.eh) ? u.cy - v.cy : u.cx - v.cx).map(u => u.t);
        // repères seuls (Q7, A3) et rappel du type (« Interrupteur différentiel ») : pas des noms de circuit
        const redite = t => { const n = t.toLowerCase().replace(/[^a-z]/g, ""); return /^diff?$/.test(n) || (n.length > 12 && lev(n, "interrupteurdifferentiel") <= 8); };
        const utiles = mots.filter(t => !/^[A-Z]{1,2}\d{1,2}$/.test(t.replace(/\s/g, "")) && !((a.amp || a.ma) && redite(t))); m.nom = nomPropre(utiles); } else m.nom = "";
      // zone de la photo où se trouve l'appareil (pour l'afficher pendant la vérification)
      const lim = (v, a, b) => Math.max(a, Math.min(b, v)), x0 = lim(a.x - (w / 2 + 1.1) * r.P, 0, W), x1 = lim(a.x + (w / 2 + 1.1) * r.P, 0, W), y0 = lim(r.bh - 1.7 * r.Pv, 0, H), y1 = lim(r.bb + 1.7 * r.Pv, 0, H);
      const d0 = lim(a.x - w / 2 * r.P, x0, x1), d1 = lim(a.x + w / 2 * r.P, x0, x1);
      if(x1 - x0 > 4 && y1 - y0 > 4) m.z = [x0 / W, y0 / H, (x1 - x0) / W, (y1 - y0) / H, d0 / W, (d1 - d0) / W].map(v => Math.round(v * 1e4) / 1e4);
      mods.push(m); }
    rangees.push({mods, _fin: pos + prec.w}); }
  const fin = Math.max(0, ...rangees.map(r => r._fin)); rangees.forEach(r => delete r._fin);
  const nb = rangees.reduce((s, r) => s + r.mods.length, 0), noms = rangees.reduce((s, r) => s + r.mods.filter(m => m.nom).length, 0), notes = [];
  if(nonLus) notes.push(nonLus + " module" + (nonLus > 1 ? "s" : "") + " marqué" + (nonLus > 1 ? "s" : "") + " « ? » : je les ai vus mais pas pu les identifier.");
  if(diffs) notes.push("Type des différentiels (AC, A, F) à vérifier.");
  if(noms < nb) notes.push(noms ? "Noms de circuits lus : " + noms + " sur " + nb + "." : "Aucun nom de circuit lu (écriture à la main ou étiquettes trop petites).");
  controles(rangees);
  return {larg: [13, 18, 24].find(n => n >= fin) || 24, rangees, note: notes.join(" ")};
}
/* ---- Contrôles logiques (règles du métier) : ce qui ne colle pas est signalé, jamais corrigé tout seul ---- */
const calDe = m => { let x = /^d(\d+)t?$/.exec(m.t || "") || /^dd(\d+)$/.exec(m.t || ""); if(x) return +x[1];
  if(m.t === "autre" && /^(Disj|DD)/i.test(m.lib || "")){ x = /(\d+)\s?A/.exec(m.lib); if(x) return +x[1]; } return 0; };
const estDiff = m => /^(id|dd)/.test(m.t || "") || (m.t === "autre" && /^(ID|DD|Bloc diff)/.test(m.lib || ""));
const estID = m => /^id/.test(m.t || "") || (m.t === "autre" && /^ID/.test(m.lib || ""));
const estDisj = m => /^d\d/.test(m.t || "") || (m.t === "autre" && /^Disj\./.test(m.lib || ""));
const typeAC = m => /^id(40|63)(ac|t)$/.test(m.t || "") || (m.t === "autre" && /^ID.*\bAC\b/.test(m.lib || ""));
function controles(rangees){
  const dt = (m, x) => { m.doute = m.doute || []; if(!m.doute.includes(x)) m.doute.push(x); };
  for(const r of rangees){ const ms = r.mods.filter(m => m.t !== "vide").sort((a, b) => a.p - b.p);
    // 1) un disjoncteur avant tout différentiel sur la rangée
    const i0 = ms.findIndex(estDiff), j0 = ms.findIndex(estDisj);
    if(j0 >= 0 && (i0 < 0 || j0 < i0) && ms.filter(estDisj).length >= 2) dt(ms[j0], "Pas de différentiel en tête de rangée (alimenté par une autre rangée ?)");
    // 2) 8 circuits au plus derrière un interrupteur différentiel ; 3) type A pour plaque, lave-linge et borne de recharge
    ms.forEach((m, i) => { if(!estID(m)) return; let n = 0, k = i + 1; const derriere = [];
      while(k < ms.length && !estDiff(ms[k])){ if(estDisj(ms[k])){ n++; derriere.push(ms[k]); } k++; }
      if(n > 8) dt(m, n + " circuits derrière ce différentiel (8 au maximum)");
      if(typeAC(m)){ const c = derriere.find(x => /plaque|cuisson|cuisini|lave.?linge|\bll\b|borne|irve|recharge|v[ée]hicule/i.test(x.nom || "")); if(c) dt(m, "Type AC alors que « " + c.nom + " » demande un type A"); } });
    // 4) calibre cohérent avec le circuit annoncé sur l'étiquette
    for(const m of ms){ const a = calDe(m), n = m.nom || ""; if(!a || !n) continue;
      if(/[ée]clair|lumi|spot|plafon|applique|\blum\b/i.test(n) && a > 16) dt(m, "Éclairage en " + a + " A (16 A au maximum)");
      else if(/plaque|cuisson|cuisini/i.test(n) && a < 32) dt(m, "Plaque de cuisson en " + a + " A (32 A attendus)");
      else if(/\bfour\b/i.test(n) && a < 16) dt(m, "Four en " + a + " A (20 A attendus)");
      else if(/prise|\bpc\b/i.test(n) && !/sp[ée]cial|d[ée]di/i.test(n) && (a > 20 || a < 16)) dt(m, "Prises en " + a + " A (16 ou 20 A attendus)");
      else if(/chauffe.?eau|cumulus|ballon|\becs\b/i.test(n) && (a > 25 || a < 16)) dt(m, "Chauffe-eau en " + a + " A (20 A attendus)");
      else if(/lave|s[eè]che|cong[ée]l|frigo/i.test(n) && a < 16) dt(m, "Appareil ménager en " + a + " A (20 A attendus)"); }
  }
  return rangees;
}
const api = {tableau, classe, nomPropre, catalogue, chercheRef, versModule, controles, nomMarque};
if(typeof window !== "undefined"){ window.TBOCR = Object.assign(window.TBOCR || {}, api); }
if(typeof module !== "undefined") module.exports = api;
})();
