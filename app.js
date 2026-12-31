/* MonTableauElec : application de tableau électrique (PWA).
   Logique des tableaux reprise de l'appli AZEREM (même format de données : rangées, modules, positions en demi-modules). */
(function(){
"use strict";
const {MARQUES, MARQUE_DEF, dessine, H_ETIQ, ETIQ_Y, bornes} = window.MTE_MODULES, MARQUES_SCAN = window.MTE_MODULES.MARQUES_SCAN || {};
const $app = document.getElementById("app");
const KEY = "mte", TB_KEY = KEY + "-tableaux", REG_KEY = KEY + "-reglages";

/* ---------- Outils ---------- */
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const pl = (n, mot) => n + " " + mot + (n > 1 ? (/(eau|au)$/.test(mot) ? "x" : "s") : "");
const fmtDate = t => { const d = new Date(t); return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear(); };
function ilya(t){ const m = Math.round((Date.now() - t) / 60000);
  if(m < 1) return "à l'instant"; if(m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60); if(h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24); if(j === 1) return "hier"; if(j < 7) return `il y a ${j} jours`; return "le " + fmtDate(t); }
function toast(msg){ const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2000); }
function sheet(html){ closeSheet(); const bg = document.createElement("div"); bg.className = "sheet-bg"; bg.id = "sheet";
  bg.innerHTML = `<div class="sheet"><span class="sheet-grip"></span>${html}</div>`;
  bg.addEventListener("click", e => { if(e.target === bg) closeSheet(); }); document.body.appendChild(bg); return bg; }
function closeSheet(){ const s = document.getElementById("sheet"); if(s) s.remove(); }
function confirmSheet(msg, okLabel, onOk){
  const s = sheet(`<h3>${msg}</h3><div class="row2"><button class="btn sec" data-s="no">Annuler</button><button class="btn danger" data-s="ok">${okLabel}</button></div>`);
  s.querySelector('[data-s="no"]').onclick = closeSheet; s.querySelector('[data-s="ok"]').onclick = () => { closeSheet(); onOk(); }; }
const ICO = {
  micro: `<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>`,
  plus: `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>`,
  scan: `<svg viewBox="0 0 24 24"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><circle cx="12" cy="12" r="3.2"/></svg>`,
  tab: `<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18"/></svg>`,
  etiq: `<svg viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>`,
  liste: `<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/></svg>`,
  batiment: `<svg viewBox="0 0 24 24"><path d="M4 21V5l8-3v19M12 9h8v12M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2M2 21h20"/></svg>`,
  soleil: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  lune: `<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`,
  dl: `<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>`,
  partage: `<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M6 12H5v8h14v-8h-1"/></svg>`,
  a4: `<svg viewBox="0 0 24 24"><path d="M6 2h9l4 4v16H6z"/><path d="M9 12h7M9 16h7"/></svg>`,
  oeil: `<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
  ret: `<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>`,
  reg: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`,
  dossier: `<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`,
  crayon: `<svg viewBox="0 0 24 24"><path d="M4 20l4-1 11-11-3-3L5 16z"/></svg>`,
  poub: `<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
  x: `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  tournevis: `<svg viewBox="0 0 24 24"><path d="M14.5 9.5l6-6M17 3l4 4M14.5 9.5l-2 .5-7.8 7.8a1.8 1.8 0 0 0 2.5 2.5L15 12.5l.5-2z"/></svg>`,
  peigne: `<svg viewBox="0 0 24 24"><path d="M3 9h18M5 9v8M9.5 9v8M14 9v8M18.5 9v8"/></svg>`,
  photo: `<svg viewBox="0 0 24 24"><path d="M4 7h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg>`
};

/* ---------- Réglages ---------- */
let reg = (() => { try{ const r = JSON.parse(localStorage.getItem(REG_KEY)); if(r && typeof r === "object") return r; }catch(e){} return {}; })();
const clair = () => reg.theme === "clair";
function appliqueTheme(){ document.documentElement.dataset.theme = clair() ? "clair" : "sombre";
  const m = document.querySelector('meta[name="theme-color"]'); if(m) m.content = clair() ? "#f7f6fb" : "#121418"; }
const regSave = () => { try{ localStorage.setItem(REG_KEY, JSON.stringify(reg)); }catch(e){} };
const marqueDef = () => MARQUES[reg.marque] ? reg.marque : MARQUE_DEF;
const surApp = () => false;   // essai « noms écrits sur les appareils » abandonné le 01/12/2026 : on garde le bandeau
const bandeau = () => reg.bandeau !== false;
const peignesVus = () => reg.peignesVus !== false;
const decap = () => reg.decap === true;   // tableau décapoté : plastron et étiquettes enlevés, câbles visibles (affichage seulement)   // peignes affichés ou masqués à la demande (comme le bandeau)   // bandeau blanc des noms, affiché ou masqué à la demande
const marqueDe = t => MARQUES[t && t.marque] ? t.marque : marqueDef();

/* ---------- Types d'appareils (repris de l'appli AZEREM) ---------- */
const TB_TYPES = {
  id40ac:{lib:"Inter. différentiel 40A 30mA type AC", c:"ID 40A", s:"AC", w:2, g:"Différentiels"},
  id40a: {lib:"Inter. différentiel 40A 30mA type A",  c:"ID 40A", s:"A",  w:2, g:"Différentiels"},
  id63ac:{lib:"Inter. différentiel 63A 30mA type AC", c:"ID 63A", s:"AC", w:2, g:"Différentiels"},
  id63a: {lib:"Inter. différentiel 63A 30mA type A",  c:"ID 63A", s:"A",  w:2, g:"Différentiels"},
  id40f: {lib:"Inter. différentiel 40A 30mA type F",  c:"ID 40A", s:"F",  w:2, g:"Différentiels"},
  dd16:  {lib:"Disjoncteur différentiel 16A 30mA",    c:"DD 16A", s:"30mA", w:2, g:"Différentiels"},
  dd20:  {lib:"Disjoncteur différentiel 20A 30mA",    c:"DD 20A", s:"30mA", w:2, g:"Différentiels"},
  d2:  {lib:"Disjoncteur 2A",  c:"2A",  w:1, g:"Disjoncteurs"},
  d10: {lib:"Disjoncteur 10A", c:"10A", w:1, g:"Disjoncteurs"},
  d16: {lib:"Disjoncteur 16A", c:"16A", w:1, g:"Disjoncteurs"},
  d20: {lib:"Disjoncteur 20A", c:"20A", w:1, g:"Disjoncteurs"},
  d25: {lib:"Disjoncteur 25A", c:"25A", w:1, g:"Disjoncteurs"},
  d32: {lib:"Disjoncteur 32A", c:"32A", w:1, g:"Disjoncteurs"},
  d40: {lib:"Disjoncteur 40A", c:"40A", w:1, g:"Disjoncteurs"},
  id40t: {lib:"Inter. différentiel tétra 40A 30mA type AC", c:"ID 40A", s:"AC", w:4, g:"Différentiels", tri:true},
  id40ta:{lib:"Inter. différentiel tétra 40A 30mA type A",  c:"ID 40A", s:"A",  w:4, g:"Différentiels", tri:true},
  id63t: {lib:"Inter. différentiel tétra 63A 30mA type AC", c:"ID 63A", s:"AC", w:4, g:"Différentiels", tri:true},
  id63ta:{lib:"Inter. différentiel tétra 63A 30mA type A",  c:"ID 63A", s:"A",  w:4, g:"Différentiels", tri:true},
  d10t: {lib:"Disjoncteur 3P+N 10A", c:"10A", s:"3P+N", w:4, g:"Disjoncteurs", tri:true},
  d16t: {lib:"Disjoncteur 3P+N 16A", c:"16A", s:"3P+N", w:4, g:"Disjoncteurs", tri:true},
  d20t: {lib:"Disjoncteur 3P+N 20A", c:"20A", s:"3P+N", w:4, g:"Disjoncteurs", tri:true},
  d25t: {lib:"Disjoncteur 3P+N 25A", c:"25A", s:"3P+N", w:4, g:"Disjoncteurs", tri:true},
  d32t: {lib:"Disjoncteur 3P+N 32A", c:"32A", s:"3P+N", w:4, g:"Disjoncteurs", tri:true},
  tele:{lib:"Télérupteur",           c:"TL",  w:1, g:"Commande"},
  cjn: {lib:"Contacteur jour / nuit", c:"J/N", w:1, g:"Commande"},
  cont:{lib:"Contacteur",            c:"CT",  w:1, g:"Commande"},
  contt:{lib:"Contacteur tétra 25A", c:"CT 4P", w:2, g:"Commande", tri:true},
  minu:{lib:"Minuterie",             c:"MIN", w:1, g:"Commande"},
  horl:{lib:"Horloge",               c:"HOR", w:2, g:"Commande"},
  dele:{lib:"Délesteur",             c:"DEL", w:2, g:"Commande"},
  para:{lib:"Parafoudre",            c:"PF",  w:2, g:"Divers"},
  sect:{lib:"Interrupteur sectionneur", c:"IS", w:2, g:"Divers"},
  prise:{lib:"Prise modulaire",      c:"PC",  w:2.5, g:"Divers"},
  sonn:{lib:"Transfo sonnette",      c:"TR",  w:2, g:"Divers"},
  pfus:{lib:"Porte-fusible",         c:"Fus.", w:1, g:"Divers"},   // largeur réelle dans m.w (nombre de places lu par le scan)
  vide:{lib:"Obturateur (emplacement vide)", c:"", w:1, g:"Divers"},
  autre:{lib:"Autre module…",        c:"?",   w:1, g:"Divers"}
};
const TB_GROUPES = ["Différentiels", "Disjoncteurs", "Commande", "Divers"];
const TB_GCOUL = {"Différentiels": "#ff4fa3", "Disjoncteurs": "#c6ff3d", "Commande": "#38e1ff", "Divers": "#ffb547"};
// Pictos dessinés pour l'appli (03/12/2026, validés par Yo) : tracés sur 48, ramenés sur 24 avec un trait équivalent
const P48 = s => `<g transform="scale(.5)" stroke-width="2.5" stroke-linecap="round">${s}</g>`;
const TB_SYM = {
  prise:["Prise", P48(`<circle cx="24" cy="24" r="12.5"/><circle cx="24" cy="24" r="9"/><circle cx="19.5" cy="24" r="1.7"/><circle cx="28.5" cy="24" r="1.7"/><path d="M24 15v3"/>`)],
  lum:["Éclairage", P48(`<path d="M19 29.5c-2.6-2-4-4.8-4-7.8a9 9 0 0 1 18 0c0 3-1.4 5.8-4 7.8-1 .8-1.4 1.8-1.4 3H20.4c0-1.2-.4-2.2-1.4-3z"/><path d="M20.5 36h7M21.5 39.5h5M21 24l3 3 3-3M24 27v5.5"/><path d="M24 7v2.5M12 12l1.8 1.8M36 12l-1.8 1.8M8.5 22h2.5M37 22h2.5"/>`)],
  four:["Four", P48(`<rect x="10" y="10" width="28" height="28" rx="2.5"/><path d="M10 16.5h28"/><circle cx="14.5" cy="13.3" r=".9"/><circle cx="18.5" cy="13.3" r=".9"/><path d="M26 13.3h8"/><rect x="14" y="20.5" width="20" height="13.5" rx="1.5"/><path d="M14 24h20"/><path d="M19.5 31c1-1.2-1-2.3 0-3.5M24 31c1-1.2-1-2.3 0-3.5M28.5 31c1-1.2-1-2.3 0-3.5"/>`)],
  plaque:["Plaque", P48(`<rect x="10" y="10" width="28" height="28" rx="2.5"/><circle cx="18" cy="18" r="4.5"/><circle cx="18" cy="18" r="1.4"/><circle cx="30" cy="18" r="4.5"/><circle cx="30" cy="18" r="1.4"/><circle cx="18" cy="30" r="4.5"/><circle cx="18" cy="30" r="1.4"/><circle cx="30" cy="30" r="4.5"/><circle cx="30" cy="30" r="1.4"/>`)],
  ll:["Lave-linge", P48(`<rect x="11" y="9" width="26" height="30" rx="2.5"/><path d="M11 15h26"/><circle cx="15" cy="12" r=".9"/><path d="M19 12h4"/><circle cx="32" cy="12" r="1.2"/><circle cx="24" cy="27" r="8"/><circle cx="24" cy="27" r="5.5"/><path d="M18.8 28.2c1.7-1.4 3.5 1.4 5.2 0s3.5 1.4 5.2 0"/>`)],
  sl:["Sèche-linge", P48(`<rect x="11" y="9" width="26" height="30" rx="2.5"/><path d="M11 15h26"/><circle cx="15" cy="12" r=".9"/><path d="M19 12h4"/><circle cx="32" cy="12" r="1.2"/><circle cx="24" cy="27" r="8"/><path d="M21 30.5c1-1.3-1-2.4 0-3.7s-1-2.4 0-3.7M24 30.5c1-1.3-1-2.4 0-3.7s-1-2.4 0-3.7M27 30.5c1-1.3-1-2.4 0-3.7s-1-2.4 0-3.7"/>`)],
  lv:["Lave-vaisselle", P48(`<rect x="11" y="9" width="26" height="30" rx="2.5"/><path d="M11 15h26"/><circle cx="15" cy="12" r=".9"/><path d="M19 12h4"/><circle cx="32" cy="12" r="1.2"/><path d="M14 19.5c2 1.3 4-1.3 6 0s4-1.3 6 0 4-1.3 6 0"/><circle cx="28.5" cy="29" r="5.5"/><circle cx="28.5" cy="29" r="2"/><path d="M15.5 23.5h5l-.6 4.5a1.9 1.9 0 0 1-3.8 0zM18 30v4.5M16 34.5h4"/>`)],
  eau:["Chauffe-eau", P48(`<rect x="15" y="7" width="18" height="31" rx="9"/><path d="M24 17c2.8 3.2 4 5 4 6.8a4 4 0 0 1-8 0c0-1.8 1.2-3.6 4-6.8z"/><path d="M20 38v3.5M28 38v3.5"/><path d="M19 12h10"/>`)],
  chauf:["Chauffage", P48(`<rect x="10" y="12" width="5" height="22" rx="2.5"/><rect x="16.5" y="12" width="5" height="22" rx="2.5"/><rect x="23" y="12" width="5" height="22" rx="2.5"/><rect x="29.5" y="12" width="5" height="22" rx="2.5"/><path d="M10 17h24.5M10 29h24.5"/><path d="M12.5 34v3M32 34v3M34.5 23h3"/>`)],
  chaud:["Chaudière", P48(`<rect x="13" y="7" width="22" height="29" rx="2.5"/><rect x="17" y="11" width="14" height="6" rx="1"/><path d="M24 21.5c3 2.6 4.2 4.4 4.2 6.3a4.2 4.2 0 0 1-8.4 0c0-1.2.6-2.5 1.6-3.6.4 1.1 1 1.6 1.8 1.7-.4-1.6 0-3 .8-4.4z"/><path d="M18 36v4.5M24 36v4.5M30 36v4.5"/>`)],
  vmc:["VMC", P48(`<circle cx="24" cy="24" r="13"/><circle cx="24" cy="24" r="2"/><path d="M24 22c-1-4.5.5-8 4-8.5 2.8-.3 3.4 3 .9 4.6zM25.8 25.2c4.3 1.4 6.5 4.6 5.3 7.8-1 2.6-4.2 1.6-4.5-1.3zM22.2 25c-3.4 3-7.2 3.3-9.4.6-1.7-2.2.8-4.5 3.4-3.3z"/>`)],
  clim:["Climatisation", P48(`<rect x="8" y="12" width="32" height="13" rx="3"/><path d="M12 21h24"/><circle cx="35" cy="16" r=".9"/><path d="M15 29c-1 2 1 3 0 5s1 3 0 5M24 29c-1 2 1 3 0 5s1 3 0 5M33 29c-1 2 1 3 0 5s1 3 0 5"/>`)],
  froid:["Frigo / congélateur", P48(`<rect x="14" y="7" width="20" height="34" rx="2.5"/><path d="M14 19h20M18 12v4M18 23v6"/><path d="M27.5 27v8M24 31h7M25 28.5l5 5M30 28.5l-5 5"/>`)],
  volet:["Volet roulant", P48(`<rect x="9" y="9" width="30" height="6" rx="1.5"/><path d="M11 15v20h26V15"/><path d="M11 19h26M11 23h26M11 27h26"/><path d="M24 31v7M20.5 34.5 24 38l3.5-3.5"/>`)],
  portail:["Portail", P48(`<path d="M9 12v28M39 12v28M7 12h4M37 12h4"/><path d="M12 16c4 2.5 8 3.5 12 3.5s8-1 12-3.5V38H12z"/><path d="M16.5 18.5V38M21 19.4V38M27 19.4V38M31.5 18.5V38M24 19.5V38"/>`)],
  borne:["Borne de recharge", P48(`<rect x="11" y="7" width="17" height="33" rx="3"/><rect x="14.5" y="11" width="10" height="7" rx="1"/><path d="M20.5 22l-3 5h4l-3 5"/><path d="M28 24h4a3 3 0 0 1 3 3v6a2 2 0 0 0 4 0V22"/><path d="M36 17v3M39.5 17v3M35 20h5.5v2a2.7 2.7 0 0 1-5.5 0z"/>`)],
  alarme:["Alarme", P48(`<path d="M15 31V22a9 9 0 0 1 18 0v9l2.5 3.5h-23z"/><path d="M21 37.5a3 3 0 0 0 6 0M24 9.5V13"/><path d="M9.5 17c.5-3 2-5.5 4-7.5M38.5 17c-.5-3-2-5.5-4-7.5"/>`)],
  inter:["Sonnette", P48(`<rect x="15" y="7" width="18" height="34" rx="3"/><path d="M20 12h8M20 15h8"/><circle cx="24" cy="28" r="5.5"/><circle cx="24" cy="28" r="2.2"/>`)],
  diff:["Différentiel", P48(`<path d="M24 7l13 5v10c0 8.5-5.5 15-13 18-7.5-3-13-9.5-13-18V12z"/><path d="M24 15l7 12H17z"/>`)],
  foudre:["Parafoudre", P48(`<path d="M17.5 21a6.5 6.5 0 0 1 .5-13 8 8 0 0 1 15 1.5 5.8 5.8 0 0 1 1 11.5"/><path d="M26 18l-6 10h6l-4 10 9-12.5h-6.2L28 18z"/>`)],
  pv:["Panneaux solaires", P48(`<path d="M13 12h22l4 17H9z"/><path d="M11 20.5h26M18.5 12l-2 17M29.5 12l2 17M24 12v17"/><path d="M24 29v6M17 38h14"/>`)],
  visio:["Visiophone", P48(`<rect x="9" y="9" width="30" height="30" rx="2.5"/><rect x="13" y="13" width="15" height="14" rx="1.2"/><circle cx="20.5" cy="18.5" r="2.6"/><path d="M15.5 26.5c.6-2.8 2.5-4.3 5-4.3s4.4 1.5 5 4.3"/><path d="M32 14v12"/><circle cx="15" cy="33" r=".8"/><circle cx="19" cy="33" r=".8"/><circle cx="23" cy="33" r=".8"/><circle cx="27" cy="33" r=".8"/><path d="M31 33h4"/>`)],
  planch:["Plancher chauffant", P48(`<path d="M8 37h32"/><path d="M12 33V14a3 3 0 0 1 6 0v15a3 3 0 0 0 6 0V14a3 3 0 0 1 6 0v15a3 3 0 0 0 6 0V12"/><path d="M8 33h32"/>`)],
  pac:["Pompe à chaleur", P48(`<rect x="7" y="11" width="34" height="23" rx="2"/><circle cx="19" cy="22.5" r="8"/><circle cx="19" cy="22.5" r="1.4"/><path d="M19 21c-.6-3 .3-5 2.3-5.3M20.4 23.4c2.8.9 4 2.8 3.2 4.6M17.5 23.4c-2.2 2-4.4 2.2-5.5.6"/><path d="M31 16h6M31 20h6M31 24h6M31 28h6"/><path d="M11 34v3M37 34v3"/>`)],
  thermo:["Thermostat", P48(`<rect x="10" y="10" width="28" height="28" rx="6"/><circle cx="24" cy="24" r="8.5"/><path d="M24 24l3.5-4.5"/><path d="M24 12.8v1.6M35.2 24h-1.6M12.8 24h1.6M16.1 16.1l1.1 1.1M31.9 16.1l-1.1 1.1"/>`)],
  mo:["Micro-ondes", P48(`<rect x="7" y="12" width="34" height="24" rx="2.5"/><rect x="11" y="16" width="20" height="16" rx="1.5"/><path d="M34.5 12v24"/><circle cx="37.7" cy="17.5" r="1.1"/><path d="M36.5 22h2.5M36.5 25h2.5M36.5 28h2.5"/><path d="M16 29h10M18 26c1-1.2-1-2.3 0-3.5M21 26c1-1.2-1-2.3 0-3.5M24 26c1-1.2-1-2.3 0-3.5"/>`)],
  hotte:["Hotte", P48(`<path d="M20 8h8v10"/><path d="M20 8v10L9 28h30L28 18"/><path d="M9 28v3h30v-3"/><path d="M17 36v2M24 36v2M31 36v2"/>`)],
  cave:["Cave à vin", P48(`<rect x="10" y="8" width="28" height="32" rx="2.5"/><circle cx="17" cy="15" r="2.3"/><circle cx="24" cy="15" r="2.3"/><circle cx="31" cy="15" r="2.3"/><circle cx="17" cy="22" r="2.3"/><circle cx="24" cy="22" r="2.3"/><circle cx="31" cy="22" r="2.3"/><circle cx="17" cy="29" r="2.3"/><circle cx="24" cy="29" r="2.3"/><circle cx="31" cy="29" r="2.3"/><path d="M14 35h20"/>`)],
  prisec:["Prise connectée", P48(`<rect x="13" y="16" width="22" height="25" rx="5"/><circle cx="24" cy="30" r="6.5"/><circle cx="21.4" cy="30" r="1.2"/><circle cx="26.6" cy="30" r="1.2"/><path d="M19 11.5a7 7 0 0 1 10 0M16 8.5a11.3 11.3 0 0 1 16 0"/><circle cx="24" cy="14" r=".6"/>`)]
};
const TB_SYM_COURT = {prise: "PC", lum: "ÉCL", four: "FOUR", plaque: "PLAQ", ll: "LL", sl: "SL", lv: "LV", eau: "CE", chauf: "CHAUF", chaud: "CHAUD", vmc: "VMC", clim: "CLIM", froid: "FROID", volet: "VR", portail: "PORT.", borne: "IRVE", alarme: "ALAR.", inter: "SONN.", diff: "DIFF", foudre: "PF",
  pv: "PV", visio: "VISIO", planch: "PLANCH.", pac: "PAC", thermo: "THERM.", mo: "M-OND.", hotte: "HOTTE", cave: "CAVE", prisec: "PC+"};
function tbIco(k, seul){ const v = TB_SYM[k]; if(!v) return "";
  return `<svg ${seul ? `xmlns="http://www.w3.org/2000/svg" width="192" height="192" color="#111"` : `class="ico-sym"`} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="butt" stroke-linejoin="round">${seul ? `<rect x="1.5" y="1.5" width="21" height="21" rx="3.6"/><g transform="translate(12 12) scale(.8) translate(-12 -12)">${v[1]}</g>` : v[1]}</svg>`; }
const tbIcoPNG = {};
function tbIcoImg(k){ if(tbIcoPNG[k]) return Promise.resolve(tbIcoPNG[k]);
  return new Promise(ok => { const im = new Image(); im.onload = () => { try{ const c = document.createElement("canvas"); c.width = c.height = 192; const x = c.getContext("2d");
      x.fillStyle = "#fff"; x.fillRect(0, 0, 192, 192); x.drawImage(im, 0, 0, 192, 192); ok(tbIcoPNG[k] = c.toDataURL("image/png")); }catch(e){ ok(""); } };
    im.onerror = () => ok(""); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(tbIco(k, true)); }); }
const TB_SYM_MOTS = [["prisec", /prise.{0,4}connect/i], ["mo", /micro.?onde/i], ["hotte", /hotte/i], ["cave", /cave.{0,4}vin/i], ["pv", /photovolt|solaire|\bpv\b|onduleur/i],
  ["planch", /plancher/i], ["thermo", /thermostat/i], ["pac", /\bpac\b|pompe [aà] chaleur/i], ["visio", /visiophone|interphone/i],
  ["lv", /lave.?vaiss|\blv\b/i], ["sl", /s[eè]che.?linge|\bsl\b/i], ["ll", /lave.?linge|machine|\bll\b/i], ["eau", /chauffe.?eau|ballon|cumulus|\becs\b/i],
  ["four", /four/i], ["plaque", /plaque|cuisson/i], ["vmc", /vmc|ventil|extract/i], ["volet", /volet|store/i], ["portail", /portail|portillon|garage/i],
  ["borne", /borne|irve|recharge|voiture|v[ée]hicule/i], ["alarme", /alarme|sir[eè]ne/i], ["inter", /sonnette|carillon/i],
  ["clim", /clim/i], ["froid", /frigo|cong[eé]l|r[eé]frig/i], ["chaud", /chaudi[eè]re/i],
  ["chauf", /chauff|radiat|convect|s[eè]che.?serv/i], ["lum", /lum|[eé]clair|spot|lamp|applique|dcl|plafon/i], ["prise", /prise|\bpc\b/i]];
function tbSym(m){ if(m.sym) return m.sym === "aucun" || !TB_SYM[m.sym] ? "" : m.sym;
  const n = m.nom || ""; for(const [k, re] of TB_SYM_MOTS) if(re.test(n)) return k;
  return /^(id|dd)/.test(m.t) ? "diff" : m.t === "para" ? "foudre" : ""; }

/* ---------- Données ---------- */
const tbMigreFus = m => { if(m && m.t === "autre" && /^fusible$/i.test(m.lib || "")){ m.t = "pfus"; delete m.lib; } return m; };
function tbLoad(){ try{ const a = JSON.parse(localStorage.getItem(TB_KEY)); if(Array.isArray(a)){ a.forEach(t => (t.rangees || []).forEach(r => (r.mods || []).forEach(tbMigreFus))); return a; } }catch(e){} return []; }
let tabs = tbLoad();
function tbSave(t){ if(t) t.maj = Date.now(); try{ localStorage.setItem(TB_KEY, JSON.stringify(tabs)); }catch(e){ toast("Mémoire du téléphone pleine"); } }
/* ---------- Chantiers : dossiers qui regroupent les tableaux (clé à part, t.chId sur chaque tableau) ---------- */
// t.chantier (ancien nom texte) est gardé et suit le nom du chantier, pour rester au même format que les tableaux AZEREM.
const CH_KEY = KEY + "-chantiers";
let chantiers = (() => { try{ const a = JSON.parse(localStorage.getItem(CH_KEY)); if(Array.isArray(a)) return a; }catch(e){} return []; })();
const chSave = () => { try{ localStorage.setItem(CH_KEY, JSON.stringify(chantiers)); }catch(e){ toast("Mémoire du téléphone pleine"); } };
const chDe = t => t.chId ? chantiers.find(c => c.id === t.chId) : null;
const chNom = t => { const c = chDe(t); return c ? c.nom : (t.chantier || ""); };
// Comme les dossiers de l'iPhone : un tableau seul n'a pas de chantier ; un chantier regroupe au moins 2 tableaux.
function chMigre(){ let chg = false;   // anciens tableaux : un nom de chantier partagé par 2 tableaux ou plus devient un chantier
  const nb = {}; tabs.forEach(t => { const n = (t.chantier || "").trim(); if(!t.chId && n) nb[n] = (nb[n] || 0) + 1; });
  tabs.forEach(t => { if(t.chId && chantiers.some(c => c.id === t.chId)) return; if(t.chId){ delete t.chId; chg = true; }
    const n = (t.chantier || "").trim(); if(!n || n === "Nouveau chantier" || n === "Sans chantier" || nb[n] < 2) return;
    let c = chantiers.find(x => x.nom === n); if(!c){ c = {id: uid(), nom: n, cree: t.cree || Date.now()}; chantiers.push(c); }
    t.chId = c.id; chg = true; });
  // chantier vide ou avec un seul tableau : on le défait (le tableau garde le nom du chantier en texte)
  chantiers = chantiers.filter(c => { const ts = tabs.filter(t => t.chId === c.id); if(ts.length >= 2) return true; ts.forEach(t => delete t.chId); chg = true; return false; });
  if(chg){ chSave(); tbSave(); } }
function chPlace(t, chId){ const c = chantiers.find(x => x.id === chId); if(c){ t.chId = c.id; t.chantier = c.nom; } else { delete t.chId; t.chantier = ""; } }
// Chaque différentiel alimente les appareils qui le suivent sur la rangée, jusqu'au différentiel suivant
function peignesAuto(r){ const ms = r.mods.filter(m => m.t !== "vide").sort((a, b) => a.p - b.p); r.peignes = r.peignes || [];
  ms.forEach((m, i) => { if(tbType(m).g !== "Différentiels") return; let j = i; while(j + 1 < ms.length && tbType(ms[j + 1]).g !== "Différentiels") j++;
    if(j > i) r.peignes.push({id: uid(), de: m.id, a: ms[j].id}); }); }
let view = {name: "accueil"};
const tbCur = () => tabs.find(t => t.id === view.tid);
const tbType = m => TB_TYPES[m.t] || TB_TYPES.autre;
const tbW = m => m.w || tbType(m).w;
const SECT_A = [20, 25, 32, 40, 63, 80, 100, 125];   // intensités d'un interrupteur-sectionneur
const tbLib = m => m.t === "autre" && m.lib ? m.lib : m.t === "sect" && m.a ? tbType(m).lib + " " + m.a + "A" : tbType(m).lib;
const tbCourt = m => m.t === "autre" && m.lib ? m.lib.slice(0, 6) : tbType(m).c;
const tbRgNom = (t, r) => r.nom ? r.nom : "la rangée " + (t.rangees.indexOf(r) + 1);
const tbPlein = r => r.mods.reduce((s, m) => s + tbW(m), 0);
const tbNb = v => String(Math.round(v * 10) / 10).replace(".", ",");
const tbW2 = m => Math.round(tbW(m) * 2);
function tbRange(r, L, prio){ r.mods.sort((a, b) => a.p - b.p || (a === prio ? -1 : b === prio ? 1 : 0));
  let fin = 0; r.mods.forEach(m => { if(m.p < fin) m.p = fin; fin = m.p + tbW2(m); });
  let deb = L; for(let i = r.mods.length - 1; i >= 0; i--){ const m = r.mods[i]; if(m.p + tbW2(m) > deb) m.p = deb - tbW2(m); deb = m.p; }
  return deb >= 0; }
function tbNorm(t){ const L = t.larg * 2; t.rangees.forEach(r => {
  let fin = r.mods.reduce((a, m) => typeof m.p === "number" ? Math.max(a, m.p + tbW2(m)) : a, 0);
  r.mods.forEach(m => { if(typeof m.p !== "number" || m.p < 0){ m.p = fin; fin += tbW2(m); } }); tbRange(r, L); }); }
const tbLibre = (r, p, w2, L, sauf) => p >= 0 && p + w2 <= L && !r.mods.some(m => m !== sauf && m.p < p + w2 && p < m.p + tbW2(m));
function tbPlace(r, w2, L, p0){ p0 = p0 || 0; for(let p = p0; p + w2 <= L; p++) if(tbLibre(r, p, w2, L)) return p; for(let p = 0; p < p0; p++) if(tbLibre(r, p, w2, L)) return p; return -1; }
function tbAjoute(t, r, m, p0){ const L = t.larg * 2, w2 = tbW2(m), q = tbPlace(r, w2, L, p0); m.p = q < 0 ? L : q; r.mods.push(m); tbRange(r, L, m); return m.p + w2; }
function tbPos(r, i){ const m = r.mods[i], a = Math.floor(m.p / 2) + 1, b = Math.ceil((m.p + tbW2(m)) / 2); return b > a ? a + "-" + b : String(a); }
function tbRang(t, mid){ for(const r of t.rangees){ const i = r.mods.findIndex(m => m.id === mid); if(i >= 0) return {r, i, m: r.mods[i]}; } return {}; }
const tbScanne = t => t.origine === "scan" || !!t.scan;
// Appareil signalé par le scan (lecture douteuse ou règle du métier) : surligné jusqu'à ce que tu le valides
const tbDoute = m => Array.isArray(m.doute) && m.doute.length > 0;
const tbNbDoutes = t => t.rangees.reduce((s, r) => s + r.mods.filter(tbDoute).length, 0);
// Triphasé automatique : dès qu'un appareil triphasé est dans le tableau (l'ancien champ t.alim est gardé mais ignoré)
const tbTri = t => (t.rangees || []).some(r => (r.mods || []).some(m => tbType(m).tri));
const typesDe = (t, g) => Object.entries(TB_TYPES).filter(([, v]) => v.g === g);
/* Familles : une seule ligne dans « Ajouter », calibre et type se choisissent ensuite. Aucun type supprimé : chaque clé de TB_TYPES reste accessible. */
const FAM = [
  {id: "disj", g: "Disjoncteurs", lib: "Disjoncteur", def: "d16", ok: k => /^d\d+t?$/.test(k), dims: [["cal", "Calibre"], ["pol", "Type"]]},
  {id: "id", g: "Différentiels", lib: "Interrupteur différentiel 30 mA", def: "id40a", ok: k => /^id/.test(k), dims: [["cal", "Calibre"], ["ty", "Type"], ["pol", "Pôles"]]},
  {id: "dd", g: "Différentiels", lib: "Disjoncteur différentiel 30 mA", def: "dd16", ok: k => /^dd/.test(k), dims: [["cal", "Calibre"]]}];
const famK = k => FAM.find(f => f.ok(k) && TB_TYPES[k]);
const famCles = f => Object.keys(TB_TYPES).filter(f.ok);
function famVal(f, k, d){ const v = TB_TYPES[k]; if(d === "cal"){ const x = /(\d+)A/.exec(v.c || ""); return x ? x[1] + " A" : "?"; }
  if(d === "ty") return v.s || "?"; return v.tri ? (f.id === "disj" ? "3P+N" : "Tétra") : (f.id === "disj" ? "Ph+N" : "Mono"); }
function famVals(f, d){ const L = [...new Set(famCles(f).map(k => famVal(f, k, d)))]; return d === "cal" ? L.sort((a, b) => parseInt(a) - parseInt(b)) : L; }
// nouvelle clé quand on change une valeur : la clé qui a cette valeur et garde le plus possible des autres choix
function famChoix(f, k, d, val){ let best = null, sc = -1;
  famCles(f).filter(x => famVal(f, x, d) === val).forEach(x => { const n = f.dims.filter(([e]) => famVal(f, x, e) === famVal(f, k, e)).length; if(n > sc){ sc = n; best = x; } }); return best || k; }
const famCfgHTML = k => { const f = famK(k); if(!f) return "";
  return f.dims.slice(1).concat(f.dims.slice(0, 1)).map(([d, nom]) => `<div class="fam-l"><span>${nom}</span><div class="fam-v">${famVals(f, d).map(v => `<button type="button" class="chip ${famVal(f, k, d) === v ? "on" : ""}" data-d="${d}" data-v="${v}">${v}</button>`).join("")}</div></div>`).join(""); };
const PHASES = {L1: ["#8b5a2b", "#fff"], L2: ["#111214", "#fff"], L3: ["#8f949b", "#111"]};
const aPhase = (t, m) => tbTri(t) && m.t !== "vide" && !tbType(m).tri;
const calA = m => { const x = /(\d+)A/.exec(tbType(m).c || ""); return x ? +x[1] : 0; };
function tbEquilibre(t){ const o = {L1: {n: 0, a: 0}, L2: {n: 0, a: 0}, L3: {n: 0, a: 0}}; let sans = 0;
  t.rangees.forEach(r => r.mods.forEach(m => { if(!aPhase(t, m) || tbType(m).g === "Différentiels") return;
    if(o[m.ph]){ o[m.ph].n++; o[m.ph].a += calA(m); } else sans++; }));
  return {o, sans}; }
const tbNbMods = t => t.rangees.reduce((s, r) => s + r.mods.filter(m => m.t !== "vide").length, 0);
const tbLibres = t => t.rangees.reduce((s, r) => s + Math.max(0, t.larg - tbPlein(r)), 0);
// Repère de chaque appareil (ID1, Q2…), numéroté de haut en bas, de gauche à droite
function tbReperes(t){ const o = {}; let q = 0;
  t.rangees.forEach(r => r.mods.forEach(m => { if(m.t === "vide") return; q++; const g = tbType(m).g;
    o[m.id] = (g === "Différentiels" ? (/^dd/.test(m.t) ? "DD" : "ID") : g === "Commande" ? (m.t === "cont" || m.t === "cjn" || m.t === "contt" ? "KM" : "K") : g === "Divers" && m.t !== "autre" ? (m.t === "para" ? "F" : "X") : "Q") + q; }));
  return o; }

/* ---------- Routage ---------- */
function go(name, o){ selPeigne = null; view = Object.assign({name}, o || {}); try{ sessionStorage.setItem(KEY + "-vue", JSON.stringify(view)); }catch(e){} closeSheet(); render(); window.scrollTo(0, 0); }
try{ const v = JSON.parse(sessionStorage.getItem(KEY + "-vue")); if(v && v.name) view = v; }catch(e){}
function render(){ if(view.name === "tableau") renderTableau(); else renderAccueil(); }

/* ---------- Accueil ---------- */
function apercuMini(t){ // petit dessin du tableau pour la liste : les vrais appareils en miniature, comme dans le tableau (demande de Yo)
  const L = Math.max(13, t.larg), RG = t.rangees.length ? t.rangees.slice(0, 4) : [{mods: []}], W = L * 18 + 16, P = 102, H = RG.length * P + 6;
  let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#eceef1" stroke="#b9bfc6" stroke-width="2"/>`;
  RG.forEach((r, i) => { const y = 8 + i * P;
    s += `<rect x="8" y="${y}" width="${W - 16}" height="92" rx="3" fill="#5f6368"/><rect x="8" y="${y + 40}" width="${W - 16}" height="12" fill="#a9adb3"/><rect x="8" y="${y + 41}" width="${W - 16}" height="3" fill="#d4d7db"/>`;
    r.mods.forEach(m => { if(m.t === "vide") return;
      s += dessine(tbType(m), m, mqMod(t, m), {}).replace("<svg ", `<svg x="${8 + m.p * 9}" y="${y}" width="${tbW(m) * 18}" height="92" `); }); });
  return `<div class="mini"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s}</svg></div>`; }
const chOuverts = new Set((() => { try{ return JSON.parse(sessionStorage.getItem(KEY + "-ouverts")) || []; }catch(e){ return []; } })());
const chOuvSave = () => { try{ sessionStorage.setItem(KEY + "-ouverts", JSON.stringify([...chOuverts])); }catch(e){} };
// Groupes de l'accueil : chantiers (le plus récent en haut) puis « Sans chantier »
// Accueil : chantiers (dossiers) et tableaux seuls mélangés, le plus récent en haut
function chGroupes(){ const tri = a => a.sort((x, y) => (y.maj || 0) - (x.maj || 0));
  const gs = chantiers.map(c => { const ts = tri(tabs.filter(t => t.chId === c.id)); return {id: c.id, nom: c.nom, tabs: ts, maj: Math.max(0, ...ts.map(t => t.maj || 0))}; });
  tabs.filter(t => !chDe(t)).forEach(t => gs.push({t, maj: t.maj || 0}));
  return gs.sort((a, b) => b.maj - a.maj); }
function carteHTML(t){ const nm = tbNbMods(t);
  return `<div class="carte${tbScanne(t) ? " scanne" : ""}" data-tid="${t.id}"><span class="poignee" data-drag="${t.id}" aria-label="Déplacer vers un autre chantier" role="button">⠿</span><button class="carte-main" data-a="ouvrir" data-id="${t.id}">${apercuMini(t)}
    <span class="carte-t"><b>${!chDe(t) && t.chantier ? esc(t.chantier) + (t.nom ? ` <em>· ${esc(t.nom)}</em>` : "") : esc(t.nom || "Tableau")}</b>
    <small>${tbScanne(t) ? `<span class="badge-scan">${ICO.photo}Scanné</span> ` : "Création · "}${pl(t.rangees.length, "rangée")} · ${pl(nm, "appareil")}${tbTri(t) ? " · 3~" : ""}</small>
    <small class="carte-d">${ilya(t.maj || t.cree)} · ${MARQUES[marqueDe(t)].nom}</small></span></button>
    <button class="ibtn sm" data-a="suppr" data-id="${t.id}" aria-label="Supprimer">${ICO.poub}</button></div>`; }
function renderAccueil(){ chMigre();
  $app.innerHTML = `
  <header class="top accueil"><div class="logo"><span class="logo-m">${logoSVG()}</span><div><b>MonTableauElec</b><small>Tableaux électriques</small></div></div>
    <div class="top-d"><button class="ibtn" data-a="theme" aria-label="${clair() ? "Passer en thème sombre" : "Passer en thème clair"}">${clair() ? ICO.lune : ICO.soleil}</button>
      <button class="ibtn" data-a="reglages" aria-label="Paramètres">${ICO.reg}</button></div></header>
  <main class="wrap">
    <div class="actions">
      <button class="act prim" data-a="nouveau"><span class="act-i">${ICO.plus}</span><b>Nouveau tableau</b><small>Je le construis rangée par rangée</small></button>
      <button class="act" data-a="scan"><span class="act-i">${ICO.scan}</span><b>Scanner un tableau</b><small>Lecture de la photo dans le téléphone</small></button>
    </div>
    ${societe().nom || societe().contact ? "" : `<button class="societe vide" data-a="reglages"><span class="so-i">${ICO.batiment}</span><span class="so-t"><b>Mon entreprise</b><small>Remplis-la une fois : nom, téléphone et e-mail iront sur tes bilans et documents.</small></span><i>${ICO.plus}</i></button>`}
    <h2 class="sec-t">Mes tableaux <span>${tabs.length || ""}</span></h2>
    ${tabs.length ? `<div class="chantiers">${chGroupes().map(g => g.t ? carteHTML(g.t) : `<details class="chx" data-ch="${g.id}" ${chOuverts.has(g.id) ? "open" : ""}>
        <summary><span class="ch-i">${ICO.dossier}</span><span class="ch-t"><b>${esc(g.nom)}</b><small>${pl(g.tabs.length, "tableau")}</small></span>
          <button class="ibtn sm" data-a="chMenu" data-ch="${g.id}" aria-label="Renommer ou défaire le chantier">${ICO.crayon}</button><span class="ch-fl">▾</span></summary>
        <div class="cartes">${g.tabs.map(carteHTML).join("")}
          <button class="ch-add" data-a="nouveau" data-ch="${g.id}">${ICO.plus} Nouveau tableau dans ce chantier</button></div></details>`).join("")}</div>
      ${tabs.length > 1 ? `<p class="astuce">Glisse un tableau sur un autre avec la poignée ⠿ pour créer un chantier. Pour le sortir d'un chantier, glisse-le en dehors.</p>` : ""}`
    : `<div class="vide-e">${logoSVG()}<b>Aucun tableau pour l'instant</b><p>Crée ton premier tableau ou scanne un tableau existant avec l'appareil photo.</p></div>`}
  </main>`;
}
function logoSVG(){ return `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="4" width="26" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M3 16h26" stroke="currentColor" stroke-width="2.2"/><path d="M17.5 7.5l-4 6h3.2l-1.2 5.5 4-6h-3.2z" fill="currentColor"/><rect x="8" y="19.5" width="3" height="5.5" rx="1" fill="currentColor"/><rect x="14.5" y="19.5" width="3" height="5.5" rx="1" fill="currentColor"/><rect x="21" y="19.5" width="3" height="5.5" rx="1" fill="currentColor"/></svg>`; }

/* ---------- Écran d'un tableau ---------- */
// Style de dessin d'un appareil : sa propre marque si elle est lue, sinon celle du tableau ; « ? » gris si la marque reste à vérifier
function mqMod(t, m){ if(typeof MARQUES_SCAN !== "undefined" && MARQUES_SCAN[m.marque]) return MARQUES_SCAN[m.marque];   // autres marques : seulement sur un appareil scanné
  const k = MQ_APPLI[m.marque]; if(k && MARQUES[k]) return k; const b = marqueDe(t);
  return m.mqInc ? Object.assign({}, MARQUES[b], {lettre: "?", coul: "#8a8f96"}) : b; }
function tbModHTML(t, m, rep, ro){ const tag = ro ? "div" : "button", mq = mqMod(t, m), sur = surApp();
  let et = "";
  if(sur && m.t !== "vide"){ const w = tbW(m) * 18, sy = tbSym(m), g = tbType(m).g;
    et = `<span class="et-sur ${tbW2(m) <= 2 ? "v" : ""}" style="top:${ETIQ_Y / H_ETIQ * 100}%;bottom:${13 / H_ETIQ * 100}%;left:${2.3 / w * 100}%;right:${2.3 / w * 100}%;--g:${TB_GCOUL[g]}"><i>${esc(rep[m.id] || "")}</i>${sy ? tbIco(sy) : ""}<span class="${m.nom ? "" : "anom"}">${esc(m.nom || "à nommer")}</span></span>`; }
  return `<${tag} class="mod ${m.t === "vide" ? "vide" : ""} ${!ro && tbDoute(m) ? "doute" : ""}" ${ro ? "" : `data-a="mod"`} data-mid="${m.id}" style="grid-column:${m.p + 1} / span ${tbW2(m)}" aria-label="${esc(tbLib(m) + (m.nom ? " : " + m.nom : ""))}">${dessine(tbType(m), m, mq, {etiq: sur, sym: !sur && tbSym(m) ? TB_SYM[tbSym(m)][1] : ""})}${et}</${tag}>`; }
function tbEtiqHTML(t, m, rep, ro){ if(m.t === "vide") return `<span class="et vide" style="grid-column:${m.p + 1} / span ${tbW2(m)}"></span>`;
  const sy = tbSym(m), g = tbType(m).g;
  const tag = ro ? "span" : "button";
  return `<${tag} class="et ${tbW2(m) <= 2 ? "v" : ""}" ${ro ? "" : `data-a="mod" data-mid="${m.id}" aria-label="Modifier ${esc(m.nom || tbLib(m))}"`} style="grid-column:${m.p + 1} / span ${tbW2(m)};--g:${TB_GCOUL[g]}"><i>${esc(rep[m.id] || "")}</i>${phHTML(t, m)}${sy ? tbIco(sy) : ""}<span class="${m.nom ? "" : "anom"}">${esc(m.nom || "à nommer")}</span></${tag}>`; }
const phHTML = (t, m) => tbType(m).tri ? `<b class="ph tri">3~</b>` : aPhase(t, m) && PHASES[m.ph] ? `<b class="ph" style="background:${PHASES[m.ph][0]};color:${PHASES[m.ph][1]}">${m.ph}</b>` : "";
// Peignes d'alimentation : d'un appareil (de) à un autre (a) dans la même rangée
let selPeigne = null;
// Peigne alimenté par un appareil triphasé : les disjoncteurs mono sans phase reçoivent L1, L2, L3, L1… dans l'ordre (le N reste commun)
function phasesAuto(t){ let chg = false;
  t.rangees.forEach(r => (r.peignes || []).forEach(pg => { const e = peignesEtendue(r, pg); if(!e) return;
    const dans = r.mods.filter(m => m.t !== "vide" && m.p >= e.d && m.p + tbW2(m) <= e.f).sort((a, b) => a.p - b.p);
    if(!dans.some(m => tbType(m).tri)) return;
    dans.filter(m => !tbType(m).tri).forEach((m, i) => { if(!PHASES[m.ph]){ m.ph = ["L1", "L2", "L3"][i % 3]; chg = true; } }); }));
  return chg; }
function peignesEtendue(r, pg){ const a = r.mods.find(m => m.id === pg.de), b = r.mods.find(m => m.id === pg.a); if(!a || !b) return null;
  const d = Math.min(a.p, b.p), f = Math.max(a.p + tbW2(a), b.p + tbW2(b)); return {d, f}; }
// Peigne dessiné en SVG à l'échelle des appareils (1 module = 18, hauteur 92) : chaque barre part de la borne du premier
// appareil et rentre dans celle du dernier. Mono : 2 barres (bleu neutre, marron phase). Triphasé : 4 barres fines N, L1, L2, L3.
const PG_COUL = {N: "#2f6fe0", L1: "#8a5726", L2: "#1b1c1f", L3: "#8d939b"};
function peignesHTML(t, r, ro){ const tri = tbTri(t); if(!peignesVus()) return "";
  return (r.peignes || []).map(pg => { const e = peignesEtendue(r, pg); if(!e) return "";
    const W = (e.f - e.d) * 9, mods = Math.round((e.f - e.d) / 2), lignes = tri ? ["N", "L1", "L2", "L3"] : ["N", "L1"];
    const ep = tri ? 1.1 : 2, yb = {}, xs = {};  // barres collées les unes aux autres, sans espace
    lignes.forEach((l, i) => yb[l] = 10.5 + i * ep);
    lignes.forEach(l => xs[l] = []);
    r.mods.filter(m => m.t !== "vide" && m.p >= e.d && m.p + tbW2(m) <= e.f).forEach(m => { const w = tbW2(m) * 9, x0 = (m.p - e.d) * 9, ty = tbType(m), b = bornes(w, !!ty.tri).map(f => x0 + w * f);
      if(ty.tri) b.forEach((x, i) => xs[lignes[i]] && xs[lignes[i]].push(x));
      else { xs.N.push(b[0]); xs[tri && PHASES[m.ph] ? m.ph : "L1"].push(b[b.length - 1]); } });
    let d = "";
    lignes.forEach(l => { const x = xs[l].sort((a, b) => a - b); if(!x.length) return; const y = yb[l], a = x[0], z = x[x.length - 1], rr = Math.min(2.5, (z - a) / 2);
      let p = z - a < .5 ? `M${a} 5.6V${y}` : `M${a} 5.6V${y - rr}Q${a} ${y} ${a + rr} ${y}H${z - rr}Q${z} ${y} ${z} ${y - rr}V5.6`;
      x.slice(1, -1).forEach(xi => p += `M${xi} 5.6V${y}`);
      d += `<path d="${p}" stroke="${PG_COUL[l]}" stroke-width="${ep}"/>`; });
    const tag = ro ? "span" : "button";
    return `<${tag} class="peigne" ${ro ? "" : `data-a="peigneSuppr" data-pg="${pg.id}" aria-label="Peigne de ${mods} modules : toucher pour supprimer"`} title="Peigne ${mods} modules" style="grid-column:${e.d + 1} / ${e.f + 1}">
      <svg viewBox="0 0 ${W} 92" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke-linecap="butt" stroke-linejoin="round">${d}</g><rect class="pg-hit" x="0" y="3" width="${W}" height="${tri ? 16 : 14}" fill="transparent"/></svg></${tag}>`; }).join(""); }
function tbRailHTML(t, r, rep, ro){ const L = t.larg * 2, occ = new Array(L).fill(false);
  r.mods.forEach(m => { for(let k = Math.max(0, m.p); k < m.p + tbW2(m) && k < L; k++) occ[k] = true; });
  let libres = ""; for(let k = 0; k < t.larg; k++) if(!occ[2 * k] && !occ[2 * k + 1]) libres += ro ? `<span class="libre" style="grid-column:${2 * k + 1} / span 2"></span>`
    : `<button class="libre" data-a="ajout" data-p="${2 * k}" style="grid-column:${2 * k + 1} / span 2" aria-label="Ajouter à l'emplacement ${k + 1}">+</button>`;
  const gc = `grid-template-columns:repeat(${L},minmax(0,1fr))`;
  const sur = surApp(), dc = !ro && decap();
  return `${sur || !bandeau() || dc ? "" : `<div class="etiqs" style="${gc}">${r.mods.map(m => tbEtiqHTML(t, m, rep, ro)).join("")}</div>`}
    <div class="rail ${sur || !bandeau() ? "sur" : ""}" style="${gc}">${libres}${r.mods.map(m => tbModHTML(t, m, rep, ro)).join("")}${peignesHTML(t, r, ro)}</div>
    ${dc ? cablesHTML(t, r, gc) : ""}
    <div class="nums" style="${gc}">${Array.from({length: t.larg}, (_, k) => `<span style="grid-column:${2 * k + 1} / span 2">${k + 1}</span>`).join("")}</div>`; }
// Tableau décapoté : câbles qui partent des bornes du bas vers le bas, avec la section à respecter selon le calibre (les peignes restent sur les bornes du haut)
const SECTION = [[10, "1,5"], [20, "2,5"], [25, "4"], [32, "6"], [40, "10"], [63, "16"], [80, "25"], [100, "35"]];
const secDe = m => { const ty = tbType(m); if(m.t === "pfus"){ const s = +m.a && SECTION.find(([a]) => +m.a <= a); return s ? s[1] : ""; }   // porte-fusible : section seulement si le calibre est connu
  if(ty.g !== "Disjoncteurs" && ty.g !== "Différentiels") return "";
  const c = /(\d+)\s*A/.exec(ty.c || ty.lib || ""); if(!c) return ""; const n = +c[1], s = SECTION.find(([a]) => n <= a); return s ? s[1] : ""; };
function cablesHTML(t, r, gc){ const tri = tbTri(t);
  return `<div class="cables" style="${gc}">${r.mods.filter(m => m.t !== "vide").map(m => { const ty = tbType(m), w = tbW(m) * 18, L = bornes(w, !!ty.tri), sec = secDe(m);
    const coul = i => i === 0 ? "#2f6fd6" : ty.tri ? [PHASES.L1[0], PHASES.L2[0], PHASES.L3[0]][i - 1] : (tri && PHASES[m.ph] ? PHASES[m.ph][0] : PHASES.L1[0]);
    const fils = L.map((f, i) => { const x = w * f, xb = w / 2 + (i - (L.length - 1) / 2) * 2.2;
      return `<path d="M${x} 0V8Q${x} 14 ${xb} 18V46" fill="none" stroke="#0d0f12" stroke-width="2.9" stroke-linecap="round"/><path d="M${x} 0V8Q${x} 14 ${xb} 18V46" fill="none" stroke="${coul(i)}" stroke-width="2" stroke-linecap="round"/>`; }).join("");
    const et = sec ? `<rect x="${w / 2 - 7.5}" y="21" width="15" height="13" rx="2.5" fill="#fff" stroke="#22262c" stroke-width=".6"/><text x="${w / 2}" y="28.2" font-size="5.6" font-weight="800" text-anchor="middle" fill="#14171b" font-family="Inter,Arial,sans-serif">${sec}</text><text x="${w / 2}" y="32.6" font-size="3.4" font-weight="600" text-anchor="middle" fill="#4a5059" font-family="Inter,Arial,sans-serif">mm²</text>` : "";
    return `<span class="cab" style="grid-column:${m.p + 1} / span ${tbW2(m)}" title="${sec ? `Section à respecter : ${sec} mm²` : ""}"><svg viewBox="0 0 ${w} 46" aria-hidden="true">${fils}${et}</svg></span>`; }).join("")}</div>`; }
/* ---------- Photos du tableau fini (IndexedDB « mte-photos », la photo du scan reste dans mte-tableaux-ph-<id>) ---------- */
let phDbP = null; const phCache = {};
function phDb(){ return phDbP || (phDbP = new Promise((ok, ko) => { const r = indexedDB.open("mte-photos", 1);
  r.onupgradeneeded = () => { if(!r.result.objectStoreNames.contains("fini")) r.result.createObjectStore("fini"); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); })); }
async function phLit(id){ if(id in phCache) return phCache[id]; try{ const db = await phDb();
  return phCache[id] = await new Promise(ok => { const q = db.transaction("fini").objectStore("fini").get(id); q.onsuccess = () => ok(q.result || ""); q.onerror = () => ok(""); }); }catch(e){ return ""; } }
async function phEcrit(id, v){ const db = await phDb(); await new Promise((ok, ko) => { const tx = db.transaction("fini", "readwrite");
  if(v) tx.objectStore("fini").put(v, id); else tx.objectStore("fini").delete(id); tx.oncomplete = ok; tx.onerror = () => ko(tx.error); }); phCache[id] = v || ""; }
function phReduit(f, max = 1600){ return new Promise((ok, ko) => { const u = URL.createObjectURL(f), im = new Image();
  im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .82)); };
  im.onerror = () => { URL.revokeObjectURL(u); ko(new Error("image")); }; im.src = u; }); }
