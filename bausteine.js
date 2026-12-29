'use strict';
/* Bausteine von Grow: Elemente bauen, Knöpfe, Felder, Zeichnungen. Kennt keine Daten aus der Datenbank.
   h() baut Elemente · setze() füllt sie · roh() nur für feste Zeichnungen */
const sauber = (kinder) => kinder.flat(9).filter((x) => x != null && x !== false && x !== true && x !== '');
const h = (tag, p, ...kinder) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(p || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'value') n.value = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...sauber(kinder));
  return n;
};
// Immer hiermit füllen, nie direkt mit replaceChildren: das schreibt sonst „false“ oder „undefined“ in die Seite.
const setze = (n, ...kinder) => { n.replaceChildren(...sauber(kinder)); return n; };
const roh = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild; };   // nur für feste Zeichnungen, nie für Eingaben
const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PFADE = {
  haken: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', teilen: '<path d="M12 15V4m0 0L8 8m4-4 4 4M7 11H6a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-1"/>', plus: '<path d="M12 5v14M5 12h14"/>', zu: '<path d="M6 6l12 12M18 6 6 18"/>', rechts: '<path d="m9 5 7 7-7 7"/>', links: '<path d="m15 5-7 7 7 7"/>',
  schloss: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', leute: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c.4-3.600 2.700-5.500 6-5.500s5.600 1.900 6 5.500M15.500 5.500a3.300 3.300 0 0 1 0 6M17.500 14.300c2 .7 3.200 2.500 3.500 5.200"/>',
  person: '<circle cx="12" cy="8" r="3.800"/><path d="M4.500 20.500c.5-4.200 3.300-6.500 7.500-6.500s7 2.300 7.500 6.500"/>', ziel: '<circle cx="12" cy="12" r="8.800"/><path d="m8 12.300 2.800 2.800L16 9.500"/>', tempel: '<path d="M3 9.500 12 4l9 5.500zM5.500 12v6M9.800 12v6M14.200 12v6M18.500 12v6M3 20.500h18"/>',
  stele: '<path d="M5.500 20.500V8.500L12 4l6.500 4.500v12zM9 12h6M9 15.500h4"/>',
  ordner: '<path d="M3.500 7.500a2 2 0 0 1 2-2h3.800l2.200 2.500h7a2 2 0 0 1 2 2v7.500a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>', bild: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><circle cx="9" cy="10" r="1.600"/><path d="m4 17 5-4.500 3.500 3 3-2.500 5 4"/>', stift: '<path d="m5 19 1-4L16.500 4.500l3 3L9 18z"/>',
  zahnrad: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const z = (name, klasse = '') => roh(`<svg class="z ${klasse}" viewBox="0 0 24 24" aria-hidden="true">${PFADE[name]}</svg>`);
const mehr = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
const zahl = (x) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });

/* ---------- Säulen und Farben ---------- */
const SAEULEN = [['sport', 'Sport'], ['theo', 'Theologie'], ['ziele', 'Ziele'], ['buch', 'Buch'], ['werk', 'Erschaffen']];
const NAME = Object.fromEntries(SAEULEN);
const FLUSS = ['ziele', 'sport', 'theo', 'buch', 'werk'];   // Reihenfolge im Abendreport
const farbe = (k) => `--farbe:var(--f-${k})`;
/* ---------- Ziele mit Menge ---------- */
const EINHEITEN = [['Seiten', 'seiten?'], ['km', 'km|kilometer'], ['Minuten', 'minuten?|min'], ['Stunden', 'stunden?|std'], ['Kapitel', 'kapiteln?'], ['mal', 'mal|x'], ['Liter', 'liter'], ['Euro', 'euro|€'], ['Wörter', 'wörter|vokabeln'], ['Türen', 'türen']];
const WORTE = { zweimal: 2, dreimal: 3, viermal: 4, fünfmal: 5, sechsmal: 6, siebenmal: 7 };
// „10 Seiten lesen“ wird zu einem Ziel mit Menge, „Oma anrufen“ bleibt zum Abhaken
function zielAus(eingabe) {
  const text = eingabe.trim(), klein = text.toLowerCase(), wort = Object.keys(WORTE).find((w) => klein.includes(w));
  if (wort) return { text, soll: WORTE[wort], einheit: 'mal' };
  for (const [einheit, muster] of EINHEITEN) { const m = klein.match(new RegExp(`(\\d+(?:[.,]\\d+)?)[\\s-]*(?:${muster})(?![a-zäöüß])`)); const soll = m && parseFloat(m[1].replace(',', '.')); if (soll > 0) return { text, soll, einheit }; }
  return { text, soll: null, einheit: null };
}
// Gleiches Ziel wiedererkennen, auch mit anderer Zahl: „10 Seiten lesen“ und „20 Seiten lesen“
const kern = (t) => t.toLowerCase().replace(new RegExp(`\\d+(?:[.,]\\d+)?[\\s-]*(?:mal|x)?(?![a-zäöüß])|${Object.keys(WORTE).join('|')}`, 'g'), ' ').replace(/[^a-zäöüß ]/g, ' ').replace(/\s+/g, ' ').trim() || t.toLowerCase();

