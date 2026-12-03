/* MonTableauElec : pré-diagnostic NF C 15-100 (série 2024, obligatoire depuis le 01/09/2025).
   Règles reprises de l'aide-mémoire « Norme » de l'appli AZEREM. Tout est calculé dans le téléphone, hors ligne.
   Fichier à part pour la fusion des deux copies : app.js n'appelle que TBNORME.lie / .bouton / .ouvrir / .pdf.
   app.js lui passe ses fonctions au démarrage avec TBNORME.lie({...}). */
(function(){
"use strict";
let tbType, tbSym, tbReperes, tbAlim, tbTri, tbLibres, tbNorm, sheet, closeSheet, esc, pl;
function lie(a){ ({tbType, tbSym, tbReperes, tbAlim, tbTri, tbLibres, tbNorm, sheet, closeSheet, esc, pl} = a); }
const VERSION = "NF C 15-100 série 2024";
const NOMS = {prise: "prises", lum: "éclairage", four: "four", plaque: "plaque de cuisson", ll: "lave-linge", sl: "sèche-linge", lv: "lave-vaisselle", eau: "chauffe-eau",
  chauf: "chauffage", chaud: "chaudière", vmc: "VMC", clim: "clim / PAC", froid: "frigo / congélateur", volet: "volets roulants", portail: "portail", borne: "borne de recharge",
  alarme: "alarme", inter: "sonnette", visio: "visiophone / interphone", pac: "pompe à chaleur", planch: "plancher chauffant"};
const SPECIALISES = ["ll", "sl", "lv", "four", "eau", "froid"];
const TYPE_A = ["plaque", "ll", "sl", "borne"];   // type A (ou F) obligatoire
const cal = m => { const x = /(\d+)A/.exec(tbType(m).c || ""); return x ? +x[1] : 0; };
const estDD = m => /^dd/.test(m.t);
const estID = m => /^id/.test(m.t);
const estCircuit = m => tbType(m).g === "Disjoncteurs" || estDD(m);
const cuisine = m => /cuisine|plan de travail|\bpdt\b/i.test(m.nom || "");
// Sections de câble vérifiées seulement pour un tableau scanné dont la photo montre le tableau ouvert (t.ouvert, détecté par le scan)
const cables = t => (t.origine === "scan" || !!t.scan) && t.ouvert === true;
const noteCab = t => cables(t) ? "" : (t.origine === "scan" || t.scan) ? "Sections de câble non vérifiées : la photo ne montre pas le tableau ouvert." : "Sections de câble non vérifiées : tableau créé dans l'appli.";
const typeDiff = m => estDD(m) ? "?" : (tbType(m).s || "?");   // A, AC, F ; « ? » = disjoncteur différentiel, type non indiqué

function analyse(t){
  tbNorm(t); const rep = tbReperes(t), alim = tbAlim(t), tri = tbTri(t), R = [];
  const cab = cables(t), C = (avec, sans) => cab ? avec : sans;   // sections de câble : seulement si la photo du scan montre le tableau ouvert
  const add = (niv, titre, detail, solution, mods) => R.push({niv, titre, detail: detail || "", solution: solution || "", reps: (mods || []).map(m => rep[m.id]).filter(Boolean), ids: (mods || []).map(m => m.id)});
  const mods = []; t.rangees.forEach(r => [...r.mods].filter(m => m.t !== "vide").sort((a, b) => a.p - b.p).forEach(m => mods.push(m)));
  const ids = mods.filter(estID), dds = mods.filter(estDD), circuits = mods.filter(estCircuit), parId = new Map(ids.concat(dds).map(m => [m.id, m]));
  const prot = m => estDD(m) ? m : parId.get(alim[m.id]) || null;   // le différentiel 30 mA en amont du circuit
  const usage = m => { const s = tbSym(m); return NOMS[s] ? s : ""; };
  const nom = m => (rep[m.id] ? rep[m.id] + " " : "") + (m.nom ? "« " + m.nom + " »" : "(sans nom)");
  if(!circuits.length){ add("av", "Aucun disjoncteur dans le tableau", "Le diagnostic porte sur les circuits : ajoute ou corrige les appareils lus sur la photo.", ""); return {R, version: VERSION}; }

  // 1. Protection 30 mA de chaque circuit
  const sans = circuits.filter(m => !prot(m));
  if(sans.length){
    if(!ids.length && !dds.length) add("nc", "Aucun différentiel 30 mA dans le tableau", "Tous les circuits doivent être protégés par un dispositif différentiel 30 mA.", "Mettre au moins 2 interrupteurs différentiels 40 A 30 mA (dont 1 type A) en tête de rangée et répartir les circuits par peigne.", sans);
    else add("av", pl(sans.length, "circuit") + " sans différentiel 30 mA en amont sur sa rangée", sans.map(nom).join(", ") + ". Aucun peigne ne le relie à un différentiel dans l'appli. Il peut aussi être alimenté par un câble depuis un autre différentiel : à vérifier sur place.", "Raccorder ces circuits sous un interrupteur différentiel 30 mA (peigne) ou les remplacer par des disjoncteurs différentiels 30 mA.", sans);
  } else add("ok", "Tous les circuits sont protégés par un différentiel 30 mA", "", "");

  // 2. Nombre et type des interrupteurs différentiels
  const nbA = ids.filter(m => ["A", "F"].includes(typeDiff(m))).length;
  if(ids.length && ids.length < 2) add("nc", "Un seul interrupteur différentiel 30 mA", "La norme demande au moins 2 interrupteurs différentiels 30 mA par logement (repère : 2 jusqu'à 35 m², 3 jusqu'à 100 m², 4 au-delà).", "Ajouter un interrupteur différentiel 40 A 30 mA type A et répartir les circuits entre les deux.", ids);
  else if(ids.length >= 2) add("ok", ids.length + " interrupteurs différentiels 30 mA", "Repère : 2 jusqu'à 35 m², 3 jusqu'à 100 m², 4 au-delà. Vérifier selon la surface du logement.", "");
  if(ids.length && !nbA) add("nc", "Aucun interrupteur différentiel de type A", "Au moins un interrupteur différentiel 30 mA doit être de type A (ou F).", "Remplacer un interrupteur différentiel type AC par un type A (40 A 30 mA), de préférence celui de la cuisine et du lave-linge.", ids);
  else if(nbA) add("ok", nbA + " différentiel" + (nbA > 1 ? "s" : "") + " de type A ou F", "", "");

  // 3. 8 circuits maximum par différentiel
  const parProt = new Map(); circuits.forEach(m => { const p = prot(m); if(p && p !== m) parProt.set(p, (parProt.get(p) || []).concat(m)); });
  let trop = false; parProt.forEach((l, p) => { if(l.length > 8){ trop = true;
    add("nc", `${rep[p.id]} : ${l.length} circuits sur un seul différentiel`, "8 circuits maximum par interrupteur différentiel.", `Ajouter un interrupteur différentiel 30 mA et y déplacer ${l.length - 8} circuit${l.length - 8 > 1 ? "s" : ""}.`, [p]); } });
  if(!trop && parProt.size) add("ok", "8 circuits maximum par différentiel", "", "");

  // 4. Type de différentiel selon l'usage
  circuits.forEach(m => { const u = usage(m), p = prot(m); if(!u || !p) return; const ty = typeDiff(p);
    if(TYPE_A.includes(u)){
      if(ty === "AC") add("nc", `${nom(m)} : ${NOMS[u]} sous un différentiel type AC (${rep[p.id]})`, "Type A (ou F) obligatoire pour la plaque de cuisson, le lave-linge, le sèche-linge et la borne de recharge.", `Déplacer ce circuit sous un interrupteur différentiel type A, ou remplacer ${rep[p.id]} par un interrupteur différentiel 30 mA type A.`, [m, p]);
      else if(ty === "?") add("av", `${nom(m)} : type du disjoncteur différentiel à vérifier`, "Type A (ou F) obligatoire pour ce circuit. Le type n'est pas indiqué dans l'appli.", "Vérifier le marquage (A ou F) sur l'appareil ; si AC, le remplacer par un modèle type A.", [p]);
    }
    if((u === "clim" || u === "pac") && ty === "AC") add("nc", `${nom(m)} : clim / PAC sous un différentiel type AC (${rep[p.id]})`, "Clim, pompe à chaleur et pompe de piscine ne doivent pas être sous un type AC : il faut un type A ou F (F mieux adapté aux variateurs de vitesse).", `Passer ce circuit sous un interrupteur différentiel 30 mA type A ou F, ou remplacer ${rep[p.id]} par un type A ou F.`, [m, p]);
    if(u === "borne") add("av", `${nom(m)} : borne de recharge`, tri ? "Triphasé : type A ou F avec un dispositif de détection 6 mA, ou type B (partie 7-722). Un point de recharge par circuit." : "Monophasé : type A ou F (partie 7-722). Un point de recharge par circuit.", "Vérifier la protection de la borne (et la détection 6 mA en triphasé), son circuit dédié et l'attestation Consuel (qualification IRVE au-delà de 3,7 kW).", [m]);
  });

  // 5. Calibre selon l'usage
  circuits.forEach(m => { const u = usage(m), a = cal(m); if(!u || !a) return;
    const nc = (d, s) => add("nc", `${nom(m)} : disjoncteur ${a} A pour ${NOMS[u]}`, d, s, [m]), av = (d, s) => add("av", `${nom(m)} : disjoncteur ${a} A pour ${NOMS[u]}`, d, s, [m]);
    if(u === "lum" && a > 16) nc(C("Éclairage : 16 A maximum (10 A courant), câble 1,5 mm², 8 points maximum.", "Éclairage : 16 A maximum (10 A courant), 8 points maximum."), "Remplacer par un disjoncteur 10 A ou 16 A.");
    else if(u === "prise" && a > 20) nc(C("Prises 16 A : disjoncteur 16 A (1,5 mm², 8 socles) ou 20 A (2,5 mm², 12 socles).", "Prises 16 A : disjoncteur 16 A (8 socles) ou 20 A (12 socles) maximum."), C("Remplacer par un disjoncteur 16 A ou 20 A selon la section du câble.", "Remplacer par un disjoncteur 16 A ou 20 A."));
    else if(cab && u === "prise" && cuisine(m) && a < 20) av("Prises du plan de travail de la cuisine : circuit 20 A en 2,5 mm², 6 prises maximum.", "Vérifier la section ; avec du 2,5 mm², passer en disjoncteur 20 A et limiter le circuit à 6 prises.");
    else if(cab && u === "prise" && a === 20 && !cuisine(m)) av("Autorisé seulement avec du câble 2,5 mm² (12 socles maximum).", "Vérifier la section du câble ; si 1,5 mm², passer en disjoncteur 16 A.");
    else if(u === "plaque" && a > 32) nc(C("Plaque de cuisson en monophasé : 32 A, câble 6 mm².", "Plaque de cuisson en monophasé : 32 A maximum."), C("Remplacer par un disjoncteur 32 A et vérifier le câble 6 mm².", "Remplacer par un disjoncteur 32 A."));
    else if(u === "plaque" && a < 32 && !tbType(m).tri) av(C("La plaque est normalement sur un circuit 32 A (6 mm²).", "La plaque est normalement sur un circuit 32 A."), "Vérifier la puissance de la plaque ; prévoir un circuit 32 A.");
    else if(SPECIALISES.includes(u) && a > 20) av(C("Circuit spécialisé : 20 A en 2,5 mm².", "Circuit spécialisé : 20 A maximum."), C("Vérifier la section du câble ; avec du 2,5 mm², remplacer par un disjoncteur 20 A.", "Remplacer par un disjoncteur 20 A."));
    else if(u === "vmc" && a > 2) av("VMC : disjoncteur 2 A conseillé (selon la notice du fabricant).", "Remplacer par un disjoncteur 2 A si la notice le permet.");
    else if((u === "volet" || u === "inter" || u === "visio" || u === "alarme") && a > 16) nc(NOMS[u][0].toUpperCase() + NOMS[u].slice(1) + C(" : 16 A maximum en 1,5 mm².", " : 16 A maximum."), "Remplacer par un disjoncteur 16 A (ou moins).");
    else if((u === "chauf" || u === "planch") && a > 20) av(C("Chauffage : un circuit 20 A en 2,5 mm² par tranche de 4 500 W.", "Chauffage : un circuit 20 A par tranche de 4 500 W."), C("Vérifier la section du câble et la puissance raccordée ; au-delà de 4 500 W, faire un circuit de plus.", "Vérifier la puissance raccordée ; au-delà de 4 500 W, faire un circuit de plus."));
  });

  // 5 bis. Calibre de chaque interrupteur différentiel : chauffage et chauffe-eau comptés en entier, les autres circuits pour moitié
  ids.forEach(p => { const l = parProt.get(p) || [], aID = cal(p); if(!l.length || !aID) return;
    const triID = !!tbType(p).tri, part = m => (["chauf", "planch", "eau"].includes(usage(m)) ? 1 : .5) * cal(m) / (triID && !tbType(m).tri ? 3 : 1);
    const besoin = Math.round(l.reduce((s, m) => s + part(m), 0));
    if(besoin > aID) add(triID ? "av" : "nc", `${rep[p.id]} : interrupteur différentiel ${aID} A trop faible`, `Calcul : chauffage et chauffe-eau comptés en entier, les autres disjoncteurs pour moitié = ${besoin} A${triID ? " (triphasé : estimation, à vérifier phase par phase)" : ""}. Le calibre de l'interrupteur différentiel doit être au moins égal.`, besoin <= 63 ? `Remplacer ${rep[p.id]} par un interrupteur différentiel 63 A, ou répartir des circuits sur un autre différentiel.` : `Répartir les circuits de ${rep[p.id]} sur un interrupteur différentiel de plus.`, [p]);
  });

  // 6. Circuits spécialisés et cuisson (seulement si les circuits sont nommés)
  const nommes = circuits.filter(m => usage(m)), sansNom = circuits.filter(m => !usage(m));
  if(nommes.length >= circuits.length / 2){
    const spe = nommes.filter(m => SPECIALISES.includes(usage(m))).length;
    if(!nommes.some(m => usage(m) === "plaque")) add("av", "Pas de circuit de cuisson repéré", C("La norme demande un circuit dédié 32 A (6 mm²) pour la cuisson.", "La norme demande un circuit dédié 32 A pour la cuisson."), "Vérifier sur place ; sinon créer un circuit 32 A sous un différentiel type A.");
    const lums = nommes.filter(m => usage(m) === "lum");
    if(lums.length === 1) add("av", "Un seul circuit d'éclairage", "Il faut au moins 2 circuits d'éclairage par logement (un seul admis pour un studio).", C("Si ce n'est pas un studio, séparer l'éclairage en 2 circuits (disjoncteur 16 A, 1,5 mm², 8 points maximum chacun).", "Si ce n'est pas un studio, séparer l'éclairage en 2 circuits (disjoncteur 16 A, 8 points maximum chacun)."), lums);
    const lp = nommes.filter(m => ["lum", "prise"].includes(usage(m))), protLp = new Set(lp.map(prot).filter(Boolean));
    if(lp.length >= 2 && ids.length >= 2 && protLp.size === 1) add("av", "Éclairage et prises sur un seul différentiel", "Les circuits d'éclairage et de prises doivent être répartis sur au moins 2 interrupteurs différentiels : un défaut ne doit pas couper toute la maison.", "Déplacer une partie de l'éclairage et des prises sur l'autre interrupteur différentiel.", lp);
    if(spe < 3) add("av", `${spe} circuit${spe > 1 ? "s" : ""} spécialisé${spe > 1 ? "s" : ""} repéré${spe > 1 ? "s" : ""}`, "Au moins 3 circuits spécialisés 20 A (lave-linge, lave-vaisselle, four, sèche-linge, congélateur, chauffe-eau) en plus de la cuisson. Un appareil = un circuit.", C("Créer les circuits spécialisés manquants (disjoncteur 20 A, câble 2,5 mm²).", "Créer les circuits spécialisés manquants (disjoncteur 20 A)."));
  }
  if(sansNom.length) add("av", pl(sansNom.length, "circuit") + " sans usage reconnu", "Sans nom (prises, éclairage, four…), l'appli ne peut pas vérifier le calibre ni le type de différentiel. La norme exige aussi un repérage durable de chaque circuit (contrôlé par le Consuel).", "Nommer chaque circuit dans l'appli et poser les étiquettes sur le tableau.", sansNom);

  // 7. Tableau : réserve, parafoudre, branchement
  const tot = t.rangees.length * t.larg, libre = tbLibres(t), pc = tot ? Math.round(libre / tot * 100) : 0;
  if(pc < 20) add("av", `Place libre : ${pc} % du tableau (${pl(Math.floor(libre), "module")} libre${Math.floor(libre) > 1 ? "s" : ""})`, "Réserve demandée : 20 % des emplacements en maison individuelle, au moins 6 modules en appartement. Mieux vaut la laisser en bout de rangée.", "Ajouter une rangée ou passer à un coffret plus grand lors de la remise aux normes.");
  else add("ok", `Place libre : ${pc} % (20 % conseillés)`, "", "");
  if(!mods.some(m => m.t === "para")) add("av", "Pas de parafoudre", "Obligatoire partout si le bâtiment a un paratonnerre. Obligatoire aussi en zone orageuse AQ2 (par exemple les Bouches-du-Rhône) si l'arrivée électrique est aérienne, même en partie, ou si elle est enterrée et que le logement a un équipement de sécurité des personnes (alarme, matériel médical). Ailleurs : recommandé selon l'analyse du risque. Avec une ligne téléphone cuivre aérienne, protéger aussi le réseau de communication.", "Vérifier le cas du logement ; poser un parafoudre type 2 en tête de tableau, avec sa protection contre les courts-circuits. Prévoir un parafoudre en plus près des équipements sensibles à plus de 10 m du tableau.");
  if(!(t.platine && t.platine.cal)) add("av", "Disjoncteur de branchement non renseigné", "Il faut un appareil de coupure général en tête (disjoncteur de branchement 500 mA).", "Renseigner la platine abonné dans les options du tableau et vérifier son calibre.");
  return {R, version: VERSION, cab};
}

const resume = res => ({nc: res.R.filter(x => x.niv === "nc").length, av: res.R.filter(x => x.niv === "av").length, ok: res.R.filter(x => x.niv === "ok").length});
const ORDRE = {nc: 0, av: 1, ok: 2};
const tri = R => [...R].sort((a, b) => ORDRE[a.niv] - ORDRE[b.niv]);
const ETQ = {nc: "Non conforme", av: "À vérifier", ok: "Conforme"};

/* ---------- Images des points : rangée dessinée (modules en cause en rouge) et recadrage de la photo du scan ---------- */
const largeur = m => m.w || tbType(m).w;
const rangeesDe = (t, ids) => t.rangees.filter(r => r.mods.some(m => ids.includes(m.id)));
const etiq = m => { const ty = tbType(m); return ty.tri ? ty.c + " 3~" : (m.t === "autre" && m.lib ? m.lib.slice(0, 6) : ty.c || ""); };
// Dessin SVG d'une rangée pour l'écran
function rangeeSVG(t, r, ids, rep){ const U = 24, H = 46, L = t.larg * U;
  let s = `<svg class="tbn-rg" viewBox="-1 -1 ${L + 2} ${H + 2}" preserveAspectRatio="xMinYMid meet"><rect x="0" y="0" width="${L}" height="${H}" rx="3" fill="#eceef1" stroke="#9aa0a8"/>`;
  r.mods.filter(m => m.t !== "vide").forEach(m => { const x = m.p / 2 * U, w = largeur(m) * U, hl = ids.includes(m.id), diff = tbType(m).g === "Différentiels";
    s += `<rect x="${x + 1}" y="1" width="${w - 2}" height="${H - 2}" rx="2" fill="${hl ? "#ffd9d6" : diff ? "#ffe4f0" : "#fff"}" stroke="${hl ? "#e0322b" : "#6b7078"}" stroke-width="${hl ? 3 : 1}"/>`
      + `<text x="${x + w / 2}" y="17" font-size="10" font-weight="800" text-anchor="middle" fill="${hl ? "#c0201a" : "#25282d"}" font-family="Inter,Arial,sans-serif">${esc(rep[m.id] || "")}</text>`
      + `<text x="${x + w / 2}" y="33" font-size="${w < 30 ? 8 : 9}" font-weight="700" text-anchor="middle" fill="#3a3e45" font-family="Inter,Arial,sans-serif">${esc(etiq(m))}</text>`; });
  return s + `</svg>`; }
// Recadrage de la photo du scan autour des modules en cause (zones m.z enregistrées par le scan), cadres rouges
const photoP = {};
function photo(t){ if(t.id in photoP) return photoP[t.id]; let src = ""; try{ src = localStorage.getItem("mte-tableaux-ph-" + t.id) || ""; }catch(e){}
  return photoP[t.id] = !src ? Promise.resolve(null) : new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; }); }
