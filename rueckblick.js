'use strict';
/* Rückblicke: Woche (sonntags ab 12), Monat und Jahr (am 1. ab 12). Alles hier sieht nur man selbst, geteilt wird höchstens das Learning.
   Gespeichert in app_bogen, je Zeitraum (raum.key) und Feld eine Zeile:
   stand {schritt, learning, story, grund, was, lief, vergleich} · je Frage {text, m} · vorsatz {text} · stempel {am, punkte} */
const bogenEntwurf = new Map();
const bogen = (key, k) => Lager.hole('app_bogen', { raum: key, feld: k })?.inhalt;
const bogenMerke = (key, k, inhalt) => { const x = Lager.hole('app_bogen', { raum: key, feld: k }) || { konto: ich(), raum: key, feld: k }; x.inhalt = inhalt; Lager.sichere('app_bogen', x); };
const bogenOffen = (key, k, leer) => { const s = `${ich()}|${key}|${k}`; if (!bogenEntwurf.has(s)) bogenEntwurf.set(s, leer()); return bogen(key, k) || bogenEntwurf.get(s); };   // zum Bearbeiten, danach bogenMerke

/* ---------- Wann ist welcher Rückblick offen? ---------- */
const um = (tag, stunde) => { const d = datum(tag); d.setHours(stunde); return d; };
// Die Gruppe hat am 1. Januar 2027 angefangen. Für Dezember und 2026 gibt es auf Wunsch von Matthias einen Rückblick ohne Zahlen, für alle gleich:
// nur die Fragen und die neuen Ziele. Er öffnete an Neujahr erst um 16 Uhr. Dieselbe Regel steht in privat.app_mails_faellig.
const ANFANG = '2027-01-01', vorAnfang = (x) => x.bis < ANFANG;
const fenster = (x) => (x.art === 'woche' ? [um(x.bis, 12), um(plusTage(x.bis, 1), 20)] : [um(plusTage(x.bis, 1), vorAnfang(x) ? 16 : 12), um(plusTage(x.bis, x.art === 'monat' ? 3 : 7), 20)]);
const imFenster = (x) => { const [auf, zu] = fenster(x), t = jetzt(); return t >= auf && t < zu; };
// Zeiträume, deren Rückblick jetzt gerade dran ist, auch schon abgestempelte
function laufende() { const d = heute_(), w = raum('woche', abFuer('woche', d)); return [w, nachbar(w, -1), nachbar(raum('monat', abFuer('monat', d)), -1), nachbar(raum('jahr', abFuer('jahr', d)), -1)].filter(imFenster); }
// Monat und Jahr gibt es ab dem ersten Tag (Wunsch von Matthias, 1.1.2027: angebrochene Zeiträume zählen ganz). Wer am 1. schon ein Konto hat,
// aber noch nichts eingetragen, bekommt nur die Fragen und die neuen Ziele, siehe „leer“ in rueckblick().
const amErsten = (x) => { const seit = wer(ich())?.erstellt_am; return x.art !== 'woche' && (seit ? alsTag(new Date(seit)) : heute_()) <= plusTage(x.bis, 1); };
const genugDabei = (x) => (vorAnfang(x) ? x.art !== 'woche' : (!!start() && start() <= plusTage(x.bis, x.art === 'woche' ? -1 : 0)) || amErsten(x));
const zuerstJahr = (x) => (vorAnfang(x) ? (x.art === 'jahr' ? 1 : 2) : 0);   // zum Start erst das Jahr, dann den Dezember. Sonst baut der Monat zuerst seinen Flügel
const offeneRueck = () => laufende().filter((x) => genugDabei(x) && !bogen(x.key, 'stempel')).sort((p, q) => zuerstJahr(p) - zuerstJahr(q));
function naechsterRueck() {
  const d = heute_(), w = raum('woche', abFuer('woche', d)), m = raum('monat', abFuer('monat', d)), [auf] = [w, nachbar(w, 1), nachbar(m, -1), m].map((x) => fenster(x)[0]).filter((a) => a > jetzt()).sort((p, q) => p - q), tag = alsTag(auf);
  return `Nächster Rückblick: ${tag === d ? 'heute' : `${wochentag(tag)}, ${kurzDatum(tag)},`} ab ${auf.getHours()} Uhr`;
}
const fertigeRueck = memo(() => Lager.alle('app_bogen').filter((x) => x.feld === 'stempel').map((x) => { const [art, wann] = x.raum.split(':'); return raum(art, art === 'woche' ? wann : art === 'monat' ? `${wann}-01` : `${wann}-01-01`); }).sort((a, b) => (a.bis < b.bis ? 1 : -1)));
const stempelPunkte = (x) => (WERT[x.art] ? summeZiele(ziele_(x.art, x.ab), WERT[x.art]) : 0);
// Der letzte Tag läuft beim Stempeln oft noch. Solange das Fenster offen ist, zählt er nach.
function stempelNachtragen() { for (const x of laufende()) { const s = bogen(x.key, 'stempel'), p = s && stempelPunkte(x); if (s && s.punkte !== p) bogenMerke(x.key, 'stempel', { ...s, punkte: p }); } }

/* ---------- Zählen ---------- */
const prozent = (a) => Math.round((a.saeulen.reduce((s, x) => s + x.n / (x.von || 1), 0) / 5) * 100);
const auswertung = memo((art, ab) => {
  const x = raum(art, ab), seit = start() || heute_(), ziel = new Map();
  // zählt = Tage, die vorbei sind oder schon einen Report haben. Der laufende Sonntag zählt erst, wenn er geschrieben ist.
  const tage = tageIn(x).map((tag) => ({ tag, d: tag >= seit && tag <= heute_() ? tagDaten(ich(), tag) : null, zaehlt: tag >= seit && tag <= heute_() && (!aenderbar(tag) || istFertig(tag)) })), gezaehlt = tage.filter((t) => t.zaehlt);
  for (const { d } of gezaehlt) for (const y of d?.zs || []) { const k = kern(y.text), e = ziel.get(k) || { ok: 0, von: 0, verschoben: 0 }; e.t = y.text; e.von++; if (anteil(y) === 1) e.ok++; if (y.von) e.verschoben++; ziel.set(k, e); }
  const alle = [...ziel.values()], s = (k) => alle.reduce((n, e) => n + e[k], 0);
  return {
    tage, da: gezaehlt.length, ziele: alle, reports: gezaehlt.filter(({ d }) => d?.fertig).length, perfekt: gezaehlt.filter(({ d }) => kategorie(d) === 'perfekt').length, seiten: gezaehlt.reduce((n, { d }) => n + (d?.seiten || 0), 0),
    saeulen: SAEULEN.map(([k, name], i) => (k === 'ziele' ? { k, name, i, n: s('ok'), von: s('von') } : { k, name, i, n: gezaehlt.filter(({ d }) => d?.wie[i] === 1).length, von: gezaehlt.length })),
  };
});
const werte = (x) => auswertung(x.art, x.ab, heute_(), nachAcht());
// Eigene Ziele in zwei Listen: was meistens klappte und was meistens liegen blieb. Jedes Ziel steht nur einmal da.
function zielListen(a) {
  const klappt = a.ziele.filter((e) => e.ok / e.von >= 0.5).sort((p, q) => q.ok - p.ok || p.von - q.von), liegt = a.ziele.filter((e) => e.ok / e.von < 0.5).sort((p, q) => (q.von - q.ok) - (p.von - p.ok) || p.ok - q.ok);
  return { klappt, liegt, schwach: [...a.ziele].filter((e) => e.ok < e.von).sort((p, q) => (q.von - q.ok) - (p.von - p.ok) || p.ok / p.von - q.ok / q.von)[0] };
}
const rang = (a) => a.saeulen.filter((s) => s.k !== 'ziele').sort((p, q) => q.n - p.n);