/* ---------- Punkte und Level ---------- */
const WERT = { grund: 10, tag: 10, woche: 100, monat: 500 };
// Level n kostet 10 · ((n + 1)² + 6): 100, 150, 220, 310, 420 … Normale Woche = Level 3, perfekte = 4.
const kostet = (n) => 10 * ((n + 1) ** 2 + 6);
const stufe = (punkte) => { let level = 0, rest = punkte; while (rest >= kostet(level + 1)) rest -= kostet(++level); return { level, rest, kosten: kostet(level + 1) }; };
/* ---------- Zeichnungen ---------- */
const handy = h('div', { id: 'handy', class: 'hell' });
// Je mehr Tage, desto größer und dunkler die Flamme
const flammenTon = (t) => (t ? `--rot:oklch(${(0.66 - 0.25 * Math.min(1, t / 60)).toFixed(3)} 0.21 27)` : '');
const flammeBild = () => roh('<svg class="feuer" viewBox="0 0 20 24" aria-hidden="true"><path class="aussen" d="M10.600.5c.5 4-1.300 5.600-3.100 7.500C5.500 10.100 3 12.200 3 16.200 3 20.600 6.200 23.500 10 23.500s7-2.900 7-7.100c0-3-1.500-5-2.700-6.500-.3 1.500-1 2.500-2 3C13 8.500 13.200 4 10.600.5z"/><path class="innen" d="M10.200 13c.2 2-2.900 3-2.900 6 0 2.200 1.300 3.500 2.900 3.500s2.800-1.300 2.800-3.300c0-2.400-1.700-3.200-2.800-6.200z"/></svg>');
const flammeZahl = (t, gross = 1) => h('span', { class: `flamme${t ? '' : ' aus'}`, style: `${flammenTon(t)};--gross:${(gross * (1 + 0.8 * Math.min(1, t / 60))).toFixed(2)}` }, flammeBild(), h('span', { class: 'zahl' }, String(t)));