async function recadre(t, ids){ const ms = []; t.rangees.forEach(r => r.mods.forEach(m => { if(ids.includes(m.id) && Array.isArray(m.z)) ms.push(m); })); if(!ms.length) return null;
  const im = await photo(t); if(!im) return null; const W = im.naturalWidth, H = im.naturalHeight;
  const bx = ms.map(m => ({x: m.z[4] * W, y: m.z[1] * H, w: m.z[5] * W, h: m.z[3] * H})).filter(b => b.w > 2 && b.h > 2); if(!bx.length) return null;
  let x0 = Math.min(...bx.map(b => b.x)), y0 = Math.min(...bx.map(b => b.y)), x1 = Math.max(...bx.map(b => b.x + b.w)), y1 = Math.max(...bx.map(b => b.y + b.h));
  const mx = Math.max(.35 * (x1 - x0), .6 * (y1 - y0)), my = .35 * (y1 - y0); x0 = Math.max(0, x0 - mx); x1 = Math.min(W, x1 + mx); y0 = Math.max(0, y0 - my); y1 = Math.min(H, y1 + my);
  const k = Math.min(1, 520 / Math.max(x1 - x0, y1 - y0)), c = document.createElement("canvas"); c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
  if(c.width < 8 || c.height < 8) return null; const g = c.getContext("2d"); g.drawImage(im, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  g.strokeStyle = "#ff2a1f"; g.lineWidth = Math.max(2.5, c.width / 110); bx.forEach(b => g.strokeRect((b.x - x0) * k, (b.y - y0) * k, b.w * k, b.h * k));
  try{ return {url: c.toDataURL("image/jpeg", .85), w: c.width, h: c.height}; }catch(e){ return null; } }
const imagesHTML = (t, x, i, rep) => x.ids && x.ids.length && x.niv !== "ok" ? `<div class="tbn-img">${rangeesDe(t, x.ids).map(r => rangeeSVG(t, r, x.ids, rep)).join("")}<img data-ph="${i}" alt="Photo du tableau" hidden></div>` : "";

// Bouton de l'écran du tableau
function bouton(t){ styles(); const s = resume(analyse(t));
  return `<button class="btn sec verif tbn-btn" data-a="norme"><span class="tbn-d ${s.nc ? "nc" : s.av ? "av" : "ok"}"></span>Conformité NF C 15-100${s.nc ? ` · ${s.nc} non conforme${s.nc > 1 ? "s" : ""}` : s.av ? ` · ${s.av} à vérifier` : " · OK"}</button>`; }

// Liste à l'écran
function ouvrir(t){ styles(); const res = analyse(t), s = resume(res), L = tri(res.R), rep = tbReperes(t);
  const el = sheet(`<h3>Conformité NF C 15-100 <small>série 2024</small></h3>
    <p class="sous">Pré-diagnostic à partir du tableau dans l'appli. Ne remplace pas un contrôle sur place ni l'attestation Consuel.${noteCab(t) ? `<br>${noteCab(t)}` : ""}</p>
    <div class="tbn-res"><span class="nc"><b>${s.nc}</b>non conforme${s.nc > 1 ? "s" : ""}</span><span class="av"><b>${s.av}</b>à vérifier</span><span class="ok"><b>${s.ok}</b>conforme${s.ok > 1 ? "s" : ""}</span></div>
    <div class="tbn-l">${L.map((x, i) => `<div class="tbn-i ${x.niv}"><i>${ETQ[x.niv]}</i><b>${esc(x.titre)}</b>${imagesHTML(t, x, i, rep)}${x.detail ? `<p>${esc(x.detail)}</p>` : ""}${x.solution ? `<p class="tbn-s"><span>Solution</span>${esc(x.solution)}</p>` : ""}</div>`).join("")}</div>
    <button class="btn" data-s="no">Fermer</button>`);
  el.querySelector('[data-s="no"]').onclick = closeSheet;
  L.forEach(async (x, i) => { const img = el.querySelector(`img[data-ph="${i}"]`); if(!img) return; const c = await recadre(t, x.ids); if(c){ img.src = c.url; img.hidden = false; } }); }

let stylesFaits = false;
function styles(){ if(stylesFaits) return; stylesFaits = true; const st = document.createElement("style");
  st.textContent = `.tbn-btn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%}
.tbn-d{width:12px;height:12px;border-radius:50%;flex:0 0 auto}.tbn-d.nc{background:var(--danger)}.tbn-d.av{background:#ffb547}.tbn-d.ok{background:var(--acc)}
.tbn-res{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 14px}
.tbn-res span{border:1px solid var(--line2);border-radius:12px;padding:8px;text-align:center;font-size:13px;color:var(--mut)}
.tbn-res b{display:block;font-size:24px;line-height:1.1;color:var(--ink)}
.tbn-res .nc b{color:var(--danger)}.tbn-res .av b{color:#ffb547}.tbn-res .ok b{color:var(--acc-t)}
.tbn-l{display:flex;flex-direction:column;gap:10px;margin-bottom:16px}
.tbn-i{border:1px solid var(--line2);border-left:5px solid var(--acc);border-radius:12px;padding:10px 12px;background:var(--bg3)}
.tbn-i.nc{border-left-color:var(--danger)}.tbn-i.av{border-left-color:#ffb547}
.tbn-i i{display:block;font-style:normal;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--mut)}
.tbn-i.nc i{color:var(--danger)}.tbn-i.av i{color:#ffb547}
.tbn-i b{display:block;font-size:15.5px;line-height:1.3;margin:2px 0}
.tbn-i p{margin:4px 0 0;font-size:14px;line-height:1.4;color:var(--mut)}
.tbn-img{display:flex;flex-direction:column;gap:6px;margin:8px 0 4px}.tbn-rg{width:100%;height:auto;max-height:64px}
.tbn-img img{display:block;max-width:100%;max-height:200px;border-radius:8px;border:1px solid var(--line2);align-self:flex-start}
.tbn-i .tbn-s{color:var(--ink)}.tbn-s span{display:inline-block;font-size:11.5px;font-weight:700;text-transform:uppercase;margin-right:6px;padding:1px 6px;border-radius:6px;background:var(--acc);color:var(--acc-ink)}`;
  document.head.appendChild(st); }

// Section du Bilan A4 (jsPDF). o = {M, W, PH, y, pol, txt} ; renvoie (promesse) la nouvelle position y
// Chaque point non conforme ou à vérifier est montré en image : rangée dessinée (modules en cause en rouge) + recadrage de la photo du scan.
function pdfRangee(doc, t, r, ids, rep, x, y, pas, h){ doc.setLineWidth(.2); doc.setDrawColor(150, 155, 165); doc.setFillColor(236, 238, 241); doc.rect(x, y, t.larg * pas, h, "FD");
  r.mods.filter(m => m.t !== "vide").forEach(m => { const mx = x + m.p / 2 * pas, w = largeur(m) * pas, hl = ids.includes(m.id), diff = tbType(m).g === "Différentiels";
    doc.setFillColor(...(hl ? [255, 217, 214] : diff ? [255, 228, 240] : [255, 255, 255])); doc.setDrawColor(...(hl ? [224, 50, 43] : [107, 112, 120])); doc.setLineWidth(hl ? .7 : .2);
    doc.rect(mx + .25, y + .25, w - .5, h - .5, "FD"); doc.setFont("helvetica", "bold"); doc.setFontSize(Math.min(6.5, w * 1.1)); doc.setTextColor(...(hl ? [192, 32, 26] : [37, 40, 45]));
    doc.text(rep[m.id] || "", mx + w / 2, y + h * .38, {align: "center"}); doc.setFontSize(Math.min(6, w * 1)); doc.setTextColor(58, 62, 69); doc.text(etiq(m).replace(/~/g, ""), mx + w / 2, y + h * .75, {align: "center"}); }); doc.setLineWidth(.2); }
async function pdf(doc, t, o){ const res = analyse(t), s = resume(res), {M, W, PH} = o, rep = tbReperes(t); let y = o.y;
  const COUL = {nc: [214, 48, 49], av: [230, 140, 20], ok: [70, 160, 60]};
  const place = h => { if(y + h > PH - 16){ doc.addPage(); y = M; } };
  place(30); y += 6; o.pol(11, "bold"); doc.text(o.txt("Conformité " + res.version), M, y); y += 4.5;
  o.pol(8, "normal", [90, 95, 105]); doc.text(o.txt(`Pré-diagnostic : ${s.nc} non conforme${s.nc > 1 ? "s" : ""}, ${s.av} à vérifier, ${s.ok} conforme${s.ok > 1 ? "s" : ""}. Établi d'après le tableau tel que relevé ; ne remplace pas un contrôle sur place ni l'attestation Consuel. Les appareils en cause sont entourés en rouge.${noteCab(t) ? " " + noteCab(t) : ""}`), M, y, {maxWidth: W}); y += noteCab(t) ? 11 : 8;
  for(const x of tri(res.R)){
    // images : rangées concernées (à gauche) et photo recadrée (à droite)
    const rgs = x.niv !== "ok" && x.ids && x.ids.length ? rangeesDe(t, x.ids) : [], ph = rgs.length ? await recadre(t, x.ids).catch(() => null) : null;
    const phW = ph ? Math.min(48, 30 * ph.w / ph.h) : 0, phH = ph ? phW * ph.h / ph.w : 0, wS = W - 6 - (ph ? phW + 4 : 0), pas = Math.min(5.5, wS / Math.max(1, ...rgs.map(() => t.larg))), hR = 10;
    const hImg = rgs.length ? Math.max(rgs.length * (hR + 2), phH) + 3 : 0;
    o.pol(9, "bold"); const lt = doc.splitTextToSize(o.txt(x.titre), W - 34);
    o.pol(8, "normal"); const ld = x.detail ? doc.splitTextToSize(o.txt(x.detail), W - 8) : [];
    const ls = x.solution ? doc.splitTextToSize(o.txt("Solution : " + x.solution), W - 8) : [];
    const h = lt.length * 4 + hImg + ld.length * 3.5 + ls.length * 3.5 + 4; place(h);
    doc.setFillColor(...COUL[x.niv]); doc.rect(M, y - 3, 1.4, h - 1.5, "F");
    o.pol(7, "bold", COUL[x.niv]); doc.text(o.txt(ETQ[x.niv].toUpperCase()), M + 4, y);
    o.pol(9, "bold"); doc.text(lt, M + 30, y); y += lt.length * 4;
    if(hImg){ let yy = y - 1.5; rgs.forEach(r => { pdfRangee(doc, t, r, x.ids, rep, M + 4, yy, pas, hR); yy += hR + 2; });
      if(ph){ try{ doc.addImage(ph.url, "JPEG", M + W - phW, y - 1.5, phW, phH); doc.setDrawColor(150, 155, 165); doc.setLineWidth(.2); doc.rect(M + W - phW, y - 1.5, phW, phH); }catch(e){} }
      y += hImg; }
    if(ld.length){ o.pol(8, "normal", [80, 85, 95]); doc.text(ld, M + 4, y); y += ld.length * 3.5; }
    if(ls.length){ o.pol(8, "bold", [20, 90, 40]); doc.text(ls, M + 4, y); y += ls.length * 3.5; }
    y += 3; }
  return y; }

window.TBNORME = {lie, analyse, resume, bouton, ouvrir, pdf, VERSION};
})();