/* ---------- Die Bauwerke: Woche = eine Säule je Tag aus 5 Trommeln, Monat = 2 Stockwerke, Jahr = Palast mit 12 Flügeln ---------- */
function bauWoche(a, x, dach) {
  const s = a.tage.map(({ tag, d }, i) => {
    const cx = 180 + (i - (a.tage.length - 1) / 2) * 48, voll = kategorie(d) === 'perfekt';
    return SAEULEN.map(([k], r) => { const y = 250 - r * 28, w = (t) => 16.5 - (r + t) * 0.8, teil = d ? d.wie[r] : 0, form = (t) => ecken([[cx - w(0), y], [cx + w(0), y], [cx + w(t), y - 27 * t], [cx - w(t), y - 27 * t]]); return `<polygon class="leer" points="${form(1)}"/>${teil ? `<g class="trommel" style="animation-delay:${250 + i * 110 + r * 90}ms"><polygon points="${form(teil)}" style="fill:var(--f-${k})"/></g>` : ''}`; }).join('')
      + `<path class="${d?.fertig ? `kapitell${voll ? ' gold' : ''}` : 'leer'}" d="M${cx - 20} 95h40v6h-40zM${cx - 18} 102.500h36l-5.500 6h-25z"/><text class="tagwort" x="${cx}" y="287">${wochentag(tag).slice(0, 2)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 360 292">${oben3(dach, 8, 72, x.name)}${s}${sockel(253)}</svg>`;
}
function bauMonat(a, x, dach) {
  const halb = Math.ceil(a.tage.length / 2), stock = (tage, y, hoch, breit, ab) => tage.map(({ d, zaehlt }, i) => {
    const p = breit / tage.length, cx = 180 - breit / 2 + p * (i + 0.5), k = zaehlt ? kategorie(d) : 'offen', o = y - hoch, w = 6.6;
    const form = k === 'verpasst' ? ecken([[cx - w, y], [cx + w, y], [cx + w * 0.9, y - hoch * 0.24], [cx + 2, y - hoch * 0.36], [cx - 1, y - hoch * 0.22], [cx - w * 0.9, y - hoch * 0.4]]) : ecken([[cx - w, y], [cx + w, y], [cx + w * 0.78, o + 7], [cx + w * 1.3, o + 2], [cx + w * 1.3, o], [cx - w * 1.3, o], [cx - w * 1.3, o + 2], [cx - w * 0.78, o + 7]]);
    return `<polygon class="${k === 'offen' ? 'leer' : `wachs b-${k}`}" style="animation-delay:${200 + (ab + i) * 45}ms" points="${form}"/>`;
  }).join('');
  return `<svg viewBox="0 0 360 318">${oben3(dach, 6, 74, x.name, 168)}${stock(a.tage.slice(halb), 186, 88, 318, halb)}<rect class="sockel" x="10" y="188" width="340" height="9"/>${stock(a.tage.slice(0, halb), 296, 96, 338, 0)}${sockel(298)}</svg>`;
}
function bauJahr(jahr, dach, steht = (x) => werte(x).da > 0) {
  const fluegel = (m, cx, y, nr) => {
    const x = raum('monat', `${jahr}-${zwei(m + 1)}-01`), ist = steht(x), a = ist && werte(x);
    return `<g class="${ist ? 'fluegel' : 'fluegel offen'}" style="animation-delay:${200 + nr * 150}ms"><path class="giebelchen" d="M${cx - 32} ${y - 56} ${cx} ${y - 72} ${cx + 32} ${y - 56}z"/><rect class="giebelchen" x="${cx - 30}" y="${y - 54}" width="60" height="4"/>${SAEULEN.map(([k], i) => { const hoch = ist ? 46 * Math.max(0.08, a.saeulen[i].n / (a.saeulen[i].von || 1)) : 0; return `<rect class="leer" x="${cx - 27.5 + i * 11.5}" y="${y - 48}" width="9" height="46"/>${ist ? `<rect x="${cx - 27.5 + i * 11.5}" y="${y - 2 - hoch}" width="9" height="${hoch}" style="fill:var(--f-${k})"/>` : ''}`; }).join('')}<text class="tagwort" x="${cx}" y="${y + 11}">${new Date(2027, m, 1).toLocaleDateString('de-DE', { month: 'long' }).slice(0, 3)}</text></g>`;
  };
  const etage = (monate, y, ab) => `<rect class="terrasse" x="${180 - monate.length * 35 - 5}" y="${y}" width="${monate.length * 70 + 10}" height="16"/>${monate.map((m, i) => fluegel(m, 180 + (i - (monate.length - 1) / 2) * 70, y, ab + i)).join('')}`;
  return `<svg viewBox="0 0 360 356">${oben3(dach, 4, 58, String(jahr), 112)}${etage([9, 10, 11], 154, 9)}${etage([5, 6, 7, 8], 244, 5)}${etage([0, 1, 2, 3, 4], 334, 0)}</svg>`;
}
const bau = (x, a, dach) => { const n = h('div', { class: `bau bau-${x.art}`, role: 'img', 'aria-label': `${x.name}: ${prozent(a)} Prozent geschafft` }); n.append(roh(x.art === 'woche' ? bauWoche(a, x, dach) : x.art === 'monat' ? bauMonat(a, x, dach) : bauJahr(x.name, dach))); return n; };
function siegel(x) {
  const d = datum(x.bis), mon = monatName(x.bis).slice(0, 3).toUpperCase(), v = datum(x.von).getDate(), [o, g, u] = { woche: ['WOCHE', v === d.getDate() ? `${v}.` : `${v}–${d.getDate()}`, mon], monat: ['MONAT', mon, d.getFullYear()], jahr: ['JAHR', d.getFullYear(), 'GROW'] }[x.art];
  const zacken = ecken(Array.from({ length: 64 }, (_, i) => { const r = i % 2 ? 49 : 45.5, w = (i / 64) * Math.PI * 2; return [50 + Math.sin(w) * r, 50 + Math.cos(w) * r]; }));
  return roh(`<svg class="siegel" viewBox="0 0 100 100" style="--farbe:var(--f-${x.art});--dreh:${(d.getDate() % 5) * 5 - 12}deg" aria-hidden="true"><polygon points="${zacken}"/><circle cx="50" cy="50" r="39.500"/><text x="50" y="31" class="k">${o}</text><text x="50" y="58" style="font-size:${x.art === 'woche' ? 23 : 25}px">${g}</text><text x="50" y="76" class="k">${u}</text></svg>`);
}

/* ---------- Fragen: je länger der Zeitraum, desto mehr ---------- */
const BOEGEN = { woche: ['gut', 'schlecht', 'besser', 'anders', 'wechsel'], monat: ['gut', 'schlecht', 'besser', 'moment', 'stolz', 'kraft', 'menschen', 'gewohnheit', 'gedanke'], jahr: ['gut', 'schlecht', 'besser', 'wer', 'momente', 'entscheidung', 'zutrauen', 'fehler', 'freundschaft', 'danken', 'glaube', 'zeit', 'loslassen', 'wahr', 'brief'] };
const FRAGEN = {
  gut: 'Was lief gut?', schlecht: 'Was lief schlecht?', besser: 'Worin hast du dich am meisten verbessert?', anders: 'Was machst du nächste Woche anders?',
  moment: 'Welcher Moment bleibt?', stolz: 'Worauf bist du stolz, obwohl es keiner gesehen hat?', kraft: 'Was hat am meisten Kraft gekostet, und war es das wert?', menschen: 'Wer hat dir gutgetan, und weiß er das?', gewohnheit: 'Welche Gewohnheit bringt dich weiter, welche bremst dich?', gedanke: 'Welcher Gedanke aus Theologie oder Buch begleitet dich weiter?',
  wer: 'Wer warst du am 1. Januar, und wer bist du jetzt?', momente: 'Was waren deine drei schönsten Momente?', entscheidung: 'Was war deine schwerste Entscheidung?', zutrauen: 'Was hast du geschafft, das du dir nicht zugetraut hättest?', fehler: 'Welcher Fehler hat dir am meisten beigebracht?', freundschaft: 'Welche Freundschaft ist gewachsen, welche hast du vernachlässigt?', danken: 'Wem willst du danken, wem verzeihen?', glaube: 'Was hat sich an deinem Glauben verändert?', zeit: 'Wofür hast du zu viel Zeit verbraucht?', loslassen: 'Was willst du loslassen?', wahr: 'Was soll in einem Jahr wahr sein?', brief: 'Ein Brief an dich selbst',
};
const WECHSEL = ['Wovor hast du dich gedrückt?', 'Wem hast du geholfen, und wer hat dir geholfen?', 'Welches Gespräch ist dir geblieben?', 'Wann warst du diese Woche am glücklichsten?', 'Was würdest du gern noch mal anders machen?', 'Wann hast du dich mit anderen verglichen?'];
const frageText = (id, x) => (id === 'wechsel' ? WECHSEL[(((Math.floor(abstand('2027-01-03', x.bis) / 7)) % WECHSEL.length) + WECHSEL.length) % WECHSEL.length] : FRAGEN[id]);
const briefZu = (x) => jetzt() < new Date(Number(x.name) + 2, 0, 1);   // geschrieben am 1. Januar danach, offen ein Jahr später
// Die letzte Antwort auf dieselbe Frage. War der letzte Bogen leer, geht es weiter zurück.
function letzteAntwort(x, id) { for (let v = nachbar(x, -1), i = 0; i < 8 && start() && v.bis >= start(); v = nachbar(v, -1), i++) { const a = bogen(v.key, id); if (a?.text?.trim() || a?.m?.length) return { v, a, gleich: i === 0 }; } return null; }
// Damit alte Bögen etwas bringen: was man letztes Mal geschrieben hat, steht bei derselben Frage wieder da
function damals(x, id, st, sichern) {
  if (x.art === 'jahr' && id === 'momente') {
    const l = Array.from({ length: 12 }, (_, m) => raum('monat', `${x.name}-${zwei(m + 1)}-01`)).map((r) => [r.name, bogen(r.key, 'moment')?.text?.trim()]).filter(([, t]) => t);
    return l.length > 0 && h('div', { class: 'gruppe damals' }, h('p', { class: 'klein' }, 'Deine Momente aus den Monatsbögen'), l.map(([n, t]) => h('div', { class: 'moment' }, h('b', null, n), h('span', null, t))));
  }
  const l = id !== 'wechsel' && letzteAntwort(x, id);
  if (!l) return null;
  const wahl = { woche: { anders: ['Hat es geklappt?', 'Ja', 'Teilweise', 'Nein'], schlecht: ['Ist das besser geworden?', 'Besser', 'Gleich', 'Schlechter'] }, monat: { schlecht: ['Ist das besser geworden?', 'Besser', 'Gleich', 'Schlechter'] }, jahr: {} }[x.art][id];
  const wann = x.art === 'woche' ? (l.gleich ? 'Letzte Woche' : `In der Woche bis ${kurzDatum(l.v.bis)}`) : x.art === 'monat' ? `Im ${l.v.name}` : `Im Rückblick ${l.v.name}`, ort = h('div');
  const malen = () => wahl && setze(ort, h('p', { class: 'klein' }, wahl[0]), auswahl(wahl.slice(1), st.vergleich[id], (w) => { st.vergleich[id] = w; sichern(); malen(); }));
  malen();
  return h('div', { class: 'gruppe damals' }, h('p', { class: 'klein' }, id === 'brief' ? 'Dein Brief von vor einem Jahr' : id === 'anders' ? `${wann} hast du dir vorgenommen` : `${wann} hast du geschrieben`), l.a.text?.trim() && h('blockquote', null, l.a.text), medien(l.a.m), ort);
}

/* ---------- Karten und Listen ---------- */
const WAS = { sport: ['Sport gemacht', 'kein Sport', 'Sport machen'], theo: ['Theologie gemacht', 'keine Theologie', 'Theologie'], buch: ['im Buch gelesen', 'nicht gelesen', 'lesen'], werk: ['etwas erschaffen', 'nichts erschaffen', 'etwas erschaffen'] };
const zielZeilen = (l) => h('div', { class: 'gruppe', style: farbe('ziele') }, l.map((e) => h('div', { class: 'reihe', style: `--a:${e.ok / e.von}` }, h('div', { class: 'mitte' }, e.t, h('span', { class: 'strich' }, h('i')), h('small', null, `${e.ok}-mal geschafft, ${e.von - e.ok}-mal nicht${e.verschoben ? `, ${e.verschoben}-mal verschoben` : ''}`)), h('span', { class: 'zahl gemaltzahl' }, `${e.ok}/${e.von}`))));
function zielZaehlung(a) {
  const { klappt, liegt } = zielListen(a), teil = (titel, l) => { if (!l.length) return null; const ort = h('div'), malen = (alle) => setze(ort, zielZeilen(alle ? l : l.slice(0, 5)), !alle && l.length > 5 && h('button', { type: 'button', class: 'textknopf', style: 'margin-top:10px', onclick: () => malen(true) }, `Alle ${l.length} ansehen`)); malen(); return h('div', { class: 'zielteil' }, h('h3', null, titel), ort); };
  return a.ziele.length ? [teil('Am öftesten geschafft', klappt), teil('Am öftesten liegen geblieben', liegt)] : h('div', { class: 'karte flach' }, h('p', null, 'In dieser Zeit hattest du keine Tagesziele.'));
}
// Zahlen je Säule. „Ziele“ zählt jedes einzelne Tagesziel, darum klappt die Zeile auf und zeigt, welche das waren.
function zaehlung(a) {
  const stellen = String(Math.max(...a.saeulen.map((s) => s.von))).length, ort = h('div', { class: 'welche' });
  return h('div', null, h('div', { class: 'gruppe' }, a.saeulen.map(({ k, name, n, von }) => {
    const auf = k === 'ziele' && a.ziele.length > 0, r = h(auf ? 'button' : 'div', { class: 'zaehl', style: `${farbe(k)};--a:${n / (von || 1)};--z:${stellen}`, ...(auf && { type: 'button', 'aria-expanded': 'false', onclick: () => { const an = r.getAttribute('aria-expanded') !== 'true'; r.setAttribute('aria-expanded', String(an)); setze(ort, an && zielZaehlung(a)); } }) }, h('b', null, name, auf && z('rechts', 'pfeil')), h('span', { class: 'strich' }, h('i')), h('span', { class: 'zahl gemaltzahl' }, `${n}-mal`), h('small', null, `${von - n}-mal nicht`));
    return r;
  })), a.ziele.length > 0 && h('p', { class: 'leise klein', style: 'padding:8px 4px 0' }, 'Tippe auf „Ziele“, dann siehst du, welche es waren.'), ort);
}
// Farbkarte: große Zahl, darunter die einzelnen Tage oder Monate
function grossKarte(x, a, titel, s, nicht) {
  const n = nicht ? s.von - s.n : s.n, ziffer = h('b', { class: 'zahl' }, String(n));
  hochzaehlen(ziffer, n);
  const punkteBild = x.art === 'jahr' ? Array.from({ length: 12 }, (_, m) => { const t = a.tage.filter((y) => y.zaehlt && datum(y.tag).getMonth() === m); return h('i', { class: 'stab', style: `--a:${t.length ? t.filter(({ d }) => d?.wie[s.i] === 1).length / t.length : 0}` }); }) : a.tage.map(({ tag, d }) => h('i', { class: d?.wie[s.i] === 1 ? 'an' : '' }, x.art === 'woche' && wochentag(tag).slice(0, 2)));   // gefüllt = geschafft, auf beiden Karten
  return h('section', { class: 'grosskarte', style: farbe(s.k) }, h('p', null, titel), h('h2', null, s.name), h('div', null, ziffer, h('span', null, `von ${mehr(a.da, 'Tag', 'Tagen')} ${WAS[s.k][nicht ? 1 : 0]}`)), h('div', { class: `punkte ${x.art}`, style: x.art === 'woche' ? `--n:${a.tage.length}` : null, 'aria-hidden': 'true' }, punkteBild));
}
const TITEL = { woche: () => 'Deine Woche', monat: (x) => `Dein ${x.name}`, jahr: (x) => `Dein Jahr ${x.name}` };
const RUECK = { woche: ['Wochenrückblick', ['morgen 20 Uhr', 'heute 20 Uhr', 'gestern'], 5, 'Wochenziele'], monat: ['Monatsrückblick', ['zum 3., 20 Uhr', 'zum 3., 20 Uhr', 'am 1.'], 20, 'Monatsziele'], jahr: ['Jahresrückblick', ['zum 7. Januar, 20 Uhr', 'zum 7. Januar, 20 Uhr', 'am 1. Januar'], 200, 'Jahresziele'] };
const schrittZahl = (x) => (x.art === 'jahr' ? 6 : 7) - (werte(x).da && !vorAnfang(x) ? 0 : 3) + (bogen(x.key, 'stand')?.fort ?? hatFortschritt(x) ? 1 : 0) + BOEGEN[x.art].length;
// Was in dem Zeitraum am öftesten ausfiel, danach die Wochen-, Monats- oder Jahresziele, die noch offen sind
const offenIn = (x) => [...werte(x).saeulen.filter((s) => s.n < s.von).sort((p, q) => (q.von - q.n) - (p.von - p.n)).slice(0, 3).map((s) => [`${s.k === 'ziele' ? 'Tagesziele' : s.name} ${s.von - s.n}-mal`, s.k]), ...ziele_(x.art, x.ab).filter((g) => anteil(g) < 1).map((g) => [g.text, x.art])];
// Dran ist er am Sonntag, am 1. oder an Neujahr. Danach heißt die Karte „fehlt noch“, wie beim Abendreport.
const rueckKarten = () => offeneRueck().map((x) => {
  const s = bogen(x.key, 'stand')?.schritt || 0, [name, [amTag, danach, wann]] = RUECK[x.art], heuteDran = plusTage(x.bis, x.art === 'woche' ? 0 : 1) === heute_();
  // Fehlt der letzte Abendreport noch, gehört er meistens in diesen Zeitraum und zählt erst mit, wenn er geschrieben ist
  const tag = reportTag(), fehlt = !vorAnfang(x) && tag >= x.von && tag <= x.bis && tag >= start() && !istFertig(tag) && (tag === heute_() ? ` Schreib zuerst den Abendreport, dann zählt ${wochentag(tag)} mit.` : ` Hol zuerst ${wochentag(tag)} nach, dann zählt er mit.`);
  return h('section', { class: `karte abend rueck ${x.art === 'jahr' ? '' : 'mittags'}` }, luftFuer(x.art), maeander(s / schrittZahl(x)), h('div', null, h('h2', null, heuteDran ? name : `${name} fehlt noch`), h('p', null, `${x.name}. ${heuteDran ? (fehlt ? '' : `Heute dran, nachholen geht bis ${amTag}.`) : `Er war ${wann} dran. Du kannst ihn bis ${danach} nachholen.`}${fehlt || ''}`.replace('  ', ' '))), !vorAnfang(x) && offenes(x.art === 'woche' ? `${heuteDran ? 'Diese' : 'Letzte'} Woche nicht gemacht` : `${x.art === 'monat' ? 'Im ' : ''}${x.name} nicht gemacht`, offenIn(x)), h('button', { type: 'button', class: 'haupt', onclick: () => rueckblick(x) }, s ? 'Weitermachen' : heuteDran ? 'Beginnen' : 'Nachholen'));
});
// Learnings zur Auswahl: Woche aus den Tagen, Monat aus den Wochen, Jahr aus den Monaten. Fehlen die, dann aus den Tagen.
function lernListe(x, a) {
  const tage = a.tage.map(({ d }) => d?.learning?.trim()).filter(Boolean), aus = (art) => Lager.alle('app_bogen').filter((b) => b.feld === 'stand' && b.raum.startsWith(`${art}:`) && b.inhalt.learning && (b.raum.split(':')[1] + (art === 'monat' ? '-01' : '')) >= x.von && (b.raum.split(':')[1] + (art === 'monat' ? '-01' : '')) <= x.bis).sort((p, q) => (p.raum < q.raum ? -1 : 1)).map((b) => b.inhalt.learning);
  const l = x.art === 'woche' ? tage : x.art === 'monat' ? aus('woche') : aus('monat');
  return [...new Set(l.length >= 2 ? l : [...l, ...tage.slice(-8)])];
}
// Gewicht und Physik-Bild werden in der Gym-App eingetragen. Das Gewicht gehört zur Woche (wer erst am Montag nachholt, wiegt sich da),
// das Physik-Bild ist am 1. fällig, wie in der Erinnerung und in der Gym-App: also das vom neuen Monat, daneben das letzte davor.
function koerperSchritt(x) {
  const woche = x.art === 'woche', nach = nachbar(x, 1), l = Lager.alle(woche ? 'app_gewicht' : 'app_form').sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const hier = woche ? l.filter((g) => g.tag >= x.von && g.tag <= x.bis).at(-1) || l.find((g) => g.tag === plusTage(x.bis, 1)) : l.find((g) => g.monat === nach.ab), davor = l.filter((g) => (woche ? g.tag < x.von : g.monat < nach.ab)).at(-1);
  const link = (text) => h('a', { class: 'haupt neben', href: GYM_APP, target: '_blank', rel: 'noopener' }, text), kg = (g) => Number(g.inhalt.kg), diff = hier && davor && woche && Math.round((kg(hier) - kg(davor)) * 10) / 10;
  if (woche) return [h('h1', null, 'Dein Gewicht'), hier ? [h('div', { class: 'grosskarte', style: farbe('sport') }, h('p', null, `Gewogen am ${wochentag(hier.tag)}`), h('div', null, h('b', { class: 'zahl' }, zahl(kg(hier))), h('span', null, davor ? (diff ? `kg, ${zahl(Math.abs(diff))} ${diff > 0 ? 'mehr' : 'weniger'} als am ${kurzDatum(davor.tag)}` : `kg, gleich wie am ${kurzDatum(davor.tag)}`) : 'kg'))), link('In der Gym-App ändern')] : [h('p', null, 'Diese Woche hast du dich noch nicht gewogen.'), davor && h('p', { class: 'klein mitteltext' }, `Zuletzt ${zahl(kg(davor))} kg am ${kurzDatum(davor.tag)}`), link('In der Gym-App eintragen')]];
  const bilder = [davor, hier].filter(Boolean);
  return [h('h1', null, 'Deine Physik'), !hier && h('p', null, davor ? `Zeit für ein neues. Dein letztes ist vom ${kurzDatum(davor.tag)}.` : 'Mach heute dein erstes. Nächsten Monat siehst du hier den Unterschied.'), bilder.length > 0 && h('div', { class: 'formbilder' }, bilder.map((f) => h('figure', null, medium({ art: 'bild', pfad: f.bild }), h('figcaption', null, monatName(f.monat))))), link(hier ? 'In der Gym-App ändern' : 'In der Gym-App hochladen')];
}

/* Stärker geworden? Bestleistungen gehören zur Woche, die Kurven zu Monat und Jahr */
const rekorde = (von, bis) => { const w = meineGymWerte(); return Kraft.bestleistungen(w.tr, w.kg, +datum(von), +datum(plusTage(bis, 1))); };
function rekordKarte(l) {
  if (!l.length) return null;
  return h('section', { class: 'gruppe rekorde', style: farbe('sport') }, h('h3', null, l.length > 1 ? 'Neue Bestleistungen' : 'Neue Bestleistung'),
    l.slice(0, 3).map((r) => h('div', { class: 'reihe' }, h('span', { class: 'mitte' }, r.name, (r.u.art === 'zeit' || r.davor.kg <= r.satz.kg) && h('small', null, `vorher ${Kraft.satzText(r.davor, r.u)}`)), h('span', { class: 'zahl gemaltzahl' }, Kraft.satzText(r.satz, r.u)))), l.length > 3 && h('p', { class: 'klein leise' }, `und ${l.length - 3} weitere`));
}
function fortschrittVon(x) { const w = meineGymWerte(), von = +datum(x.von), bis = +datum(plusTage(x.bis, 1)); return { kraft: Kraft.zuwachs(w.kraft, von, bis), kg: Kraft.gewicht(w.wiegen, von, bis), l: rekorde(x.von, x.bis) }; }
const hatFortschritt = (x) => { if (x.art === 'woche') return false; const f = fortschrittVon(x); return !!(f.kraft || f.kg || f.l.length); };
function fortschrittKarten(x) {
  const { kraft, kg, l } = fortschrittVon(x), vor = nachbar(x, -1).name, karte = (k, gross, satz, gut, punkte, name, format) => h('section', { class: 'fortschritt' }, h('h3', null, name), grosseZahl(gross), h('p', { class: gut ? 'besser' : null }, satz), punkte.length > 1 && kurve(`${x.key}|${k}`, punkte, { name, format, hoch: 130 }));
  return [
    kraft && karte('kraft', mitPlus(kraft.v, '%'), kraft.erster ? 'seit deinem ersten Training' : `gegenüber ${x.art === 'monat' ? `Ende ${vor}` : vor}`, kraft.v >= 0.05, kraft.punkte, 'Stärke', (v) => mitPlus(v, '%')),
    kg && karte('gewicht', kg.punkte.length > 1 ? mitPlus(kg.diff, 'kg') : `${zahl(kg.jetzt)} kg`, kg.punkte.length > 1 ? `von ${zahl(kg.start)} auf ${zahl(kg.jetzt)} kg` : 'Einmal gewogen', false, kg.punkte, 'Gewicht', (v) => `${zahl(v)} kg`),
    rekordKarte(l),
  ];
}
const fortschrittTitel = (x) => { const { kraft, kg } = fortschrittVon(x), wann = x.art === 'monat' ? `im ${x.name}` : x.name; return kraft?.v >= 0.05 ? 'Stärker geworden' : kraft ? `Deine Kraft ${wann}` : kg ? `Dein Gewicht ${wann}` : 'Neue Bestleistung'; };

/* ---------- Der Bogen ---------- */
function rueckblick(x) {
  const { art } = x, a = werte(x), vor = nachbar(x, -1), av = start() && start() <= plusTage(vor.von, Math.floor(abstand(vor.von, vor.bis) / 2)) && werte(vor), nach = nachbar(x, 1), monatJetzt = raum('monat', abFuer('monat', x.bis)), jahrJetzt = raum('jahr', abFuer('jahr', x.bis));
  const st = bogenOffen(x.key, 'stand', () => ({ schritt: 0, learning: '', story: true, grund: '', was: '', lief: '', vergleich: {} })), sichern = () => bogenMerke(x.key, 'stand', st);
  const leer = vorAnfang(x) || !a.da;   // vor dem Start oder noch nichts eingetragen: keine Zahlen, nur Fragen und Ausblick
  if (!!st.leer !== leer) { st.leer = leer; st.schritt = 0; }
  st.fort ??= hatFortschritt(x);   // bleibt so, auch wenn später Trainings nachkommen, sonst verrutscht der gemerkte Schritt
  const [, , mal, zielWort] = RUECK[art], danach = art === 'woche' ? 'nächste Woche' : nach.name, { schwach } = zielListen(a), [meist, , , wenig] = rang(a), luft = luftFuer(art), eigene = () => ziele_(art, x.ab), neue = () => ziele_(art, nach.ab);
  const { f, inhalt, weiter, zurueck, stand, bandAuf, schliessen } = buehne(RUECK[art][0], art === 'jahr' ? 'nacht' : 'hell', luft), kopf = (t, p) => [h('h1', null, t), p && h('p', null, p)];
  const gewaehlt = (namen, k) => { const ort = h('div'), malen = () => setze(ort, auswahl(namen, st[k], (w) => { st[k] = w; sichern(); malen(); })); malen(); return ort; };
  const lief = (unter, von, bis) => { const l = Lager.alle('app_bogen').filter((b) => b.feld === 'stand' && b.inhalt.lief && b.raum.startsWith(`${unter}:`)).filter((b) => { const w = b.raum.split(':')[1] + (unter === 'monat' ? '-01' : ''); return w >= von && w <= bis; }), gut = l.filter((b) => b.inhalt.lief === 'Gut').length; return l.length > 0 && `In ${gut} von ${l.length} ${unter === 'woche' ? (l.length === 1 ? 'Woche' : 'Wochen') : l.length === 1 ? 'Monat' : 'Monaten'} lief es gut.`; };
  const vorsatzFrage = (titel, satz, info, k) => h('div', { class: 'gruppe damals' }, h('p', { class: 'klein' }, titel), h('blockquote', null, satz), info && h('p', { class: 'klein' }, info), k && gewaehlt(['Gut', 'Geht so', 'Gar nicht'], k));
  const vorschlaege = () => { const kurz = schwach && kern(schwach.t).replace(/\b(seiten|minuten|km|kapitel|stunden|mal|liter)\b/g, ' ').replace(/\s+/g, ' ').trim(), wort = kurz && (schwach.t.match(new RegExp(kurz.split(' ')[0], 'i'))?.[0] || kurz) + kurz.slice(kurz.split(' ')[0].length), anzahl = st.was === 'Kleiner machen' ? Math.ceil(mal * 0.6) : mal, da_ = neue().map((n) => n.text.toLowerCase()); return [...new Set([!leer && wenig.n < a.da && `${mal}-mal ${WAS[wenig.k][2]}`, wort && st.was !== 'Streichen' && `${anzahl}-mal ${wort}`, ...eigene().filter((g) => anteil(g) < 1).map((g) => g.text)])].filter((t) => t && !da_.includes(t.toLowerCase())).slice(0, 4); };
  const v = { selbst: bogen(x.key, 'vorsatz')?.text, monat: bogen(monatJetzt.key, 'vorsatz')?.text, jahr: bogen(jahrJetzt.key, 'vorsatz')?.text };
  const schritte = [
    ...(leer ? [['Rückblick', () => [...kopf(TITEL[art](x), vorAnfang(x) ? `Denk in Ruhe zurück. Danach setzt du deine Ziele für ${danach}.` : `Für ${art === 'woche' ? 'diese Woche' : x.name} hast du noch nichts eingetragen, darum gibt es keine Zahlen. Die Fragen und deine Ziele für ${danach} gehen trotzdem.`), bau(x, a)]]] : [
    ['Rückblick', () => [...kopf(TITEL[art](x), `${art === 'woche' ? `${x.name}. ` : ''}${prozent(a)} % geschafft${av && av.da ? `, ${art === 'woche' ? 'letzte Woche' : art === 'monat' ? `im ${vor.name}` : vor.name} waren es ${prozent(av)} %` : ''}.`), bau(x, a), zaehlung(a), h('p', { class: 'klein mitteltext' }, `${mehr(a.reports, 'Report', 'Reports')}, ${mehr(a.perfekt, 'perfekter Tag', 'perfekte Tage')}, ${mehr(zahl(a.seiten), 'Seite', 'Seiten')} gelesen`)]],
    ['Rückblick', () => [...kopf('Deine eigenen Ziele', 'Gleiche Ziele sind zusammengezählt.'), zielZaehlung(a), schwach && h('div', { class: 'gruppe damals', style: `margin-top:22px;${farbe('ziele')}` }, h('p', null, `„${schwach.t}“ blieb am öftesten liegen. Woran lag es?`), gewaehlt(['Keine Zeit', 'Vergessen', 'Zu viel auf einmal', 'Nicht mehr wichtig'], 'grund'), h('p', null, 'Was machst du damit?'), gewaehlt(['Behalten', 'Kleiner machen', 'Streichen'], 'was'))]],
    ['Rückblick', () => [art === 'woche' && rekordKarte(rekorde(x.von, x.bis)), grossKarte(x, a, 'Am meisten geschafft', meist, false), grossKarte(x, a, 'Am meisten ausgelassen', wenig, true)]],
    ]),
    st.fort && ['Körper', () => (hatFortschritt(x) ? [h('h1', null, fortschrittTitel(x)), fortschrittKarten(x)] : kopf('Dein Körper', 'Hier steht nichts mehr, weil die Einträge in der Gym-App gelöscht sind.'))],
    art !== 'jahr' && ['Körper', () => koerperSchritt(x)],
    (!leer || eigene().length > 0) && ['Abhaken', () => [...kopf(`Deine ${zielWort}`, art === 'jahr' ? 'Hak ab, was du geschafft hast.' : `Je ${WERT[art]} Punkte, bei Mengen anteilig.`), h('div', { style: farbe(art) }, zielListe(art, x.ab, 'Noch etwas geschafft?')),
      art !== 'woche' && v.selbst && vorsatzFrage(`Dein Vorsatz für ${x.name}`, v.selbst, art === 'monat' ? lief('woche', x.von, x.bis) : lief('monat', x.von, x.bis)),
      art === 'woche' && v.monat && vorsatzFrage(`Dein Vorsatz für ${monatJetzt.name}. Wie lief es diese Woche?`, v.monat, null, 'lief'), art === 'monat' && v.jahr && vorsatzFrage(`Dein Vorsatz für ${jahrJetzt.name}. Wie lief es im ${x.name}?`, v.jahr, null, 'lief')]],
    ...BOEGEN[art].map((id, i) => [`Frage ${i + 1} von ${BOEGEN[art].length}`, () => {
      const b = bogenOffen(x.key, id, () => ({ text: '', m: [] })), wort = () => { weiter.textContent = b.text.trim() || b.m.length ? 'Weiter' : 'Überspringen'; }, fest = () => { bogenMerke(x.key, id, b); wort(); };
      setTimeout(wort);
      return [h('h1', { class: 'frage' }, frageText(id, x)), damals(x, id, st, sichern), id === 'brief' && h('p', null, `Die App zeigt ihn dir erst am 1. Januar ${Number(x.name) + 2}.`), feld('', b.text, (w) => { b.text = w; fest(); }, { gross: id === 'brief' ? 10 : 5, platz: id === 'brief' ? `Hallo ${wer(ich()).name}, …` : 'Schreib, was dir als Erstes einfällt' }), medienFeld(b.m, fest, () => 'privat')];
    }]),
    ['Ausblick', () => { const l = lernListe(x, a), ort = h('div', { class: 'gruppe' }), malen = () => setze(ort, l.map((t) => h('button', { type: 'button', class: 'reihe', 'aria-pressed': String(st.learning === t), onclick: () => { st.learning = st.learning === t ? '' : t; sichern(); malen(); } }, h('span', { class: 'haken' }, z('haken')), h('span', { class: 'mitte' }, t)))); malen(); return [...kopf('Dein bestes Learning', !l.length ? 'Schreib eins auf.' : art === 'woche' ? 'Such dir eins aus deinen Tagen aus.' : art === 'monat' ? 'Such dir eins aus deinen Wochen aus.' : 'Such dir eins aus deinen Monaten aus.'), l.length ? ort : feld('', st.learning, (w) => { st.learning = w; sichern(); }, { gross: 3, platz: 'Ich habe gelernt …' }), h('div', { class: 'gruppe', style: 'margin-top:12px' }, schalter('Als Story teilen', 'Nur das Learning, dein Bogen bleibt privat', st.story, (w) => { st.story = w; sichern(); }))]; }],
    ['Ausblick', () => { const ort = h('div'), malen = () => { const l = vorschlaege(); setze(ort, planListe(art, nach.ab, art === 'woche' ? 'z. B. 5-mal lesen' : 'z. B. 40 km laufen', malen), l.length > 0 && [h('p', { class: 'klein mitteltext' }, 'Vorschläge aus deinem Rückblick'), h('div', { class: 'arten vorschlag' }, l.map((t) => h('button', { type: 'button', onclick: () => { neuesZiel(art, nach.ab, t); malen(); } }, z('plus'), t)))]); }; malen();
      const n = bogenOffen(nach.key, 'vorsatz', () => ({ text: '' }));
      return [...kopf(`Ziele für ${danach}`, 'Drei reichen. Mit einer Zahl gibt es Teilpunkte.'), h('div', { style: farbe(art) }, ort), art !== 'woche' && [h('h2', { style: 'margin:26px 2px 10px' }, `Dein Vorsatz für ${danach}`), feld('', n.text, (w) => { n.text = w; bogenMerke(nach.key, 'vorsatz', n); }, { gross: 2, platz: 'Ein Satz, der hängen bleibt' }), h('p', { class: 'klein mitteltext' }, art === 'monat' ? 'Er steht den ganzen Monat unter Ziele. Jeden Sonntag fragt dich die App, wie es läuft.' : 'Er steht das ganze Jahr unter Ziele. Jeden Monat fragt dich die App, wie es läuft.')]]; }],
  ].filter(Boolean);
  st.schritt = Math.min(st.schritt, schritte.length - 1);
  const malen = () => { const [wo, inhaltVon] = schritte[st.schritt]; inhalt.style.setProperty('--farbe', `var(--f-${art})`); weiter.textContent = st.schritt === schritte.length - 1 ? 'Abstempeln' : 'Weiter'; setze(inhalt, inhaltVon()); inhalt.scrollTop = 0; inhalt.style.animation = 'none'; void inhalt.offsetWidth; inhalt.style.animation = ''; stand.textContent = wo; zurueck.style.visibility = st.schritt ? '' : 'hidden'; bandAuf(st.schritt / schritte.length); };
  weiter.onclick = () => { document.activeElement?.blur?.(); if (st.schritt === schritte.length - 1) { ende(); return; } st.schritt++; sichern(); malen(); };
  zurueck.onclick = () => { document.activeElement?.blur?.(); st.schritt--; sichern(); malen(); };
  function ende() {
    const vorher = stufe(punkte()), plus = stempelPunkte(x);
    sichern(); bogenMerke(x.key, 'stempel', { am: +jetzt(), punkte: plus });
    if (st.story && st.learning.trim()) storyDazu({ woche: 'Wochenlearning', monat: 'Monatslearning', jahr: 'Jahreslearning' }[art], st.learning, []);
    const nachher = stufe(punkte()), werk = bau(x, a, true), ziffer = h('b', { class: 'zahl plusse' }, '+0');
    werk.append(siegel(x)); werk.classList.add('stempelt');
    bandAuf(1); stand.textContent = ''; zurueck.style.visibility = 'hidden'; weiter.textContent = 'Fertig';
    weiter.onclick = () => { schliessen('profil'); handy.querySelector('.stempelreihe')?.scrollIntoView({ block: 'center' }); };
    inhalt.className = 'schritt ende';
    setze(inhalt, werk, h('h1', null, `${art === 'woche' ? 'Woche' : x.name} abgestempelt.`), plus > 0 && h('p', { class: 'punktesatz' }, ziffer, nachher.level > vorher.level ? `Du bist jetzt Level ${nachher.level}` : `Noch ${nachher.kosten - nachher.rest} bis Level ${nachher.level + 1}`), art === 'jahr' && !leer && h('p', { class: 'punktesatz' }, `${a.reports} Reports, ${a.perfekt} perfekte Tage, ${zahl(a.seiten)} Seiten`), h('p', { class: 'klein' }, z('schloss', 'klein-z'), 'Dein Bogen liegt unter Profil. Nur du kannst ihn ansehen.'));
    inhalt.scrollTop = 0;
    setTimeout(() => { if (plus) hochzaehlen(ziffer, plus, '+'); laub(); }, 2300);
  }
  malen();
  handy.append(f);
}

/* ---------- Archiv unter Profil: nur für einen selbst ---------- */
const nurIch = () => h('span', { class: 'sicht', style: 'min-height:0' }, z('schloss'), 'Nur ich');
const siegelKnopf = (x) => h('button', { type: 'button', class: 'siegelknopf', 'aria-label': `${RUECK[x.art][0]} ${x.name} ansehen`, onclick: () => seite(() => bogenSeite(x)) }, siegel(x), h('small', null, x.name));
function bogenSeite(x) {
  const a = werte(x), st = bogen(x.key, 'stand') || {}, [meist, , , wenig] = rang(a), g = ziele_(x.art, x.ab), eintragZeile = (t, text, m, aendern) => h('div', { class: 'eintrag', style: farbe(x.art) }, h('div', null, h('span', { class: 'mitte' }, t), aendern && stift(t, aendern)), text || !m?.length ? h('p', { class: text ? null : 'leise' }, text || 'Übersprungen') : null, medien(m));
  return [
    h('header', { class: 'kopf' }, h('div', null, h('p', null, RUECK[x.art][0]), h('h1', null, x.name)), siegel(x)), bau(x, a, true), a.da > 0 && !vorAnfang(x) && [h('p', { class: 'leise klein mitteltext' }, `${prozent(a)} % geschafft. Am meisten ${meist.name}, am wenigsten ${wenig.name}.`), zaehlung(a)],
    x.art === 'woche' ? h('div', { class: 'abstand' }, rekordKarte(rekorde(x.von, x.bis))) : hatFortschritt(x) && abschnitt(fortschrittTitel(x), null, fortschrittKarten(x)),
    g.length > 0 && abschnitt(RUECK[x.art][3], null, h('div', { class: 'gruppe', style: farbe(x.art) }, g.map(zielZeile))),
    abschnitt('Dein Bogen', nurIch(), h('div', { class: 'gruppe' }, eintragZeile('Bestes Learning', st.learning, null, () => textBlatt('Bestes Learning', '', st.learning || '', { gross: 3, max: 2000, platz: 'Ich habe gelernt …', loeschen: st.learning && ['Learning löschen', () => { bogenMerke(x.key, 'stand', Object.assign(st, { learning: '' })); oben(); }] }, (t) => { bogenMerke(x.key, 'stand', Object.assign(st, { learning: t })); oben(); })), BOEGEN[x.art].map((id) => { const b = bogen(x.key, id); return id === 'brief' && b?.text && briefZu(x) ? eintragZeile(FRAGEN.brief, `Bleibt zu bis zum 1. Januar ${Number(x.name) + 2}.`) : eintragZeile(frageText(id, x), b?.text?.trim(), b?.m, () => bogenBlatt(x, id)); }))),
  ];
}
function bogenBlatt(x, id) {
  const alt = bogen(x.key, id) || { text: '', m: [] }, b = medienEntwurf(alt.m || [], () => 'privat');
  let text = alt.text || '';
  const fest = () => { bogenMerke(x.key, id, { ...alt, text: text.trim(), m: b.l }); b.fest(); zu(); oben(); };
  const zu = blatt(x.name, [h('p', { style: 'padding:0 4px 10px' }, frageText(id, x)), feld('', text, (w) => { text = w; }, { gross: 7, platz: 'Schreib, was dir einfällt' }), b.ort, h('button', { type: 'button', class: 'haupt', style: 'margin-top:14px', onclick: () => { if (!filmWarten()) fest(); } }, 'Sichern'),
    (text || b.l.length > 0) && loeschKnopf('Antwort löschen', () => { text = ''; b.l.splice(0).forEach(b.raus); fest(); })], b.zurueck);
}
function rueckListe() {
  const alle = fertigeRueck(), jahr = heute_().slice(0, 4), da_ = new Set(alle.map((x) => x.key)), palast = h('div', { class: 'bau bau-jahr', role: 'img', 'aria-label': `Palast ${jahr}` });
  palast.append(roh(bauJahr(jahr, da_.has(`jahr:${jahr}`), (x) => da_.has(x.key))));
  const teil = (art, titel) => { const l = alle.filter((x) => x.art === art); return l.length > 0 && abschnitt(titel, h('span', null, String(l.length)), h('div', { class: 'siegelfeld' }, l.map(siegelKnopf))); };
  return [h('header', { class: 'kopf' }, h('div', null, h('h1', null, 'Rückblicke'), h('p', { style: 'margin-top:4px' }, 'Nur du kannst sie ansehen'))), palast, h('p', { class: 'leise klein mitteltext' }, `Dein Palast ${jahr}: Jeder Monatsrückblick baut einen Flügel.`), teil('jahr', 'Jahre'), teil('monat', 'Monate'), teil('woche', 'Wochen')];
}
function rueckProfil() {
  const alle = fertigeRueck(), [offen] = offeneRueck();
  return abschnitt('Rückblicke', nurIch(), h('div', { class: 'gruppe' }, h('div', { class: 'stempelreihe' }, offen ? h('button', { type: 'button', class: 'siegelknopf', onclick: () => rueckblick(offen) }, h('span', { class: 'siegelplatz' }, z('stift')), h('small', null, 'Jetzt offen')) : h('div', { class: 'siegelknopf' }, h('span', { class: 'siegelplatz' }), h('small', null, 'Sonntag')), alle.slice(0, 6).map(siegelKnopf)), h('button', { type: 'button', class: 'reihe', onclick: () => seite(rueckListe) }, h('span', { class: 'mitte' }, 'Alle ansehen'), h('span', { class: 'rechts' }, String(alle.length)), z('rechts', 'pfeil'))));
}