const schaftFuge = (x1, x2) => `<path class="fuge" d="M${x1} 123C${x1 - (30 - x1) * 0.04} 88 ${x2} 46 ${x2} 24"/>`;
const saeuleBild = () => { const form = '<path d="M9 4h42v8H9zM11 13.500h38c-2 4.500-6 7-8 10H19c-2-3-6-5.500-8-10zM19.500 25h21c.3 32 3.500 66 4.500 99H15c1-33 4.200-67 4.500-99z"/>'; return roh(`<svg viewBox="7 0 46 125" aria-hidden="true"><g class="umriss">${form}</g><g class="fest"><g class="stein">${form}</g>${schaftFuge(21.5, 24)}${schaftFuge(27.2, 28)}${schaftFuge(32.800, 32)}${schaftFuge(38.500, 36)}</g></svg>`); };
/* Tempel: wie = [sport, theo, ziele, buch, werk] von 0 bis 1; tippen(schluessel) macht die Säulen zu Knöpfen; wahl hebt eine hervor */
function tempel(wie, inschrift, tippen, wahl) {
  const t = h('div', { class: 'tempel' });
  const saeulen = SAEULEN.map(([k, name]) => h(tippen ? 'button' : 'div', { class: 'saeule', style: farbe(k), ...(tippen && { type: 'button', onclick: () => tippen(k) }), 'data-k': k }, saeuleBild(), h('b', null, name)));
  t.append(roh('<svg class="giebel" viewBox="0 0 360 66" aria-hidden="true"><path class="umriss" d="M2 64 180 5l178 59z"/><g class="fest"><path class="stein" d="M0 65.500 180 4l180 61.500z"/><path class="fuge" d="M44 58.500 180 13.500l136 45z"/><circle class="sonne" cx="180" cy="42" r="10.500"/></g></svg>'),
    h('div', { class: 'balken' }, inschrift.toUpperCase()), h('div', { class: 'saeulen' }, saeulen), h('div', { class: 'stufen' }, h('i'), h('i'), h('i')));
  t.stelle = (neu, auswahl) => {
    saeulen.forEach((s, i) => { s.style.setProperty('--a', neu[i]); s.classList.toggle('steht', neu[i] > 0); if (tippen) s.setAttribute('aria-pressed', String(neu[i] === 1)); if (auswahl) s.setAttribute('aria-current', String(s.dataset.k === auswahl)); });
    t.classList.toggle('voll', neu.every((x) => x === 1));
  };
  t.stelle(wie, wahl);
  return t;
}
const tempelchen = (wie) => {
  const a = wie || [0, 0, 0, 0, 0], alle = a.every((x) => x === 1);
  return roh(`<svg class="tempelchen" viewBox="0 0 48 44" aria-hidden="true"><path class="${alle ? '' : 'leer'}" d="M2 13 24 2l22 11z" fill="currentColor"/>${a.map((x, i) => `<rect class="leer" x="${4 + i * 8.600}" y="16" width="5.600" height="20"/><rect x="${4 + i * 8.600}" y="${16 + 20 * (1 - x)}" width="5.600" height="${20 * x}" style="fill:var(--f-${SAEULEN[i][0]})"/>`).join('')}<path d="M2 38.500h44M1 42h46" stroke="currentColor" stroke-width="2"/></svg>`);
};
const maeander = (a) => h('div', { class: 'maeander', 'aria-hidden': 'true' }, h('i'), h('i', { style: `--weit:${a * 100}%` }));
const BLATT = 'M0 0C8-8 8.500-21 0-33-8.500-21-8-8 0 0z';
const kranz = (p, mitte) => {
  const { level, rest, kosten } = stufe(p), an = Math.round((rest / kosten) * 24), seiten = ['', ''];
  for (let i = 0; i < 24; i++) {
    const knoten = Math.floor(i / 4), seite = i % 2, innen = Math.floor(i / 2) % 2, grad = 163 - knoten * 25.5 - innen * 6, b = (grad * Math.PI) / 180, r = 82;
    seiten[seite] += `<path class="blatt${i < an ? ' an' : ''}${innen ? ' innen' : ''}" style="animation-delay:${i * 45}ms" d="${BLATT}" transform="translate(${(Math.sin(b) * r).toFixed(1)} ${(-Math.cos(b) * r).toFixed(1)}) rotate(${(grad - 90 + (innen ? -34 : 30)).toFixed(1)})"/>`;
  }
  const zweig = '<path class="zweig" d="M14 80.800A82 82 0 0 0 46-67.900"/>';
  return h('div', { class: 'kranz', role: mitte ? null : 'img', 'aria-label': mitte ? null : `Level ${level}, ${rest} von ${kosten} Punkten` }, roh(`<svg viewBox="-112 -106 224 206" aria-hidden="true"><g>${zweig}${seiten[0]}</g><g transform="scale(-1 1)">${zweig}${seiten[1]}</g></svg>`), h('div', null, mitte || [h('span', null, 'Level'), h('b', { class: 'zahl' }, String(level))]));
};
// Lorbeerblätter fallen: bei einem perfekten Tag oder neuem Level
function laub() {
  if (ruhig) return;
  handy.querySelector('.laub')?.remove();
  const n = h('div', { class: 'laub', 'aria-hidden': 'true' }, Array.from({ length: 22 }, (_, i) => { const b = roh(`<svg viewBox="-10 -34 20 35"><path d="${BLATT}"/></svg>`); b.style.cssText = `left:${(i * 37) % 100}%;--weg:${((i * 53) % 90) - 45}px;--dreh:${200 + ((i * 71) % 400)}deg;--b:${15 + ((i * 7) % 12)}px;animation-delay:${(i * 97) % 900}ms;fill:var(--f-${i % 4 ? 'ziele' : 'theo'})`; return b; }));
  handy.append(n);
  setTimeout(() => n.remove(), 4600);
}
// Himmel für den Abend: Sonnenuntergang (0) bis Sternennacht (1)
const STERNE = Array.from({ length: 48 }, (_, i) => [i, ((i * 73.7) % 390).toFixed(1), ((i * 131.3) % 620) + 4]).filter(([, , y]) => !(y > 104 && y < 180) && !(y > 296 && y < 350)).map(([i, x, y]) => `<circle class="s${i % 3}" cx="${x}" cy="${y.toFixed(1)}" r="${(0.5 + ((i * 7) % 10) / 11).toFixed(2)}"/>`).join('');   // Lücken, wo Überschriften stehen
function himmel(p) {
  const n = h('div', { class: 'himmel', 'aria-hidden': 'true' }, h('i', { class: 'daemmer' }), h('i', { class: 'blau' }), h('i', { class: 'nachtblau' }), roh(`<svg class="sterne" viewBox="0 0 390 844" preserveAspectRatio="xMidYMin slice">${STERNE}</svg>`), h('i', { class: 'ball' }), roh('<svg class="huegel" viewBox="0 0 390 150" preserveAspectRatio="none"><path d="M0 74c56-42 104-36 158-10s120 26 232-32v118H0z"/><path d="M0 112c92-36 198-30 390 2v36H0z"/></svg>'));
  n.stelle = (x) => { n.style.setProperty('--blau', Math.min(1, x * 2.2)); n.style.setProperty('--nacht', Math.max(0, x * 2 - 1)); n.style.setProperty('--sterne', Math.max(0, Math.min(1, x * 1.7 - 0.35))); n.style.setProperty('--sonne', x); };
  n.stelle(p);
  return n;
}
const hochzaehlen = (n, bis, vor = '') => { if (ruhig) { n.textContent = `${vor}${bis}`; return; } const t0 = performance.now(), lauf = (t) => { const x = Math.min(1, (t - t0) / 900); n.textContent = `${vor}${Math.round(bis * (1 - (1 - x) ** 3))}`; if (x < 1) requestAnimationFrame(lauf); }; requestAnimationFrame(lauf); };
/* ---------- Kurve, dieselbe wie in der Gym-App ---------- */
// Runde Schritte für die Achse, drei bis fünf Linien
// fein = kleinster Schritt, den die Beschriftung noch zeigt
function achse(min, max, fein = 0.1) {
  if (max - min < 1e-9) { min -= 0.5; max += 0.5; }
  const grob = Math.max((max - min) / 3, fein), p = 10 ** Math.floor(Math.log10(grob)), s = (p < 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).map((x) => x * p).find((x) => x >= grob - 1e-9), l = [];
  for (let k = Math.floor(min / s + 1e-9); ; k++) { l.push(Math.round(k * s * 1000) / 1000); if (k * s >= max - 1e-9) break; }
  if (l.length < 2) l.push(Math.round((l[0] + s) * 1000) / 1000);
  return l;
}
const gezeichnet = new Set();   // jede Kurve zeichnet sich einmal je App-Start, nicht bei jedem Abgleich
/* punkte = [{ t: Millisekunden, v: Zahl }], ab zwei. lies(p) bekommt den angetippten Punkt und null, wenn man loslässt.
   Ins SVG kommen nur Zahlen und Daten, nie Namen: Die sind freier Text. */
