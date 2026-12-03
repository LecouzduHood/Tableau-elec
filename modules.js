/* MonTableauElec : dessin des appareils modulaires (SVG), par marque.
   1 module = 18 unités de large, hauteur 92. Pas de logo : seulement une lettre de couleur. */
(function(){
"use strict";
const U = 18; let H = 92, LY = 77.5;
const MARQUES = {
  legrand:   {nom: "Legrand",   lettre: "L", coul: "#e2231a", corps: ["#c9ccce", "#e6e8e9", "#dcdfe0", "#bfc3c6"], face: "#e9ebec", bord: "#a3a8ad", trait: "#cfd3d6", man: "#1f2022", ink: "#2a2d31", vis: ["#3a3d41", "#1c1e20"], style: "dx3", btn: ["#f2f3f4", "#8e9398"], vitre: "#bcd8e4", manDiff: "#7b7f84", manIS: "#d8282f", manCt: "#6d7176"},
  schneider: {nom: "Schneider", lettre: "S", coul: "#3dcd58", corps: ["#e6e8ea", "#fdfdfd", "#f4f5f6", "#d7dadd"], face: "#fbfbfb", bord: "#bfc3c8", trait: "#dde0e3", man: "#f6f7f8", manNoir: "#2a2c30", ink: "#2b2e33", vis: ["#d9dcdf", "#8f949a"], style: "resi9", manCt: "#25282c", clip: "#c8dc2c"},
  hager:     {nom: "Hager",     lettre: "H", coul: "#1d6fd8", corps: ["#cfd2d6", "#e4e6e9", "#d8dadd", "#bfc3c8"], face: "#dfe1e4", bord: "#a5aab0", trait: "#c3c7cc", man: "#43474d", ink: "#1f2226", vis: ["#c9ccd1", "#8e939a"]}
};
const MARQUE_DEF = "schneider";
let n = 0;
const T = (x, y, s, txt, k, o) => `<text x="${x}" y="${y}" font-size="${s}" font-weight="${(o && o.w) || 800}" text-anchor="middle" fill="${(o && o.c) || k.ink}" font-family="Inter,Arial,sans-serif">${txt}</text>`;
const vis = (x, y, k) => k.style === "dx3" ? `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="2.1" fill="${k.vis[0]}" stroke="${k.vis[1]}" stroke-width=".5"/><ellipse cx="${x}" cy="${y - .5}" rx="1.6" ry=".8" fill="#5a5e63" opacity=".5"/>`
  : k.style === "hager" ? `<circle cx="${x}" cy="${y}" r="2.5" fill="${k.vis[0]}"/><circle cx="${x}" cy="${y}" r="1.5" fill="${k.vis[1]}"/><path d="M${x - .9} ${y}h1.8M${x} ${y - .9}v1.8" stroke="#6f747a" stroke-width=".5"/>`
  : k.style === "resi9" ? `<circle cx="${x}" cy="${y}" r="2.4" fill="${k.vis[0]}" stroke="${k.vis[1]}" stroke-width=".6"/><path d="M${x - 1.3} ${y}h2.6M${x} ${y - 1.3}v2.6" stroke="${k.vis[1]}" stroke-width=".7"/>`
  : `<circle cx="${x}" cy="${y}" r="2.2" fill="${k.vis[0]}" stroke="${k.vis[1]}" stroke-width=".6"/><path d="M${x - 1.4} ${y + .6}l2.8-1.2" stroke="${k.vis[1]}" stroke-width=".8"/>`;
// Position des bornes (fraction de la largeur) : 2 en haut + 2 en bas (mono), 4 + 4 (triphasé : N, L1, L2, L3)
const bornes = (w, tri) => tri ? [1 / 8, 3 / 8, 5 / 8, 7 / 8] : w <= U + .01 ? [.28, .72] : [.25, .75];
// Corps, face avant et vis des bornes
function corps(w, k, id, tri){
  let s = `<defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${k.corps[0]}"/><stop offset=".25" stop-color="${k.corps[1]}"/><stop offset=".8" stop-color="${k.corps[2]}"/><stop offset="1" stop-color="${k.corps[3]}"/></linearGradient></defs>
  <rect x=".4" y=".4" width="${w - .8}" height="${H - .8}" rx="1.6" fill="url(#${id})" stroke="${k.bord}" stroke-width=".8"/>
  <rect x="1.5" y="11.5" width="${w - 3}" height="${H - 23}" rx="1" fill="${k.face}" stroke="${k.trait}" stroke-width=".5"/>`;
  bornes(w, tri).forEach(f => { s += vis(w * f, 5.6, k) + vis(w * f, H - 5.6, k); });
  if(k.style === "hager") s += `<rect x="2.2" y="${H - 25}" width="${w - 4.4}" height="12" rx="1" fill="#eef4f8" opacity=".55" stroke="#b9c3cb" stroke-width=".4"/>`;
  if(k.style === "resi9") s += `<rect x="${w / 2 - 4}" y="${H - 1.6}" width="8" height="1.6" rx=".5" fill="${k.clip}"/>`;
  if(k.style === "dx3") s += `<rect x="1.8" y="24" width="${w - 3.6}" height="5.6" fill="${k.vitre}" opacity=".85"/><rect x="1.8" y="24" width="${w - 3.6}" height="1.1" fill="#fff" opacity=".55"/>`;
  if(k.style === "hager" || k.style === "resi9") s += `<rect x="1.5" y="14.6" width="${w - 3}" height=".6" fill="${k.style === "hager" ? k.bleu : k.coul}"/>`;   // Hager et Schneider : simple liseré de la couleur de la marque (demande de Yo ; Legrand inchangé)
  return s;
}
const lettre = (x, k) => `<text x="${x}" y="${LY}" font-size="7" font-weight="900" text-anchor="middle" fill="${k.coul}" font-family="Arial Black,Inter,Arial,sans-serif">${k.lettre}</text>`;
// Manette avec voyant (rouge = ouvert)
const manette = (cx, k, coul) => k.style === "dx3" ? `<rect x="${cx - 5.5}" y="31" width="11" height="11" rx="1" fill="${coul || k.man}"/><rect x="${cx - 5.5}" y="31" width="11" height="2.4" rx="1" fill="#fff" opacity=".18"/><rect x="${cx - 4}" y="44" width="8" height="2.4" fill="#d8342a"/>
  <text x="${cx}" y="54" font-size="7.5" font-weight="900" text-anchor="middle" fill="${k.coul}" font-family="Arial Black,Inter,Arial,sans-serif">${k.lettre}</text>`
  : k.style === "hager" ? `<rect x="${cx - 6}" y="29" width="12" height="15" rx="1" fill="${k.corps[3]}" stroke="${k.bord}" stroke-width=".5"/><rect x="${cx - 5.5}" y="31" width="11" height="10" rx="1" fill="${coul || k.man}" stroke="#8a8f95" stroke-width=".5"/><rect x="${cx - 5.5}" y="31" width="11" height="2" rx="1" fill="#fff" opacity=".35"/>
  <text x="${cx}" y="54" font-size="7.5" font-weight="900" text-anchor="middle" fill="${k.coul}" font-family="Arial Black,Inter,Arial,sans-serif">${k.lettre}</text>`
  : k.style === "resi9" ? `<text x="${cx}" y="29" font-size="3.2" font-weight="800" text-anchor="middle" fill="${k.ink}" font-family="Inter,Arial,sans-serif">O.OFF</text><rect x="${cx - 5.5}" y="30.5" width="11" height="17" rx="2" fill="#fff" stroke="${k.bord}" stroke-width=".5"/>
  <rect x="${cx - 5}" y="${coul ? 31 : 37.5}" width="10" height="9.5" rx="1.8" fill="${coul || k.man}" stroke="${k.bord}" stroke-width=".6"/><rect x="${cx - 4}" y="${coul ? 32 : 38.5}" width="8" height="1.6" rx=".8" fill="#fff" opacity=".35"/>
  <text x="${cx}" y="54" font-size="7.5" font-weight="900" text-anchor="middle" fill="${k.coul}" font-family="Arial Black,Inter,Arial,sans-serif">${k.lettre}</text>`
  : `<rect x="${cx - 5}" y="29" width="10" height="27" rx="1.5" fill="${k.trait}" stroke="${k.bord}" stroke-width=".5"/>
  <rect x="${cx - 3.8}" y="30.5" width="7.6" height="13.5" rx="1.2" fill="${coul || k.man}"/><rect x="${cx - 3.8}" y="30.5" width="7.6" height="3" rx="1" fill="#fff" opacity=".22"/>
  <text x="${cx}" y="54" font-size="7.5" font-weight="900" text-anchor="middle" fill="${k.coul}" font-family="Arial Black,Inter,Arial,sans-serif">${k.lettre}</text>`;
const calibre = c => { const m = /^(\d+)A$/.exec(c || ""); return m ? "C" + m[1] : (c || ""); };

// opt.etiq : appareil plus haut, avec une fenêtre porte-étiquette sur la face (le texte est posé par-dessus en HTML)
const H_ETIQ = 150, ETIQ_Y = 62;
/* Marques lues par le scan sur des appareils existants (souvent de vieux tableaux mélangés).
   Seulement pour dessiner un appareil scanné : on ne les propose pas pour créer un tableau neuf. */
const MARQUES_SCAN = (() => { const gris = MARQUES.hager, creme = Object.assign({}, gris, {corps: ["#e4dfd2", "#f2eee4", "#ebe6da", "#d6d0c2"], face: "#efeadf", bord: "#b5ad9c"});
  const x = (nom, lettre, coul, base) => Object.assign({}, base || gris, {nom, lettre, coul});
  // Merlin Gerin : c'est Schneider (Yo), dessiné comme Schneider
  return {"Lexman": x("Lexman", "Lx", "#7a9a01"), "F&G": x("F&G", "FG", "#1f4e9c", creme), "ABB": x("ABB", "ABB", "#e2001a"),
    "Eaton": x("Eaton", "Ea", "#0f62ae"), "Siemens": x("Siemens", "Si", "#009999"), "Gewiss": x("Gewiss", "Gw", "#003b7a"), "AEG": x("AEG", "AEG", "#d7000f"),
    "Debflex": x("Debflex", "Db", "#e2231a"), "Schupa": x("Schupa", "Sc", "#1d6fd8", creme), "Thomson": x("Thomson", "Th", "#5a5f66", creme)}; })();
// Hager recalé sur la brochure 2022 : gris clair, trait bleu, manette grise, cache-bornes transparent, bouton test bleu
Object.assign(MARQUES.hager, {corps: ["#cdd0d3", "#e2e4e6", "#d9dbde", "#c3c6ca"], face: "#e4e6e8", bord: "#a2a7ad", man: "#a7abb0", ink: "#2a2d31", vis: ["#3b3e42", "#c9ccd0"], style: "hager", bleu: "#1d7fc4", btn: ["#2d8fd5", "#1b6aa3"], manCt: "#a7abb0"});
function dessine(ty, m, marque, opt){
  const et = !!(opt && opt.etiq); H = et ? H_ETIQ : 92; LY = et ? 59 : 77.5;
  let k = (marque && typeof marque === "object" ? marque : MARQUES[marque]) || MARQUES[MARQUE_DEF];
  if(k.manNoir && m && m.manette === "noir") k = Object.assign({}, k, {man: k.manNoir});   // Schneider : manette blanche (défaut) ou noire
  const w = Math.max(.5, (m && +m.w) || ty.w) * U, id = "g" + (++n), cx = w / 2, cle = m && m.t;   // largeur réelle de l appareil (m.w lu au scan ou porte-fusible) : plus large, même hauteur
  const box = s => `<svg viewBox="0 0 ${w} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s}</svg>`;
  if(cle === "vide") return box(`<rect x=".4" y=".4" width="${w - .8}" height="${H - .8}" rx="1.6" fill="${k.corps[1]}" stroke="${k.bord}" stroke-width=".8"/><rect x="2.5" y="14" width="${w - 5}" height="${H - 28}" rx="1" fill="none" stroke="${k.trait}" stroke-width=".7"/>`);
  let s = corps(w, k, id, !!ty.tri);
  // Repère du neutre : un « N » au-dessus de la borne haute gauche et sous la borne basse gauche, seulement sur les appareils de protection (demande de Yo)
  if(ty.g === "Disjoncteurs" || ty.g === "Différentiels" || cle === "sect"){ const L = bornes(w, !!ty.tri), xn = w * L[0];
    const nT = y => `<text x="${xn}" y="${y}" font-size="3.1" font-weight="900" text-anchor="middle" fill="#1d6fd8" font-family="Arial Black,Inter,Arial,sans-serif">N</text>`;
    s += nT(2.85) + nT(H - .35); }
  if(ty.tri && ty.g === "Disjoncteurs"){
    s += T(U / 2, 21.5, 5.6, calibre(ty.c), k) + T(U * 1.5, 21.5, 4.6, "3P+N", k) + T(U * 3, 21.5, 4.2, "400V", k, {w: 600});
    for(let i = 0; i < 4; i++) s += manette(U * i + U / 2, k);
    s += `<rect x="${U / 2 - 3}" y="35.5" width="${U * 3 + 6}" height="3.2" rx="1" fill="${k.man}" opacity=".9"/>`;
  } else if(ty.tri && ty.g === "Différentiels"){
    s += T(U, 21.5, 5.4, ty.c.replace(/^ID\s*/, "") + " 4P", k) + `<rect x="${U - 12}" y="29" width="24" height="27" rx="2" fill="${k.trait}" stroke="${k.bord}" stroke-width=".5"/><rect x="${U - 10.5}" y="30.5" width="21" height="13.5" rx="1.5" fill="${k.manDiff || k.man}"/><rect x="${U - 10.5}" y="30.5" width="21" height="3" rx="1" fill="#fff" opacity=".2"/>`
      + `<text x="${U}" y="54" font-size="7.5" font-weight="900" text-anchor="middle" fill="${k.coul}" font-family="Arial Black,Inter,Arial,sans-serif">${k.lettre}</text>`;
    s += T(U * 3, 21.5, 4.6, "30mA", k) + `<circle cx="${U * 3}" cy="38" r="3.8" fill="${k.btn ? k.btn[0] : k.vis[0]}" stroke="${k.btn ? k.btn[1] : k.vis[1]}" stroke-width=".6"/>` + T(U * 3, 39.7, 4.4, "T", k) + T(U * 3, 53, 4.2, ty.s || "", k, {w: 700});
  } else if(cle === "contt"){
    s += T(cx, 21.5, 5, "CT 4P", k) + manette(cx, k, k.manCt || "#2f6fd6") + T(cx, 64, 3.1, "0  1", k, {w: 600, c: "#6b7078"});
  } else if(ty.g === "Différentiels"){
    const dd = /^dd/.test(cle), haut = dd ? calibre(ty.c.replace(/^DD\s*/, "")) : ty.c.replace(/^ID\s*/, "");
    s += T(U / 2, 21.5, 5.4, haut, k) + manette(U / 2, k, k.manDiff);
    s += T(U * 1.5, 21.5, 4.6, "30mA", k);
    s += `<circle cx="${U * 1.5}" cy="38" r="3.8" fill="${k.btn ? k.btn[0] : k.vis[0]}" stroke="${k.btn ? k.btn[1] : k.vis[1]}" stroke-width=".6"/>` + T(U * 1.5, 39.7, 4.4, "T", k);
    s += T(U * 1.5, 53, 4.2, dd ? "DD" : (ty.s || ""), k, {w: 700});
    s += T(U / 2, 64, 3.2, "I  O", k, {w: 500, c: "#6b7078"});
  } else if(ty.g === "Disjoncteurs"){
    s += T(cx, 21.5, 5.6, calibre(ty.c), k) + manette(cx, k) + T(cx, 64, 3.2, "I  O", k, {w: 500, c: "#6b7078"});
  } else if(cle === "tele" || cle === "minu"){
    s += T(cx, 21.5, 5, ty.c, k) + `<rect x="${cx - 5.5}" y="30" width="11" height="15" rx="2" fill="${k.trait}" stroke="${k.bord}" stroke-width=".5"/><rect x="${cx - 4}" y="31.5" width="8" height="12" rx="1.6" fill="${k.man}"/>`
      + `<circle cx="${cx}" cy="51" r="1.6" fill="#36b24a"/>` + lettre(cx, k);
  } else if(cle === "cjn" || cle === "cont"){
    s += T(cx, 21.5, 5, ty.c, k) + manette(cx, k, k.manCt || "#2f6fd6") + T(cx, 64, 3.1, cle === "cjn" ? "AUTO" : "0  1", k, {w: 600, c: "#6b7078"});
  } else if(cle === "horl"){
    s += T(cx, 21.5, 5, "HORLOGE", k) + `<rect x="5" y="27" width="${w - 10}" height="14" rx="1.5" fill="#1d2a24" stroke="${k.bord}" stroke-width=".5"/>` + T(cx, 37, 7, "12:00", k, {c: "#8ff0a4", w: 700})
      + `<circle cx="${cx - 7}" cy="50" r="2.4" fill="${k.trait}" stroke="${k.bord}"/><circle cx="${cx}" cy="50" r="2.4" fill="${k.trait}" stroke="${k.bord}"/><circle cx="${cx + 7}" cy="50" r="2.4" fill="${k.trait}" stroke="${k.bord}"/>` + lettre(cx, k);
  } else if(cle === "dele"){
    s += T(cx, 21.5, 5, "DÉLESTEUR", k) + [0, 1, 2].map(i => `<circle cx="${cx - 8 + i * 8}" cy="36" r="2.4" fill="${["#36b24a", "#f2c200", "#e2312b"][i]}"/>`).join("") + T(cx, 52, 3.6, "1  2  3", k, {w: 600}) + lettre(cx, k);
  } else if(cle === "para"){
    s += T(cx, 21.5, 5, "PARAFOUDRE", k) + `<rect x="${cx - 9}" y="28" width="18" height="18" rx="2" fill="${k.trait}" stroke="${k.bord}" stroke-width=".5"/><path d="M${cx + 1.6} 30.5l-5 7.5h3.6l-1.2 6 5-7.5h-3.6z" fill="#f2c200" stroke="#9a7a00" stroke-width=".4"/>`
      + `<rect x="${cx - 3}" y="50" width="6" height="3" rx=".5" fill="#36b24a"/>` + lettre(cx, k);
  } else if(cle === "sect"){
    s += T(cx, 21.5, 5, "INTER." + (m && +m.a ? " " + (+m.a) + "A" : ""), k) + `<rect x="${cx - 12}" y="29" width="24" height="27" rx="2" fill="${k.trait}" stroke="${k.bord}" stroke-width=".5"/><rect x="${cx - 10.5}" y="30.5" width="21" height="13.5" rx="1.5" fill="${k.manIS || k.man}"/><rect x="${cx - 10.5}" y="30.5" width="21" height="3" rx="1" fill="#fff" opacity=".2"/>`
      + T(cx, 64, 3.2, "I  O", k, {w: 500, c: "#6b7078"}) + lettre(cx, k);
  } else if(cle === "pfus"){   // porte-fusible : une cartouche par place, fusible cylindrique visible par la fenêtre
    const np = Math.max(1, Math.round(w / U));
    s += T(cx, 21.5, np > 1 ? 4.6 : 4.2, "FUS." + (m && +m.a ? " " + (+m.a) + "A" : ""), k);
    for(let i = 0; i < np; i++){ const x = U * (i + .5);
      s += `<rect x="${x - 6.5}" y="26.5" width="13" height="33" rx="2" fill="${k.trait}" stroke="${k.bord}" stroke-width=".55"/>`
        + `<rect x="${x - 5}" y="28" width="10" height="3.2" rx="1.2" fill="${k.bord}" opacity=".55"/>`
        + `<rect x="${x - 3.6}" y="33.5" width="7.2" height="21" rx="1.4" fill="#2a2e33" opacity=".18"/>`
        + `<rect x="${x - 2.6}" y="35.5" width="5.2" height="17" rx="1" fill="#f3eee0" stroke="#a49c86" stroke-width=".4"/>`
        + `<rect x="${x - 2.8}" y="34.6" width="5.6" height="3" rx=".7" fill="#b9bdc2" stroke="#7d8289" stroke-width=".35"/><rect x="${x - 2.8}" y="50.4" width="5.6" height="3" rx=".7" fill="#b9bdc2" stroke="#7d8289" stroke-width=".35"/>`
        + `<path d="M${x} 38v12" stroke="#8a826d" stroke-width=".55" stroke-dasharray="1.2 .8"/>`
        + `<circle cx="${x}" cy="57" r="1" fill="#d8342a"/>`; }
    s += lettre(cx, k);
  } else if(cle === "prise"){
    s += `<circle cx="${cx}" cy="40" r="15" fill="${k.trait}" stroke="${k.bord}" stroke-width=".6"/><circle cx="${cx}" cy="40" r="12" fill="${k.corps[1]}" stroke="${k.bord}" stroke-width=".5"/><circle cx="${cx - 4.5}" cy="40" r="1.7" fill="#3a3e44"/><circle cx="${cx + 4.5}" cy="40" r="1.7" fill="#3a3e44"/><rect x="${cx - 1.2}" y="28.8" width="2.4" height="3" fill="#9aa0a7"/>` + lettre(cx, k);
  } else if(cle === "sonn"){
    s += T(cx, 21.5, 4.8, "TRANSFO", k) + T(cx, 36, 5, "230V ~", k, {w: 600}) + T(cx, 46, 4.6, "8V · 12V", k, {w: 600}) + lettre(cx, k);
  } else {
    const lib = String(m.lib || "?").slice(0, Math.max(3, Math.round(w / 4)));
    s += T(cx, 21.5, 4.6, esc(lib), k) + manette(cx, k);
  }
  if(opt && opt.sym && !et){ const sx = ty.tri ? (ty.g === "Différentiels" ? U : U / 2) : ty.g === "Différentiels" ? U / 2 : cx, sz = 12;
    s = s.replace(/<text[^>]*>(I  O|0  1|AUTO)<\/text>/g, "");
    // Même emplacement pour toutes les marques (demande de Yo) : symbole centré dans l'encadré blanc du bas
    const sz2 = 10; if(k.style !== "hager") s += `<rect x="2.2" y="${H - 25}" width="${w - 4.4}" height="12" rx="1" fill="#eef4f8" opacity=".55" stroke="#b9c3cb" stroke-width=".4"/>`;
    s += `<svg x="${sx - sz2 / 2}" y="${H - 24}" width="${sz2}" height="${sz2}" viewBox="0 0 24 24" fill="none" stroke="${k.ink}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" color="${k.ink}">${opt.sym}</svg>`; }
  if(et){ s = s.replace(/<text[^>]*>(I  O|0  1|AUTO)<\/text>/g, "");
    s += `<rect x="2.3" y="${ETIQ_Y}" width="${w - 4.6}" height="${H - ETIQ_Y - 13}" rx="1.2" fill="#fbfbf8" stroke="${k.bord}" stroke-width=".6"/><rect x="2.3" y="${ETIQ_Y}" width="${w - 4.6}" height="5" rx="1.2" fill="#fff" opacity=".7"/>`; }
  return box(s);
}
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c])); }
window.MTE_MODULES = {MARQUES, MARQUES_SCAN, MARQUE_DEF, dessine, H_ETIQ, ETIQ_Y, bornes, U, H};
})();