function photosHTML(t){ const scan = tbScanne(t) && tbPhoto(t.id);
  return scan ? `<div class="photos"><button class="ph-v" data-a="voirPhoto" data-k="scan"><img src="${scan}" alt=""><span>Photo du scan</span></button></div>` : ""; }
async function photosMaj(t){ const v = await phLit(t.id), b = document.querySelector(".ph-fini"); if(!b || !v || tbCur() !== t) return;
  b.classList.add("on"); b.dataset.a = "voirPhoto"; b.textContent = "✓ Photo tableau fini"; }
function choisirPhotoFini(t){
  const s = sheet(`<h3>Photo du tableau fini</h3>
    <p class="sous">Prends le tableau terminé <b>bien en face</b>, avec de la lumière, étiquettes visibles. La photo reste dans le téléphone.</p>
    <div class="row2"><label class="btn fichier"><input type="file" accept="image/*" capture="environment">${ICO.photo} Appareil photo</label>
      <label class="btn sec fichier"><input type="file" accept="image/*">Choisir une photo</label></div>`);
  s.querySelectorAll("input[type=file]").forEach(i => i.onchange = async () => { const f = i.files && i.files[0]; if(!f) return;
    try{ const v = await phReduit(f); await phEcrit(t.id, v); t.maj = Date.now(); tbSave(t); closeSheet(); fermerPhoto(); renderTableau(); toast("Photo enregistrée"); }
    catch(e){ toast("Photo impossible à enregistrer"); } }); }