function kurve(id, punkte, { name, format, hoch = 176, lies, fein }) {
  const W = Math.min(520, handy.clientWidth || innerWidth) - 72, H = hoch, o = 14, u = 26, werte = punkte.map((p) => p.v), st = achse(Math.min(...werte), Math.max(...werte), fein), re = Math.max(...st.map((s) => format(s).length)) * 7.4 + 14;
  const t0 = punkte[0].t, t1 = punkte.at(-1).t, unten = H - u, x = (t) => (t1 === t0 ? (W - re) / 2 : 6 + ((t - t0) / (t1 - t0)) * (W - re - 10)), y = (v) => unten - ((v - st[0]) / (st.at(-1) - st[0])) * (unten - o), tag = (t) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const weg = punkte.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const n = h('div', { class: 'kurve', role: 'img', tabindex: '0', 'aria-label': `${name}: von ${format(werte[0])} auf ${format(werte.at(-1))}, ${punkte.length} Punkte` }), s = roh(`<svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true">${st.map((v) => `<path class="gitter" d="M0 ${y(v).toFixed(1)}H${(W - re + 6).toFixed(1)}"/><text x="${W}" y="${(y(v) + 4.5).toFixed(1)}" text-anchor="end">${format(v)}</text>`).join('')}<text x="0" y="${H - 4}">${tag(t0)}</text>${t1 - t0 > 864e5 ? `<text x="${(W - re + 6).toFixed(1)}" y="${H - 4}" text-anchor="end">${tag(t1)}</text>` : ''}<path class="flaeche" d="${weg}L${x(t1).toFixed(1)} ${unten}L${x(t0).toFixed(1)} ${unten}Z"/><path class="zeiger" d=""/><path class="weg" pathLength="1" d="${weg}"/><circle class="spitze" r="6"/></svg>`);
  const spitze = s.querySelector('.spitze'), zeiger = s.querySelector('.zeiger');
  let i = punkte.length - 1;
  const auf = (k, aktiv) => { i = k; const p = punkte[k]; spitze.setAttribute('cx', x(p.t).toFixed(1)); spitze.setAttribute('cy', y(p.v).toFixed(1)); zeiger.setAttribute('d', aktiv ? `M${x(p.t).toFixed(1)} ${o}V${unten}` : ''); if (aktiv !== undefined) lies?.(aktiv ? p : null); };
  auf(i);
  const suche = (e) => { const f = s.getBoundingClientRect(), px = ((e.clientX - f.left) / f.width) * W; auf(punkte.reduce((a, p, k) => (Math.abs(x(p.t) - px) < Math.abs(x(punkte[a].t) - px) ? k : a), 0), true); }, ende = () => auf(punkte.length - 1, false);
  s.addEventListener('pointerdown', suche); s.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') suche(e); });
  s.addEventListener('pointerleave', ende); s.addEventListener('pointercancel', ende); n.addEventListener('blur', ende);
  n.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); auf(Math.max(0, Math.min(punkte.length - 1, i + d)), true); } });
  n.append(s);
  if (!ruhig && !gezeichnet.has(id) && 'IntersectionObserver' in window) {
    n.classList.add('wartet');
    const io = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { io.disconnect(); gezeichnet.add(id); n.classList.replace('wartet', 'los'); } }, { threshold: 0.35 });
    io.observe(n);
  }
  return n;
}
/* ---------- Bedienelemente ---------- */
const leseZahl = (t) => { const x = parseFloat(String(t).replace(',', '.')); return x > 0 ? Math.min(x, 99999) : 0; };
const neuReihe = (platzhalter, dazu, erkenne) => {
  const i = h('input', { placeholder: platzhalter, 'aria-label': platzhalter, maxlength: 120, enterkeyhint: 'done' }), info = h('small'), los = () => { const t = i.value.trim(); if (!t) return; i.value = ''; info.textContent = ''; dazu(t); };
  if (erkenne) i.addEventListener('input', () => { const x = zielAus(i.value); info.textContent = x.soll ? `${zahl(x.soll)} ${x.einheit} erkannt, mit Teilpunkten` : ''; });
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); los(); } });
  i.addEventListener('blur', los);
  return h('label', { class: 'reihe neu' }, z('plus'), h('span', { class: 'mitte' }, i, info));
};
const abschnitt = (titel, rechts, ...inhalt) => h('section', { class: 'abschnitt' }, h('header', null, h('h2', null, titel), rechts), inhalt);
const schalter = (titel, info, an, setzen) => { const b = h('button', { type: 'button', class: 'reihe', role: 'switch', 'aria-checked': String(an), onclick: () => { const neu = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(neu)); setzen(neu); } }, h('span', { class: 'mitte' }, titel, info && h('small', null, info)), h('span', { class: 'schalter' })); return b; };
const feld = (name, wert, setzen, { gross, platz, zahlen, max } = {}) => h('label', { class: 'feld' }, name && h('span', null, name), h(gross ? 'textarea' : 'input', { value: zahlen ? (wert ? zahl(wert).replace(/\./g, '') : '') : wert, rows: gross, 'aria-label': name ? null : platz, placeholder: zahlen ? '0' : platz, maxlength: max || null, inputmode: zahlen ? 'decimal' : null, oninput: (e) => setzen(zahlen ? leseZahl(e.target.value) : e.target.value) }));
const auswahl = (namen, aktiv, setzen) => h('div', { class: 'arten' }, namen.map((a) => h('button', { type: 'button', 'aria-pressed': String(aktiv === a), onclick: () => setzen(a) }, a)));
let hinweisUhr;
// Kurze Meldung unten. Mit knopf und tun steht rechts etwas zum Antippen, z. B. „Rückgängig“
const hinweis = (text, knopf, tun) => { handy.querySelector('.hinweis')?.remove(); clearTimeout(hinweisUhr); const n = h('div', { class: `hinweis${knopf ? ' mitknopf' : ''}`, role: 'status' }, h('span', null, text), knopf && h('button', { type: 'button', onclick: () => { n.remove(); tun(); } }, knopf)); handy.append(n); hinweisUhr = setTimeout(() => n.remove(), knopf ? 6000 : 3200); };
/* ---------- Bauteile der Rückblicke ---------- */
const ecken = (p) => p.map((q) => q.map((n) => n.toFixed(1)).join()).join(' ');
const oben3 = (dach, spitze, trauf, text, b = 176) => `<g class="${dach ? 'dachteil' : 'dachlos'}"><path d="M${180 - b} ${trauf} 180 ${spitze} ${180 + b} ${trauf}z"/><rect x="${184 - b}" y="${trauf + 3}" width="${b * 2 - 8}" height="17"/><text class="inschrift" x="180" y="${trauf + 15.5}">${text.toUpperCase()}</text>${dach ? `<circle class="sonne" cx="180" cy="${(spitze + trauf * 2) / 3}" r="8"/>` : ''}</g>`;
const sockel = (y, b = 176) => [0, 1, 2].map((i) => `<rect class="sockel" x="${180 - b + 8 - i * 4}" y="${y + i * 6}" width="${b * 2 - 16 + i * 8}" height="4.500"/>`).join('');
const FUNKEN = [[87, 19, 'theo', 150], [12, 35, 'werk', 120], [89, 36, 'buch', 120], [27, 6, 'ziele', 90], [71, 6, 'sport', 90]];   // neben Text und Palast, nie darüber
const feuerwerk = () => h('div', { class: 'feuerwerk', 'aria-hidden': 'true' }, FUNKEN.map(([x, y, k, b], n) => roh(`<svg viewBox="-50 -50 100 100" style="left:${x}%;top:${y}%;--b:${b}px;animation-delay:${n * 740}ms;stroke:var(--f-${k})">${Array.from({ length: 14 }, (_, i) => { const w = (i / 14) * Math.PI * 2, r = i % 2 ? 46 : 34; return `<path d="M${(Math.sin(w) * 14).toFixed(1)} ${(Math.cos(w) * 14).toFixed(1)}L${(Math.sin(w) * r).toFixed(1)} ${(Math.cos(w) * r).toFixed(1)}"/>`; }).join('')}</svg>`)));
// Woche = Mittag, Monat = goldener Nachmittag, Jahr = Neujahrsnacht
const luftFuer = (art) => { if (art === 'jahr') { const n = himmel(1); n.append(feuerwerk()); return n; } return h('div', { class: `himmel luft-${art}`, 'aria-hidden': 'true' }, h('i', { class: 'licht' }), roh('<svg class="wolken" viewBox="0 0 390 300" preserveAspectRatio="xMidYMin slice"><g><path d="M34 92c2-13 20-17 29-8 7-14 32-12 35 5 14-4 24 5 23 15H22c-3-6 3-12 12-12z"/><path d="M250 58c2-11 17-14 24-6 6-12 27-10 30 4 12-3 20 4 19 12h-83c-2-5 3-10 10-10z"/><path d="M300 196c2-11 17-14 24-6 6-12 27-10 30 4 12-3 20 4 19 12h-83c-2-5 3-10 10-10z"/></g></svg>'), roh('<svg class="huegel" viewBox="0 0 390 150" preserveAspectRatio="none"><path d="M0 74c56-42 104-36 158-10s120 26 232-32v118H0z"/><path d="M0 112c92-36 198-30 390 2v36H0z"/></svg>')); };