function fermerPhoto(retour){ const o = document.querySelector(".ph-ap"); if(o){ o.remove(); document.body.classList.remove("sans-defil"); window.scrollTo(0, +o.dataset.y || 0);
  if(!retour && history.state && history.state.mtePhoto) history.back(); } }
window.addEventListener("popstate", () => { if(document.querySelector(".ph-ap")) fermerPhoto(true); });   // geste ou bouton retour du téléphone
async function voirPhoto(t, k){ const src = k === "scan" ? tbPhoto(t.id) : await phLit(t.id); if(!src) return; fermerPhoto();
  const o = document.createElement("div"); o.className = "doc-ap ph-ap";
  o.innerHTML = `<header class="top"><button class="ibtn" data-x aria-label="Retour">${ICO.ret}</button><div class="titre"><small>${esc(t.nom || "Tableau")}</small><b>${k === "scan" ? "Photo du scan" : "Tableau fini"}</b></div></header>
    <div class="ph-grand"><img src="${src}" alt=""></div>
    <nav class="barre doc-b"><button data-f>${ICO.ret}<span>Retour</span></button>${k === "fini" ? `<button data-r>${ICO.photo}<span>Remplacer</span></button><button data-s>${ICO.poub}<span>Supprimer</span></button>` : ""}</nav>`;
  o.dataset.y = window.scrollY; window.scrollTo(0, 0); document.body.appendChild(o); document.body.classList.add("sans-defil");
  try{ history.pushState({mtePhoto: 1}, ""); }catch(e){}
  o.querySelector("[data-x]").onclick = () => fermerPhoto(); o.querySelector("[data-f]").onclick = () => fermerPhoto();
  o.querySelector(".ph-grand").onclick = () => fermerPhoto();   // toucher la photo = fermer
  if(k === "fini"){ o.querySelector("[data-r]").onclick = () => choisirPhotoFini(t);
    o.querySelector("[data-s]").onclick = () => confirmSheet("Supprimer la photo du tableau fini ?", "Supprimer", async () => { await phEcrit(t.id, ""); fermerPhoto(); renderTableau(); }); } }
function renderTableau(){
  const t = tbCur(); if(!t){ go("accueil"); return; }
  tbNorm(t); if(phasesAuto(t)) tbSave(t); const nm = tbNbMods(t), rep = tbReperes(t), mq = marqueDe(t);
  $app.innerHTML = `
  <header class="top"><button class="ibtn" data-a="accueil" aria-label="Retour">${ICO.ret}</button>
    <button class="titre" data-a="renommer"><small>${chNom(t) ? esc(chNom(t)) + " · " : ""}${fmtDate(t.cree || Date.now())}</small><b class="tt"><span>${esc(t.nom || "Tableau")}</span>${ICO.crayon}</b></button>
    <button class="ibtn" data-a="apercu" aria-label="Aperçu" ${nm ? "" : "disabled"}>${ICO.oeil}</button></header>
  <main class="wrap tab">
    <div class="chips"><span class="chip on">${pl(t.rangees.length, "rangée")}</span><span class="chip">${pl(nm, "appareil")}</span><span class="chip">${tbNb(tbLibres(t))} libres</span>
      <button class="chip" data-a="larg">${t.larg} mod./rangée ▾</button>
</div>
    ${tbTri(t) ? `<div class="tri-l"><p class="info-tri"><b>3~</b>Tableau en triphasé 400&nbsp;V : un appareil triphasé est installé.</p><button class="btn sec verif" data-a="phases">${ICO.oeil} Équilibrage des phases</button></div>` : ""}
    ${nm && window.TBNORME ? TBNORME.bouton(t) : ""}
    <div class="marques" role="group" aria-label="Marque des appareils">${Object.entries(MARQUES).map(([k, v]) =>
      `<button class="mq ${k === mq ? "on" : ""}" data-a="marque" data-k="${k}" style="--mq:${v.coul}" aria-label="${esc(v.nom)}" title="${esc(v.nom)}"><i>${esc(k === "schneider" ? "Se" : v.nom.slice(0, 2))}</i></button>`).join("")}</div>
    <div class="opts-tab"><span>Options</span><button class="chip ${t.platine ? "on" : ""}" data-a="platine">${t.platine ? "✓" : "+"} Platine abonné</button><button class="chip ${t.dti ? "on" : ""}" data-a="dti">${t.dti ? "✓" : "+"} DTI fibre</button><button class="chip ph-fini" data-a="photoFini" data-k="fini">+ Photo tableau fini</button>${t.origine === "scan" || t.scan ? `<button class="chip ${t.ouvert ? "on" : ""}" data-a="ouvert" title="Photo du tableau ouvert (fils visibles) : les sections de câble sont vérifiées">${t.ouvert ? "✓" : "+"} Tableau ouvert</button>` : ""}</div>
    ${photosHTML(t)}
    ${chassisHTML(t, "haut")}
    ${t.scan ? `<div class="note-scan"><div><b>Tableau lu sur la photo</b>Vérifie chaque appareil : touche-le pour corriger son type ou son nom, glisse-le pour le déplacer.${t.note ? `<i>${esc(t.note)}</i>` : ""}</div><button class="ibtn sm" data-a="scanOk" aria-label="Fermer">${ICO.x}</button></div>` : ""}
    ${tbNbDoutes(t) ? `<div class="note-doute"><button class="nd-go" data-a="douteSuiv"><b>${pl(tbNbDoutes(t), "appareil")} à vérifier</b>${tbNbDoutes(t) > 1 ? "Touche ici : je t'amène au premier, puis au suivant." : "Touche ici : je t'amène dessus."}</button><button class="btn sec" data-a="douteTout">Tout est bon</button></div>` : ""}
    ${t.rangees.length ? `<div class="coffret${tbScanne(t) ? " scanne" : ""}${decap() ? " decap" : ""}">${t.rangees.map((r, ri) => { const plein = tbPlein(r), reste = t.larg - plein;
      return `<section class="rg" data-rid="${r.id}">
        <div class="rg-h"><b class="rg-n">${ri + 1}</b><button class="rg-nom" data-a="nomRg">${esc(r.nom || "Rangée " + (ri + 1))}<i>${ICO.crayon}</i></button>
          <div class="rg-outils" role="toolbar" aria-label="Options de la rangée">
          <button class="outil ${decap() ? "on" : ""}" data-a="decap" aria-pressed="${decap()}" aria-label="${decap() ? "Remettre le capot" : "Décapoter le tableau"}" title="${decap() ? "Remettre le capot" : "Décapoter le tableau"}">${ICO.tournevis}<span>Décapoter</span></button>
          <button class="outil ${bandeau() ? "on" : ""}" data-a="vue" aria-pressed="${bandeau()}" aria-label="Bandeau des noms" title="Bandeau des noms">${ICO.etiq}<span>Bandeau</span></button>
          <button class="outil ${peignesVus() ? "on" : ""}" data-a="vuePeigne" aria-pressed="${peignesVus()}" aria-label="Afficher les peignes" title="Afficher les peignes">${ICO.peigne}<span>Peignes</span></button>
          ${peignesVus() ? `<button class="outil plus ${selPeigne && selPeigne.rid === r.id ? "on" : ""}" data-a="peigne" aria-label="Ajouter un peigne" title="Ajouter un peigne" ${r.mods.length < 2 ? "disabled" : ""}>${ICO.plus}<span>Ajouter un peigne</span></button>` : ""}</div>
          <span class="rg-c ${reste < 0 ? "trop" : ""}">${tbNb(plein)}/${t.larg}</span>
          <button class="rg-add" data-a="ajout" ${reste <= 0 ? "disabled" : ""} aria-label="Ajouter un appareil">${ICO.plus}</button>
          <button class="ibtn sm" data-a="supprRg" aria-label="Supprimer la rangée">${ICO.poub}</button></div>
        ${selPeigne && selPeigne.rid === r.id ? `<div class="pg-sel"><span>${ICO.peigne}${selPeigne.de ? "Touche ou clique le <b>dernier</b>" : "Touche ou clique le <b>premier</b>"}</span><button class="chip" data-a="peigneStop">Annuler</button></div>` : ""}
        <div class="rg-scroll"><div class="rg-in" style="min-width:${t.larg > 13 ? t.larg * 26 : 0}px">${tbRailHTML(t, r, rep)}</div></div>
      </section>`; }).join("")}</div>`
    : `<div class="vide-e">${logoSVG()}<b>Tableau vide</b><p>Ajoute une première rangée, puis pose les appareils dessus.</p></div>`}
    ${chassisHTML(t, "bas")}
    <div class="row2 ajout-rg"><button class="btn sec" data-a="rangee">${ICO.plus} Ajouter une rangée</button><button class="btn sec" data-a="scanRang">${ICO.photo} Rangée suivante en photo</button></div>
    ${nm ? `<p class="aide">Touche un appareil pour le nommer. Glisse-le pour le déplacer. Touche un + pour ajouter à cet emplacement.</p>` : ""}
  </main>
  <nav class="barre"><button data-a="apercu" ${nm ? "" : "disabled"}>${ICO.oeil}<span>Aperçu</span></button>
    <button data-a="bande" ${nm ? "" : "disabled"}>${ICO.etiq}<span>Étiquettes</span></button>
    <button data-a="bilan" ${nm ? "" : "disabled"}>${ICO.a4}<span>Bilan A4</span></button>
    <button data-a="materiel" ${nm ? "" : "disabled"}>${ICO.liste}<span>Matériel</span></button></nav>`;
  photosMaj(t);
}
function equiHTML(t){ const {o, sans} = tbEquilibre(t), maxA = Math.max(1, ...Object.values(o).map(x => x.a)), tot = Object.values(o).reduce((a, x) => a + x.a, 0);
  const ecart = tot ? Math.round((Math.max(...Object.values(o).map(x => x.a)) - Math.min(...Object.values(o).map(x => x.a))) / (tot / 3) * 100) : 0;
  return `<div class="equi"><div class="equi-h"><b>Équilibrage des phases</b><span class="${ecart > 30 ? "mal" : "bien"}">${tot ? (ecart > 30 ? "Déséquilibré" : "Équilibré") : "Aucune phase choisie"}</span></div>
    ${Object.entries(o).map(([p, x]) => `<div class="equi-l"><b class="ph" style="background:${PHASES[p][0]};color:${PHASES[p][1]}">${p}</b><span class="equi-b"><i style="width:${x.a / maxA * 100}%;background:${PHASES[p][0] === "#111214" ? "#5a5f68" : PHASES[p][0]}"></i></span><span class="equi-v">${pl(x.n, "circuit")} · ${x.a} A</span></div>`).join("")}
    ${sans ? `<p class="equi-s">${pl(sans, "circuit")} sans phase : touche-les pour choisir L1, L2 ou L3.</p>` : ""}</div>`; }
/* ---------- Chantiers : créer, renommer, supprimer, ranger un tableau ---------- */
function chSheet(c, nouveau){
  const s = sheet(`<h3>${nouveau ? "Nouveau chantier" : "Chantier"}</h3>${nouveau ? `<p class="sous">Donne un nom au chantier qui regroupe ces tableaux.</p>` : ""}
    <label class="f"><span>Nom du chantier</span><input class="t" id="chNom" value="${esc(c ? c.nom : "")}" placeholder="Ex. Dupont, Marseille 8e" autocomplete="off"></label>
    <div class="row2">${c && tabs.some(t => t.chId === c.id) && !nouveau ? `<button class="btn sec danger-t" data-s="del">Défaire</button>` : `<button class="btn sec" data-s="no">${nouveau ? "Plus tard" : "Annuler"}</button>`}<button class="btn" data-s="ok">Enregistrer</button></div>`);
  const no = s.querySelector('[data-s="no"]'); if(no) no.onclick = closeSheet;
  const ok = () => { const nom = s.querySelector("#chNom").value.trim() || "Chantier du " + fmtDate(Date.now());
    if(c){ c.nom = nom; tabs.filter(t => t.chId === c.id).forEach(t => t.chantier = nom); }
    chSave(); tbSave(); closeSheet(); render(); };
  s.querySelector('[data-s="ok"]').onclick = ok;
  s.querySelector("#chNom").addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); ok(); } });
  const del = s.querySelector('[data-s="del"]'); if(del) del.onclick = () => { const n = tabs.filter(t => t.chId === c.id).length;
    confirmSheet(`Défaire le chantier « ${esc(c.nom)} » ? Ses ${pl(n, "tableau")} restent, mais seuls.`, "Défaire", () => {
      tabs.filter(t => t.chId === c.id).forEach(t => chPlace(t, null)); chantiers = chantiers.filter(x => x !== c); chSave(); tbSave(); render(); }); };
  setTimeout(() => { const i = s.querySelector("#chNom"); if(i && document.body.contains(i)) i.focus(); }, 50); }
function chDeplaceSheet(t){
  const s = sheet(`<h3>Ranger « ${esc(t.nom || "Tableau")} »</h3><div class="ch-liste">${chantiers.map(c => `<button class="chip ${t.chId === c.id ? "on" : ""}" data-c="${c.id}">${esc(c.nom)}</button>`).join("")}
    <button class="chip ${chDe(t) ? "" : "on"}" data-c="">Hors chantier</button></div>
    <p class="sous">Pour créer un chantier, glisse ce tableau sur un autre tableau.</p>`);
  s.querySelectorAll("[data-c]").forEach(b => b.onclick = () => {
    chPlace(t, b.dataset.c); if(b.dataset.c){ chOuverts.add(b.dataset.c); chOuvSave(); } tbSave(); chSave(); closeSheet(); render(); }); }
// Glisser une carte de tableau (par sa poignée) sur un chantier ; un simple toucher ouvre la liste des chantiers
document.addEventListener("pointerdown", e => { const h = e.target.closest && e.target.closest("[data-drag]"); if(!h) return;
  const t = tabs.find(x => x.id === h.dataset.drag), carte = h.closest(".carte"); if(!t || !carte) return; e.preventDefault();
  const x0 = e.clientX, y0 = e.clientY, r0 = carte.getBoundingClientRect(); let fant = null, cible = null;
  // cible : un chantier, ou un autre tableau seul (crée un chantier), ou le vide (sort du chantier)
  const sous = (x, y) => { if(fant) fant.style.display = "none"; const el = document.elementFromPoint(x, y); if(fant) fant.style.display = ""; if(!el) return null;
    const ca = el.closest(".carte"); if(ca && ca !== carte && !ca.closest(".chx")) return ca; return el.closest(".chx"); };
  const bouge = ev => { const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if(!fant){ if(Math.hypot(dx, dy) < 8) return; fant = carte.cloneNode(true); fant.className = "carte fantome"; Object.assign(fant.style, {left: r0.left + "px", top: r0.top + "px", width: r0.width + "px"}); document.body.appendChild(fant); carte.classList.add("part"); }
    fant.style.transform = `translate(${dx}px, ${dy}px)`; const c = sous(ev.clientX, ev.clientY);
    if(c !== cible){ if(cible) cible.classList.remove("vise"); cible = c; if(cible) cible.classList.add("vise"); }
    fant.classList.toggle("sortie", !cible && !!t.chId);
    if(ev.clientY < 60) window.scrollBy(0, -12); else if(ev.clientY > innerHeight - 60) window.scrollBy(0, 12); };
  const fin = () => { document.removeEventListener("pointermove", bouge); document.removeEventListener("pointerup", fin); document.removeEventListener("pointercancel", fin);
    if(!fant){ chDeplaceSheet(t); return; }
    fant.remove(); carte.classList.remove("part"); if(cible) cible.classList.remove("vise");
    if(cible && cible.classList.contains("carte")){ const u = tabs.find(x => x.id === cible.dataset.tid); if(!u) return;
      const c = {id: uid(), nom: u.chantier || t.chantier || "Chantier du " + fmtDate(Date.now()), cree: Date.now()}; chantiers.push(c);
      chPlace(u, c.id); chPlace(t, c.id); chOuverts.add(c.id); chOuvSave(); chSave(); tbSave(); render(); chSheet(c, true); return; }
    if(cible && cible.dataset.ch !== (t.chId || "")){ chPlace(t, cible.dataset.ch); chOuverts.add(cible.dataset.ch); chOuvSave(); tbSave(); chSave(); render(); toast(`Rangé dans « ${chNom(t)} »`); return; }
    if(!cible && t.chId){ const nm = chNom(t); chPlace(t, null); tbSave(); render(); toast(`Sorti de « ${nm} »`); } };
  document.addEventListener("pointermove", bouge); document.addEventListener("pointerup", fin); document.addEventListener("pointercancel", fin); });
document.addEventListener("toggle", e => { const d = e.target; if(!d.classList || !d.classList.contains("chx")) return;
  if(d.open) chOuverts.add(d.dataset.ch); else chOuverts.delete(d.dataset.ch); chOuvSave(); }, true);

/* ---------- Options du tableau : platine abonné (disjoncteur de branchement) et DTI (fibre) ---------- */
// t.platine = châssis du haut : {} vide, {cal, sens} = disjoncteur de branchement posé, linky: true = compteur posé.
// t.dti = châssis du bas : {eq: ["dti", "box", "rj45"]}. Ancien format {} sans eq = un DTI posé (lu sans réécrire).
// Absents = pas de châssis.
const EQ = {linky: {nom: "Compteur Linky", ch: "haut"}, agcp: {nom: "Disjoncteur de branchement", ch: "haut"},
  dti: {nom: "DTI fibre optique", ch: "bas"}, box: {nom: "Box internet", ch: "bas"}, rj45: {nom: "Répartiteur RJ45", ch: "bas"}};
const pAgcp = t => !!(t.platine && t.platine.cal);
const dtiEq = t => !t.dti ? [] : Array.isArray(t.dti.eq) ? t.dti.eq : ["dti"];
const eqDe = (t, ch) => ch === "haut" ? (t.platine ? [t.platine.linky && "linky", pAgcp(t) && "agcp"].filter(Boolean) : []) : dtiEq(t);
const AGCP_CAL = {mono: [15, 30, 45, 60, 90], tri: [10, 20, 30, 60]};
function agcpSVG(t){ const p = t.platine, tri = tbTri(t);
  return `<svg viewBox="0 0 64 92" aria-hidden="true"><rect x="2" y="2" width="60" height="88" rx="4" fill="#f4f4f5" stroke="#a5aab0"/>
    ${[10, 54].map(x => `<circle cx="${x}" cy="8" r="2" fill="#c9ccd1" stroke="#8e939a" stroke-width=".5"/><circle cx="${x}" cy="84" r="2" fill="#c9ccd1" stroke="#8e939a" stroke-width=".5"/>`).join("")}
    <text x="32" y="24" font-size="9" font-weight="900" text-anchor="middle" fill="#1d2024" font-family="Inter,Arial,sans-serif">${p.cal} A</text>
    <text x="32" y="32" font-size="5" font-weight="700" text-anchor="middle" fill="#4a4e55" font-family="Inter,Arial,sans-serif">${p.sens === 500 || !p.sens ? "500" : "S 500"} mA · ${tri ? "tétra" : "bipo"}</text>
    <rect x="17" y="38" width="30" height="20" rx="2" fill="#4a4e55"/><rect x="20" y="40" width="24" height="9" rx="1.5" fill="#2f3236"/><rect x="23" y="52" width="18" height="3.5" rx="1" fill="#e2231a"/>
    <text x="32" y="72" font-size="4.6" font-weight="700" text-anchor="middle" fill="#6b7078" font-family="Inter,Arial,sans-serif">DISJ.</text>
    <text x="32" y="78" font-size="4.6" font-weight="700" text-anchor="middle" fill="#6b7078" font-family="Inter,Arial,sans-serif">BRANCHEMENT</text></svg>`; }
function linkySVG(){ return `<svg viewBox="0 0 72 92" aria-hidden="true"><rect x="2" y="2" width="68" height="88" rx="6" fill="#c9e265" stroke="#93a83a"/>
    <rect x="8" y="9" width="56" height="44" rx="4" fill="#e9f3b9"/><rect x="14" y="16" width="44" height="16" rx="2" fill="#2a2f22"/>
    <text x="36" y="27.5" font-size="8" font-weight="700" text-anchor="middle" fill="#c9e265" font-family="Inter,Arial,sans-serif">00451</text>
    <text x="36" y="45" font-size="8" font-weight="900" text-anchor="middle" fill="#3e4a18" font-family="Inter,Arial,sans-serif">linky</text>
    <circle cx="24" cy="66" r="4" fill="#3e4a18"/><circle cx="48" cy="66" r="4" fill="#3e4a18"/>
    <rect x="10" y="76" width="52" height="9" rx="2" fill="#93a83a"/><text x="36" y="82.6" font-size="4.6" font-weight="700" text-anchor="middle" fill="#fff" font-family="Inter,Arial,sans-serif">COMPTEUR</text></svg>`; }
function boxSVG(){ return `<svg viewBox="0 0 84 92" aria-hidden="true"><rect x="2" y="22" width="80" height="50" rx="7" fill="#2b2f36" stroke="#14161a"/>
    <text x="42" y="44" font-size="9" font-weight="900" text-anchor="middle" fill="#e8eaed" font-family="Inter,Arial,sans-serif">BOX</text>
    <text x="42" y="54" font-size="5" font-weight="700" text-anchor="middle" fill="#9aa0a8" font-family="Inter,Arial,sans-serif">INTERNET</text>
    ${[18, 26, 34].map(x => `<circle cx="${x}" cy="64" r="1.6" fill="#2fb84a"/>`).join("")}<path d="M60 22V8M70 22V12" stroke="#2b2f36" stroke-width="3" stroke-linecap="round"/></svg>`; }
function rj45SVG(){ return `<svg viewBox="0 0 72 92" aria-hidden="true"><rect x="2" y="2" width="68" height="88" rx="5" fill="#f4f4f5" stroke="#a5aab0"/>
    <text x="36" y="15" font-size="6" font-weight="900" text-anchor="middle" fill="#1d2024" font-family="Inter,Arial,sans-serif">RJ45</text>
    ${[0, 1, 2, 3, 4, 5].map(i => { const x = 12 + (i % 2) * 26, y = 24 + Math.floor(i / 2) * 20; return `<rect x="${x}" y="${y}" width="22" height="14" rx="2" fill="#2b2f36"/><rect x="${x + 6}" y="${y + 9}" width="10" height="4" fill="#4a4e55"/>`; }).join("")}
    <text x="36" y="86" font-size="4.6" font-weight="700" text-anchor="middle" fill="#6b7078" font-family="Inter,Arial,sans-serif">RÉPARTITEUR</text></svg>`; }
function dtiSVG(){ return `<svg viewBox="0 0 64 92" aria-hidden="true"><rect x="1" y="1" width="62" height="90" rx="6" fill="#f7f7f8" stroke="#b8bcc2"/>
    <rect x="7" y="8" width="50" height="14" rx="3" fill="#e8eaed"/><text x="32" y="18.5" font-size="8.5" font-weight="900" text-anchor="middle" fill="#1d2024" font-family="Inter,Arial,sans-serif">DTI</text>
    <circle cx="32" cy="46" r="13" fill="none" stroke="#2fb84a" stroke-width="2"/><path d="M22 46h20M32 36c4 3 4 17 0 20M32 36c-4 3-4 17 0 20" fill="none" stroke="#2fb84a" stroke-width="1.6"/>
    <text x="32" y="72" font-size="5" font-weight="700" text-anchor="middle" fill="#4a4e55" font-family="Inter,Arial,sans-serif">FIBRE OPTIQUE</text>
    <rect x="26" y="80" width="12" height="6" rx="2" fill="#2fb84a"/></svg>`; }
const EQSVG = {linky: linkySVG, agcp: agcpSVG, dti: dtiSVG, box: boxSVG, rj45: rj45SVG};
// Châssis : platine abonné au-dessus du coffret, communication (DTI) en dessous. Le « + » ne propose que les équipements de ce châssis.
function chassisHTML(t, ch, ro){ if(!(ch === "haut" ? t.platine : t.dti)) return ""; const tag = ro ? "div" : "button", eq = eqDe(t, ch);
  const reste = Object.keys(EQ).filter(k => EQ[k].ch === ch && !eq.includes(k));
  return `<div class="chassis ch-${ch}"><span class="chs-t">${ch === "haut" ? "Platine abonné" : "Communication"}</span><div class="chs-in">
    ${eq.map(k => `<${tag} class="am-el am-${k}" ${ro ? "" : `data-a="eq" data-k="${k}" aria-label="${EQ[k].nom}"`}>${EQSVG[k](t)}</${tag}>`).join("")}
    ${!ro && reste.length ? `<button class="chs-plus" data-a="eqAdd" data-k="${ch}" aria-label="Ajouter un équipement">${ICO.plus}<span>${eq.length ? "Ajouter" : "Ajouter un équipement"}</span></button>` : ""}
    ${ro && !eq.length ? `<i class="chs-vide">Châssis vide</i>` : ""}</div></div>`; }
function eqAddSheet(t, ch){ const eq = eqDe(t, ch), reste = Object.keys(EQ).filter(k => EQ[k].ch === ch && !eq.includes(k));
  const s = sheet(`<h3>${ch === "haut" ? "Platine abonné" : "Communication"}</h3><p class="sous">Choisis l'équipement à poser dans le châssis.</p>
    <div class="eq-l">${reste.map(k => `<button class="eq-c" data-k="${k}">${EQSVG[k](Object.assign({}, t, {platine: {cal: tbTri(t) ? 30 : 45, sens: 500}}))}<b>${EQ[k].nom}</b></button>`).join("")}</div>
    <button class="btn sec" data-s="no">Annuler</button>`);
  s.querySelector('[data-s="no"]').onclick = closeSheet;
  s.querySelectorAll(".eq-c").forEach(b => b.onclick = () => { const k = b.dataset.k;
    if(k === "agcp") return platineSheet(t);
    if(k === "linky") t.platine.linky = true; else t.dti.eq = dtiEq(t).concat(k);
    tbSave(t); closeSheet(); garde(renderTableau); }); }
function eqSheet(t, k){ if(k === "agcp") return platineSheet(t);
  const s = sheet(`<h3>${EQ[k].nom}</h3><div class="row2"><button class="btn sec danger-t" data-s="del">Retirer</button><button class="btn" data-s="no">Fermer</button></div>`);
  s.querySelector('[data-s="no"]').onclick = closeSheet;
  s.querySelector('[data-s="del"]').onclick = () => { if(k === "linky") delete t.platine.linky; else t.dti.eq = dtiEq(t).filter(x => x !== k);
    tbSave(t); closeSheet(); garde(renderTableau); }; }
function platineSheet(t){ const tri = tbTri(t), cals = AGCP_CAL[tri ? "tri" : "mono"], p = pAgcp(t) ? t.platine : {cal: tri ? 30 : 45, sens: 500};
  const s = sheet(`<h3>Platine abonné</h3><p class="sous">Disjoncteur de branchement (AGCP) ${tri ? "tétrapolaire" : "bipolaire"}, différentiel 500 mA.</p>
    <div class="f"><span>Calibre</span><div class="seg">${cals.map(c => `<button class="chip ${p.cal === c ? "on" : ""}" data-c="${c}">${c} A</button>`).join("")}</div></div>
    <div class="f"><span>Sensibilité</span><div class="seg">${[500, "S 500"].map(v => `<button class="chip ${String(p.sens || 500) === String(v) ? "on" : ""}" data-v="${v}">${v === 500 ? "500 mA" : "500 mA sélectif"}</button>`).join("")}</div></div>
    <div class="row2">${pAgcp(t) ? `<button class="btn sec danger-t" data-s="del">Retirer</button>` : `<button class="btn sec" data-s="no">Annuler</button>`}<button class="btn" data-s="ok">${pAgcp(t) ? "Enregistrer" : "Ajouter"}</button></div>`);
  let cal = cals.includes(p.cal) ? p.cal : cals[Math.min(2, cals.length - 1)], sens = p.sens || 500;
  s.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { cal = +b.dataset.c; s.querySelectorAll("[data-c]").forEach(x => x.classList.toggle("on", x === b)); });
  s.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { sens = b.dataset.v === "500" ? 500 : b.dataset.v; s.querySelectorAll("[data-v]").forEach(x => x.classList.toggle("on", x === b)); });
  if(!cals.includes(p.cal)) s.querySelector(`[data-c="${cal}"]`).classList.add("on");
  const no = s.querySelector('[data-s="no"]'); if(no) no.onclick = closeSheet;
  const del = s.querySelector('[data-s="del"]'); if(del) del.onclick = () => { delete t.platine.cal; delete t.platine.sens; tbSave(t); closeSheet(); garde(renderTableau); };
  s.querySelector('[data-s="ok"]').onclick = () => { t.platine = Object.assign(t.platine || {}, {cal, sens}); tbSave(t); closeSheet(); garde(renderTableau); }; }
function dtiSheet(t){ const s = sheet(`<h3>DTI fibre optique</h3><p class="sous">Dispositif de terminaison intérieur optique, posé à côté du tableau.</p>
    <div class="row2"><button class="btn sec danger-t" data-s="del">Retirer</button><button class="btn" data-s="no">Fermer</button></div>`);
  s.querySelector('[data-s="no"]').onclick = closeSheet; s.querySelector('[data-s="del"]').onclick = () => { delete t.dti; tbSave(t); closeSheet(); garde(renderTableau); }; }
function phasesSheet(t){ const s = sheet(`${equiHTML(t)}<button class="btn" data-s="no">Fermer</button>`); s.querySelector('[data-s="no"]').onclick = closeSheet; }
function tbApercu(t){
  const o = document.createElement("div"); o.className = "plein-ecran"; const rep = tbReperes(t);
  o.innerHTML = `<div class="pe-h"><div><b>${[chNom(t), t.nom].filter(Boolean).map(esc).join(" · ") || "Tableau"}</b><small>${pl(t.rangees.length, "rangée")} · ${pl(tbNbMods(t), "appareil")} · ${t.larg} modules par rangée</small></div><button class="ibtn" data-x aria-label="Fermer">${ICO.x}</button></div>
    <div class="pe-c">${chassisHTML(t, "haut", true)}<div class="coffret ap${tbScanne(t) ? " scanne" : ""}">${t.rangees.map((r, ri) => `<section class="rg"><div class="rg-h"><b class="rg-n">${ri + 1}</b><span class="rg-nom">${esc(r.nom || "Rangée " + (ri + 1))}</span><span class="rg-c">${tbNb(tbPlein(r))}/${t.larg}</span></div>${tbRailHTML(t, r, rep, true)}</section>`).join("")}</div>${chassisHTML(t, "bas", true)}
    <table class="legende"><tbody>${t.rangees.flatMap(r => r.mods.filter(m => m.t !== "vide")).map(m => `<tr><th>${esc(rep[m.id])}</th><td>${esc(m.nom || "—")}${tbType(m).tri ? " · 3~" : aPhase(t, m) && m.ph ? " · " + m.ph : ""}</td><td>${esc(tbLib(m))}</td></tr>`).join("")}</tbody></table></div>`;
  document.body.appendChild(o); o.querySelector("[data-x]").onclick = () => o.remove();
}

/* ---------- Feuilles ---------- */
// Choix de la largeur : 13 / 18 / 24 ou sur mesure (4 à 40 modules)
const LARG_STD = [13, 18, 24];
const largHTML = (v, min) => `<div class="seg">${LARG_STD.map(n => `<button class="chip ${n === v ? "on" : ""}" data-l="${n}" ${n < (min || 0) ? "disabled" : ""}>${n}</button>`).join("")}
  <button class="chip ${LARG_STD.includes(v) ? "" : "on"}" data-l="sm">Sur mesure</button></div>
  <label class="f sm-l" ${LARG_STD.includes(v) ? "hidden" : ""}><span>Nombre de modules par rangée (4 à 40)</span><input class="t" id="tbLsm" inputmode="numeric" value="${LARG_STD.includes(v) ? "" : v}" placeholder="Ex. 12" autocomplete="off"></label>`;
function largBranche(s, v, maj){ let cur = v;
  s.querySelectorAll("[data-l]").forEach(b => b.onclick = () => { const sm = b.dataset.l === "sm"; s.querySelectorAll("[data-l]").forEach(x => x.classList.toggle("on", x === b));
    s.querySelector(".sm-l").hidden = !sm; if(sm){ s.querySelector("#tbLsm").focus(); cur = null; } else { cur = +b.dataset.l; if(maj) maj(cur); } });
  return () => { if(cur) return cur; const n = parseInt(s.querySelector("#tbLsm").value, 10); return n >= 4 && n <= 40 ? n : null; }; }
function tbNomSheet(t, chId){ const ch = t ? chDe(t) : chantiers.find(c => c.id === chId);
  const s = sheet(`<h3>${t ? "Infos du tableau" : "Nouveau tableau"}</h3>${ch ? `<p class="sous">Chantier : <b>${esc(ch.nom)}</b></p>` : ""}
    <label class="f"><span>Nom du tableau</span><input class="t" id="tbTn" value="${esc(t ? t.nom || "" : "")}" placeholder="Ex. Tableau principal, garage…" autocomplete="off"></label>
    ${t ? "" : `<div class="f"><span>Nombre de rangées</span><div class="pas-a-pas"><button data-r="-1" aria-label="Moins">−</button><input class="t" id="tbNr" inputmode="numeric" value="1" autocomplete="off"><button data-r="1" aria-label="Plus">+</button></div></div>
    <div class="f"><span>Modules par rangée</span>${largHTML(13)}</div>`}
    <div class="row2"><button class="btn sec" data-s="no">Annuler</button><button class="btn" data-s="ok">${t ? "Enregistrer" : "Créer"}</button></div>`);
  const larg = t ? null : largBranche(s, 13);
  s.querySelectorAll("[data-r]").forEach(b => b.onclick = () => { const i = s.querySelector("#tbNr"); i.value = Math.max(1, Math.min(10, (parseInt(i.value, 10) || 1) + +b.dataset.r)); });
  s.querySelector('[data-s="no"]').onclick = closeSheet;
  const ok = () => { const tn = s.querySelector("#tbTn").value.trim();
    if(t){ t.nom = tn; tbSave(t); closeSheet(); render(); return; }
    const sm = s.querySelector("#tbLsm"), L = larg() || (sm && sm.value.trim() ? 0 : 13); if(!L){ toast("Nombre de modules : entre 4 et 40"); return; }
    const nr = Math.max(1, Math.min(10, parseInt(s.querySelector("#tbNr").value, 10) || 1));
    const n = {id: uid(), kind: "tableau", chantier: "", nom: tn, cree: Date.now(), maj: Date.now(), larg: L, marque: marqueDef(), rangees: Array.from({length: nr}, () => ({id: uid(), mods: []}))};
    chPlace(n, ch && ch.id); tabs.push(n); tbSave(n); go("tableau", {tid: n.id}); };
  s.querySelector('[data-s="ok"]').onclick = ok;
  s.querySelectorAll("#tbTn").forEach(i => i.addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); ok(); } }));
  setTimeout(() => { const i = s.querySelector("#tbTn"); if(i && document.body.contains(i)) i.focus(); }, 50);
}
function tbRgSheet(t, r){ const def = "Rangée " + (t.rangees.indexOf(r) + 1);
  const s = sheet(`<h3>Nom de la rangée</h3>
    <label class="f"><span>Nom</span><input class="t" id="tbRn" value="${esc(r.nom || "")}" placeholder="${def}" autocomplete="off"></label>
    <div class="row2"><button class="btn sec" data-s="no">Annuler</button><button class="btn" data-s="ok">Enregistrer</button></div>`);
  s.querySelector('[data-s="no"]').onclick = closeSheet;
  const ok = () => { const v = s.querySelector("#tbRn").value.trim(); r.nom = v === def ? "" : v; tbSave(t); closeSheet(); garde(renderTableau); };
  s.querySelector('[data-s="ok"]').onclick = ok;
  s.querySelector("#tbRn").addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); ok(); } });
}
function tbLargSheet(t){
  const max = Math.ceil(Math.max(0, ...t.rangees.map(r => r.mods.reduce((a, m) => Math.max(a, m.p + tbW2(m)), 0))) / 2);
  const s = sheet(`<h3>Taille du tableau</h3><p class="sous">Nombre de modules par rangée.</p>${largHTML(t.larg, max)}
    ${max > 4 ? `<p class="sous">Les appareils vont jusqu'au module ${max} : impossible de descendre en dessous.</p>` : ""}
    <div class="row2 pied"><button class="btn sec" data-s="no">Annuler</button><button class="btn" data-s="ok">Valider</button></div>`);
  const applique = L => { if(L < max){ toast("Trop petit pour les appareils déjà posés"); return; } t.larg = L; tbNorm(t); tbSave(t); closeSheet(); renderTableau(); };
  const lire = largBranche(s, t.larg, applique);
  s.querySelector('[data-s="no"]').onclick = closeSheet;
  s.querySelector('[data-s="ok"]').onclick = () => { const L = lire(); if(!L){ toast("Nombre de modules : entre 4 et 40"); return; } applique(L); };
}
// Ajout à la voix (demande de Yo) : « 3 disjoncteurs 20 A, un différentiel 40 type A, un télérupteur » -> liste d'appareils
const VX_NB = {un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, seize: 16, vingt: 20, "vingt-cinq": 25, "trente-deux": 32, quarante: 40, "soixante-trois": 63};
// ordre important : le plus précis d'abord (« disjoncteur différentiel » avant « disjoncteur »)
const VX_MOTS = [[/disj\w*\s+diff\w*|\bdd\b/, "dd"], [/inter\w*\s+diff\w*|\bdiff\w*|\bid\b/, "id"], [/disj\w*|\bdj\b/, "disj"], [/telerupt\w*|\btl\b/, "tele"],
  [/contact\w*\s+(jour|heures?\s+creuses?|j\s*\/?\s*n)\w*|jour\s*\/?\s*nuit/, "cjn"], [/contact\w*/, "cont"], [/minuter\w*/, "minu"], [/horloge\w*|programmat\w*/, "horl"], [/delest\w*/, "dele"],
  [/parafoudr\w*/, "para"], [/sectionn\w*|interrupteur\s+general/, "sect"], [/porte[\s-]*fusibl\w*|fusibl\w*/, "pfus"], [/prises?\s+(de\s+courant\s+)?modulaires?|\bprises?\b/, "prise"], [/transfo\w*|sonnet\w*/, "sonn"]];
function voixLit(txt){
  let s = " " + String(txt || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, " ") + " ";
  Object.entries(VX_NB).sort((x, y) => y[0].length - x[0].length).forEach(([m, v]) => s = s.replace(new RegExp("(^|[\\s,;])" + m + "(?=[\\s,;])", "g"), "$1" + v));
  s = s.replace(/\b\d+\s*(ma|milli\w*)\b/g, " ").replace(/\b(\d+)\s*(a|amp\w*)\b/g, " cal$1 ");   // 30 mA ignoré ; « 20 A » / « 20 ampères » = calibre
  const cle = "(?:" + VX_MOTS.map(([re]) => re.source.replace(/\((?!\?)/g, "(?:")).join("|") + ")";
  const segs = s.split(/[,;]|\bet\b|\bpuis\b|\bplus\b|\bavec\b/).flatMap(x => x.split(new RegExp("(?=\\b\\d+\\s+" + cle + ")"))).map(x => x.trim()).filter(Boolean);
  const items = [], rate = [];
  segs.forEach(seg => { const mot = VX_MOTS.find(([re]) => re.test(seg)); if(!mot){ if(/[a-z]{3}/.test(seg)) rate.push(seg); return; }
    const i = seg.search(mot[0]), av = seg.slice(0, i), ap = seg.slice(i).replace(mot[0], " ");
    const q = /\b(\d+)\s*$/.exec(av.replace(/cal\d+/g, "")), n = q ? Math.min(20, +q[1]) : 1;
    const c = /cal(\d+)/.exec(seg) || /\b(\d+)\b/.exec(ap.replace(/cal\d+/g, "")), cal = c ? +c[1] : 0;
    const tri = /tetra|\btri\w*|3\s*p|4\s*poles?|quadri/.test(seg), ty = /type\s*(ac|a|f|b)\b/.exec(seg);
    const f = FAM.find(x => x.id === mot[1]);
    if(!f){ items.push({k: mot[1], n}); return; }
    let k = f.def;
    if(f.dims.some(([d]) => d === "pol") && tri) k = famChoix(f, k, "pol", famVals(f, "pol").find(v => v !== famVal(f, f.def, "pol")) || famVal(f, k, "pol"));
    if(ty){ const v = ty[1].toUpperCase(); if(famVals(f, "ty").includes(v)) k = famChoix(f, k, "ty", v); else { rate.push(seg + " (type " + v + " absent)"); return; } }
    if(cal){ const v = cal + " A"; if(!famVals(f, "cal").includes(v)){ rate.push(seg + " (" + v + " absent)"); return; }
      k = famChoix(f, k, "cal", v); if(famVal(f, k, "cal") !== v){ rate.push(seg + " (" + v + " absent)"); return; } }
    if(tri && f.dims.some(([d]) => d === "pol") && !TB_TYPES[k].tri){ rate.push(seg + " (pas en tétra)"); return; }
    items.push({k, n}); });
  return {items, rate: rate.map(x => x.replace(/cal(\d+)/g, "$1 A").replace(/\s+/g, " "))}; }
function tbAjoutSheet(t, r, p0){
  const s = sheet(`<h3>Ajouter dans ${esc(tbRgNom(t, r))}${p0 ? ` <small>à partir de l'emplacement ${p0 / 2 + 1}</small>` : ""}</h3><p class="sous" id="tbReste"></p>
    <div class="vx"><div class="vx-l"><input class="t" id="vxTxt" placeholder="Dicte : 3 disjoncteurs 20 A, un ID 40 type A…" autocomplete="off" enterkeyhint="done"><button class="vx-mic" type="button" aria-label="Dicter les appareils" title="Dicter les appareils">${ICO.micro}</button></div><div class="vx-res" hidden></div></div>
    <div class="cats">${TB_GROUPES.map((g, gi) => `<details class="cat" ${gi === 1 ? "open" : ""} style="--g:${TB_GCOUL[g]}"><summary><span>${g}</span><span class="cat-n"></span></summary><div class="cat-body">${FAM.filter(f => f.g === g).map(f => { const k = f.def, v = TB_TYPES[k];
      return `<div class="ch fam" data-k="${k}" data-f="${f.id}"><button class="ch-ck" data-q="t"><span class="vign">${dessine(v, {t: k, lib: "?"}, marqueDe(t))}</span><b><span class="fam-n">${esc(f.lib)}</span><small class="fam-k">${esc(v.lib)} · ${tbNb(v.w)} mod.</small></b></button>
        <div class="fam-cfg">${famCfgHTML(k)}</div></div>`; }).join("")}${typesDe(t, g).filter(([k]) => !famK(k)).map(([k, v]) =>
      `<div class="ch" data-k="${k}"><button class="ch-ck" data-q="t"><span class="vign">${dessine(v, {t: k, lib: "?"}, marqueDe(t))}</span><b>${esc(v.lib)}</b><small>${tbNb(v.w)} mod.</small></button></div>`).join("")}</div></details>`).join("")}</div>
    <div class="sheet-foot row2"><button class="btn sec" data-s="no">Annuler</button><button class="btn" data-s="ok" disabled>Ajouter</button></div>`);
  // Un seul appareil à la fois (demande de Yo) : on choisit un appareil (ou un calibre), puis « Ajouter » le pose et ferme la fenêtre
  const reste = () => t.larg - tbPlein(r);
  s.querySelector("#tbReste").textContent = reste() > 0 ? `Place restante : ${tbNb(reste())} module${reste() > 1 ? "s" : ""} · choisis un appareil` : "Rangée pleine";
  s.querySelectorAll(".ch").forEach(row => row.classList.toggle("plein", TB_TYPES[row.dataset.k].w > reste()));
  let choix = null; const ok = s.querySelector('[data-s="ok"]');
  const pose = (k, row) => { if(TB_TYPES[k].w > reste()){ toast("Plus assez de place dans la rangée"); if(row.classList.contains("sel")){ choix = null; row.classList.remove("sel"); ok.disabled = true; ok.textContent = "Ajouter"; } return; }
    if(vx.length){ vx = []; vxIn.value = ""; vxRes.dataset.rate = ""; vxRes.hidden = true; }
    choix = k; s.querySelectorAll(".ch").forEach(x => x.classList.toggle("sel", x === row)); ok.disabled = false; ok.textContent = "Ajouter : " + TB_TYPES[k].lib; };
  ok.onclick = () => { if(vx.length){ let pos = p0 || 0, nb = 0; vx.forEach(({k, n}) => { for(let i = 0; i < n; i++){ pos = tbAjoute(t, r, {id: uid(), t: k, nom: ""}, pos); nb++; } });
      tbSave(t); closeSheet(); garde(renderTableau); toast(pl(nb, "appareil") + " ajouté" + (nb > 1 ? "s" : "")); return; }
    if(!choix) return; tbAjoute(t, r, {id: uid(), t: choix, nom: ""}, p0 || 0); tbSave(t); closeSheet(); garde(renderTableau); toast(TB_TYPES[choix].lib + " ajouté"); };
  // Voix : le micro du téléphone remplit le champ (ou la dictée du clavier), la liste comprise s'affiche, « Ajouter » pose tout
  let vx = []; const vxIn = s.querySelector("#vxTxt"), vxRes = s.querySelector(".vx-res"), mic = s.querySelector(".vx-mic");
  const vxAff = () => { const w = vx.reduce((a, {k, n}) => a + n * TB_TYPES[k].w, 0), nb = vx.reduce((a, {n}) => a + n, 0);
    vxRes.hidden = !vx.length && !vxRes.dataset.rate;
    vxRes.innerHTML = vx.map(({k, n}, i) => `<span class="vx-i">${n} × ${esc(TB_TYPES[k].lib)}<button type="button" data-vx="${i}" aria-label="Retirer">${ICO.x}</button></span>`).join("")
      + (vxRes.dataset.rate ? `<small class="vx-rate">Pas compris : ${esc(vxRes.dataset.rate)}</small>` : "")
      + (w > reste() ? `<small class="vx-rate">Trop large : ${tbNb(w)} modules pour ${tbNb(reste())} libres</small>` : "");
    vxRes.querySelectorAll("[data-vx]").forEach(b => b.onclick = () => { vx.splice(+b.dataset.vx, 1); vxAff(); });
    if(vx.length){ choix = null; s.querySelectorAll(".ch.sel").forEach(x => x.classList.remove("sel")); }
    ok.disabled = !vx.length && !choix || w > reste(); if(vx.length) ok.textContent = `Ajouter (${nb})`; else if(!choix) ok.textContent = "Ajouter"; };
  const vxLit = () => { const o = voixLit(vxIn.value); vx = o.items; vxRes.dataset.rate = o.rate.join(" · "); vxAff(); };
  vxIn.addEventListener("change", vxLit); vxIn.addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); vxIn.blur(); vxLit(); } });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
  mic.onclick = () => { if(!SR){ vxIn.focus(); toast("Utilise le micro du clavier pour dicter"); return; }
    if(rec){ rec.stop(); return; }
    rec = new SR(); rec.lang = "fr-FR"; rec.interimResults = true; rec.continuous = false; mic.classList.add("on");
    rec.onresult = e => { vxIn.value = [...e.results].map(x => x[0].transcript).join(" "); if(e.results[e.results.length - 1].isFinal) vxLit(); };
    rec.onerror = e => toast(e.error === "not-allowed" || e.error === "service-not-allowed" ? "Micro refusé : autorise-le dans les réglages" : e.error === "no-speech" ? "Je n'ai rien entendu" : "Dictée impossible (réseau ?)");
    rec.onend = () => { rec = null; mic.classList.remove("on"); if(vxIn.value) vxLit(); };
    try{ rec.start(); }catch(e){ rec = null; mic.classList.remove("on"); } };
  // familles : le type et les pôles changent l'appareil de la ligne, le calibre le pose
  s.querySelectorAll(".ch.fam").forEach(row => row.querySelector(".fam-cfg").onclick = e => { const b = e.target.closest("[data-d]"); if(!b) return;
    const f = FAM.find(x => x.id === row.dataset.f), k = famChoix(f, row.dataset.k, b.dataset.d, b.dataset.v), v = TB_TYPES[k]; row.dataset.k = k;
    if(choix && row.classList.contains("sel") && b.dataset.d !== "cal") pose(k, row);   // l'appareil choisi suit le type / les pôles
    if(b.dataset.d === "cal") pose(k, row);
    row.querySelector(".fam-cfg").innerHTML = famCfgHTML(k); row.querySelector(".vign").innerHTML = dessine(v, {t: k, lib: "?"}, marqueDe(t));
    row.querySelector(".fam-k").textContent = `${v.lib} · ${tbNb(v.w)} mod.`; row.classList.toggle("plein", v.w > reste()); });
  s.querySelectorAll("[data-q]").forEach(b => b.onclick = () => { const k = b.closest(".ch").dataset.k;
    if(k === "autre"){ closeSheet(); tbAutreSheet(t, r, null, p0); return; }
    pose(k, b.closest(".ch")); });
  s.querySelector('[data-s="no"]').onclick = () => { if(rec) rec.abort(); closeSheet(); };
}
function tbAutreSheet(t, r, m, p0){
  const reste = t.larg - tbPlein(r) + (m ? tbW(m) : 0);
  const s = sheet(`<h3>Autre appareil</h3>
    <label class="f"><span>Désignation</span><input class="t" id="tbLib" value="${esc(m && m.lib || "")}" placeholder="Ex. Disjoncteur 6A, gestionnaire…" autocomplete="off"></label>
    <label class="f"><span>Largeur (en modules)</span><input class="t" id="tbLg" inputmode="decimal" value="${m ? tbNb(tbW(m)) : "1"}" autocomplete="off"></label>
    <div class="row2"><button class="btn sec" data-s="no">Annuler</button><button class="btn" data-s="ok">${m ? "Enregistrer" : "Ajouter"}</button></div>`);
  s.querySelector('[data-s="no"]').onclick = closeSheet;
  s.querySelector('[data-s="ok"]').onclick = () => { const lib = s.querySelector("#tbLib").value.trim(), w = Math.round(parseFloat(s.querySelector("#tbLg").value.replace(",", ".")) * 2) / 2;
    if(!lib){ toast("Donne une désignation"); return; } if(!(w >= .5)){ toast("Largeur invalide"); return; }
    if(w > reste){ toast("Pas assez de place dans la rangée"); return; }
    if(m){ m.lib = lib; m.w = w; tbRange(r, t.larg * 2, m); } else tbAjoute(t, r, {id: uid(), t: "autre", lib, w, nom: ""}, p0);
    tbSave(t); closeSheet(); garde(renderTableau); };
}
// Appareils à vérifier : du premier au suivant (dans l'ordre des rangées), puis retour au premier
let tbDouteDer = null;
function tbDouteSuiv(t, apres){ const L = [].concat(...t.rangees.map(r => r.mods.filter(tbDoute))); if(!L.length){ tbDouteDer = null; toast("Plus rien à vérifier"); return; }
  const ordre = [].concat(...t.rangees.map(r => r.mods)), k = ordre.findIndex(m => m.id === (apres || tbDouteDer));
  const m = (k >= 0 && L.find(x => ordre.indexOf(x) > k)) || L[0]; tbDouteDer = m.id;
  const el = document.querySelector(`.mod[data-mid="${m.id}"]`), ouvre = () => tbModSheet(t, m.id, L.indexOf(m) + 1, L.length);
  if(!el){ ouvre(); return; }
  el.scrollIntoView({behavior: "smooth", block: "center"}); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1200); setTimeout(ouvre, 450); }
function tbModSheet(t, mid, dN, dTot){
  const {r, i, m} = tbRang(t, mid); if(!m) return;
  let sym = m.sym || "";
  const suivant = r.mods[i + 1] || ((t.rangees[t.rangees.indexOf(r) + 1] || {}).mods || [])[0], rep = tbReperes(t);
  document.querySelectorAll(".mod.sel").forEach(x => x.classList.remove("sel")); const el = document.querySelector(`.mod[data-mid="${mid}"]`); if(el) el.classList.add("sel");
  // Tableau scanné : la marque se choisit appareil par appareil (vieux tableaux aux marques mélangées)
  const mqListe = ["Legrand", "Schneider", "Hager", ...Object.keys(typeof MARQUES_SCAN !== "undefined" ? MARQUES_SCAN : {})];
  if(m.marque && !mqListe.includes(m.marque) && m.marque !== "Merlin Gerin") mqListe.push(m.marque);   // Merlin Gerin = Schneider
  const mqChoix = tbScanne(t) ? `<label class="f"><span>Marque de l'appareil</span><select class="t" id="tbMq"><option value="">À vérifier</option>${mqListe.map(x => `<option ${x === m.marque || (x === "Schneider" && m.marque === "Merlin Gerin") ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>` : "";
  const s = sheet(`<div class="pop-h"><span class="pop-v">${dessine(tbType(m), m, mqMod(t, m))}</span>
      <div><small>${esc(rep[m.id] || "")} · ${esc(r.nom || "Rangée " + (t.rangees.indexOf(r) + 1))} · emplacement ${tbPos(r, i)}</small><b>${esc(tbLib(m))}</b></div>
      <button class="ibtn sm" data-s="no" aria-label="Fermer">${ICO.x}</button></div>
    ${tbDoute(m) ? `<div class="doute-box"><b>À vérifier${dTot > 1 ? ` · ${dN}/${dTot}` : ""}</b><ul>${m.doute.map(d => `<li>${esc(d)}</li>`).join("")}</ul><button class="btn" data-s="okDoute">C'est bon</button></div>` : ""}
    ${m.ref ? `<p class="sous ref-cat">Référence reconnue : ${esc(m.ref)}</p>` : ""}
    ${m.marque ? `<p class="sous ref-cat">Marque : <b>${esc(m.marque)}</b>${{lu: " (lue sur l'appareil)", rangee: " (comme les autres appareils de la rangée)", couleur: " (devinée à la couleur du logo)", appris: " (d'après tes modules déjà validés)", modele: " (reconnue à l'aspect)", toi: " (choisie par toi)"}[m.mqSrc] || (m.ref ? " (d'après la référence)" : "")}</p>` : m.mqInc ? `<p class="sous ref-cat">Marque : <b>à vérifier</b> (pas lue sur l'appareil)</p>` : ""}
    ${mqChoix}
    <label class="f"><span>Nom du circuit</span><input class="t" id="tbMn" value="${esc(m.nom || "")}" placeholder="Ex. Four" autocomplete="off"></label>
    <label class="f"><span>Type</span><select class="t" id="tbMt">${TB_GROUPES.map(g => `<optgroup label="${g}">${typesDe(t, g).map(([k, v]) =>
      `<option value="${k}" ${k === m.t ? "selected" : ""}>${esc(v.lib)}</option>`).join("")}</optgroup>`).join("")}</select></label>
    <div class="fam-cfg fiche" id="tbFam">${famCfgHTML(m.t)}</div>
    <div id="tbMa" ${m.t === "autre" ? "" : "hidden"}><label class="f"><span>Désignation</span><input class="t" id="tbLib" value="${esc(m.lib || "")}" placeholder="Ex. Disjoncteur 6A" autocomplete="off"></label>
      <label class="f"><span>Largeur (en modules)</span><input class="t" id="tbLg" inputmode="decimal" value="${tbNb(tbW(m))}" autocomplete="off"></label></div>
    <label class="f" id="tbIa" ${m.t === "sect" ? "" : "hidden"}><span>Intensité</span><select class="t" id="tbIav"><option value="">Non précisée</option>${SECT_A.map(a => `<option value="${a}" ${+m.a === a ? "selected" : ""}>${a} A</option>`).join("")}</select></label>
    <div class="f"><span>Symbole <small>(sur l'étiquette)</small></span><div class="syms">
      <button class="chip" data-y="">Auto</button>${Object.entries(TB_SYM).map(([k, v]) => `<button class="chip ic" data-y="${k}" title="${v[0]}" aria-label="${v[0]}"><small>${TB_SYM_COURT[k] || ""}</small>${tbIco(k)}</button>`).join("")}<button class="chip" data-y="aucun">Aucun</button></div></div>
    ${mqMod(t, m) === "schneider" && m.t !== "vide" ? `<div class="f"><span>Manette</span><div class="seg">${[["blanc", "Blanche"], ["noir", "Noire"]].map(([v, l]) => `<button class="chip ${(m.manette || "blanc") === v ? "on" : ""}" data-man="${v}">${l}</button>`).join("")}</div></div>` : ""}
    ${aPhase(t, m) ? `<div class="f"><span>Phase</span><div class="seg">${["", "L1", "L2", "L3"].map(p => `<button class="chip ${p ? "phc" : ""} ${(m.ph || "") === p ? "on" : ""}" data-ph="${p}" ${p ? `style="--pc:${PHASES[p][0]}"` : ""}>${p || "—"}</button>`).join("")}</div></div>` : ""}
    ${t.rangees.length > 1 ? `<label class="f"><span>Rangée</span><select class="t" id="tbMr">${t.rangees.map((x, k) => `<option value="${x.id}" ${x === r ? "selected" : ""}>${k + 1}${x.nom ? " · " + esc(x.nom) : ""}</option>`).join("")}</select></label>` : ""}
    <div class="row2 pied"><button class="btn sec danger-t carre" data-s="del" aria-label="Supprimer">${ICO.poub}</button>
      <button class="btn" data-s="ok">OK</button>${suivant ? `<button class="btn sec" data-s="suiv">Suivant</button>` : ""}</div>`);
  s.classList.add("pop"); let ph = m.ph || "", man = m.manette || "";
  s.querySelectorAll("[data-man]").forEach(b => b.onclick = () => { man = b.dataset.man; s.querySelectorAll("[data-man]").forEach(x => x.classList.toggle("on", x === b));
    const v = s.querySelector(".pop-v"); if(v) v.innerHTML = dessine(tbType(m), Object.assign({}, m, {manette: man}), mqMod(t, m)); });
  s.querySelectorAll("[data-ph]").forEach(b => b.onclick = () => { ph = b.dataset.ph; s.querySelectorAll("[data-ph]").forEach(x => x.classList.toggle("on", x === b)); });
  const majSym = () => s.querySelectorAll("[data-y]").forEach(b => b.classList.toggle("on", b.dataset.y === sym));
  s.querySelectorAll("[data-y]").forEach(b => b.onclick = () => { sym = b.dataset.y; majSym();
    const n = s.querySelector("#tbMn"), v = n.value.trim(); if(TB_SYM[sym] && (!v || Object.values(TB_SYM).some(x => x[0] === v))) n.value = TB_SYM[sym][0]; }); majSym();
  const fin = () => { tbSave(t); closeSheet(); garde(renderTableau); };
  s.querySelector("#tbMt").onchange = e => { s.querySelector("#tbMa").hidden = e.target.value !== "autre"; s.querySelector("#tbIa").hidden = e.target.value !== "sect"; s.querySelector("#tbFam").innerHTML = famCfgHTML(e.target.value); };
  s.querySelector("#tbFam").onclick = e => { const b = e.target.closest("[data-d]"), sel = s.querySelector("#tbMt"); if(!b) return; const f = famK(sel.value); if(!f) return;
    sel.value = famChoix(f, sel.value, b.dataset.d, b.dataset.v); sel.onchange({target: sel}); };
  s.querySelector('[data-s="no"]').onclick = () => { closeSheet(); if(el) el.classList.remove("sel"); };
  s.querySelector('[data-s="del"]').onclick = () => { r.mods.splice(i, 1); fin(); };
  const valide = () => {
    const ty = s.querySelector("#tbMt").value, sel = s.querySelector("#tbMr"), cible = sel ? t.rangees.find(x => x.id === sel.value) : r;
    // largeur mesurée par le scan (disjoncteur 2 places…) gardée tant que le type ne change pas
    let w = ty === m.t && m.w && ty !== "autre" ? m.w : TB_TYPES[ty].w, lib = "";
    if(ty === "autre"){ lib = s.querySelector("#tbLib").value.trim(); w = Math.round(parseFloat(s.querySelector("#tbLg").value.replace(",", ".")) * 2) / 2;
      if(!lib){ toast("Donne une désignation"); return false; } if(!(w >= .5)){ toast("Largeur invalide"); return false; } }
    const place = t.larg - tbPlein(cible) + (cible === r ? tbW(m) : 0);
    if(w > place){ toast("Pas assez de place dans cette rangée"); return false; }
    delete m.doute;   // l'appareil a été vu et validé
    m.nom = s.querySelector("#tbMn").value.trim(); m.t = ty; if(ty === "autre"){ m.lib = lib; m.w = w; } else { delete m.lib; if(w !== TB_TYPES[ty].w) m.w = w; else delete m.w; }
    const ia = +s.querySelector("#tbIav").value; if(ty === "sect" && ia) m.a = ia; else delete m.a;
    if(sym) m.sym = sym; else delete m.sym;
    if(man) m.manette = man;   // Schneider : manette blanche ou noire (absent = inconnu, dessin blanc)
    const mq = s.querySelector("#tbMq");
    if(mq && mq.value !== (m.marque === "Merlin Gerin" ? "Schneider" : m.marque || "")){ if(mq.value){ m.marque = mq.value; m.mqSrc = "toi"; delete m.mqInc; } else { delete m.marque; delete m.mqSrc; m.mqInc = 1; } }
    if(tbType(m).tri) delete m.ph; else if(ph) m.ph = ph; else if(aPhase(t, m)) delete m.ph;  // en mono la phase choisie est gardée pour plus tard
    if(cible !== r){ r.mods.splice(i, 1); tbAjoute(t, cible, m, 0); } else tbRange(r, t.larg * 2, m);
    return true; };
  s.querySelector('[data-s="ok"]').onclick = () => { if(valide()){ apApprend(t, [m]); fin(); } };
  const okD = s.querySelector('[data-s="okDoute"]'); if(okD) okD.onclick = () => { delete m.doute; apApprend(t, [m]); fin(); };   // retour à l'ensemble du tableau (demande de Yo), pas d'appareil suivant
  const sv =s.querySelector('[data-s="suiv"]'); if(sv) sv.onclick = () => { if(valide()){ fin(); tbModSheet(t, suivant.id); } };
  s.querySelector("#tbMn").addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); (sv || s.querySelector('[data-s="ok"]')).click(); } });
}
// Logo de l'entreprise (clé mte-logo : {d: image en data URL, w, h}), mis en haut du bilan A4
const LOGO_KEY = "mte-logo";
const logoLit = () => { try{ const v = JSON.parse(localStorage.getItem(LOGO_KEY) || "null"); return v && v.d ? v : null; }catch(e){ return null; } };
function logoCharge(f, fin){ const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => {
    const k = Math.min(1, 600 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(im, 0, 0, w, h);
    try{ localStorage.setItem(LOGO_KEY, JSON.stringify({d: c.toDataURL("image/png"), w, h})); fin(true); }catch(e){ toast("Logo trop lourd pour être gardé"); fin(false); } };
    im.onerror = () => { toast("Image illisible"); fin(false); }; im.src = rd.result; }; rd.readAsDataURL(f); }
function reglagesSheet(){
  const s = sheet(`<h3>Paramètres</h3>
    <div class="f"><span>Marque par défaut des nouveaux tableaux</span><div class="marques">${Object.entries(MARQUES).map(([k, v]) =>
      `<button class="mq ${k === marqueDef() ? "on" : ""}" data-k="${k}" style="--mq:${v.coul}" aria-label="${esc(v.nom)}" title="${esc(v.nom)}"><i>${esc(k === "schneider" ? "Se" : v.nom.slice(0, 2))}</i></button>`).join("")}</div></div>
    <div class="f"><span>Mon entreprise <small class="mut">(ajoutée sur le bilan A4, les étiquettes et la liste de matériel)</small></span></div>
    <div class="f logo-f"><span>Logo <small class="mut">(en haut du bilan A4)</small></span><div class="logo-l"><span class="logo-v" id="rgLogoV"></span>
      <label class="btn sec logo-b"><input type="file" accept="image/*" id="rgLogo" hidden><span id="rgLogoT"></span></label><button class="btn sec danger-t" data-s="logoDel">Retirer</button></div></div>
    <label class="f"><span>Nom de la société</span><input class="t" id="rgEnt" value="${esc(reg.entreprise || "")}" placeholder="Ex. AZEREM" autocomplete="organization"></label>
    <div class="row2"><label class="f"><span>Téléphone</span><input class="t" id="rgTel" type="tel" inputmode="tel" value="${esc(reg.telEnt || "")}" placeholder="06 00 00 00 00" autocomplete="tel"></label>
      <label class="f"><span>E-mail</span><input class="t" id="rgMail" type="email" inputmode="email" value="${esc(reg.mailEnt || "")}" placeholder="contact@…" autocomplete="email"></label></div>
    <div class="f"><span>Apprentissage du scan</span><p class="sous">${pl(apLoad().length, "module appris")} : chaque appareil que tu valides ou corriges après un scan est gardé ici. Le scan s'en sert quand il a un doute.</p>
      <button class="btn sec" data-s="apEnv">Envoyer pour l'apprentissage</button></div>
    <div class="f" id="rgPrets" hidden><span>Tableaux préparés</span><p class="sous">Tableaux recopiés pour toi d'après une photo. « Ajouter » le met dans ta liste, sans rien changer aux autres.</p><div id="rgPretsL"></div></div>
    <p class="sous">Les tableaux sont enregistrés dans ce téléphone. La lecture des photos se fait aussi dans le téléphone : aucune photo n'est envoyée sans que tu le demandes.</p>
    <p class="sous">MonTableauElec · version aperçu du ${fmtDate(Date.now())}</p>
    <button class="btn" data-s="no">Fermer</button>`);
  s.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { reg.marque = b.dataset.k; regSave(); s.querySelectorAll("[data-k]").forEach(x => x.classList.toggle("on", x === b)); });
  s.querySelector('[data-s="apEnv"]').onclick = apExport;
  tbPretsListe(s.querySelector("#rgPrets"), s.querySelector("#rgPretsL"));
  const logoMaj = () => { const L = logoLit(); s.querySelector("#rgLogoV").innerHTML = L ? `<img src="${L.d}" alt="Logo">` : `<i>Aucun logo</i>`;
    s.querySelector("#rgLogoT").textContent = L ? "Changer le logo" : "Ajouter un logo"; s.querySelector('[data-s="logoDel"]').hidden = !L; };
  logoMaj();
  s.querySelector("#rgLogo").onchange = e => { const f = e.target.files && e.target.files[0]; if(f) logoCharge(f, ok => { if(ok){ logoMaj(); toast("Logo ajouté"); } }); e.target.value = ""; };
  s.querySelector('[data-s="logoDel"]').onclick = () => { try{ localStorage.removeItem(LOGO_KEY); }catch(e){} logoMaj(); };
  s.querySelector("#rgEnt").oninput = e => { reg.entreprise = e.target.value.trim(); regSave(); };
  s.querySelector("#rgTel").oninput = e => { reg.telEnt = e.target.value.trim(); regSave(); };
  s.querySelector("#rgMail").oninput = e => { reg.mailEnt = e.target.value.trim(); regSave(); };
  s.querySelector('[data-s="no"]').addEventListener("click", () => { if(view.name === "accueil") render(); });
  s.querySelector('[data-s="no"]').onclick = closeSheet;
}
// Tableaux préparés (imports/tableaux-prets.json) : chacun s'ajoute comme un nouveau tableau, les autres ne bougent pas
function tbPretsListe(bloc, l){ fetch("imports/tableaux-prets.json", {cache: "no-store"}).then(r => r.ok ? r.json() : null).then(d => {
  const L = d && Array.isArray(d.tableaux) ? d.tableaux.filter(x => x && x.cle) : []; if(!L.length || !l.isConnected) return; bloc.hidden = false;
  const dessine = () => { l.innerHTML = L.map((x, i) => { const deja = tabs.some(t => t.importCle === x.cle);
    return `<div class="row2" style="align-items:center"><span>${esc(x.nom || x.cle)}</span><button class="btn ${deja ? "sec" : ""}" data-i="${i}">${deja ? "Ajouter encore" : "Ajouter"}</button></div>`; }).join("");
    l.querySelectorAll("[data-i]").forEach(b => b.onclick = () => tbPretAjoute(L[+b.dataset.i])); };
  dessine(); }).catch(() => {}); }
async function tbPretAjoute(x){
  const t = {id: uid(), kind: "tableau", origine: "import", importCle: x.cle, chantier: "", nom: x.nom || "Tableau", cree: Date.now(), maj: Date.now(), larg: 13, marque: marqueDef(), rangees: []};
  tbScanApplique(t, {rangees: x.rangees, larg: x.larg, note: x.note}, false);
  t.rangees.forEach((r, i) => { const n = x.rangees[i] && x.rangees[i].nom; if(n) r.nom = String(n).slice(0, 40); if(!(x.rangees[i] && x.rangees[i].peignes === false)) peignesAuto(r); });
  t.scan = true;
  let mini = ""; if(x.photo) try{ const b = await (await fetch(x.photo)).blob(); mini = await new Promise(ok => { const rd = new FileReader(); rd.onload = () => ok(rd.result); rd.onerror = () => ok(""); rd.readAsDataURL(b); });
    const im = await tbImage(b); t.phr = Math.round(im.height / im.width * 1e4) / 1e4; }catch(e){}
  tabs.push(t); if(mini) try{ localStorage.setItem(tbPhKey(t.id), mini); }catch(e){}
  tbSave(t); closeSheet(); go("tableau", {tid: t.id}); toast("Tableau ajouté"); }// Garde la position de défilement (page et rangées) pendant un nouveau rendu
function garde(f){ const y = window.scrollY, sc = [...document.querySelectorAll(".rg-scroll")].map(x => x.scrollLeft); f(); window.scrollTo(0, y);
  document.querySelectorAll(".rg-scroll").forEach((x, k) => { x.scrollLeft = sc[k] || 0; }); }

/* ---------- Glisser un appareil ---------- */
const tbDrag = {};
function tbAimant(r, m, brut, L){ const w2 = tbW2(m); let p = Math.round(brut / 2) * 2;
  r.mods.forEach(x => { if(x === m) return; for(const c of [x.p + tbW2(x), x.p - w2]) if(c % 2 && Math.abs(brut - c) <= .9) p = c; });
  return Math.max(0, Math.min(L - w2, p)); }
document.addEventListener("pointerdown", e => { const el = e.target.closest && e.target.closest("button.mod"); if(!el || view.name !== "tableau") return;
  Object.assign(tbDrag, {el, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, p: null, g: null}); });
document.addEventListener("pointermove", e => { const d = tbDrag; if(!d.el || e.pointerId !== d.id) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if(!d.on){ if(Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
    const t = tbCur(), o = t ? tbRang(t, d.el.dataset.mid) : {}; if(!o.m){ d.el = null; return; }
    Object.assign(d, {on: true, t, r: o.r, m: o.m, cell: d.el.parentNode.offsetWidth / (t.larg * 2)});
    d.g = document.createElement("div"); d.g.className = "cible"; d.el.parentNode.appendChild(d.g);
    d.el.classList.add("drag"); try{ d.el.setPointerCapture(d.id); }catch(_){} }
  e.preventDefault(); d.el.style.transform = `translate(${dx}px,-6px) scale(1.06)`;
  d.p = tbAimant(d.r, d.m, d.m.p + dx / d.cell, d.t.larg * 2);
  d.g.style.gridColumn = `${d.p + 1} / span ${tbW2(d.m)}`; d.g.classList.toggle("occ", !tbLibre(d.r, d.p, tbW2(d.m), d.t.larg * 2, d.m)); });
function tbDragFin(e){ const d = tbDrag; if(!d.el || (e && e.pointerId !== d.id)) return;
  const on = d.on, p = d.p; d.el = null; d.on = false;
  if(!on) return; d.fini = Date.now();
  if(d.m && p !== null && p !== d.m.p && e.type !== "pointercancel"){ d.m.p = p; tbRange(d.r, d.t.larg * 2, d.m); tbSave(d.t); }
  garde(renderTableau); }
document.addEventListener("pointerup", tbDragFin); document.addEventListener("pointercancel", tbDragFin);

/* ---------- Bande d'étiquettes à imprimer (PDF A4 paysage, échelle 1) ---------- */
let jsP = null;
function chargerJsPDF(){ if(window.jspdf) return Promise.resolve(window.jspdf);
  return jsP || (jsP = new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "jspdf.umd.min.js";
    s.onload = () => window.jspdf ? ok(window.jspdf) : ko(new Error("jspdf")); s.onerror = () => { jsP = null; ko(new Error("jspdf")); }; document.head.appendChild(s); })); }
const pdfTxt = s => String(s == null ? "" : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E\xA0-\xFFŒœ–—…€]/g, "").replace(/\s+/g, " ").trim();
function telechargerBlob(blob, nom){ const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast("PDF téléchargé"); }
// Tailles de porte-étiquettes par fabricant (largeur d'un module × hauteur de la bande, en mm).
// Valeurs relevées sur des sites d'électriciens, pas sur les fiches des fabricants : à confirmer en mesurant.
const BANDES_FAB = [
  {mq: "schneider", n: "Schneider Resi9", p: 17.5, h: 8.5}, {mq: "schneider", n: "Schneider Pragma", p: 17.5, h: 9},
  {mq: "legrand", n: "Legrand XL³", p: 17.5, h: 10}, {mq: "legrand", n: "Legrand Drivia", p: 17.5, h: 9.5},
  {mq: "hager", n: "Hager Gamma", p: 17.5, h: 9}, {mq: "abb", n: "ABB Mistral", p: 17.5, h: 9}];
const tbReg = t => { const f = BANDES_FAB.find(b => b.mq === marqueDe(t)) || {p: 17.5, h: 16};
  return Object.assign({pas: f.p, haut: f.h, sym: true}, t.bande || {}); };
function tbNomFichier(t){ return ("Etiquettes " + (chDe(t) ? chNom(t) + " " : "") + (t.nom || "tableau")).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, " ").trim().slice(0, 70) + ".pdf"; }
async function tbBandePDF(t){
  const lib = await chargerJsPDF(), doc = new lib.jsPDF({unit: "mm", format: "a4", orientation: "landscape"});
  const {pas, haut, sym} = tbReg(t), PW = 297, PH = 210, M = 10, W = PW - 2 * M; let y = M;
  const pol = (s, st, c) => { doc.setFont("helvetica", st || "normal"); doc.setFontSize(s); doc.setTextColor(...(c || [20, 20, 25])); };
  pol(12, "bold"); doc.text(pdfTxt("Étiquettes : " + ([chNom(t), t.nom].filter(Boolean).join(" · ") || "tableau")), M, y + 4);
  pol(8.5, "normal", [110, 110, 120]); doc.text(pdfTxt(`Imprimer à 100 % (taille réelle, sans « ajuster à la page »). 1 module = ${tbNb(pas)} mm · hauteur ${tbNb(haut)} mm. Découper sur le cadre.`), M, y + 9);
  y += 15;
  doc.setDrawColor(120, 120, 130); doc.setLineWidth(.2); doc.line(M, y, M + 100, y); for(let i = 0; i <= 10; i++) doc.line(M + i * 10, y - (i % 5 ? 1 : 2), M + i * 10, y);
  pol(7.5, "normal", [110, 110, 120]); doc.text("Contrôle : ce trait doit mesurer 100 mm", M + 103, y + .8); y += 8;
  tbNorm(t);
  const ics = {}; if(sym) for(const r of t.rangees) for(const m of r.mods){ const k = tbSym(m); if(k && !(k in ics)) ics[k] = await tbIcoImg(k); }
  const maxH = Math.floor(W / pas) * 2, L = t.larg * 2;
  t.rangees.forEach((r, ri) => {
    if(!r.mods.length) return;
    const coupes = [0]; let a = 0;
    while(L - a > maxH){ let b = a + maxH; const x = r.mods.find(m => m.p < b && m.p + tbW2(m) > b); if(x && x.p > a) b = x.p; coupes.push(b); a = b; }
    coupes.push(L);
    for(let k = 0; k < coupes.length - 1; k++){ const a = coupes[k], b = coupes[k + 1], ms = r.mods.filter(m => m.p >= a && m.p < b); if(!ms.length) continue;
      if(y + haut + 10 > PH - M){ doc.addPage(); y = M; }
      pol(8.5, "bold", [90, 90, 100]); doc.text(pdfTxt(`Rangée ${ri + 1}` + (r.nom ? " : " + r.nom : "") + (coupes.length > 2 ? ` (${k + 1}/${coupes.length - 1})` : "")), M, y + 3); y += 5;
      const X = h => M + (h - a) * pas / 2;
      doc.setDrawColor(205, 205, 212); doc.setLineWidth(.1);
      for(let h = Math.ceil(a / 2) * 2; h < b; h += 2) if(h > a && !r.mods.some(m => m.p < h && m.p + tbW2(m) > h)) doc.line(X(h), y, X(h), y + haut);
      ms.forEach(m => { const x = X(m.p), w = tbW2(m) * pas / 2, nom = pdfTxt(m.nom || "");
        doc.setDrawColor(120, 120, 130); doc.setLineWidth(.15); doc.line(x, y, x, y + haut); doc.line(x + w, y, x + w, y + haut);
        const pk = sym && ics[tbSym(m)] ? tbSym(m) : "", ap = pk ? Math.min(2.8, haut * .19, w / 2 - .8) : 0, hp = pk ? ap * 2 + 1.4 : 0;
        if(pk) doc.addImage(ics[pk], "PNG", x + w / 2 - ap, y + .9, ap * 2, ap * 2, "ico-" + pk, "FAST");
        if(nom){ const ht = haut - hp - 1.4; let fs = 9, lignes; const coupe = () => nom.split(" ").some(mot => doc.getTextWidth(mot) > w - 1.4);
          for(;;){ pol(fs, "bold"); lignes = doc.splitTextToSize(nom, w - 1.4); if(fs <= 5 || (lignes.length * fs * .3528 * 1.12 <= ht && !coupe())) break; fs -= .5; }
          const lh = fs * .3528 * 1.12, y0 = y + hp + (haut - hp) / 2 - (lignes.length - 1) * lh / 2 + fs * .3528 * .35;
          lignes.forEach((l, q) => doc.text(l, x + w / 2, y0 + q * lh, {align: "center"})); } });
      doc.setDrawColor(20, 20, 25); doc.setLineWidth(.3); doc.rect(M, y, (b - a) * pas / 2, haut);
      y += haut + 7; }
  });
  for(let i = 1; i <= doc.getNumberOfPages(); i++){ doc.setPage(i); piedSociete(doc, 297, 210, 10); }
  return doc.output("blob");
}
function tbBandeSheet(t){
  const g = tbReg(t), regl = `<details class="doc-reg"><summary><span>Taille des étiquettes</span><b id="tbTailleTxt"></b><i>▾</i></summary><div class="doc-reg-c">
    <div class="f"><span>Taille du fabricant</span><div class="seg pr-fab">${BANDES_FAB.map(b => `<button class="chip" data-pr="${b.p}|${b.h}">${b.n} <small>${tbNb(b.p)}×${tbNb(b.h)}</small></button>`).join("")}</div></div>
    <div class="f"><span>Mes tailles</span><div class="seg pr-perso"></div></div>
    <div class="row2"><label class="f"><span>Largeur d'un module</span><span class="unite"><input class="t" id="tbPas" inputmode="decimal" value="${tbNb(g.pas)}" autocomplete="off">mm</span></label>
      <label class="f"><span>Hauteur de la bande</span><span class="unite"><input class="t" id="tbHaut" inputmode="decimal" value="${tbNb(g.haut)}" autocomplete="off">mm</span></label></div>
    <p class="aide-taille">Mesure 10 modules côte à côte et divise par 10. Tu peux enregistrer ta mesure.</p>
    <button class="chip ${g.sym ? "on" : ""}" id="tbSymOn">${g.sym ? "☑" : "☐"} Symboles (prise, éclairage, four…)</button></div></details>`;
  docApercu({titre: "Étiquettes", sous: "Imprimer à 100 %, découper, glisser dans le porte-étiquettes", reglages: regl, fabrique: () => tbBandePDF(t), nom: () => tbNomFichier(t),
    branche: (s, maj) => {
      const nomTaille = (p, h) => { const f = BANDES_FAB.find(b => b.p === p && b.h === h); return (f ? f.n + " · " : "") + tbNb(p) + " × " + tbNb(h) + " mm"; };
      const prep = () => { const pas = parseFloat(s.querySelector("#tbPas").value.replace(",", ".")), haut = parseFloat(s.querySelector("#tbHaut").value.replace(",", "."));
        if(!(pas >= 10 && pas <= 30) || !(haut >= 5 && haut <= 40)) return;
        t.bande = {pas, haut, sym: g.sym}; g.pas = pas; g.haut = haut; tbSave(t); s.querySelector("#tbTailleTxt").textContent = nomTaille(pas, haut);
        s.querySelectorAll("[data-pr]").forEach(b => b.classList.toggle("on", b.dataset.pr === pas + "|" + haut));
        const dejaLa = BANDES_FAB.concat(reg.bandesPerso || []).some(b => b.p === pas && b.h === haut), sv = s.querySelector("#tbSvT"); if(sv) sv.disabled = dejaLa; maj(); };
      s.querySelectorAll("#tbPas, #tbHaut").forEach(e => e.addEventListener("input", prep));
      const choix = b => b.onclick = () => { const [p, h] = b.dataset.pr.split("|"); s.querySelector("#tbPas").value = tbNb(+p); s.querySelector("#tbHaut").value = tbNb(+h); prep(); };
      // Mes tailles : mesures enregistrées dans les paramètres (servent pour tous les tableaux)
      const perso = () => { s.querySelector(".pr-perso").innerHTML = (reg.bandesPerso || []).map((b, i) => `<span class="chip-x"><button class="chip" data-pr="${b.p}|${b.h}">${tbNb(b.p)}×${tbNb(b.h)}</button><button class="x" data-del="${i}" aria-label="Supprimer cette taille">×</button></span>`).join("")
          + `<button class="chip" id="tbSvT">+ Enregistrer la taille actuelle</button>`;
        s.querySelectorAll(".pr-perso [data-pr]").forEach(choix);
        s.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { reg.bandesPerso.splice(+b.dataset.del, 1); regSave(); perso(); prep(); });
        s.querySelector("#tbSvT").onclick = () => { const p = parseFloat(s.querySelector("#tbPas").value.replace(",", ".")), h = parseFloat(s.querySelector("#tbHaut").value.replace(",", "."));
          if(!(p >= 10 && p <= 30) || !(h >= 5 && h <= 40)) { toast("Taille invalide"); return; }
          (reg.bandesPerso = reg.bandesPerso || []).push({p, h}); regSave(); perso(); prep(); toast("Taille enregistrée"); }; };
      s.querySelectorAll(".pr-fab [data-pr]").forEach(choix); perso();
      s.querySelector("#tbSymOn").onclick = e => { g.sym = !g.sym; e.currentTarget.classList.toggle("on", g.sym); e.currentTarget.textContent = (g.sym ? "☑" : "☐") + " Symboles (prise, éclairage, four…)"; prep(); };
      s.querySelector("#tbTailleTxt").textContent = nomTaille(g.pas, g.haut);
      s.querySelectorAll("[data-pr]").forEach(b => b.classList.toggle("on", b.dataset.pr === g.pas + "|" + g.haut)); } });
}
/* ---------- Aperçu d'un document PDF en plein écran (retour, réglages éventuels, boutons) ---------- */
let pdfjsP = null;
function chargerPdfjs(){ if(window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return pdfjsP || (pdfjsP = new Promise((ok, ko) => { const sc = document.createElement("script"); sc.src = "pdfjs/pdf.min.js";
    sc.onload = () => { if(!window.pdfjsLib) return ko(new Error("pdfjs")); pdfjsLib.GlobalWorkerOptions.workerSrc = "pdfjs/pdf.worker.min.js"; ok(pdfjsLib); };
    sc.onerror = () => { pdfjsP = null; ko(new Error("pdfjs")); }; document.head.appendChild(sc); })); }
async function rendPages(blob, cont, encore){ const lib = await chargerPdfjs(), doc = await lib.getDocument({data: new Uint8Array(await blob.arrayBuffer())}).promise;
  const frag = document.createDocumentFragment(), dpr = Math.min(2.5, window.devicePixelRatio || 1), larg = Math.max(280, cont.clientWidth || 360);
  for(let i = 1; i <= doc.numPages; i++){ if(!encore()) return; const pg = await doc.getPage(i), v0 = pg.getViewport({scale: 1}), v = pg.getViewport({scale: larg / v0.width * dpr});
    const c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height); c.className = "doc-page"; c.style.aspectRatio = v0.width + " / " + v0.height;
    await pg.render({canvasContext: c.getContext("2d"), viewport: v}).promise; frag.appendChild(c); }
  if(encore()){ cont.innerHTML = ""; cont.appendChild(frag); } }
function docApercu({titre, sous, reglages, fabrique, nom, branche}){
  const o = document.createElement("div"); o.className = "doc-ap"; let pret = null, jeton = 0, minut = null;
  o.innerHTML = `<header class="top"><button class="ibtn" data-x aria-label="Retour">${ICO.ret}</button><div class="titre"><b>${titre}</b>${sous ? `<small>${sous}</small>` : ""}</div></header>
    <div class="doc-c">${reglages || ""}<div class="doc-pages"><p class="doc-att">Préparation de l'aperçu…</p></div></div>
    <nav class="barre doc-b"><button data-s="dl">${ICO.dl}<span>Télécharger</span></button><button data-s="sh">${ICO.partage}<span>Partager / imprimer</span></button></nav>`;
  document.body.appendChild(o); document.body.classList.add("sans-defil");
  const pages = o.querySelector(".doc-pages"), fermer = () => { jeton++; o.remove(); document.body.classList.remove("sans-defil"); };
  o.querySelector("[data-x]").onclick = fermer;
  const maj = () => { clearTimeout(minut); minut = setTimeout(async () => { const j = ++jeton; pret = null; pages.classList.add("charge");
    try{ const b = await fabrique(); if(j !== jeton) return; pret = b; await rendPages(b, pages, () => j === jeton); }
    catch(e){ if(j === jeton) pages.innerHTML = `<p class="doc-att">${pret ? "Aperçu impossible ici : le PDF reste prêt, utilise Télécharger ou Partager." : "Le document n'a pas pu être créé."}</p>`; }
    if(j === jeton) pages.classList.remove("charge"); }, 250); };
  const sortir = mode => { if(!pret){ toast("Préparation du PDF… réessaie dans un instant"); return; } sortirPDF(pret, nom(), mode); };
  o.querySelector('[data-s="dl"]').onclick = () => sortir("dl"); o.querySelector('[data-s="sh"]').onclick = () => sortir("sh");
  if(branche) branche(o, maj); maj(); return o; }
// Partage (téléphone) ou téléchargement d'un PDF
async function sortirPDF(blob, nom, mode){ const dansCadre = window.top !== window.self;
    try{
      if(mode === "sh" && !dansCadre && navigator.share && window.File){ const f = new File([blob], nom, {type: "application/pdf"});
        if(!navigator.canShare || navigator.canShare({files: [f]})){ try{ await navigator.share({files: [f], title: nom.replace(/\.pdf$/, "")}); }catch(e){ if(!e || e.name !== "AbortError") telechargerBlob(blob, nom); } return; } }
      if(dansCadre && window.claude && claude.use){ const dl = await claude.use("downloads");
        if(dl){ try{ await dl.save({filename: nom, data: blob}); }catch(e){ if(!e || e.code !== "declined") toast("Téléchargement impossible ici"); } return; } }
      telechargerBlob(blob, nom);
    }catch(e){ toast("Erreur pendant la création du PDF"); } }
const nomFichier = (debut, t) => (debut + " " + [chNom(t), t.nom].filter(Boolean).join(" ")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, " ").trim().slice(0, 70) + ".pdf";

// Coordonnées de la société (Réglages), pour tous les PDF
const societe = () => ({nom: reg.entreprise || "", contact: [reg.telEnt, reg.mailEnt].filter(Boolean).join(" · ")});
function piedSociete(doc, PW, PH, M){ const so = societe(); if(!so.nom && !so.contact) return;
  doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(60, 65, 75);
  doc.text(pdfTxt([so.nom, so.contact].filter(Boolean).join(" · ")), PW - M, PH - 6, {align: "right"}); }

/* ---------- Bilan A4 : feuille d'explication rangée dans le tableau ---------- */
// Qui alimente qui : un peigne part d'un différentiel (le premier de sa plage) et alimente les autres appareils de la plage
function tbAlim(t){ const o = {}; t.rangees.forEach(r => (r.peignes || []).forEach(pg => { const e = peignesEtendue(r, pg); if(!e) return;
  const dans = r.mods.filter(m => m.t !== "vide" && m.p >= e.d && m.p + tbW2(m) <= e.f).sort((a, b) => a.p - b.p);
  const tete = dans.find(m => tbType(m).g === "Différentiels") || dans[0]; dans.forEach(m => { if(m !== tete && !o[m.id]) o[m.id] = tete.id; }); })); return o; }
/* ---------- Bilan A4 : Tout (par défaut) ou une seule partie (Bilan, Conformité, Schéma unifilaire), chacune sur ses pages ---------- */
const BIL_PARTS = [["bilan", "Bilan"], ["conf", "Rapport de conformité"], ["uni", "Schéma unifilaire"]];
// Dessin SVG -> image PNG pour le PDF
const svgPNG = (svg, wPx, hPx) => new Promise(ok => { const im = new Image();
  im.onload = () => { try{ const c = document.createElement("canvas"); c.width = wPx; c.height = hPx; c.getContext("2d").drawImage(im, 0, 0, wPx, hPx); ok(c.toDataURL("image/png")); }catch(e){ ok(null); } };
  im.onerror = () => ok(null); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
// Une rangée dessinée comme à l'écran : fond, rail et vrais appareils
function rgSVG(t, r){ const Wt = t.larg * 18;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wt} 92" width="${Wt * 5}" height="460"><rect width="${Wt}" height="92" rx="3" fill="#8d9093"/>
    <rect y="40" width="${Wt}" height="12" fill="#b4bac2"/><rect y="44" width="${Wt}" height="4" fill="#8a9099"/>`;
  r.mods.filter(m => m.t !== "vide").forEach(m => { const sy = tbSym(m);
    s += dessine(tbType(m), m, mqMod(t, m), {sym: sy ? TB_SYM[sy][1] : ""}).replace("<svg ", `<svg x="${m.p * 9}" y="0" width="${tbW(m) * 18}" height="92" `); });
  return s + "</svg>"; }
// Équipements d'un châssis (platine abonné ou communication) côte à côte
function chSVG(t, ch){ const eq = eqDe(t, ch); if(!eq.length) return null; const L = {linky: 72, agcp: 64, dti: 64, box: 84, rj45: 72}; let x = 0, s = "";
  eq.forEach(k => { s += EQSVG[k](t).replace("<svg ", `<svg x="${x}" y="0" width="${L[k]}" height="92" `); x += L[k] + 10; }); x -= 10;
  return {w: x, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} 92" width="${x * 4}" height="368">${s}</svg>`}; }

async function tbBilanPDF(t, vue){
  const lib = await chargerJsPDF(), doc = new lib.jsPDF({unit: "mm", format: "a4"}); tbNorm(t);
  const parts = !vue || vue === "tout" ? {bilan: true, conf: !!window.TBNORME, uni: true} : {[vue]: true}, M = 14, rep = tbReperes(t), alim = tbAlim(t), tri = tbTri(t), scan = tbScanne(t);
  let PW = 210, PH = 297, W = PW - 2 * M, y = M, premiere = true;
  const pol = (sz, st, c) => { doc.setFont("helvetica", st || "normal"); doc.setFontSize(sz); doc.setTextColor(...(c || [28, 31, 36])); };
  const T = (x, yy, txt, o) => doc.text(pdfTxt(txt), x, yy, o);
  const ACC = [47, 111, 224], GRIS = [120, 126, 136], LIGNE = [222, 225, 230];
  // Nouvelle page avec un en-tête sobre : titre, chantier, date, société
  const page = (titre, sous, paysage) => { if(!premiere) doc.addPage("a4", paysage ? "landscape" : "portrait"); else if(paysage){ doc.deletePage(1); doc.addPage("a4", "landscape"); }
    premiere = false; PW = paysage ? 297 : 210; PH = paysage ? 210 : 297; W = PW - 2 * M; y = M + 4;
    const so = societe(), lg = logoLit(); let xs = PW - M;
    if(lg){ const lh = 12, lw = Math.min(42, lh * lg.w / lg.h), lh2 = lw * lg.h / lg.w; try{ doc.addImage(lg.d, "PNG", PW - M - lw, y - 4, lw, lh2); xs = PW - M - lw - 3; }catch(e){} }
    if(so.nom || so.contact){ pol(9, "bold", [28, 31, 36]); T(xs, y, so.nom, {align: "right"}); pol(7.5, "normal", GRIS); T(xs, y + 4, so.contact, {align: "right"}); }
    pol(19, "bold"); T(M, y + 3, titre); y += 9;
    pol(9.5, "normal", GRIS); T(M, y, [chNom(t), t.nom || "Tableau", fmtDate(Date.now())].filter(Boolean).join("  ·  ")); y += 4;
    doc.setFillColor(...ACC); doc.rect(M, y, 18, .9, "F"); doc.setFillColor(...LIGNE); doc.rect(M + 18, y, W - 18, .3, "F"); y += 9;
    if(sous){ pol(9.5, "normal", [70, 75, 85]); const l = doc.splitTextToSize(pdfTxt(sous), W); doc.text(l, M, y); y += l.length * 4.3 + 4; } };
  const titre2 = s => { pol(12, "bold"); T(M, y, s); y += 6.5; };
  const place = h => { if(y + h > PH - 16){ doc.addPage("a4", PW > PH ? "landscape" : "portrait"); y = M + 4; return true; } return false; };

  /* 1. Bilan : le tableau comme dans l'Aperçu, puis à quoi sert chaque appareil */
  if(parts.bilan){
    page("Votre tableau électrique", "Ce document présente votre tableau : où se trouve chaque protection et à quoi elle sert. Gardez-le près du tableau.");
    // infos en cartes
    const info = [["Alimentation", tri ? "Triphasé 400 V" : "Monophasé 230 V"], ["Matériel", MARQUES[marqueDe(t)].nom], ["Taille", pl(t.rangees.length, "rangée") + " de " + t.larg + " modules"], ["Circuits", pl(tbNbMods(t), "appareil")]];
    if(t.platine && t.platine.linky) info.push(["Compteur", "Linky"]);
    if(pAgcp(t)) info.push(["Disjoncteur de branchement", `${t.platine.cal} A · 500 mA${t.platine.sens === 500 || !t.platine.sens ? "" : " sélectif"}`]);
    if(dtiEq(t).length) info.push(["Communication", dtiEq(t).map(k => EQ[k].nom).join(", ")]);
    const cw = (W - 6) / 4, cH = 13;
    info.forEach(([k, v], i) => { const x = M + (i % 4) * (cw + 2), yy = y + Math.floor(i / 4) * (cH + 2);
      doc.setFillColor(246, 247, 249); doc.roundedRect(x, yy, cw, cH, 2, 2, "F"); pol(6.8, "bold", GRIS); T(x + 3, yy + 4.6, k.toUpperCase());
      pol(9, "bold"); T(x + 3, yy + 9.8, doc.splitTextToSize(pdfTxt(v), cw - 5)[0]); });
    y += Math.ceil(info.length / 4) * (cH + 2) + 7;
    // schéma du tableau (rangée par rangée, comme l'ancien bilan : plus lisible et plus pro)
    titre2("Schéma du tableau");
    const pas = Math.min(14, W / t.larg), hB = 20;
    t.rangees.forEach((r, ri) => { if(y + hB + 8 > PH - 20){ doc.addPage(); y = M + 4; }
      pol(8, "bold", [90, 95, 105]); T(M, y + 2, `Rangée ${ri + 1}${r.nom ? " · " + r.nom : ""}`); y += 5.5;
      doc.setDrawColor(150, 155, 165); doc.setLineWidth(.2); doc.setFillColor(242, 243, 245); doc.rect(M, y, t.larg * pas, hB, "FD");
      r.mods.filter(m => m.t !== "vide").forEach(m => { const x = M + m.p / 2 * pas, w = tbW(m) * pas, ty = tbType(m), diff = ty.g === "Différentiels";
        doc.setFillColor(...(diff ? [255, 228, 240] : [255, 255, 255])); doc.setDrawColor(70, 75, 85); doc.rect(x + .3, y + .3, w - .6, hB - .6, "FD");
        pol(Math.min(8, w * .9), "bold"); T(x + w / 2, y + 4.5, rep[m.id] || "", {align: "center"});
        pol(Math.min(7.5, w * .8), "bold", [40, 45, 55]); T(x + w / 2, y + 9, ty.tri ? ty.c + " 3~" : ty.c || "", {align: "center"});
        if(!ty.tri && tri && PHASES[m.ph]){ pol(6, "bold", [120, 80, 40]); T(x + w / 2, y + 12.5, m.ph, {align: "center"}); }
        const nom = m.nom || ""; if(nom){ pol(5.2, "normal", [60, 65, 75]); const l = doc.splitTextToSize(pdfTxt(nom), w - 1).slice(0, 2); l.forEach((s, i) => T(x + w / 2, y + 15.5 + i * 2.2, s, {align: "center"})); } });
      (r.peignes || []).forEach(pg => { const e = peignesEtendue(r, pg); if(!e) return; doc.setDrawColor(47, 111, 224); doc.setLineWidth(.6); doc.line(M + e.d / 2 * pas + 2, y - .8, M + e.f / 2 * pas - 2, y - .8); });
      y += hB + 5; });
    // page suivante : à quoi sert chaque appareil
    place(40); y += 4; titre2("À quoi sert chaque appareil");
    const cols = [["Repère", 18], ["Ce qu'il protège", 62], ["Appareil", 0], ["Calibre", 20], ["Protégé par", 24]]; cols[2][1] = W - cols.reduce((a, c) => a + c[1], 0);
    const ent = () => { pol(7.5, "bold", GRIS); let x = M; cols.forEach(([n, w]) => { T(x + 1, y, n.toUpperCase()); x += w; }); y += 2.5; doc.setDrawColor(...LIGNE); doc.setLineWidth(.3); doc.line(M, y, M + W, y); y += 5; };
    ent();
    t.rangees.forEach((r, ri) => [...r.mods].filter(m => m.t !== "vide").sort((a, b) => a.p - b.p).forEach(m => { const ty = tbType(m);
      if(place(9)) ent();
      const val = [rep[m.id] || "", m.nom || "—", tbLib(m), ty.tri ? (ty.c || "") + " 3~" : ty.c || "", alim[m.id] ? rep[alim[m.id]] : "—"];
      let x = M; cols.forEach(([n, w], i) => { pol(i === 0 ? 9.5 : 9, i < 2 ? "bold" : "normal", i === 0 ? ACC : i === 4 ? GRIS : [28, 31, 36]); T(x + 1, y, doc.splitTextToSize(pdfTxt(val[i]), w - 3)[0] || ""); x += w; });
      y += 3.2; doc.setDrawColor(238, 240, 243); doc.setLineWidth(.2); doc.line(M, y, M + W, y); y += 4.6; }));
    // bon à savoir
    place(70); y += 6; titre2("Bon à savoir");
    const exp = [["Si le courant saute", "Repérez l'appareil dont la manette est en bas. Débranchez les appareils de ce circuit, puis remontez la manette."],
      ["Si un différentiel (ID) saute", "Baissez les disjoncteurs qu'il protège, remontez le différentiel, puis remontez les disjoncteurs un par un : celui qui fait tout sauter est le circuit en défaut."],
      ["Une fois par mois", "Appuyez sur le bouton « T » de chaque différentiel : il doit couper. Remontez-le ensuite."],
      ["À ne jamais faire", "Remplacer un disjoncteur par un calibre plus fort, ou travailler sur un circuit sans avoir coupé son disjoncteur."]];
    exp.forEach(([k, v]) => { const l = doc.splitTextToSize(pdfTxt(v), W - 8); place(l.length * 4.2 + 8);
      doc.setFillColor(...ACC); doc.circle(M + 1.3, y - 1.2, .9, "F"); pol(9.5, "bold"); T(M + 5, y, k); y += 4.6; pol(9, "normal", [70, 75, 85]); doc.text(l, M + 5, y); y += l.length * 4.2 + 3.5; });
    place(24); y += 6; doc.setDrawColor(...LIGNE); doc.setLineWidth(.3); doc.roundedRect(M, y, W, 18, 2, 2, "S");
    pol(8, "bold", GRIS); T(M + 4, y + 6, "MISE EN SERVICE LE"); T(M + W / 2 + 4, y + 6, "SIGNATURE"); pol(10, "normal", [170, 175, 182]); T(M + 4, y + 13, "____ / ____ / ________"); y += 24; }

  /* 2. Rapport de conformité */
  if(parts.conf && window.TBNORME){
    page("Rapport de conformité", "Chaque point montre les appareils concernés en rouge et, si le tableau a été pris en photo, l'endroit sur la photo.");
    y = await TBNORME.pdf(doc, t, {M, W, PH, y: y - 6, pol, txt: pdfTxt}); }

  /* 3. Schéma unifilaire (page à l'horizontale) */
  if(parts.uni){
    const mods = t.rangees.flatMap((r, ri) => r.mods.filter(m => m.t !== "vide").map(m => ({m, o: ri * 1000 + m.p})));
    const estId = m => /^id/.test(m.t), groupes = []; const pris = new Set();
    mods.sort((a, b) => a.o - b.o).forEach(({m}) => { if(pris.has(m.id)) return;
      if(estId(m)){ const enf = mods.map(x => x.m).filter(x => alim[x.id] === m.id && !estId(x)); enf.forEach(x => pris.add(x.id)); pris.add(m.id); groupes.push({tete: m, enf}); }
      else if(!alim[m.id]){ pris.add(m.id); groupes.push({tete: null, enf: [m]}); } });
    mods.forEach(({m}) => { if(!pris.has(m.id)){ pris.add(m.id); groupes.push({tete: null, enf: [m]}); } });
    const nCol = g => Math.max(1, g.enf.length), colMin = 15;
    // découpage en pages si trop de circuits
    const pages = []; let cur = [], n = 0, maxC = Math.floor((297 - 2 * M - 22) / colMin);
    groupes.forEach(g => { if(n + nCol(g) > maxC && cur.length){ pages.push(cur); cur = []; n = 0; } cur.push(g); n += nCol(g); }); if(cur.length) pages.push(cur);
    pages.forEach((gs, pi) => {
      page("Schéma unifilaire" + (pages.length > 1 ? ` (${pi + 1}/${pages.length})` : ""), "", true);
      const tot = gs.reduce((a, g) => a + nCol(g), 0), cW = Math.min(24, (W - 22) / tot), xs = M + 22; let col = 0;
      const yA = y + 2, yBus = yA + 22, yId = yBus + 8, ySub = yId + 22, yQ = ySub + 6;
      doc.setDrawColor(40, 44, 52); doc.setLineWidth(.45);
      // arrivée + disjoncteur de branchement
      pol(7.5, "bold", GRIS); T(M, yA, "ARRIVÉE"); doc.line(M + 6, yA + 2, M + 6, yBus);
      doc.setFillColor(255, 255, 255); doc.rect(M + 2, yA + 6, 8, 10, "FD"); pol(6.5, "bold"); T(M + 6, yA + 12.3, "AGCP", {align: "center"});
      pol(7, "normal", [70, 75, 85]); T(M + 12, yA + 10, pAgcp(t) ? `Disjoncteur de branchement ${t.platine.cal} A 500 mA` : "Disjoncteur de branchement");
      const xFin = xs + (tot - .5) * cW; doc.setLineWidth(.8); doc.line(M + 6, yBus, xFin, yBus); doc.setLineWidth(.45);
      const disj = (x, yy, m) => { const ty = tbType(m); doc.line(x, yy, x, yy + 5); doc.line(x, yy + 5, x + 2.2, yy + 9.5); doc.line(x - 1, yy + 4, x + 1, yy + 6); doc.line(x + 1, yy + 4, x - 1, yy + 6);
        doc.line(x, yy + 10, x, yy + 16); doc.circle(x, yy + 17.2, 1.2, "S");
        pol(8.5, "bold", ACC); T(x, yy + 23, rep[m.id] || "", {align: "center"});
        pol(7, "bold"); T(x, yy + 27, (ty.c || "") + (ty.tri ? " 3~" : ""), {align: "center"});
        if(tri && !ty.tri && m.ph){ pol(6.5, "normal", GRIS); T(x, yy + 30.5, m.ph, {align: "center"}); }
        pol(6.6, "normal", [60, 65, 75]); doc.splitTextToSize(pdfTxt(m.nom || tbLib(m)), cW - 1.5).slice(0, 5).forEach((s, i) => T(x, yy + 34.5 + i * 3, s, {align: "center"})); };
      gs.forEach(g => { const k = nCol(g), xc = xs + (col + k / 2 - .5) * cW;
        if(g.tete){ const ty = tbType(g.tete); doc.line(xc, yBus, xc, yId); doc.setFillColor(255, 236, 244); doc.roundedRect(xc - 5, yId, 10, 12, 1, 1, "FD");
          pol(7, "bold"); T(xc, yId + 5, rep[g.tete.id] || "ID", {align: "center"}); pol(5.5, "normal", [70, 75, 85]); T(xc, yId + 9.5, "30 mA", {align: "center"});
          pol(6.5, "normal", [70, 75, 85]); T(xc + 6.5, yId + 4, tbLib(g.tete).replace(/^Inter\. différentiel\s*/i, "") , {maxWidth: k * cW - 8});
          doc.line(xc, yId + 12, xc, ySub);
          const x1 = xs + col * cW, x2 = xs + (col + k - 1) * cW; if(k > 1) doc.line(x1, ySub, x2, ySub);
          if(!g.enf.length){ pol(6.5, "normal", GRIS); T(xc, ySub + 6, "aucun circuit", {align: "center"}); }
          g.enf.forEach((m, i) => { const x = xs + (col + i) * cW; doc.line(x, ySub, x, yQ); disj(x, yQ, m); }); }
        else { const m = g.enf[0]; doc.line(xc, yBus, xc, yQ); disj(xc, yQ, m); }
        col += k; });
      // légende
      pol(7, "normal", GRIS); T(M, PH - 14, "ID : interrupteur différentiel 30 mA (protège les personnes)   ·   Q : disjoncteur (protège le circuit)   ·   AGCP : disjoncteur de branchement"); });
  }
  const n = doc.getNumberOfPages(); for(let i = 1; i <= n; i++){ doc.setPage(i); const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
    pol(7, "normal", [160, 165, 172]); T(pw / 2, ph - 7, `MonTableauElec  ·  page ${i}/${n}`, {align: "center"}); }
  return doc.output("blob"); }
function tbBilanSheet(t){
  let vue = "tout";   // par défaut tout à la suite (demande de Yo), un bouton = une seule partie
  const choix = () => `<div class="bil-parts" role="tablist">${[["tout", "Tout"], ...BIL_PARTS].map(([k, l]) => `<button class="chip bil-p ${k === vue ? "on" : ""}" data-part="${k}" role="tab" aria-selected="${k === vue}">${l}</button>`).join("")}</div>`;
  docApercu({titre: "Bilan A4", sous: "Bilan, conformité et schéma unifilaire",
    reglages: (reg.entreprise ? "" : `<button class="societe vide" data-ent><span class="so-i">${ICO.batiment}</span><span class="so-t"><b>Mon entreprise</b><small>Ajoute ta société, ton logo, ton téléphone et ton e-mail pour qu'ils apparaissent en haut du bilan.</small></span><i>${ICO.plus}</i></button>`) + choix(),
    fabrique: () => tbBilanPDF(t, vue), nom: () => nomFichier({tout: "Bilan", bilan: "Bilan", conf: "Conformite", uni: "Unifilaire"}[vue], t),
    branche: (o, maj) => { const e = o.querySelector("[data-ent]"); if(e) e.onclick = () => { reglagesSheet(); const fin = () => { if(reg.entreprise || reg.telEnt || reg.mailEnt){ e.remove(); maj(); } };
      document.getElementById("sheet").querySelector('[data-s="no"]').addEventListener("click", fin); };
      o.querySelectorAll("[data-part]").forEach(b => b.onclick = () => { if(b.dataset.part === vue) return; vue = b.dataset.part;
        o.querySelectorAll("[data-part]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); }); maj(); }); } }); }

/* ---------- Liste de matériel ---------- */
function tbMateriel(t){ tbNorm(t); const L = [], tri = tbTri(t), mq = marqueDe(t), add = (cat, lib, q, ref, k) => { const x = L.find(v => v.cat === cat && v.lib === lib); if(x) x.q += q; else L.push({cat, lib, q, ref: ref || "", k: k || ""}); };
  add("Coffret", `Coffret ${pl(t.rangees.length, "rangée")} de ${t.larg} modules`, 1, "", t.larg === 13 && t.rangees.length <= 4 ? `coffret${t.rangees.length}|${mq}` : "");
  const ordre = TB_GROUPES;
  t.rangees.flatMap(r => r.mods).filter(m => m.t !== "vide").sort((a, b) => ordre.indexOf(tbType(a).g) - ordre.indexOf(tbType(b).g)).forEach(m => add(tbType(m).g, tbLib(m), 1, m.t === "autre" ? "" : m.t, m.t === "autre" ? "" : `${m.t}|${mq}`));
  t.rangees.forEach(r => (r.peignes || []).forEach(pg => { const e = peignesEtendue(r, pg); if(e) add("Peignes", `Peigne d'alimentation ${tri ? "3P+N" : "1P+N"} · ${Math.round((e.f - e.d) / 2)} modules`, 1, "", `${tri ? "peignet" : "peigne"}|${mq}`); }));
  const obt = tbLibres(t); if(obt) add("Divers", "Obturateur 1 module", obt, "", `obt|${mq}`);
  if(t.platine){ add("Branchement", "Platine de branchement", 1, "", "platine"); if(pAgcp(t)) add("Branchement", `Disjoncteur de branchement ${t.platine.cal} A 500 mA${t.platine.sens === 500 || !t.platine.sens ? "" : " sélectif"} ${tri ? "tétrapolaire" : "bipolaire"}`, 1, "", "agcp"); }
  if(dtiEq(t).includes("dti")) add("Branchement", "DTI optique (fibre)", 1, "", "dti");
  if(dtiEq(t).includes("rj45")) add("Communication", "Répartiteur RJ45", 1, "", "");
  add("Divers", `Porte-étiquettes / bandes d'étiquettes (${pl(t.rangees.length, "rangée")})`, t.rangees.length);
  return L; }
/* Liens de recherche des sites de vente (pas de panier automatique : les sites ne le permettent pas) */
const BOUTIQUES = [
  {n: "123elec", u: q => "https://www.google.com/search?q=site%3A123elec.com+" + q},
  {n: "Domomat", u: q => "https://www.google.com/search?q=site%3Adomomat.com+" + q},
  {n: "Elecdiscount", u: q => "https://elecdiscount.net/recherche?controller=search&s=" + q},
  {n: "Leroy Merlin", u: q => "https://www.leroymerlin.fr/v3/search/search.do?keyword=" + q},
  {n: "Castorama", u: q => "https://www.castorama.fr/search?term=" + q},
  {n: "ManoMano", u: q => "https://www.manomano.fr/recherche/" + q}];
const prixRecherche = (t, x) => { const mq = ["Divers", "Peignes", "Coffret", "Branchement"].includes(x.cat) ? "" : MARQUES[marqueDe(t)].nom;
  return [mq, x.lib.replace(/^Inter\. /, "Interrupteur ").replace(/^Disj\. /, "Disjoncteur ").replace(/[·(),]/g, " ")].filter(Boolean).join(" ").replace(/\s+/g, " ").trim(); };
/* Prix relevés chaque mois (prix.json, créé par outils/releve-prix.js) */
let prixP = null;
const chargerPrix = () => prixP || (prixP = fetch("prix.json", {cache: "no-cache"}).then(r => r.ok ? r.json() : null).catch(() => null));
const euros = n => n.toLocaleString("fr-FR", {minimumFractionDigits: 2, maximumFractionDigits: 2}) + " €";
async function matPrix(s, L){ const P = await chargerPrix(); if(!P || !P.items || !document.body.contains(s)) return;
  let tot = 0, sans = 0;
  L.forEach((x, i) => { const v = x.k && P.items[x.k], el = s.querySelector(`[data-pl="${i}"]`); if(!el) return;
    if(v){ tot += v.p * x.q; el.innerHTML = `<b>${euros(v.p * x.q)}</b>${x.q > 1 ? ` <span>(${euros(v.p)} pièce)</span>` : ""} · <a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.site)}</a>`; el.hidden = false; }
    else if(x.k) sans++; });
  const T = s.querySelector(".mat-tot"); if(T && tot){ T.innerHTML = `<span>Total estimé</span><b>${euros(tot)}</b><small>Prix le plus bas relevé le ${esc(P.date)} sur ${esc((P.sites || []).join(" et "))}${sans ? ` · ${pl(sans, "article")} sans prix` : ""}. Indicatif, à vérifier avant commande.</small>`; T.hidden = false; } }
function tbMaterielSheet(t){ const L = tbMateriel(t), cats = [...new Set(L.map(x => x.cat))];
  const txt = () => [`Matériel · ${[chNom(t), t.nom].filter(Boolean).join(" · ") || "Tableau"}`, ...(societe().nom || societe().contact ? [[societe().nom, societe().contact].filter(Boolean).join(" · ")] : []), ...cats.flatMap(c => ["", c.toUpperCase(), ...L.filter(x => x.cat === c).map(x => `${x.q} × ${x.lib}`)])].join("\n");
  const s = sheet(`<h3>Liste de matériel</h3><p class="sous">Calculée à partir du tableau. Touche € sur une ligne pour chercher l'article sur les sites de vente.</p>
    <div class="mat">${cats.map(c => `<div class="mat-c"><b>${esc(c)}</b>${L.filter(x => x.cat === c).map(x => `<div class="mat-l"><span class="mat-q">${x.q}</span><span class="mat-t">${esc(x.lib)}<small class="mat-px" data-pl="${L.indexOf(x)}" hidden></small></span><button class="mat-p" data-p="${L.indexOf(x)}" aria-label="Voir les prix">€</button></div><div class="mat-s" hidden></div>`).join("")}</div>`).join("")}</div><div class="mat-tot" hidden></div>
    <div class="row2 pied"><button class="btn sec" data-s="cp">Copier</button><button class="btn" data-s="sh">Partager / PDF</button></div>`);
  matPrix(s, L);
  s.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { const z = b.parentElement.nextElementSibling, ouvert = !z.hidden;
    s.querySelectorAll(".mat-s").forEach(e => e.hidden = true); s.querySelectorAll(".mat-p").forEach(e => e.classList.remove("on")); if(ouvert) return;
    const q = encodeURIComponent(prixRecherche(t, L[+b.dataset.p])).replace(/%20/g, "+");
    z.innerHTML = BOUTIQUES.map(v => `<a class="chip" href="${v.u(q)}" target="_blank" rel="noopener">${esc(v.n)}</a>`).join("") +
      `<a class="chip mat-cmp" href="https://www.google.com/search?tbm=shop&q=${q}" target="_blank" rel="noopener">Comparer les prix</a>`;
    z.hidden = false; b.classList.add("on"); });
  s.querySelector('[data-s="cp"]').onclick = async () => { try{ await navigator.clipboard.writeText(txt()); toast("Liste copiée"); }catch(e){ toast("Copie impossible ici"); } };
  s.querySelector('[data-s="sh"]').onclick = async () => { const lib = await chargerJsPDF(), doc = new lib.jsPDF({unit: "mm", format: "a4"}); let y = 16;
    doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text(pdfTxt("Liste de matériel"), 14, y); y += 6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(100, 105, 115); doc.text(pdfTxt([chNom(t), t.nom].filter(Boolean).join(" · ") + " · " + fmtDate(Date.now())), 14, y); y += 8;
    { const so = societe(); if(so.nom || so.contact){ doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(20, 20, 25); doc.text(pdfTxt(so.nom), 196, 16, {align: "right"});
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(100, 105, 115); doc.text(pdfTxt(so.contact), 196, 21, {align: "right"}); } }
    cats.forEach(c => { if(y > 270){ doc.addPage(); y = 16; } doc.setTextColor(20, 20, 25); doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.text(pdfTxt(c), 14, y); y += 5.5;
      doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); L.filter(x => x.cat === c).forEach(x => { if(y > 282){ doc.addPage(); y = 16; } doc.text(String(x.q), 24, y, {align: "right"}); doc.text(pdfTxt("× " + x.lib), 27, y); y += 5; }); y += 3; });
    for(let i = 1; i <= doc.getNumberOfPages(); i++){ doc.setPage(i); piedSociete(doc, 210, 297, 14); }
    sortirPDF(doc.output("blob"), nomFichier("Materiel", t), "sh"); }; }

/* ---------- Scan d'un tableau (lecteur embarqué, rien n'est envoyé) ---------- */
const tbPhKey = id => TB_KEY + "-ph-" + id;
function tbPhoto(id){ try{ return localStorage.getItem(tbPhKey(id)) || ""; }catch(e){ return ""; } }
/* ---------- Base apprise : les modules que tu as validés ou corrigés après un scan ----------
   Chaque module validé est gardé dans le téléphone (petite image + type + marque). Quand un scan a un doute,
   il compare le module douteux à cette base. Les images servent aussi à entraîner le modèle de reconnaissance. */
const AP_KEY = KEY + "-appris", AP_MAX = 250;   // ~4 ko par module : la base reste sous 1 Mo
function apLoad(){ try{ const a = JSON.parse(localStorage.getItem(AP_KEY)); if(Array.isArray(a)) return a; }catch(e){} return []; }
function apSave(l){ while(l.length){ try{ localStorage.setItem(AP_KEY, JSON.stringify(l)); return true; }catch(e){ l.splice(0, Math.max(1, l.length >> 3)); } } return false; }
// Image du module seul (largeur de l'appareil, hauteur de la bande) : 40 px de large
function apDecoupe(src, z){ const W = src.width, H = src.height, x0 = z[4] * W, w = z[5] * W, y0 = z[1] * H, h = z[3] * H; if(w < 3 || h < 3) return null;
  const cw = 40, ch = Math.max(20, Math.min(160, Math.round(h * cw / w))), c = document.createElement("canvas"); c.width = cw; c.height = ch;
  c.getContext("2d").drawImage(src, x0, y0, w, h, 0, 0, cw, ch); return c; }
// Signature : forme en niveaux de gris (12 × 24, contraste normalisé) + couleurs vives (12 teintes)
function apSig(c){ const g = document.createElement("canvas"); g.width = 12; g.height = 24; const x = g.getContext("2d", {willReadFrequently: true}); x.drawImage(c, 0, 0, 12, 24);
  const d = x.getImageData(0, 0, 12, 24).data, v = [], hist = new Array(12).fill(0); let m = 0;
  for(let i = 0; i < d.length; i += 4){ const R = d[i], G = d[i + 1], B = d[i + 2], l = .299 * R + .587 * G + .114 * B; v.push(l); m += l;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B); if(mx > 80 && mx - mn > .4 * mx){ let h = mx === R ? ((G - B) / (mx - mn) + 6) % 6 : mx === G ? (B - R) / (mx - mn) + 2 : (R - G) / (mx - mn) + 4; hist[Math.floor(h * 2) % 12]++; } }
  m /= v.length; let n = 0; for(let i = 0; i < v.length; i++){ v[i] -= m; n += v[i] * v[i]; } n = Math.sqrt(n) || 1;
  const tot = hist.reduce((a, b) => a + b, 0) || 1;
  return v.map(a => Math.round(a / n * 1000) / 1000).concat(hist.map(a => Math.round(a / tot * .5 * 1000) / 1000)); }
const apCos = (a, b) => { let s = 0, na = 0, nb = 0; for(let i = 0; i < a.length && i < b.length; i++){ s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? s / Math.sqrt(na * nb) : 0; };
const apImage = u => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = u; });
// Garde les modules validés d'un tableau scanné (zone connue sur la photo gardée avec le tableau)
async function apApprend(t, mods){
  const ph = tbPhoto(t.id), l = mods.filter(m => m && Array.isArray(m.z) && m.t && !(m.t === "autre" && (!m.lib || m.lib === "?"))); if(!ph || !l.length) return;
  try{ const im = await apImage(ph), base = apLoad();
    for(const m of l){ const c = apDecoupe(im, m.z); if(!c) continue; const id = t.id + "-" + m.id, e = {id, t: m.t, d: Date.now(), img: c.toDataURL("image/jpeg", .7), sig: apSig(c)};
      if(m.t === "autre"){ e.lib = m.lib; e.w = m.w; } if(m.marque) e.marque = m.marque;
      const i = base.findIndex(x => x.id === id); if(i >= 0) base.splice(i, 1); base.push(e); }
    while(base.length > AP_MAX) base.shift(); apSave(base); }catch(e){}
}
/* Le scan a un doute sur un module : il le regarde « à l'aspect ».
   1) D'abord ta base apprise : un module que tu as déjà validé et qui lui ressemble beaucoup donne son type (c'est toi qui as raison).
   2) Sinon le modèle entraîné (dossier modele/, s'il est livré) : il donne la famille (disjoncteur, différentiel, contacteur…) et la marque.
   Rien n'est validé tout seul : le module reste surligné, avec la raison.
   Mesure du 02/12/2026 : un modèle entraîné sur les photos des catalogues se trompe sur les vrais tableaux (vue de face, capot, étiquettes) :
   il n'est donc PAS livré. Sans modèle, la base apprise compare avec une signature simple (pixels + couleurs) et un seuil très strict.
   Le modèle sera entraîné sur des photos de chantier (base apprise exportée) puis livré dans modele/. */
const AP_SEUIL = .85, AP_SEUIL_PIX = .9, MOD_SUR = .8;
const FAM_APPLI = {disj: {t: "autre", lib: "Disjoncteur", w: 1}, dd: {t: "autre", lib: "Disj. différentiel", w: 2}, id: {t: "autre", lib: "Inter. différentiel", w: 2},
  bloc: {t: "autre", lib: "Bloc différentiel", w: 2}, commande: {t: "autre", lib: "Contacteur / télérupteur", w: 1}, para: {t: "para"}, sect: {t: "sect"},
  branch: {t: "autre", lib: "Disj. branchement", w: 2}, fusible: {t: "pfus", w: 1}, mesure: {t: "autre", lib: "Compteur", w: 2}};
const FAM_NOM = {disj: "un disjoncteur", dd: "un disjoncteur différentiel", id: "un interrupteur différentiel", bloc: "un bloc différentiel", commande: "un contacteur ou télérupteur",
  para: "un parafoudre", sect: "un interrupteur-sectionneur", branch: "un disjoncteur de branchement", fusible: "un porte-fusible", mesure: "un compteur"};
const famDe = m => /^dd/.test(m.t) ? "dd" : /^id/.test(m.t) ? "id" : /^d\d/.test(m.t) ? "disj" : ["cont", "contt", "tele", "horl", "minu", "dele"].includes(m.t) ? "commande" : m.t === "para" ? "para" : m.t === "sect" ? "sect" : m.t === "pfus" ? "fusible"
  : m.t === "autre" ? (/^Disj\. diff|^DD/.test(m.lib || "") ? "dd" : /^ID|Inter\. diff/.test(m.lib || "") ? "id" : /^Disj/.test(m.lib || "") ? "disj" : "") : "";
const MQ_MOD = {legrand: "Legrand", schneider: "Schneider", hager: "Hager"};
let MOD_OK = null;   // modèle livré ? (vérifié une fois)
async function apAide(tab, src, O){ if(!tab || !tab.rangees) return 0;
  if(MOD_OK === null){ MOD_OK = false; if(O && O.chargerModele) try{ await O.chargerModele("modele/"); MOD_OK = true; }catch(e){} }
  const base = apLoad(); let n = 0, maj = false; if(!MOD_OK && !base.length) return 0;
  // signatures du modèle pour les modules de la base qui n'en ont pas encore
  if(MOD_OK){ for(const e of base) if(!e.msig && e.img){ try{ const im = await apImage(e.img), r = await O.aspect(im); e.msig = r.sig; maj = true; }catch(_){ } }
    if(maj) apSave(base); }
  for(const r of tab.rangees) for(const m of r.mods){ const inconnu = m.t === "autre" && m.lib === "?"; if(!m.z || (!inconnu && !(m.doute && m.doute.length) && (m.marque || !MOD_OK))) continue;
    let a = null;
    if(MOD_OK){ try{ a = await O.aspectZone(src, m.z); }catch(e){ a = null; } }
    else { const c = apDecoupe(src, m.z); if(c) a = {pix: apSig(c)}; }
    if(!a) continue;
    let best = null, bs = 0; for(const e of base){ const v = a.pix ? apCos(a.pix, e.sig) : e.msig ? apCos(a.sig, e.msig) : 0; if(v > bs){ bs = v; best = e; } }
    if(a.pix && bs < AP_SEUIL_PIX) best = null;
    const pose = (t, lib, w, raison) => { if(t === "autre" && /^fusible$/i.test(lib || "")) t = "pfus";
      m.t = t; if(t === "autre"){ m.lib = lib; m.w = w || 1; } else if(t === "pfus"){ delete m.lib; m.w = m.w || w || 1; } else { delete m.lib; delete m.w; }
      m.doute = (m.doute || []).filter(d => d !== "Appareil vu mais pas reconnu").concat(raison); n++; };
    const douteux = inconnu || (m.doute && m.doute.length);
    if(best && bs >= AP_SEUIL && douteux){ const nomT = best.t === "autre" ? best.lib : (TB_TYPES[best.t] || {}).lib || best.t;
      if(inconnu) pose(best.t, best.lib, best.w, "Type deviné : ressemble à un module que tu as déjà validé (" + nomT + ")");
      else if(best.t !== m.t){ m.doute.push("Ressemble à « " + nomT + " » que tu as déjà validé"); n++; }
      if(!m.marque && best.marque){ m.marque = best.marque; m.mqSrc = "appris"; } continue; }
    if(!a.famille) continue;
    const [f, pf] = a.famille[0];
    if(douteux && pf >= MOD_SUR){ const lu = famDe(m);
      if(inconnu){ const x = FAM_APPLI[f]; pose(x.t, x.lib, x.w, "Type deviné à l'aspect : " + FAM_NOM[f] + " (" + Math.round(pf * 100) + " %), calibre non lu"); }
      else if(lu && lu !== f){ m.doute.push("À l'aspect, ressemble plutôt à " + FAM_NOM[f]); n++; } }
    const [mq, pm] = a.marque[0]; if(!m.marque && pm >= MOD_SUR){ m.marque = MQ_MOD[mq]; m.mqSrc = "modele"; } }
  return n; }
// Envoi de la base pour entraîner le modèle (fichier à partager)
function apExport(){ const l = apLoad(); if(!l.length){ toast("Base vide : valide des appareils après un scan"); return; }
  const f = new File([JSON.stringify({app: "MonTableauElec", date: Date.now(), modules: l.map(({sig, ...e}) => e)})], "modules-appris-" + fmtDate(Date.now()).replace(/\//g, "-") + ".json", {type: "application/json"});
  if(navigator.canShare && navigator.canShare({files: [f]})){ navigator.share({files: [f], title: "Modules appris"}).catch(() => {}); return; }
  const u = URL.createObjectURL(f), a = document.createElement("a"); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
function tbToile(src, max){ const k = Math.min(1, max / Math.max(src.width, src.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * k)); c.height = Math.max(1, Math.round(src.height * k)); c.getContext("2d").drawImage(src, 0, 0, c.width, c.height); return c; }
function tbImage(file){ return new Promise((ok, ko) => { const u = URL.createObjectURL(file), im = new Image();
  im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); ko(new Error("image")); }; im.src = u; }); }
// Marque lue → style de dessin de l'appli (Merlin Gerin est l'ancienne marque de Schneider)
const MQ_APPLI = {"Schneider": "schneider", "Merlin Gerin": "schneider", "Legrand": "legrand", "Hager": "hager"};
// Marque la plus présente sur le tableau scanné (au moins 3 appareils et plus de la moitié de ceux dont la marque est connue)
function tbMarqueScan(t){ const n = {}; let tot = 0; t.rangees.forEach(r => r.mods.forEach(m => { const k = MQ_APPLI[m.marque]; if(m.marque){ tot++; if(k) n[k] = (n[k] || 0) + 1; } }));
  const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return best && n[best] >= 3 && n[best] > tot / 2 ? best : ""; }
// ajout = true : les rangées lues s'ajoutent sous celles du tableau (grand tableau photographié rangée par rangée)
function tbScanApplique(t, res, ajout){
  res = res && typeof res === "object" ? res : {}; let maxFin = ajout ? Math.max(0, ...t.rangees.map(r => r.mods.reduce((a, m) => Math.max(a, (m.p || 0) + tbW2(m)), 0))) : 0; if(!ajout) t.rangees = [];
  (Array.isArray(res.rangees) ? res.rangees : []).slice(0, ajout ? Math.max(0, 20 - t.rangees.length) : 10).forEach(rg => { const r = {id: uid(), mods: []}; let fin = 0;
    (Array.isArray(rg && rg.mods) ? rg.mods : []).slice(0, 48).forEach(x => { if(!x || typeof x !== "object") return;
      const k = TB_TYPES[x.t] && x.t !== "vide" ? x.t : "autre", m = {id: uid(), t: k, nom: String(x.nom || "").replace(/\s+/g, " ").trim().slice(0, 200)};
      if(k === "autre"){ m.lib = String(x.lib || "Module").trim().slice(0, 30) || "Module"; m.w = Math.max(.5, Math.min(8, Math.round((+x.w || 1) * 2) / 2)); tbMigreFus(m); }
      // largeur mesurée sur la photo (disjoncteur 1P+N large, 2P…) quand elle diffère de la largeur habituelle du type
      else if(+x.w > 0 && Math.round(+x.w * 2) / 2 !== TB_TYPES[k].w && !(k.startsWith("id") && +x.w < TB_TYPES[k].w)) m.w = Math.max(.5, Math.min(8, Math.round(+x.w * 2) / 2));
      // (zone sur la photo : seulement pour la photo gardée avec le tableau, pas pour une rangée ajoutée ensuite)
      if(!ajout && Array.isArray(x.z) && x.z.length === 6 && x.z.every(v => typeof v === "number" && v >= 0 && v <= 1) && x.z[2] > 0 && x.z[3] > 0) m.z = x.z;
      if(typeof x.marque === "string" && x.marque.trim()){ m.marque = x.marque.trim().slice(0, 20); if(["lu", "rangee", "couleur", "appris", "modele", "toi"].includes(x.mqSrc)) m.mqSrc = x.mqSrc; }
      else m.mqInc = 1;   // marque pas lue sur cet appareil : « à vérifier » (les vieux tableaux mélangent les marques)
      // points à vérifier (lecture douteuse, règle du métier) et référence reconnue au catalogue
      if(Array.isArray(x.doute)){ const d = x.doute.filter(v => typeof v === "string" && v.trim()).slice(0, 5).map(v => v.trim().slice(0, 140)); if(d.length) m.doute = d; }
      if(typeof x.ref === "string" && x.ref.trim()) m.ref = x.ref.trim().slice(0, 24);
      if(k === "sect" && SECT_A.includes(+x.a)) m.a = +x.a;   // intensité lue de l'interrupteur-sectionneur
      if(k === "pfus" && [1, 2, 4, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125].includes(+x.a)) m.a = +x.a;   // calibre lu sur la cartouche du porte-fusible
      let p = Math.round(+x.p * 2); if(!(p >= fin)) p = fin; if(fin + tbW2(m) > 48) return; m.p = Math.min(p, 48 - tbW2(m)); fin = m.p + tbW2(m); r.mods.push(m); });
    maxFin = Math.max(maxFin, fin); t.rangees.push(r); });
  const dit = [13, 18, 24].includes(+res.larg) ? +res.larg : 13;
  // nombre de places mesuré sur la photo (caches vides comptés) : pris tel quel, même hors 13/18/24 (taille « sur mesure »)
  const mes = Math.round(+res.places);
  if(mes >= 4 && mes <= 40 && mes * 2 >= maxFin) t.larg = Math.max(ajout ? t.larg : 0, mes);
  else t.larg = Math.max(ajout ? t.larg : 0, dit, [13, 18, 24].find(n => n * 2 >= maxFin) || 24);
  if(!ajout){ t.note = String(res.note || "").trim().slice(0, 300); const mq = tbMarqueScan(t); if(mq) t.marque = mq; }
  if(typeof res.ouvert === "boolean"){ if(!ajout) t.ouvert = res.ouvert; else if(res.ouvert) t.ouvert = true; }   // tableau ouvert vu sur la photo (fils, bornes) : sections de câble vérifiées
  tbNorm(t);
}
// opt.ajout = id d'un tableau : la photo est celle d'une rangée de plus, ajoutée sous les autres
function tbScanSheet(opt){
  opt = opt || {}; const viseur = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const s = sheet(`${opt.ajout ? `<h3>Rangée suivante en photo</h3>
    <p class="sous">Prends <b>une seule rangée</b>, de près et bien en face. Ses appareils s'ajoutent sous les rangées déjà lues. Recommence pour chaque rangée.</p>` : `<h3>Scanner un tableau</h3>
    <p class="sous">Prends le tableau <b>de près et bien en face</b>, porte ouverte, avec de la lumière : les calibres (C16, C20…) doivent être nets. Pour un grand tableau, prends <b>la première rangée</b>, puis ajoute les suivantes une par une avec « Rangée suivante en photo ». La photo est lue dans le téléphone, rien n'est envoyé. Tu corriges ensuite.</p>`}
    ${viseur ? `<button class="btn" data-s="viseur">${ICO.scan} Viseur avec aide à la photo</button>` : ""}
    <div class="row2"><label class="btn ${viseur ? "sec" : ""} fichier"><input type="file" accept="image/*" capture="environment" id="tbCam">${ICO.photo} Appareil photo</label>
      <label class="btn sec fichier"><input type="file" accept="image/*" id="tbGal">Choisir une photo</label></div>`);
  s.querySelectorAll("input[type=file]").forEach(i => i.onchange = () => { const f = i.files && i.files[0]; if(!f) return;
    tbScan(f, "Scan du " + fmtDate(Date.now()), {ajout: opt.ajout}); });
  const v = s.querySelector('[data-s="viseur"]'); if(v) v.onclick = () => tbViseur(opt);
}
/* ---------- Aide à la prise de photo : netteté, reflets, lumière, taille ---------- */
// Mesure rapide sur une image réduite : netteté (variation du contraste), part de blanc brûlé (reflets), luminosité moyenne
function tbQualite(src, cote){ cote = cote || 640;
  const sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height; if(!sw || !sh) return null;
  const k = Math.min(1, cote / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", {willReadFrequently: true}); x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for(let i = 0, j = 0; i < w * h; i++, j += 4) g[i] = .299 * d[j] + .587 * d[j + 1] + .114 * d[j + 2];
  // on regarde le centre (80 %), là où est le tableau
  const x0 = Math.round(w * .1), x1 = Math.round(w * .9), y0 = Math.round(h * .1), y1 = Math.round(h * .9);
  let n = 0, s = 0, s2 = 0, lum = 0, brule = 0;
  for(let y = Math.max(1, y0); y < Math.min(h - 1, y1); y++) for(let xx = Math.max(1, x0); xx < Math.min(w - 1, x1); xx++){ const i = y * w + xx;
    const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; s += l; s2 += l * l; n++; lum += g[i]; if(d[i * 4] > 250 && d[i * 4 + 1] > 250 && d[i * 4 + 2] > 250) brule++; }
  if(!n) return null; const m = s / n;
  return {net: s2 / n - m * m, reflet: brule / n, lum: lum / n, px: Math.max(sw, sh)};
}
// Ce qui ne va pas sur la photo, en mots simples (vide si tout va bien)
function tbDefauts(q){ if(!q) return [];
  const l = [];
  if(q.net < 50) l.push("Photo floue : tiens le téléphone immobile et touche l'écran sur le tableau pour faire la mise au point.");
  // (beaucoup de blanc pur = fond blanc d'une photo de catalogue, pas un reflet)
  if(q.reflet > .03 && q.reflet < .4) l.push("Reflets : penche un peu le téléphone ou coupe le flash, les inscriptions brillantes ne se lisent pas.");
  if(q.lum < 55) l.push("Trop sombre : allume la lumière ou la lampe du téléphone.");
  return l; }
// Taille mini d'une photo lisible (grand côté, en pixels). Mesuré le 03/12/2026 sur un tableau neuf de Yo :
// 2016 px → 15 appareils, 1440 px → lecture douteuse, 960 px → 1 seul appareil. L'image du viseur (vidéo) est souvent trop petite sur iPhone.
const TB_PX_MIN = 1600, TB_PX_VISEUR = 2400;
// Photo trop petite : pas de « Lire quand même », on fait reprendre avec l'appareil photo du téléphone (pleine résolution)
function tbTropPetit(opt, px){
  const s = sheet(`<h3>Photo trop petite</h3>
    <p class="sous">Cette image fait ${px} pixels : le lecteur ne pourra pas lire les calibres et ne trouvera presque rien. Prends la photo avec l'appareil photo du téléphone (pas le viseur, pas une capture d'écran).</p>
    <div class="row2"><button class="btn sec" data-s="no">Annuler</button><label class="btn fichier"><input type="file" accept="image/*" capture="environment">${ICO.photo} Appareil photo</label></div>`);
  s.querySelector('[data-s="no"]').onclick = closeSheet;
  const i = s.querySelector("input[type=file]"); i.onchange = () => { const f = i.files && i.files[0]; if(f) tbScan(f, "Scan du " + fmtDate(Date.now()), {ajout: opt && opt.ajout}); };
}
// Appareil photo du téléphone ouvert directement (doit être appelé pendant le toucher de l'utilisateur)
function tbCamNative(opt){ const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.setAttribute("capture", "environment"); i.hidden = true; document.body.appendChild(i);
  i.onchange = () => { const f = i.files && i.files[0]; i.remove(); if(f) tbScan(f, "Scan du " + fmtDate(Date.now()), {ajout: opt && opt.ajout}); }; i.click(); }
function tbViseur(opt){
  const s = sheet(`<h3>Cadre le tableau</h3>
    <div class="viseur"><video playsinline autoplay muted></video><i class="cadre"></i><p class="v-msg">Démarrage de l'appareil photo…</p></div>
    <div class="v-etat"><span data-q="net">Netteté</span><span data-q="reflet">Reflets</span><span data-q="lum">Lumière</span></div>
    <p class="sous">Mets une rangée (ou le tableau entier s'il est petit) dans le cadre, bien en face. Les trois voyants passent au vert quand la photo sera lisible.</p>
    <div class="row2"><button class="btn sec" data-s="no">Annuler</button><button class="btn" data-s="clic" disabled>${ICO.photo} Prendre</button></div>`);
  const vid = s.querySelector("video"), msg = s.querySelector(".v-msg"), clic = s.querySelector('[data-s="clic"]'); let flux = null, tic = 0;
  const stop = () => { clearInterval(tic); if(flux) flux.getTracks().forEach(t => t.stop()); flux = null; };
  s.querySelector('[data-s="no"]').onclick = () => { stop(); closeSheet(); };
  navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: "environment"}, width: {ideal: 3840}, height: {ideal: 2160}}, audio: false}).then(f => {
    flux = f; if(!document.body.contains(vid)){ stop(); return; } vid.srcObject = f; msg.textContent = ""; clic.disabled = false;
    tic = setInterval(() => { if(!document.body.contains(vid)){ stop(); return; } const q = tbQualite(vid, 360); if(!q) return;
      const etat = {net: q.net >= 30, reflet: q.reflet <= .03 || q.reflet >= .4, lum: q.lum >= 55};   // image du viseur plus petite : seuil de netteté adapté
      s.querySelectorAll("[data-q]").forEach(e => e.classList.toggle("ok", !!etat[e.dataset.q]));
      s.querySelector(".viseur").classList.toggle("pret", etat.net && etat.reflet && etat.lum); }, 450);
  }).catch(() => { msg.textContent = "Appareil photo indisponible : autorise-le dans les réglages, ou utilise « Appareil photo »."; });
  // Image vidéo trop petite (souvent le cas sur iPhone) : « Prendre » ouvre l'appareil photo du téléphone, en pleine résolution
  const photoPossible = () => !!(window.ImageCapture && flux && flux.getVideoTracks()[0]);
  vid.addEventListener("loadedmetadata", () => { if(!photoPossible() && Math.max(vid.videoWidth, vid.videoHeight) < TB_PX_VISEUR)
    s.querySelector(".sous").textContent = "Vérifie la netteté, les reflets et la lumière ici, puis touche « Prendre » : l'appareil photo du téléphone s'ouvre pour la photo en pleine qualité (l'image du viseur est trop petite pour être lue)."; });
  const lance = b => tbScan(b, "Scan du " + fmtDate(Date.now()), {ajout: opt && opt.ajout});
  const depuisVideo = () => { const c = document.createElement("canvas"); c.width = vid.videoWidth; c.height = vid.videoHeight;
    c.getContext("2d").drawImage(vid, 0, 0); stop();
    c.toBlob(b => { if(!b){ toast("Photo illisible, réessaie"); return; } lance(b); }, "image/jpeg", .92); };
  clic.onclick = () => { if(!vid.videoWidth) return; const grand = Math.max(vid.videoWidth, vid.videoHeight);
    // 1. le navigateur sait prendre une vraie photo (Android) : pleine résolution du capteur
    if(photoPossible()){ clic.disabled = true; msg.textContent = "Photo…";
      new ImageCapture(flux.getVideoTracks()[0]).takePhoto().then(b => { stop(); if(b && b.size) lance(b); else throw 0; })
        .catch(() => { if(flux && grand >= TB_PX_VISEUR) depuisVideo(); else { stop(); tbTropPetit(opt, grand); } });
      return; }
    // 2. l'image du viseur est assez grande : on la prend
    if(grand >= TB_PX_VISEUR){ depuisVideo(); return; }
    // 3. sinon (iPhone) : appareil photo du téléphone, ouvert pendant le toucher
    stop(); closeSheet(); tbCamNative(opt); };
}
let tbOcrP = null;
function tbOcr(){ if(window.TBOCR && TBOCR.analyser) return Promise.resolve(TBOCR);
  return tbOcrP || (tbOcrP = new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "tb-ocr.js";
    const rate = () => { tbOcrP = null; s.remove(); ko(new Error("lecteur")); };
    s.onload = () => window.TBOCR && TBOCR.analyser ? ok(TBOCR) : rate(); s.onerror = rate; document.head.appendChild(s); })); }
// Catalogue des appareils (références des marques) : chargé une fois ; sans lui le scan marche quand même
let tbCatP = null;
function tbCatalogue(O){ if(!O.catalogue) return Promise.resolve();
  return tbCatP || (tbCatP = fetch("catalogue.json").then(r => r.ok ? r.json() : []).then(l => { O.catalogue(l); }).catch(() => { tbCatP = null; })); }
async function tbScan(file, nom, opt){
  opt = opt || {};
  // rangée suivante d'un grand tableau : le tableau existe déjà
  const base = opt.ajout ? tabs.find(x => x.id === opt.ajout) : null; if(opt.ajout && !base){ toast("Tableau introuvable"); return; }
  let grand, q = null; try{ const im = await tbImage(file); q = tbQualite(im); grand = tbToile(im, 3200); }catch(e){ toast("Photo illisible, réessaie"); return; }
  // photo floue, avec reflets, sombre ou trop petite : on prévient avant de lire (tu peux lire quand même)
  // trop petite : on ne lit pas (le résultat serait faux), on fait reprendre avec l'appareil photo
  if(q && q.px < TB_PX_MIN){ tbTropPetit(opt, q.px); return; }
  const def = opt.force ? [] : tbDefauts(q);
  if(def.length){ const s = sheet(`<h3>Cette photo risque d'être mal lue</h3><ul class="defauts">${def.map(d => `<li>${esc(d)}</li>`).join("")}</ul>
      <div class="row2"><button class="btn sec" data-s="lire">Lire quand même</button><button class="btn" data-s="re">${ICO.photo} Reprendre</button></div>`);
    s.querySelector('[data-s="re"]').onclick = () => tbScanSheet({ajout: opt.ajout}); s.querySelector('[data-s="lire"]').onclick = () => tbScan(file, nom, {force: true, ajout: opt.ajout}); return; }
  const mini = tbToile(grand, 1000).toDataURL("image/jpeg", .6);
  const t = base || {id: uid(), kind: "tableau", origine: "scan", chantier: "", nom, cree: Date.now(), maj: Date.now(), larg: 13, marque: marqueDef(), rangees: [], phr: Math.round(grand.height / grand.width * 1e4) / 1e4};
  const avant = base ? base.rangees.length : 0;
  const finir = () => { if(!base){ tabs.push(t); try{ localStorage.setItem(tbPhKey(t.id), mini); }catch(e){} } tbSave(t); go("tableau", {tid: t.id}); };
  const aLaMain = (titre, msg) => { if(base){ closeSheet(); const s = sheet(`<h3>${titre}</h3><p class="sous">${msg}</p><p class="sous">Rien n'a été ajouté au tableau. Reprends la rangée de plus près, bien en face.</p><div class="row2"><button class="btn sec" data-s="ok">Fermer</button><button class="btn" data-s="re">${ICO.photo} Reprendre</button></div>`);
      s.querySelector('[data-s="ok"]').onclick = closeSheet; s.querySelector('[data-s="re"]').onclick = () => tbScanSheet({ajout: base.id}); return; }
    t.rangees = [{id: uid(), mods: []}]; finir();
    const s = sheet(`<h3>${titre}</h3><p class="sous">${msg}</p><p class="sous">La photo est gardée avec le tableau : tu peux le recopier en l'ayant sous les yeux.</p><button class="btn" data-s="ok">Compris</button>`);
    s.querySelector('[data-s="ok"]').onclick = closeSheet; };
  const trouve = () => { const neuves = t.rangees.slice(avant), nm = neuves.reduce((a, r) => a + r.mods.length, 0); if(!nm){ t.rangees.length = avant; return false; }
    t.scan = true; t.maj = Date.now(); neuves.forEach(peignesAuto); finir(); toast(`${pl(neuves.length, "rangée")} et ${pl(nm, "appareil")} ${base ? "ajoutés" : "trouvés"}`); return true; };
  let arret = false;
  const s = sheet(`<h3>Lecture de la photo…</h3><div class="scan-img"><img src="${mini}" alt=""><i></i></div>
    <div class="scan-bar"><i id="tbScanBar"></i></div><p id="tbScanMsg" class="sous">Préparation du lecteur…</p><button class="btn sec" data-s="no">Annuler</button>`);
  s.querySelector('[data-s="no"]').onclick = () => { arret = true; closeSheet(); };
  const dit = (p, m) => { const b = document.getElementById("tbScanBar"), e = document.getElementById("tbScanMsg"); if(b) b.style.width = Math.max(2, Math.round(p * 100)) + "%"; if(e && m) e.textContent = m; };
  let etape = "lecteur";
  try{
    const O = await tbOcr(), t0 = Date.now(); let long = false;
    await O.charger("ocr/", p => { if(p < .98 && Date.now() - t0 > 1200) long = true; dit(.3 * p, long ? `Installation du lecteur : ${Math.round(p * 100)} % (30 Mo, la première fois seulement)` : "Préparation du lecteur…"); }, {b64: !!(window.claude && claude.use)});
    await tbCatalogue(O);
    if(arret) return; etape = "lecture";
    // lecture + assemblage + logo vert ; relecture agrandie ×2 si la photo est prise de loin (peu d'appareils lus)
    const msg = e => e === "detail" ? "Gros plan sur chaque appareil (références, type)…" : e === "relit" ? "Photo prise de loin : je relis le tableau agrandi…" : e === "texte" ? "Lecture des calibres et des étiquettes…" : "Recherche des rangées d'appareils…";
    let lu;
    if(O.scanner) lu = (await O.scanner(grand, (p, e) => dit(.3 + .69 * p, msg(e)), {stop: () => arret})).tab;
    else { const r = await O.analyser(grand, (p, e) => dit(.3 + .7 * p, msg(e)), {stop: () => arret}); lu = O.tableau(r.boites, grand.width, grand.height); if(O.couleurs) O.couleurs(grand, lu); }
    if(arret) return;
    if(!arret){ dit(.99, "Vérification des modules douteux…"); await apAide(lu, grand, O); }   // base apprise, puis modèle entraîné
    if(arret) return;
    tbScanApplique(t, lu, !!base);
    if(!trouve()) aLaMain("Rien de lisible sur cette photo", esc(t.note || "Je n'ai reconnu aucun appareil sur cette photo."));
  }catch(e){ if(arret || (e && e.code === "cancelled")) return;
    aLaMain("Lecture automatique indisponible", etape === "lecteur" ? "Le lecteur de photo n'a pas pu s'installer. La première fois il faut du réseau pour télécharger 30 Mo ; ensuite il marche même sans connexion."
      : "La lecture de la photo s'est arrêtée en route. Réessaie avec une photo prise d'un peu plus loin, ou ferme les autres applis ouvertes."); }
}

/* ---------- Actions ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-a]"); if(!b || b.disabled) return;
  const a = b.dataset.a, t = tbCur();
  if(a === "accueil"){ go("accueil"); return; }
  if(a === "nouveau"){ tbNomSheet(null, b.dataset.ch); return; }
  if(a === "chMenu"){ e.preventDefault(); chSheet(chantiers.find(c => c.id === b.dataset.ch)); return; }
  if(a === "scan"){ tbScanSheet(); return; }
  if(a === "reglages"){ reglagesSheet(); return; }
  if(a === "theme"){ reg.theme = clair() ? "sombre" : "clair"; regSave(); appliqueTheme(); render(); return; }
  if(a === "ouvrir"){ go("tableau", {tid: b.dataset.id}); return; }
  if(a === "suppr"){ const x = tabs.find(v => v.id === b.dataset.id); if(!x) return;
    confirmSheet(`Supprimer le tableau « ${esc(x.nom || "Tableau")} »${chNom(x) ? ` (${esc(chNom(x))})` : ""} ?`, "Supprimer", () => { tabs = tabs.filter(v => v !== x); tbSave(); try{ localStorage.removeItem(tbPhKey(x.id)); }catch(_){} phEcrit(x.id, "").catch(() => {}); render(); }); return; }
  if(!t) return;
  const rg = b.closest("[data-rid]"), r = rg && t.rangees.find(v => v.id === rg.dataset.rid);
  if(a === "renommer") tbNomSheet(t);
  else if(a === "platine"){ if(t.platine) confirmSheet("Retirer la platine abonné et ses équipements ?", "Retirer", () => { delete t.platine; tbSave(t); garde(renderTableau); }); else { t.platine = {}; tbSave(t); garde(renderTableau); } }
  else if(a === "eqAdd") eqAddSheet(t, b.dataset.k);
  else if(a === "eq") eqSheet(t, b.dataset.k);
  else if(a === "ouvert"){ t.ouvert = !t.ouvert; tbSave(t); garde(renderTableau); toast(t.ouvert ? "Tableau ouvert : sections de câble vérifiées" : "Tableau fermé : sections de câble non vérifiées"); }
  else if(a === "dti"){ if(t.dti) confirmSheet("Retirer le châssis communication et ses équipements ?", "Retirer", () => { delete t.dti; tbSave(t); garde(renderTableau); }); else { t.dti = {eq: []}; tbSave(t); garde(renderTableau); } }
  else if(a === "marque"){ t.marque = b.dataset.k; tbSave(t); garde(renderTableau); }
  else if(a === "scanRang") tbScanSheet({ajout: t.id});
  else if(a === "rangee"){ t.rangees.push({id: uid(), mods: []}); tbSave(t); renderTableau(); window.scrollTo(0, document.body.scrollHeight); }
  else if(a === "larg") tbLargSheet(t);
  else if(a === "decap"){ reg.decap = !decap(); regSave(); garde(renderTableau); toast(decap() ? "Tableau décapoté : câbles et sections visibles" : "Capot remis"); }
  else if(a === "vuePeigne"){ reg.peignesVus = !peignesVus(); if(!reg.peignesVus) selPeigne = null; regSave(); garde(renderTableau); toast(peignesVus() ? "Peignes affichés" : "Peignes masqués"); }
  else if(a === "vue"){ reg.bandeau = !bandeau(); regSave(); garde(renderTableau); toast(bandeau() ? "Bande des noms affichée" : "Bande des noms masquée"); }
  else if(a === "nomRg" && r) tbRgSheet(t, r);
  else if(a === "ajout" && r) tbAjoutSheet(t, r, +b.dataset.p || 0);
  else if(a === "apercu") tbApercu(t);
  else if(a === "scanOk"){ delete t.scan; delete t.note; tbSave(t); garde(renderTableau); }
  else if(a === "douteSuiv") tbDouteSuiv(t);
  else if(a === "douteTout"){ t.rangees.forEach(r => r.mods.forEach(m => delete m.doute)); apApprend(t, [].concat(...t.rangees.map(r => r.mods))); tbSave(t); garde(renderTableau); toast("Tableau validé"); }
  else if(a === "supprRg" && r){ const suppr = () => { t.rangees = t.rangees.filter(v => v !== r); tbSave(t); closeSheet(); garde(renderTableau); };
    r.mods.length ? confirmSheet(`Supprimer la rangée et ses ${pl(r.mods.length, "appareil")} ?`, "Supprimer", suppr) : suppr(); }
  else if(a === "mod"){ if(tbDrag.fini && Date.now() - tbDrag.fini < 400) return;
    if(selPeigne){ const o = tbRang(t, b.dataset.mid);
      if(!o.r || o.r.id !== selPeigne.rid){ toast("Choisis un appareil de la même rangée"); return; }
      if(!selPeigne.de){ selPeigne.de = o.m.id; garde(renderTableau); const el = document.querySelector(`.mod[data-mid="${o.m.id}"]`); if(el) el.classList.add("sel"); return; }
      if(o.m.id === selPeigne.de){ toast("Touche un autre appareil pour la fin du peigne"); return; }
      (o.r.peignes = o.r.peignes || []).push({id: uid(), de: selPeigne.de, a: o.m.id}); selPeigne = null; tbSave(t); garde(renderTableau); toast("Peigne ajouté"); return; }
    tbModSheet(t, b.dataset.mid); }
  else if(a === "peigne" && r){ selPeigne = selPeigne && selPeigne.rid === r.id ? null : {rid: r.id}; garde(renderTableau); }
  else if(a === "peigneStop"){ selPeigne = null; garde(renderTableau); }
  else if(a === "peigneSuppr" && r){ confirmSheet("Supprimer ce peigne ?", "Supprimer", () => { r.peignes = (r.peignes || []).filter(x => x.id !== b.dataset.pg); tbSave(t); garde(renderTableau); }); }
  else if(a === "phases") phasesSheet(t);
  else if(a === "bande") tbBandeSheet(t);
  else if(a === "bilan") tbBilanSheet(t);
  else if(a === "norme" && window.TBNORME) TBNORME.ouvrir(t);
  else if(a === "materiel") tbMaterielSheet(t);
  else if(a === "photoFini") choisirPhotoFini(t);
  else if(a === "voirPhoto") voirPhoto(t, b.dataset.k);
});
document.addEventListener("keydown", e => { if(e.key === "Escape") closeSheet(); });

/* ---------- Démarrage ---------- */
// Premier lancement : un tableau d'exemple pour voir l'appli remplie
let dejaVu = false; try{ dejaVu = !!localStorage.getItem(KEY + "-exemple"); }catch(e){}
if(!tabs.length && !dejaVu){
  const M = (t, nom, p) => ({id: uid(), t, nom, p});
  tabs.push({id: uid(), kind: "tableau", chantier: "Exemple · Mme Durand", nom: "Tableau principal", cree: Date.now(), maj: Date.now(), larg: 13, marque: marqueDef(), rangees: [
    {id: uid(), nom: "", mods: [M("id40a", "Cuisine", 0), M("d10", "Éclairage séjour", 4), M("d10", "Éclairage chambres", 6), M("d20", "Prises cuisine", 8), M("d16", "Prises séjour", 10), M("d32", "Plaque cuisson", 12), M("d20", "Four", 14), M("d16", "Prises chambres", 16)]},
    {id: uid(), nom: "", mods: [M("id40ac", "Buanderie", 0), M("d20", "Lave-linge", 4), M("d20", "Lave-vaisselle", 6), M("d20", "Chauffe-eau", 8), M("cjn", "Heures creuses", 10), M("d2", "VMC", 12), M("d10", "Éclairage extérieur", 14)]}]});
  tbSave(); try{ localStorage.setItem(KEY + "-exemple", "1"); }catch(e){}
}
// Tableaux de test triphasé (ajoutés une seule fois, dans un chantier « Tests triphasé ») ; chaque diff alimente sa ligne
let testsFaits = false; try{ testsFaits = !!localStorage.getItem(KEY + "-tests-tri"); }catch(e){}
if(!testsFaits){
  const M = (t, nom, p) => ({id: uid(), t, nom, p}), ch = {id: uid(), nom: "Tests triphasé", cree: Date.now()};
  const T = (nom, larg, rgs) => { const t = {id: uid(), kind: "tableau", chantier: ch.nom, chId: ch.id, nom, cree: Date.now(), maj: Date.now(), larg, marque: marqueDef(),
    rangees: rgs.map(mods => ({id: uid(), nom: "", mods}))}; t.rangees.forEach(peignesAuto); return t; };
  chantiers.push(ch);
  tabs.push(
    T("Maison tri", 13, [
      [M("id40t", "Circuits tri", 0), M("d20t", "Plaque cuisson", 8), M("d16t", "Pompe à chaleur", 16)],
      [M("id40ta", "Cuisine", 0), M("d10", "Éclairage cuisine", 8), M("d16", "Prises cuisine", 10), M("d20", "Four", 12), M("d20", "Lave-vaisselle", 14), M("d16", "Prises séjour", 16), M("d10", "Éclairage séjour", 18), M("d2", "VMC", 20)],
      [M("id40a", "Chambres", 0), M("d10", "Éclairage chambres", 4), M("d16", "Prises ch. 1", 6), M("d16", "Prises ch. 2", 8), M("id40ac", "Salle de bain", 10), M("d20", "Sèche-serviettes", 14), M("d16", "Prises SDB", 16)]]),
    T("Atelier", 18, [
      [M("id63t", "Atelier", 0), M("d32t", "Compresseur", 8), M("d20t", "Scie à format", 16), M("contt", "Moteur extracteur", 24), M("d16", "Prises atelier", 28), M("d10", "Éclairage atelier", 30)],
      [M("id40t", "Prises tri", 0), M("d16t", "Prise 3P+N", 8), M("d16", "Prises établi", 16), M("d16", "Prises bureau", 18), M("d10", "Éclairage bureau", 20)]]),
    T("Petit tableau tri", 13, [
      [M("id40ta", "Logement", 0), M("d10", "Éclairage", 8), M("d10", "Éclairage ext.", 10), M("d16", "Prises séjour", 12), M("d16", "Prises chambres", 14), M("d20", "Lave-linge", 16), M("d20", "Chauffe-eau", 18), M("d32", "Plaque", 20), M("d16", "Prises cuisine", 22)]]));
  chSave(); tbSave(); try{ localStorage.setItem(KEY + "-tests-tri", "1"); }catch(e){}
}
if(window.TBNORME) TBNORME.lie({tbType, tbSym, tbReperes, tbAlim, tbTri, tbLibres, tbNorm, sheet, closeSheet, esc, pl});   // diagnostic NF C 15-100 (tb-norme.js)
appliqueTheme();
render();
if("serviceWorker" in navigator && location.protocol === "https:" && window.top === window.self) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
