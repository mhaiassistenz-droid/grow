'use strict';
/* Grow: Tage, Ziele, Abendreport, Freunde, Threads, Profil. Rückblicke stehen in rueckblick.js, Zeichnungen in bausteine.js,
   Speichern in lager.js. Jede Ansicht ist eine Funktion, zeige() zeichnet neu. Tage sind immer Text: JJJJ-MM-TT. */
const S = { tab: 'heute' };
const ich = () => Konto.wer()?.id;

/* ---------- Tage und Uhrzeit ---------- */
const zwei = (n) => String(n).padStart(2, '0');
const alsTag = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const datum = (tag) => { const [j, m, t] = tag.split('-').map(Number); return new Date(j, m - 1, t); };
const plusTage = (tag, n) => { const d = datum(tag); d.setDate(d.getDate() + n); return alsTag(d); };
const abstand = (a, b) => Math.round((datum(b) - datum(a)) / 864e5);
const heute_ = () => alsTag(jetzt()), gestern_ = () => plusTage(heute_(), -1);
const nachAcht = () => jetzt().getHours() >= 20;
const wochentag = (tag) => datum(tag).toLocaleDateString('de-DE', { weekday: 'long' });
const kurzDatum = (tag) => datum(tag).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
const monatName = (tag) => datum(tag).toLocaleDateString('de-DE', { month: 'long' });
const tagName = (tag) => (tag === heute_() ? 'Heute, ' : tag === gestern_() ? 'Gestern, ' : `${wochentag(tag)}, `) + kurzDatum(tag);
// Ein Tag bleibt offen bis zum nächsten Tag um 20 Uhr
const aenderbar = (tag) => tag === heute_() || (tag === gestern_() && !nachAcht());
const reportTag = () => (nachAcht() ? heute_() : gestern_());

/* ---------- Eigene Daten. memo merkt sich Ergebnisse, bis sich im Lager etwas ändert ---------- */
const LEER = {
  sport: () => ({ art: '', km: 0, minuten: 0, text: '', gym: '', ok: false, m: [] }), theo: () => ({ art: 'Gelesen', was: '', blieb: '', ok: false, m: [] }), buch: () => ({ was: '', seiten: 0, blieb: '', ok: false, m: [] }), werk: () => ({ text: '', ok: false, m: [] }),
  ziele: () => ({ m: [] }), learning: () => ({ text: '', story: true, m: [] }), dank: () => ({ liste: [], m: [] }), journal: () => ({ gut: '', schlecht: '', text: '', m: [] }), fertig: () => ({}),
};
const eintraege = memo(() => { const g = {}; for (const z1 of Lager.alle('app_eintraege')) (g[z1.feld] ||= []).push(z1); for (const l of Object.values(g)) l.sort((a, b) => (a.tag < b.tag ? 1 : -1)); return g; });   // je Feld, neueste zuerst
const entwurf = new Map();   // Zeilen, in die noch nichts eingetragen wurde
const da = (tag, feldname) => Lager.hole('app_eintraege', { tag, feld: feldname })?.inhalt;
function zeile(tag, k) {
  const fest = Lager.hole('app_eintraege', { tag, feld: k }), s = `${ich()}|${tag}|${k}`;
  if (fest) return fest;
  if (!entwurf.has(s)) {
    const letzte = eintraege()[k]?.[0], inhalt = LEER[k]();
    if (k === 'buch') inhalt.was = eintraege().buch?.find((x) => x.inhalt.was)?.inhalt.was || '';   // das Buch von gestern steht schon da
    entwurf.set(s, { konto: ich(), tag, feld: k, inhalt, nur_ich: k === 'journal' || !!letzte?.nur_ich });
  }
  return entwurf.get(s);
}
const eintrag = (tag, k) => zeile(tag, k).inhalt;
function merke(tag, k) { const x = zeile(tag, k); entwurf.delete(`${ich()}|${tag}|${k}`); Lager.sichere('app_eintraege', x); if (k !== 'fertig') nachtragen(); }
const start = memo(() => Object.values(eintraege()).map((l) => l.at(-1).tag).sort()[0] || null);   // erster Tag mit einem Eintrag

const zielFaecher = memo(() => { const m = new Map(); for (const x of Lager.alle('app_ziele')) { const k = `${x.art}|${x.ab}`; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } for (const l of m.values()) l.sort((a, b) => a.nr - b.nr); return m; });
const ziele_ = (art, ab) => zielFaecher().get(`${art}|${ab}`) || [];
const merkeZiel = (x) => { Lager.sichere('app_ziele', x); nachtragen(); };
let letzteNr = 0;
function neuesZiel(art, ab, text, extra) {
  letzteNr = Math.max(letzteNr + 1, +jetzt());
  const x = { id: crypto.randomUUID(), konto: ich(), art, ab, ...zielAus(text), ist: 0, ok: false, nr: letzteNr, von: null, nur_ich: art === 'tag' && !!zeile(ab, 'ziele').nur_ich, geloescht: false, ...extra };
  if (art === 'tag' && VERBUNDEN[x.einheit]) { const [k, was] = VERBUNDEN[x.einheit]; x.ist = da(ab, k)?.[was] || 0; }
  merkeZiel(x);
  return x;
}

/* Zeiträume. ab = wie in der Datenbank: Sonntag der Woche, Erster des Monats, 1. Januar.
   Wochen gehen Montag bis Sonntag. Über Neujahr beginnt die Woche am 1. Januar und zählt trotzdem ganz. */
const abFuer = (art, tag) => (art === 'tag' ? tag : art === 'woche' ? plusTage(tag, (7 - datum(tag).getDay()) % 7) : art === 'monat' ? `${tag.slice(0, 8)}01` : `${tag.slice(0, 5)}01-01`);
function raum(art, ab) {
  const jahr = ab.slice(0, 4), neujahr = `${jahr}-01-01`, montag = plusTage(ab, -6);
  const von = art === 'woche' ? (montag < neujahr ? neujahr : montag) : ab, bis = art === 'woche' ? ab : art === 'monat' ? alsTag(new Date(datum(ab).getFullYear(), datum(ab).getMonth() + 1, 0)) : `${jahr}-12-31`;
  const name = art === 'jahr' ? jahr : art === 'monat' ? monatName(ab) : von.slice(0, 7) === bis.slice(0, 7) ? (von === bis ? kurzDatum(von) : `${datum(von).getDate()}. bis ${kurzDatum(bis)}`) : `${kurzDatum(von)} bis ${kurzDatum(bis)}`;
  return { art, ab, von, bis, name, key: `${art}:${art === 'woche' ? ab : art === 'monat' ? ab.slice(0, 7) : jahr}` };
}
const nachbar = (x, n) => raum(x.art, x.art === 'woche' ? plusTage(x.ab, 7 * n) : x.art === 'monat' ? alsTag(new Date(datum(x.ab).getFullYear(), datum(x.ab).getMonth() + n, 1)) : `${Number(x.name) + n}-01-01`);
const tageIn = (x) => Array.from({ length: abstand(x.von, x.bis) + 1 }, (_, i) => plusTage(x.von, i));

/* Wochen-, Monats- und Jahresziele zählen von selbst mit: Seiten und Kilometer aus dem Report, „3-mal …“ aus Säulen und Tageszielen.
   x.ist ist dort nur, was man von Hand dazugeschrieben hat. */
const VERBUNDEN = { Seiten: ['buch', 'seiten'], km: ['sport', 'km'] };
const MAL = [[/\bgym\b|krafttraining/, (t) => da(t, 'sport')?.ok && (da(t, 'sport').art === 'Gym' || !!da(t, 'sport').gym)], [/sport/, (t) => da(t, 'sport')?.ok], [/theologie|bibel/, (t) => da(t, 'theo')?.ok], [/erschaffen/, (t) => da(t, 'werk')?.ok], [/\blesen\b|\bbuch/, (t) => da(t, 'buch')?.ok]];
const mitgezaehlt = memo((art, ab, einheit, text) => {
  const tage = tageIn(raum(art, ab)).filter((t) => t <= heute_()), v = VERBUNDEN[einheit];
  if (v) return tage.reduce((s, t) => s + (da(t, v[0])?.[v[1]] || 0), 0);
  if (einheit !== 'mal') return 0;
  const k = kern(text), regel = MAL.find(([m]) => m.test(k))?.[1] || ((t) => ziele_('tag', t).some((x) => kern(x.text) === k && anteil(x) === 1));
  return tage.filter(regel).length;
});
const istVon = (x) => (x.art === 'tag' || !x.soll ? x.ist : Math.max(0, Math.round((x.ist + mitgezaehlt(x.art, x.ab, x.einheit, x.text.replace(/,/g, ' '))) * 10) / 10));
const anteil = (x) => (x.soll ? Math.min(1, istVon(x) / x.soll) : x.ok ? 1 : 0);
const geschafft = (l) => l.filter((x) => anteil(x) === 1).length;
const schnitt = (l) => (l.length ? l.reduce((a, x) => a + anteil(x), 0) / l.length : 0);

/* ---------- Punkte, Level und Flamme ---------- */
// Säulen und Tagesziele zählen am Ende des Reports, Wochen- und Monatsziele mit dem Stempel. Mengen anteilig, je Zeitraum die ersten drei Ziele.
const summeZiele = (l, wert) => l.slice(0, 3).reduce((a, x) => a + Math.round(anteil(x) * wert), 0);
const ertrag = (tag) => [['Säulen', ['sport', 'theo', 'buch', 'werk'].filter((k) => da(tag, k)?.ok).length * WERT.grund, 'sport'], ['Tagesziele', summeZiele(ziele_('tag', tag), WERT.tag), 'ziele']].filter(([, p]) => p);
const summe = (l) => l.reduce((a, [, p]) => a + p, 0);
const reihe_ = (tag) => SAEULEN.map(([k]) => (k === 'ziele' ? schnitt(ziele_('tag', tag)) : da(tag, k)?.ok ? 1 : 0));
const istFertig = (tag) => !!da(tag, 'fertig')?.am;
const punkte = memo(() => (eintraege().fertig || []).reduce((s, x) => s + (x.inhalt.punkte || 0), 0) + Lager.alle('app_bogen').reduce((s, x) => s + (x.feld === 'stempel' ? x.inhalt.punkte || 0 : 0), 0));
// Die Flamme brennt, solange der letzte Report noch an den offenen Tag anschließt
const flammeAus = (letzter, serie) => (letzter && letzter >= plusTage(reportTag(), -1) ? serie : 0);
function flamme() { const l = (eintraege().fertig || []).map((x) => x.tag); let n = 0; while (n < l.length && l[n] === plusTage(l[0], -n)) n++; return flammeAus(l[0], n); }
// Wird an einem offenen Tag noch etwas geändert, ziehen Punkte und Stempel nach
function nachtragen() {
  for (const tag of [heute_(), gestern_()]) {
    const f = da(tag, 'fertig');
    if (!f?.am || !aenderbar(tag)) continue;
    const p = summe(ertrag(tag)), wie = reihe_(tag);
    if (p !== f.punkte || String(wie) !== String(f.wie)) { f.punkte = p; f.wie = wie; merke(tag, 'fertig'); }
  }
  stempelNachtragen();
}
// Seiten und Kilometer trägt man nur einmal ein: sie gelten für die Säule und für alle Tagesziele mit dieser Einheit
function eintragen(tag, einheit, wert) {
  const [k, was] = VERBUNDEN[einheit], i = eintrag(tag, k);
  i[was] = wert;
  if (k === 'buch') i.ok = wert > 0 || !!i.blieb.trim() || i.m.length > 0; else if (wert > 0) { i.ok = true; i.art ||= 'Laufen'; }
  merke(tag, k);
  for (const x of ziele_('tag', tag)) if (x.einheit === einheit && x.ist !== wert) { x.ist = wert; merkeZiel(x); }
}

/* ---------- Gym-App ---------- */
const trainingTage = memo(() => { const m = new Map(); for (const t of Lager.alle('app_trainings')) m.set(t.tag, [...(m.get(t.tag) || []), [t.inhalt.name, t.inhalt.minuten && mehr(t.inhalt.minuten, 'Minute', 'Minuten')].filter(Boolean).join(', ')]); return m; });
const trainings = (tag) => (trainingTage().get(tag) || []).join(' und ');
// Was laut Gym-App an diesem Tag dran ist, samt Verlegtem. von = ursprünglicher Tag
function geplant(tag) {
  const plan = Lager.hole('app_gym', {})?.inhalt.plan || [], verlegt = Lager.alle('app_verlegt').filter((v) => v.auf);
  return [...plan.filter((p) => p.tage?.includes(datum(tag).getDay()) && !verlegt.some((v) => v.tag === tag && v.plan === p.name)).map((p) => ({ name: p.name, von: tag })), ...verlegt.filter((v) => v.auf === tag).map((v) => ({ name: v.plan, von: v.tag }))];
}
function verlege(p, auf) { const v = Lager.hole('app_verlegt', { tag: p.von, plan: p.name }) || { tag: p.von, plan: p.name }; v.auf = auf === p.von ? null : auf; Lager.sichere('app_verlegt', v); }
function verlegen(p, jetztAm, danach) {
  const tage = Array.from({ length: 7 }, (_, i) => plusTage(heute_(), i)).filter((t) => t !== jetztAm);
  const zu = blatt(`${p.name} verlegen`, h('div', { class: 'gruppe', style: farbe('sport') }, tage.map((t) => { const schon = geplant(t).map((x) => x.name).join(', '); return h('button', { type: 'button', class: 'reihe', onclick: () => { verlege(p, t); zu(); hinweis(`${p.name} ist jetzt am ${wochentag(t)}.`); danach?.(); } }, h('span', { class: 'mitte' }, t === heute_() ? 'Heute' : wochentag(t), h('small', null, schon ? `Schon geplant: ${schon}` : kurzDatum(t))), z('rechts', 'pfeil')); })));
}
// Fertige Trainings landen von selbst im Tag, auch wenn Grow an dem Tag nie offen war. Punkte gibt es dafür nur mit Report.
// Wer die Säule danach bewusst wegtippt, dem wird sie nicht wieder gesetzt.
function gymHolen() {
  const seit = start() || heute_();   // wer neu ist, fängt heute an und nicht mit einem verpassten Gestern
  for (const tag of new Set([...trainingTage().keys(), ...(eintraege().sport || []).filter((x) => x.inhalt.gym).map((x) => x.tag)])) {
    if (tag < seit || tag > heute_()) continue;
    const t = trainings(tag), alt = da(tag, 'sport');
    if ((alt?.gym || '') === t || (!t && !alt)) continue;
    const i = eintrag(tag, 'sport');
    i.gym = t;
    if (t && !i.art && !i.gymAb) { i.art = 'Gym'; i.ok = true; }
    merke(tag, 'sport');
  }
}

/* ---------- Leute, Bilder und Videos ---------- */
const TOENE = ['buch', 'theo', 'sport', 'werk', 'woche', 'jahr', 'monat', 'ziele'];
const andere = () => Lager.leute().filter((p) => p.id !== ich());   // meine Freunde, mehr Leute kennt die App nicht
const tonVon = (id) => (id ? TOENE[parseInt(id.slice(0, 8), 16) % 7] : 'ziele');   // fest je Person, egal wer dazukommt
function wer(id) {
  const p = Lager.leute().find((x) => x.id === id), eigen = id === ich();
  if (!p) return { id, name: eigen ? Konto.wer().name : 'Ehemalig', bild: null, ton: eigen ? 'ziele' : tonVon(id), punkte: 0, flamme: 0 };
  return { ...p, ton: eigen ? 'ziele' : tonVon(id), punkte: eigen ? punkte() : Number(p.punkte || 0), flamme: eigen ? flamme() : flammeAus(p.letzter, p.serie) };
}
function quelle(n, pfad, wennNicht) {
  const u = Lager.mediumUrl(pfad), setz = (x) => { n.src = n.tagName === 'VIDEO' && !n.autoplay ? `${x}#t=0.001` : x; };   // ohne den Zusatz zeigt das iPhone vor dem Abspielen nur Schwarz
  if (typeof u === 'string') { setz(u); return n; }
  n.classList.add('laedt');
  u.then((x) => { n.classList.remove('laedt'); if (x) setz(x); else wennNicht?.(); });
  return n;
}
const muenze = (f) => { const n = h('span', { class: 'muenze', style: `--ton:var(--f-${f.ton})` }), buchstabe = () => setze(n, (f.name || '?')[0].toUpperCase()); if (f.vorschau) setze(n, h('img', { src: f.vorschau, alt: '' })); else if (f.bild) setze(n, quelle(h('img', { alt: '' }), f.bild, buchstabe)); else buchstabe(); return n; };
const istFilm = (d) => d.type.startsWith('video/') || (!d.type && /\.(mov|mp4|m4v|webm)$/i.test(d.name));
async function ladeMedium(datei, kante = 1280, quadrat = false) {
  if (istFilm(datei)) return { art: 'video', ...await Film.vorbereiten(datei, { signal: filmArbeit?.ab.signal, laut: (p) => { filmArbeit.stand = p; filmZeig(); } }) };
  const url = URL.createObjectURL(datei);
  try {
    const b = new Image(); b.src = url; await b.decode();
    const w = b.naturalWidth, g = b.naturalHeight, c = document.createElement('canvas'), k = Math.min(w, g), f = Math.min(1, kante / (quadrat ? k : Math.max(w, g)));
    c.width = Math.round((quadrat ? k : w) * f); c.height = Math.round((quadrat ? k : g) * f);
    c.getContext('2d').drawImage(b, quadrat ? (w - k) / 2 : 0, quadrat ? (g - k) / 2 : 0, quadrat ? k : w, quadrat ? k : g, 0, 0, c.width, c.height);
    return { art: 'bild', blob: await new Promise((gut) => c.toBlob(gut, 'image/jpeg', 0.84)), typ: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}
const FEHLER = { lang: 'Das Video ist länger als eine halbe Stunde. Teil es in zwei auf.', gross: 'Dieses Gerät kann das Video nicht verkleinern, und so ist es zu groß. Nimm ein kürzeres.', film: 'Das Video wurde nicht fertig. Lass Grow dabei offen und versuch es noch mal.' };
/* Lange Videos werden auf dem Handy erst kleiner gemacht (film.js). Das dauert, darum läuft immer nur eins, und jedes Bilderfeld zeigt den Stand. */
let filmArbeit = null;
const filmZeig = () => handy.querySelectorAll('.filmstand').forEach((n) => { n.textContent = `${Math.round(filmArbeit.stand * 100)} %`; n.parentNode.style.setProperty('--a', filmArbeit.stand); });
const filmFelder = () => handy.querySelectorAll('.medienfeld').forEach((n) => n.malen?.());
const filmWarten = () => !!filmArbeit && (hinweis('Das Video ist noch nicht fertig. Einen Moment noch.'), true);
const dateiwahl = (art, nimm, opt) => h('input', { type: 'file', accept: art, class: 'versteckt', onchange: async (e) => {
  const d = e.target.files[0], film = d && istFilm(d);
  e.target.value = '';
  if (!d || (film && filmWarten())) return;
  handy.querySelector('.hinweis')?.remove();
  if (film) { filmArbeit = { ab: new AbortController(), stand: 0 }; filmFelder(); }
  try { await nimm(await ladeMedium(d, ...(opt || []))); } catch (x) { if (x.message !== 'abbruch') hinweis(FEHLER[x.message] || 'Diese Datei lässt sich nicht öffnen. Nimm ein anderes Bild oder Video.'); }
  if (film) { filmArbeit = null; filmFelder(); }
} });
const medium = (m) => { const n = m.art === 'video' ? h('video', { class: 'medium', controls: true, playsinline: true, preload: 'metadata' }) : h('img', { class: 'medium', alt: 'Bild zum Eintrag' }); return quelle(n, m.pfad, () => n.replaceWith(h('p', { class: 'medium fehlt' }, m.art === 'video' ? 'Das Video lädt noch.' : 'Das Bild lädt noch.'))); };
// Solange ein Video noch hochlädt, steht es darunter: Vorher können Freunde es nicht sehen
function hochLaeuft(l) {
  const offen = () => l.filter((m) => m.art === 'video').map((m) => Lager.hochStand(m.pfad)).filter((x) => x !== null);
  if (!offen().length) return null;
  const n = h('p', { class: 'klein hochlauf', role: 'status' }), malen = () => { const x = offen(); if (x.length) n.textContent = `Video lädt hoch, ${Math.round(Math.min(...x) * 100)} %. Lass Grow so lange offen.`; else n.remove(); };
  let weg = 0;
  const uhr = setInterval(() => { if (n.isConnected) { weg = 0; malen(); } else if (++weg > 3) clearInterval(uhr); }, 700);
  malen();
  return n;
}
const medien = (l) => l?.length > 0 && [h('div', { class: `medien${l.length > 1 ? ' viele' : ''}` }, l.map(medium)), hochLaeuft(l)];
// Knopf „Bild oder Video“ und Vorschau, bis zu vier Stück je Eintrag. ordner() sagt, wer es sehen darf.
// woher = die Liste, oder eine Funktion, die sie holt: Ein Video braucht Minuten, bis dahin kann die Zeile neu geladen sein.
const medienFeld = (woher, nach, ordner, weg = (m) => Lager.wegMit(m.pfad)) => {
  const liste_ = typeof woher === 'function' ? woher : () => woher, ort = h('div', { class: 'medienfeld' });
  ort.malen = () => { const l = liste_(); setze(ort,
    l.length > 0 && [h('div', { class: `medien${l.length > 1 ? ' viele' : ''}` }, l.map((m) => h('div', { class: 'vorschau' }, medium(m), h('button', { type: 'button', class: 'rund', 'aria-label': 'Entfernen', onclick: () => { l.splice(l.indexOf(m), 1); weg(m); ort.malen(); nach?.(); } }, z('zu'))))), hochLaeuft(l)],
    filmArbeit ? h('div', { class: 'dazu arbeitet', style: `--a:${filmArbeit.stand}` }, h('span', { class: 'mitte' }, 'Video wird vorbereitet', h('small', null, 'Lass Grow so lange offen')), h('span', { class: 'zahl filmstand' }, `${Math.round(filmArbeit.stand * 100)} %`), h('button', { type: 'button', class: 'rund', 'aria-label': 'Video abbrechen', onclick: () => filmArbeit?.ab.abort() }, z('zu')))
      : l.length < 4 && h('label', { class: 'dazu' }, z('bild'), l.length ? 'Noch eins' : 'Bild oder Video', dateiwahl('image/*,video/*', async (m) => { const pfad = await Lager.neuesMedium(m.blob, m.typ, ordner()); if (ort.zu) { Lager.wegMit(pfad); return; } liste_().push({ art: m.art, pfad }); ort.malen(); nach?.(); }))); };
  ort.malen();
  return ort;
};
const tagMedien = (tag, k, nach) => medienFeld(() => eintrag(tag, k).m, () => { nach?.(); merke(tag, k); }, () => (zeile(tag, k).nur_ich ? 'privat' : 'alle'));
// Bilder in einem Blatt: Erst „Sichern“ macht Änderungen fest. Wer das Blatt schließt, hat alles wie vorher.
function medienEntwurf(alt, ordner) {
  const l = alt.map((m) => ({ ...m })), raus = [], war = new Set(alt.map((m) => m.pfad)), ort = medienFeld(l, null, ordner, (m) => raus.push(m));
  const schluss = (weg) => { if (ort.zu) return; ort.zu = true; weg.forEach((m) => Lager.wegMit(m.pfad)); };
  return { l, ort, raus: (m) => raus.push(m), fest: () => schluss(raus), zurueck: () => { filmArbeit?.ab.abort(); schluss([...l, ...raus].filter((m) => !war.has(m.pfad))); } };
}

/* ---------- Bearbeiten und löschen: Alles, was man selbst angelegt hat, trägt einen Stift. Dahinter kann man es ändern oder löschen ---------- */
const stift = (titel, tun) => h('button', { type: 'button', class: 'rund bearbeiten', 'aria-label': `${titel} bearbeiten`, onclick: tun }, z('stift'));
// Unten im Blatt. Ohne Weg zurück fragt der Knopf einmal nach
const loeschKnopf = (text, tun, sofort) => { const b = h('button', { type: 'button', class: 'textknopf rot loeschen', onclick: () => { if (sofort || b.dataset.sicher) { tun(); return; } b.dataset.sicher = 1; b.textContent = 'Wirklich löschen?'; } }, text); return b; };
// Blatt mit einem Textfeld. sichern(text) kommt nur, wenn etwas dasteht. loeschen = [Text, tun, sofort]
function textBlatt(titel, name, wert, { platz, gross, max = 120, info, dazu, leer = 'Schreib etwas hinein.', loeschen }, sichern) {
  let text = wert;
  const unten = info && h('p', { class: 'leise klein', style: 'padding:8px 4px 0' }, info(wert)), los = () => { if (!text.trim()) { hinweis(leer); return; } zu(); sichern(text.trim().slice(0, max)); };
  const f = feld(name, wert, (w) => { text = w; if (unten) unten.textContent = info(w); }, { platz, gross, max });
  if (!gross) f.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); los(); } });
  const zu = blatt(titel, [f, unten, dazu, h('button', { type: 'button', class: 'haupt', style: 'margin-top:16px', onclick: los }, 'Sichern'), loeschen && loeschKnopf(loeschen[0], () => { zu(); loeschen[1](); }, loeschen[2])]);
}

/* ---------- Ziele als Reihen ---------- */
/* Ohne Menge zum Abhaken, mit Menge zum Eintragen: Ring und Strich zeigen den Anteil. */
function zielReihe(x, nach) {
  if (!x.soll) { const b = h('button', { type: 'button', class: 'reihe', 'aria-pressed': String(!!x.ok), onclick: () => { x.ok = !x.ok; b.setAttribute('aria-pressed', String(x.ok)); merkeZiel(x); nach?.(); } }, h('span', { class: 'haken' }, z('haken')), h('span', { class: 'mitte' }, x.text)); return b; }
  const ring = h('button', { type: 'button', class: 'haken menge' }, z('haken')), text = h('small'), strich = h('i'), eingabe = h('input', { inputmode: 'decimal', enterkeyhint: 'done', 'aria-label': `${x.text}: geschafft`, maxlength: 7, onfocus: () => eingabe.select(), onkeydown: (e) => { if (e.key === 'Enter') eingabe.blur(); } });
  const r = h('div', { class: 'reihe' }, ring, h('div', { class: 'mitte' }, x.text, h('span', { class: 'strich' }, strich), text), h('label', { class: 'wert' }, eingabe));
  const malen = (auchFeld) => { const a = anteil(x), ist = istVon(x); r.style.setProperty('--a', a); ring.classList.toggle('an', a === 1); ring.setAttribute('aria-label', a === 1 ? `${x.text}: zurücksetzen` : `${x.text}: ganz geschafft`); text.textContent = `${zahl(ist)} von ${zahl(x.soll)} ${x.einheit}`; if (auchFeld) eingabe.value = ist ? zahl(ist).replace(/\./g, '') : ''; eingabe.placeholder = '0'; };
  const setzeWert = (w, auchFeld) => { if (x.art === 'tag' && VERBUNDEN[x.einheit]) eintragen(x.ab, x.einheit, w); else { x.ist = x.art === 'tag' ? w : Math.round((w - (istVon({ ...x, ist: 0 }))) * 10) / 10; merkeZiel(x); } malen(auchFeld); nach?.(); };
  ring.onclick = () => setzeWert(anteil(x) === 1 ? 0 : x.soll, true);
  eingabe.addEventListener('input', () => setzeWert(leseZahl(eingabe.value), false));
  malen(true);
  r.malen = () => malen(document.activeElement !== eingabe);
  return r;
}
/* Liste, zu der man unten etwas dazuschreibt. reihen = Elemente, neu(text) legt an und gibt das neue Element zurück */
const liste = (reihen, platzhalter, neu, erkenne = true) => { const g = h('div', { class: 'gruppe' }), unten = neuReihe(platzhalter, (t) => unten.before(neu(t)), erkenne); g.append(...reihen, unten); return g; };
// Ziel löschen: Die Reihe verschwindet sofort, kurz steht „Rückgängig“ da und bringt sie an dieselbe Stelle zurück
function zielWeg(x, r, nach) {
  const g = r.parentNode, davor = r.nextSibling;
  r.remove(); x.geloescht = true; merkeZiel(x); nach?.();
  hinweis('Ziel gelöscht', 'Rückgängig', () => { x.geloescht = false; merkeZiel(x); if (g.isConnected) g.insertBefore(r, davor?.parentNode === g ? davor : g.lastElementChild); else veraltet = true; nach?.(); neuZeichnen(); });
}
// Aus „10 Seiten lesen“ darf „20 Seiten lesen“ oder „Oma anrufen“ werden. Was schon geschafft ist, bleibt, solange es dazu passt
function zielBlatt(x, r, nach, neu) {
  const erkannt = (t) => { const n = zielAus(t); return n.soll ? `${zahl(n.soll)} ${n.einheit} erkannt, mit Teilpunkten` : 'Ohne Zahl hakst du es einfach ab'; };
  textBlatt('Ziel bearbeiten', 'Ziel', x.text, { info: erkannt, leer: 'Schreib ein Ziel hinein.', loeschen: ['Ziel löschen', () => zielWeg(x, r, nach), true] }, (t) => {
    const n = zielAus(t), voll = anteil(x) === 1, v = x.art === 'tag' && VERBUNDEN[n.einheit];
    if (n.soll && n.einheit !== x.einheit) x.ist = v ? da(x.ab, v[0])?.[v[1]] || 0 : voll ? n.soll : 0;
    if (!n.soll) { x.ok = voll; x.ist = 0; }
    Object.assign(x, n); merkeZiel(x);
    if (r.isConnected) r.replaceWith(neu(x)); else veraltet = true;
    nach?.(); neuZeichnen();
  });
}
function zielListe(art, ab, platz, nach) {
  const reihe = (x) => { const r = zielReihe(x, alle), w = h('div', { class: 'mitstift' }, r, stift(x.text, () => zielBlatt(x, w, alle, reihe))); w.malen = r.malen; return w; };
  const g = liste([], platz, (t) => { const r = reihe(neuesZiel(art, ab, t)); setTimeout(() => nach?.()); return r; }), alle = () => { for (const r of g.children) r.malen?.(); nach?.(); };
  g.prepend(...ziele_(art, ab).map(reihe));
  return g;
}
function planListe(art, ab, platz, nach) {
  const r = (x) => { const n = h('div', { class: 'reihe' }, h('span', { class: 'mitte' }, x.text, (x.soll || x.von) && h('small', null, x.soll ? `Ziel: ${zahl(x.soll)} ${x.einheit}` : x.von)), stift(x.text, () => zielBlatt(x, n, nach, r))); return n; };
  return liste(ziele_(art, ab).map(r), platz, (t) => { const n = r(neuesZiel(art, ab, t)); setTimeout(() => nach?.()); return n; });
}

const sichtKnopf = (tag, k) => {
  const malen = () => { const zu = zeile(tag, k).nur_ich; setze(b, z(zu ? 'schloss' : 'leute'), zu ? 'Nur ich' : 'Freunde'); b.setAttribute('aria-label', zu ? 'Nur du siehst das. Tippen zum Teilen' : 'Freunde sehen das. Tippen, damit nur du es siehst'); };
  const b = h('button', { type: 'button', class: 'sicht', onclick: () => {
    const x = zeile(tag, k); x.nur_ich = !x.nur_ich;
    for (const m of x.inhalt.m || []) m.pfad = Lager.umziehen(m.pfad, x.nur_ich ? 'privat' : 'alle');
    if (k === 'ziele') for (const y of ziele_('tag', tag)) { y.nur_ich = x.nur_ich; merkeZiel(y); }
    merke(tag, k); malen();
  } });
  malen();
  return b;
};

/* ---------- Heute ---------- */
// Was noch offen ist, als kleine Schilder auf einer Karte. l = [[Text, Farbe]]
const offenes = (titel, l) => l.length > 0 && h('div', { class: 'offenes' }, h('small', null, titel), h('div', null, l.slice(0, 5).map(([t, k]) => h('span', { style: farbe(k) }, h('i', { class: 'punkt' }), h('b', null, t))), l.length > 5 && h('span', null, `und ${l.length - 5} mehr`)));
const offenAm = (tag) => [...SAEULEN.filter(([k], i) => k !== 'ziele' && !reihe_(tag)[i]).map(([k, name]) => [name, k]), ...ziele_('tag', tag).filter((x) => anteil(x) < 1).map((x) => [x.text, 'ziele'])];
const reportKarte = (titel, text, knopf, a, mitte) => h('section', { class: 'karte abend' }, himmel(0.1 + a * 0.9), maeander(a), h('div', null, h('h2', null, titel), h('p', null, text)), mitte, knopf && h('button', { type: 'button', class: 'haupt', onclick: report }, knopf));
const reportStand = (tag) => { const m = Lager.gemerkt('report'); return m?.tag === tag ? m : null; };
// Steht auf dem Heute-Tab, und unter Ziele, wenn dort auch ein Rückblick wartet. offen = der Report ist gerade dran
function abendKarte() {
  const d = heute_(), gestern = gestern_(), acht = nachAcht();
  const offen = !istFertig(reportTag()) && (acht || (start() && gestern >= start())), stand = reportStand(reportTag()), a = stand ? stand.schritt / 5 : 0;
  const bis = () => { const m = 1200 - jetzt().getHours() * 60 - jetzt().getMinutes(); return [Math.floor(m / 60) && mehr(Math.floor(m / 60), 'Stunde', 'Stunden'), m % 60 && mehr(m % 60, 'Minute', 'Minuten')].filter(Boolean).join(' und '); };
  const karte = acht && istFertig(d) ? reportKarte(`${wochentag(d)} ist geschrieben`, 'Weiter geht es morgen um 20 Uhr. Bis dahin kannst du noch etwas ändern.', 'Noch mal öffnen', 1)
    : acht ? reportKarte('Abendreport', stand ? `Du bist bei Schritt ${stand.schritt + 1} von 5.` : `15 Minuten. Tag durchgehen, danach Ziele für ${wochentag(plusTage(d, 1))}.`, stand ? 'Weitermachen' : 'Beginnen', a)
      : offen ? reportKarte(`${wochentag(gestern)} fehlt noch`, `Du kannst ihn bis heute 20 Uhr nachholen. Danach ist er zu${flamme() ? ' und deine Flamme aus' : ''}.`, stand ? 'Weitermachen' : `${wochentag(gestern)} nachholen`, a, offenes(`Am ${wochentag(gestern)} nicht gemacht`, offenAm(gestern)))
        : h('section', { class: 'karte flach' }, h('div', null, h('h2', null, 'Abendreport'), h('p', null, `Öffnet um 20 Uhr, in ${bis()}. Säulen und Ziele kannst du jetzt schon abhaken.`), istFertig(gestern) && h('button', { type: 'button', class: 'textknopf', style: 'margin-top:10px', onclick: report }, `${wochentag(gestern)} noch mal öffnen`)));
  return { offen, karte };
}
function heute() {
  const d = heute_(), l = () => ziele_('tag', d), zaehler = h('span');
  let voll = reihe_(d).every((x) => x === 1);
  const neu = () => { const w = reihe_(d), ganz = w.every((x) => x === 1); t.stelle(w); zaehler.textContent = `${geschafft(l())} von ${l().length}`; if (ganz && !voll) laub(); voll = ganz; };
  const t = tempel(reihe_(d), wochentag(d), (k) => { if (k === 'ziele') { ziel.scrollIntoView({ behavior: ruhig ? 'auto' : 'smooth', block: 'center' }); return; } const i = eintrag(d, k); i.ok = !i.ok; if (k === 'sport') i.gymAb = !i.ok; merke(d, k); neu(); });
  const ziel = h('div', { style: 'margin-top:30px' }, h('section', { class: 'abschnitt', style: `margin:0;${farbe('ziele')}` }, h('header', null, h('h2', null, 'Ziele'), h('div', { class: 'rechtsoben' }, zaehler)), zielListe('tag', d, 'Noch ein Ziel, z. B. 5 km laufen', neu)));
  neu();
  const { offen, karte } = abendKarte();
  const plan = !trainings(d) && geplant(d);
  return [
    h('div', { class: `tageslicht ${nachAcht() ? 'abends' : ''}`, 'aria-hidden': 'true' }),
    h('header', { class: 'kopf' }, h('div', null, h('p', null, `${wochentag(d)}, ${kurzDatum(d)}`), h('h1', null, 'Heute')), h('button', { type: 'button', 'aria-label': `${flamme()} Tage Flamme`, onclick: () => geh('profil') }, flammeZahl(flamme(), 1.05))),
    rueckKarten(),
    offen ? [karte, t] : [t, karte],   // was gerade dran ist, steht oben
    plan?.length > 0 && h('div', { class: 'gruppe', style: `margin-top:26px;${farbe('sport')}` }, plan.map((p) => h('div', { class: 'reihe' }, h('i', { class: 'punkt' }), h('span', { class: 'mitte' }, p.name, h('small', null, p.von === d ? 'Heute in der Gym-App geplant' : `Von ${wochentag(p.von)} hierher verlegt`)), h('button', { type: 'button', class: 'sicht', onclick: () => verlegen(p, d, () => zeige(true)) }, 'Verlegen')))),
    ziel,
  ];
}

/* ---------- Ziele ---------- */
function ziele() {
  const d = heute_(), morgen = plusTage(d, 1), sonntag = abFuer('woche', d), offen = offeneRueck(), abend = offen.length > 0 && abendKarte();
  // Die Ziele von heute stehen auch auf „Heute“, es sind dieselben. Seiten und km von heute zählen unten gleich mit.
  const bloecke = [], tagesBlock = () => {
    const l = () => ziele_('tag', d), n = h('span'), g = h('section', { class: 'abschnitt', style: farbe('ziele') }), neu = () => { n.textContent = `heute, ${geschafft(l())} von ${l().length}`; g.style.setProperty('--a', schnitt(l())); };
    g.append(h('header', null, h('h2', null, wochentag(d)), n), h('div', { class: 'strich dick' }, h('i')), zielListe('tag', d, 'Noch ein Ziel für heute', () => { neu(); for (const b of bloecke) b.malen(); }));
    neu();
    return g;
  };
  const block = (art, titel, info, platz) => {
    const x = raum(art, abFuer(art, d)), l = () => ziele_(art, x.ab), n = h('span'), strich = h('i'), v = bogen(x.key, 'vorsatz')?.text, g = h('section', { class: 'abschnitt', style: farbe(art) }), neu = () => { n.textContent = `${geschafft(l())} von ${l().length}`; g.style.setProperty('--a', schnitt(l())); }, danach = ziele_(art, nachbar(x, 1).ab), reihen = zielListe(art, x.ab, platz, neu);
    g.malen = () => { for (const r of reihen.children) r.malen?.(); neu(); }; bloecke.push(g);
    g.append(...sauber([h('header', null, h('h2', null, titel), h('div', { class: 'rechtsoben' }, n)),
      art !== 'woche' && h('button', { type: 'button', class: `vorsatz${v ? '' : ' leer'}`, onclick: () => vorsatzBlatt(x) }, h('small', null, 'Vorsatz'), v || 'Ein Satz, an den du dich halten willst'),
      h('div', { class: 'strich dick' }, strich), reihen, h('p', { class: 'leise klein', style: 'padding:8px 4px 0' }, info),
      danach.length > 0 && h('div', { class: 'danach' }, h('h3', null, art === 'woche' ? 'Nächste Woche' : art === 'monat' ? monatName(nachbar(x, 1).ab) : nachbar(x, 1).name), planListe(art, nachbar(x, 1).ab, 'Noch ein Ziel'))]));
    neu();
    return g;
  };
  const rest = abstand(d, raum('monat', abFuer('monat', d)).bis);
  return [
    h('header', { class: 'kopf' }, h('div', null, h('h1', null, 'Ziele'), h('p', { style: 'margin-top:4px' }, 'Mit Zahl gibt es Teilpunkte: „10 Seiten lesen“'))),
    rueckKarten(), abend?.offen && abend.karte,
    tagesBlock(),
    h('section', { class: 'abschnitt', style: farbe('ziele') }, h('header', null, h('h2', null, wochentag(morgen)), h('span', null, 'morgen')), planListe('tag', morgen, 'Ziel für morgen')),
    block('woche', 'Diese Woche', bogen(raum('woche', sonntag).key, 'stempel') ? 'Abgestempelt. Was du heute noch schaffst, zählt mit.' : 'Je 100 Punkte beim Rückblick am Sonntag.', 'z. B. 50 Seiten lesen'),
    block('monat', monatName(d), `Je 500 Punkte beim Rückblick am 1. ${rest ? `Noch ${mehr(rest, 'Tag', 'Tage')}.` : 'Heute ist der letzte Tag.'}`, 'z. B. 40 km laufen'),
    block('jahr', d.slice(0, 4), 'Jahresziele geben noch keine Punkte.', 'Ziel für das Jahr'),
    !offen.length && h('p', { class: 'leise klein mitteltext' }, sonntag === d && jetzt().getHours() < 12 ? 'Der Wochenrückblick öffnet heute um 12 Uhr' : `Nächster Rückblick: Sonntag, ${kurzDatum(sonntag === d ? plusTage(d, 7) : sonntag)}, ab 12 Uhr`),
  ];
}
function vorsatzBlatt(x) {
  let text = bogen(x.key, 'vorsatz')?.text || '';
  const zu = blatt(`Vorsatz für ${x.name}`, [feld('Ein Satz, der hängen bleibt', text, (w) => { text = w; }, { gross: 2 }), h('p', { class: 'leise klein', style: 'padding:10px 4px 16px' }, x.art === 'monat' ? 'Jeden Sonntag fragt dich die App, wie es läuft. Nur du siehst ihn.' : 'Jeden Monat fragt dich die App, wie es läuft. Nur du siehst ihn.'), h('button', { type: 'button', class: 'haupt', onclick: () => { bogenMerke(x.key, 'vorsatz', { text: text.trim() }); zu(); zeige(true); } }, 'Sichern'), text && loeschKnopf('Vorsatz löschen', () => { bogenMerke(x.key, 'vorsatz', { text: '' }); zu(); zeige(true); })]);
}

/* ---------- Ein Tag, von mir oder einem Freund ---------- */
const kategorie = (d) => { const s = d && d.wie.reduce((a, x) => a + x, 0); return !d?.fertig ? 'verpasst' : s > 4.999 ? 'perfekt' : s >= 3.4 ? 'gut' : 'schwach'; };
const sportText = (i) => { const min = i.minuten && mehr(zahl(i.minuten), 'Minute', 'Minuten'), km = i.km && `${zahl(i.km)} km`, t = { Gym: [i.gym ? `Gym, ${i.gym}` : 'Gym'], Laufen: ['Laufen', km, min], Spaziergang: ['Spaziergang', min, km], Anderes: [i.text || 'Anderer Sport', min] }[i.art] || (i.ok ? ['Gemacht'] : []); return [t.filter(Boolean).join(', '), i.art !== 'Gym' && i.gym && `Gym, ${i.gym}`]; };
// Was an einem Tag eingetragen wurde, null = nichts. Von Freunden kommt nur, was sie zeigen.
const tagDaten = memo((id, tag) => {
  const eigen = id === ich(), f = Lager.fremd(id, tag), i = (k) => (eigen ? da(tag, k) : f?.e[k]?.inhalt), zs = eigen ? ziele_('tag', tag) : f?.z || [], fertig = i('fertig');
  if (!fertig?.am && !zs.some((x) => anteil(x)) && !['sport', 'theo', 'buch', 'werk', 'learning', 'dank', 'journal'].some(i)) return zs.length ? { wie: [0, 0, 0, 0, 0], zs, leer: true, m: {}, fertig: false } : null;
  const wie = SAEULEN.map(([k], n) => (!eigen && fertig?.wie ? fertig.wie[n] : k === 'ziele' ? schnitt(zs) : i(k)?.ok ? 1 : 0)), t = i('theo'), b = i('buch'), j = i('journal'), werk = i('werk'), sport = i('sport');
  return {
    wie, zs, fertig: !!fertig?.am, sport: sport && sportText(sport), theo: t && [t.was && `${t.art}: ${t.was}`, t.blieb, !t.was && !t.blieb && t.ok && 'Gemacht'], buch: b && [b.ok && [b.was, b.seiten && mehr(zahl(b.seiten), 'Seite', 'Seiten')].filter(Boolean).join(', '), b.blieb, b.ok && !b.was && !b.seiten && !b.blieb && 'Gelesen'], werk: werk && (werk.text || (werk.ok && 'Gemacht')),
    learning: i('learning')?.text, dank: i('dank')?.liste, journal: j && [j.gut && `Gut: ${j.gut}`, j.schlecht && `Schlecht: ${j.schlecht}`, j.text], seiten: b?.seiten || 0, m: Object.fromEntries(['sport', 'theo', 'buch', 'werk', 'ziele', 'learning', 'dank', 'journal'].map((k) => [k, i(k)?.m || []])),
  };
});
const zielZeile = (x) => h('div', { class: 'reihe', style: `--a:${anteil(x)}` }, h('span', { class: `haken${anteil(x) === 1 ? ' an' : x.soll ? ' menge' : ''}` }, z('haken')), h('div', { class: 'mitte' }, x.text, x.soll && [h('span', { class: 'strich' }, h('i')), h('small', null, `${zahl(istVon(x))} von ${zahl(x.soll)} ${x.einheit}`)]));
function tagAnsicht(id, tag) {
  const d = tagDaten(id, tag), eigen = id === ich(), laeuft = aenderbar(tag), seit = eigen ? start() : wer(id).start;
  if (!d) return [h('div', { class: 'karte flach' }, h('div', null, h('h2', null, laeuft ? 'Noch nichts' : 'Kein Report'), h('p', null, laeuft ? `Für ${wochentag(tag)} steht noch nichts da.` : !seit || tag < seit ? 'Da ging es noch nicht los.' : `Für ${wochentag(tag)} wurde nichts eingetragen.`)))];
  const darf = eigen && (d.fertig || laeuft);   // Verpasste Tage bleiben leer, geschriebene kann man immer verbessern
  const block = (k, titel, texte, nur) => {
    const t = [texte].flat().filter(Boolean), m = d.m[k] || [], n = SAEULEN.findIndex(([s]) => s === k), versteckt = !eigen && n >= 0 && d.wie[n] === 1 && !t.length && !m.length;
    return h('div', { class: 'eintrag', style: farbe(k) }, h('div', null, h('i', { class: 'punkt' }), h('span', { class: 'mitte' }, titel), eigen && (nur ? h('span', { class: 'sicht' }, z('schloss'), 'Nur ich') : sichtKnopf(tag, k)), darf && stift(titel, () => eintragBlatt(tag, k, titel))), t.length || m.length ? t.map((x) => h('p', null, x)) : h('p', { class: 'leise' }, versteckt ? 'Gemacht, aber nicht geteilt' : laeuft && !d.fertig ? 'Noch nichts eingetragen' : 'Nichts eingetragen'), medien(m));
  };
  return [
    tempel(d.wie, wochentag(tag)),
    !d.fertig && !laeuft && h('p', { class: 'leise klein mitteltext' }, 'Abgehakt, aber ohne Report. Darum gab es keine Punkte.'),
    h('div', { class: 'gruppe', style: `margin-top:26px;${farbe('ziele')}` }, d.zs.length ? d.zs.map(zielZeile) : h('div', { class: 'reihe leise' }, 'Keine Ziele'), medien(d.m.ziele), darf && d.m.ziele.length > 0 && h('div', { class: 'reihe leise' }, h('span', { class: 'mitte' }, 'Bilder zu den Zielen'), stift('Bilder zu den Zielen', () => eintragBlatt(tag, 'ziele', 'Bilder zu den Zielen')))),
    h('div', { class: 'gruppe', style: 'margin-top:12px' }, block('learning', 'Bestes Learning', d.learning), block('sport', 'Sport', d.sport), block('theo', 'Theologie', d.theo), block('buch', 'Buch', d.buch), block('werk', 'Erschaffen', d.werk), block('dank', 'Dankbar', d.dank), eigen && block('journal', 'Journal', d.journal, true)),
  ];
}

/* Texte und Bilder kann man auch an alten Tagen ändern. Haken und Zahlen nicht: daran hängen Punkte, die gibt es nur bis zum nächsten Abend um 20 Uhr. */
const TEXTE = { theo: [['was', 'Was hast du gelesen, geschaut oder gehört?'], ['blieb', 'Was ist hängen geblieben?', 3]], buch: [['was', 'Welches Buch?'], ['blieb', 'Was ist hängen geblieben?', 3]], werk: [['text', 'Was ist entstanden?', 3]], learning: [['text', 'Was hast du gelernt?', 5]], journal: [['gut', 'Was lief gut?', 2], ['schlecht', 'Was lief schlecht?', 2], ['text', 'Und sonst?', 5]] };
function eintragBlatt(tag, k, titel) {
  const alt = da(tag, k) || LEER[k](), felder = k === 'sport' && alt.art === 'Anderes' ? [['text', 'Was hast du gemacht?']] : TEXTE[k] || [], neu = Object.fromEntries(felder.map(([f]) => [f, alt[f]]));
  let dank = k === 'dank' && alt.liste.join('\n');
  const b = medienEntwurf(alt.m, () => (zeile(tag, k).nur_ich ? 'privat' : 'alle')), voll = dank || alt.m.length || felder.some(([f]) => alt[f]);
  const fest = () => {
    const i = eintrag(tag, k);
    Object.assign(i, neu, { m: b.l }); if (k === 'dank') i.liste = dank.split('\n').map((x) => x.trim()).filter(Boolean);
    if (aenderbar(tag) && ['theo', 'buch', 'werk'].includes(k) && (b.l.length || (neu.blieb ?? neu.text).trim() || (k === 'theo' && neu.was.trim()))) i.ok = true;
    b.fest(); merke(tag, k); zu(); oben();
  };
  const zu = blatt(`${titel}, ${wochentag(tag)}`, [
    felder.map(([f, name, gross]) => feld(name, neu[f], (w) => { neu[f] = w; }, { gross })), k === 'dank' && feld('Je Zeile eine Sache', dank, (w) => { dank = w; }, { gross: 5 }), b.ort,
    k !== 'ziele' && !['learning', 'dank', 'journal'].includes(k) && h('p', { class: 'leise klein', style: 'padding:4px 4px 0' }, aenderbar(tag) ? 'Haken und Zahlen änderst du im Abendreport.' : 'Haken, Zahlen und Punkte bleiben, wie sie sind.'),
    h('button', { type: 'button', class: 'haupt', style: 'margin-top:16px', onclick: () => { if (!filmWarten()) fest(); } }, 'Sichern'),
    voll && loeschKnopf(felder.length || k === 'dank' ? 'Text und Bilder löschen' : 'Bilder löschen', () => { for (const f of Object.keys(neu)) neu[f] = ''; dank = ''; for (const m of b.l.splice(0)) b.raus(m); fest(); })], b.zurueck);
}

/* ---------- Freunde und Storys ---------- */
const storys = (id) => { const l = id === ich() ? Lager.alle('app_storys') : Lager.storys().filter((s) => s.konto === id); return l.filter((s) => jetzt() - new Date(s.am) < 864e5).sort((a, b) => new Date(a.am) - new Date(b.am)); };
const gesehen = () => Lager.gemerkt('gesehen') || [];
const vorWieLange = (am) => { const m = Math.max(0, Math.round((jetzt() - new Date(am)) / 6e4)); return m < 2 ? 'eben' : m < 60 ? `vor ${m} Minuten` : `vor ${mehr(Math.round(m / 60), 'Stunde', 'Stunden')}`; };
const levelKranz = (p) => { const k = kranz(p, h('b', { class: 'zahl' }, String(stufe(p).level))); k.classList.add('klein'); k.setAttribute('aria-label', `Level ${stufe(p).level}`); k.setAttribute('role', 'img'); return k; };
function freunde() {
  const alt = gesehen(), neu = (id) => storys(id).some((s) => !alt.includes(s.id)), leute = andere().map((p) => wer(p.id)).sort((a, b) => b.punkte - a.punkte), d = heute_();
  const kreis = (id) => { const f = wer(id), hat = storys(id).length > 0, eigen = id === ich(); return h('button', { type: 'button', class: 'kreis', 'aria-label': eigen ? (hat ? 'Deine Story ansehen' : 'Story hinzufügen') : `Story von ${f.name}`, onclick: () => (hat ? story(id) : storyNeu()) }, h('span', { class: `ring ${hat ? (neu(id) ? '' : 'gesehen') : 'ohne'}` }, muenze(f), eigen && !hat && h('span', { class: 'plus' }, z('plus'))), eigen ? 'Du' : f.name); };
  const karte = (f) => {
    const t = tagDaten(f.id, d), n = t ? geschafft(t.zs) : 0, leer = !t || t.wie.every((x) => !x);
    return h('button', { type: 'button', class: 'reihe freund', onclick: () => { const wo = { tag: d, fenster: 0 }; seite(() => freundSeite(f.id, wo)); } }, muenze(f), h('span', { class: 'mitte' }, h('span', { class: 'name' }, f.name, f.flamme > 0 && flammeZahl(f.flamme, 0.7)), h('small', { class: 'levelwort' }, `Level ${stufe(f.punkte).level}`), h('small', null, leer ? 'Heute noch nichts' : t.zs.length ? `Heute ${n} von ${t.zs.length} Zielen` : 'Heute schon etwas geschafft')), tempelchen(t?.wie), levelKranz(f.punkte));
  };
  return [
    h('header', { class: 'kopf' }, h('h1', null, 'Freunde'), h('button', { type: 'button', class: 'pille', onclick: freundeFinden }, z('plus'), 'Freunde finden')),
    Lager.anfragen('an_mich').length > 0 && h('div', { class: 'gruppe anfragen' }, Lager.anfragen('an_mich').map(anfrageKarte)),
    h('div', { class: 'kreise' }, [ich(), ...leute.map((f) => f.id).filter((id) => storys(id).length).sort((a, b) => neu(b) - neu(a))].map(kreis)),
    leute.length ? h('div', { class: 'gruppe' }, leute.map(karte)) : h('div', { class: 'karte flach' }, h('div', null, h('h2', null, 'Noch keine Freunde'), h('p', null, Lager.anfragen('von_mir').length ? `${mehr(Lager.anfragen('von_mir').length, 'Anfrage wartet', 'Anfragen warten')} auf Antwort.` : 'Tippe oben auf „Freunde finden“.'))),
  ];
}
/* Anfragen: Man sucht nach der genauen E-Mail-Adresse. Erst wenn die andere Person annimmt, sehen beide etwas voneinander. */
const FREUND = {
  info: 'Die Adresse, mit der die Person bei Grow angemeldet ist.', ok: 'Anfrage geschickt.', freunde: 'Ihr seid jetzt befreundet.', email: 'Die E-Mail-Adresse stimmt so nicht.',
  unbekannt: 'Mit dieser Adresse gibt es noch kein Konto. Stimmt sie, schick der Person unten den Einladungslink.', selbst: 'Das ist deine eigene Adresse.', schon: 'Ihr seid schon befreundet.', laeuft: 'Du hast schon gefragt. Die Antwort fehlt noch.',
  weg: 'Die Anfrage gibt es nicht mehr.', viele: 'Zu viele Versuche. Probier es morgen wieder.', netz: 'Dafür brauchst du Internet. Versuch es gleich noch mal.', sonst: 'Das hat nicht geklappt. Versuch es noch mal.',
};
const neuMalen = () => { veraltet = true; neuZeichnen(); };   // nach dem Warten nie direkt zeige(): das würde einen offenen Bogen wegwischen
function anfrageKarte(p) {
  const knopf = (text, ja) => { const b = h('button', { type: 'button', class: ja ? 'haupt' : 'haupt neben', onclick: async () => {
    n.inert = true; b.textContent = 'Einen Moment …';
    const s = await Lager.freund('antwort', { p_konto: p.konto, p_ja: ja });
    if (s === 'netz' || s === 'sonst') { n.inert = false; b.textContent = text; hinweis(FREUND[s]); return; }
    neuMalen(); hinweis(s === 'weg' ? FREUND.weg : ja ? `Du und ${p.name} seid jetzt befreundet.` : 'Anfrage abgelehnt.');
  } }, text); return b; };
  const n = h('div', { class: 'anfrage' }, h('div', { class: 'reihe' }, muenze({ name: p.name, ton: tonVon(p.konto) }), h('span', { class: 'mitte' }, h('b', null, p.name), ' möchte mit dir befreundet sein', h('small', null, p.email))), h('div', { class: 'zwei' }, knopf('Ablehnen', false), knopf('Annehmen', true)));
  return n;
}
function freundeFinden() {
  const text = h('p', { class: 'klein', role: 'status', style: 'padding:10px 4px 14px' }), ort = h('div'), knopf = h('button', { type: 'submit', class: 'haupt' }, 'Anfrage schicken');
  const sage = (s) => { text.textContent = FREUND[s]; const gut = ['info', 'ok', 'freunde'].includes(s); text.classList.toggle('rot', !gut); text.classList.toggle('leise', gut); };
  const i = h('input', { type: 'email', inputmode: 'email', placeholder: 'name@gmail.com', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', maxlength: 160, enterkeyhint: 'send', oninput: () => sage('info') });
  const malen = () => { const l = Lager.anfragen('von_mir'); setze(ort, l.length > 0 && abschnitt('Gesendet', null, h('div', { class: 'gruppe' }, l.map((p) => h('div', { class: 'reihe' }, h('span', { class: 'mitte' }, p.email, h('small', null, 'Wartet auf Antwort')), h('button', { type: 'button', class: 'sicht', onclick: async (e) => { e.target.disabled = true; const s = await Lager.freund('weg', { p_konto: p.konto }); if (s !== 'ok') sage(s); malen(); } }, 'Zurückziehen')))))); };
  const schicke = async (e) => {
    e.preventDefault();
    if (knopf.disabled) return;
    const email = i.value.replace(/\s/g, '');
    if (!/^[^@]+@[^@]+\.[^@]+$/.test(email)) { sage('email'); return; }
    knopf.disabled = true; knopf.textContent = 'Einen Moment …';
    const s = await Lager.freund('anfragen', { p_email: email });
    knopf.disabled = false; knopf.textContent = 'Anfrage schicken';
    if (s === 'ok' || s === 'freunde') i.value = '';
    sage(FREUND[s] ? s : 'sonst'); malen(); neuMalen();
  };
  /* Einladungslink. Der Schlüssel wird gleich beim Öffnen geholt: Safari lässt das Teilen nur direkt nach dem Antippen zu. */
  let link = null; const holeLink = () => Lager.einladung().then((c) => { link = c && `${new URL('./', location.href).href}#einladung=${c}`; }); holeLink();
  const teile = async (e) => {
    if (!link) { const b = e.currentTarget; b.disabled = true; await holeLink(); b.disabled = false; if (!link) { hinweis(FREUND.netz); return; } }
    if (navigator.share) { try { await navigator.share({ title: 'Grow', text: 'Komm zu Grow, unserem Abendreport:', url: link }); return; } catch (f) { if (f.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(link); hinweis('Link kopiert.'); } catch { prompt('Einladungslink zum Kopieren', link); }
  };
  const einladen = abschnitt('Noch nicht dabei?', null, h('p', { class: 'leise', style: 'padding:0 4px 12px' }, 'Mit dem Link kann man sich ein Konto anlegen. Er darf weitergeschickt werden.'), h('button', { type: 'button', class: 'haupt neben', style: 'margin:0', onclick: teile }, z('teilen'), 'Einladungslink teilen'));
  sage('info'); malen();
  blatt('Freunde finden', [h('form', { novalidate: true, onsubmit: schicke }, h('label', { class: 'feld' }, h('span', null, 'E-Mail-Adresse'), i), text, knopf), ort, einladen], () => zeige(true));
}
function freundEntfernen(f) {
  const text = h('p', { class: 'leise', style: 'padding:0 4px 16px' }, 'Ihr seht dann nichts mehr voneinander.'), knopf = h('button', { type: 'button', class: 'haupt', onclick: async () => {
    knopf.disabled = true; knopf.textContent = 'Einen Moment …';
    const s = await Lager.freund('weg', { p_konto: f.id });
    if (s !== 'ok') { knopf.disabled = false; knopf.textContent = 'Entfernen'; text.textContent = FREUND[s]; return; }
    zu(); zurueck_(); hinweis(`${f.name} ist entfernt.`);
  } }, 'Entfernen'), zu = blatt(`${f.name} entfernen?`, [text, knopf]);
}
const nichtMehr = (titel, text) => [h('div', { class: 'karte flach' }, h('div', null, h('h2', null, titel), h('p', null, text)))];
function freundSeite(id, wo) {
  if (!andere().some((p) => p.id === id)) return nichtMehr('Nicht mehr befreundet', 'Ihr seht nichts mehr voneinander.');
  const f = wer(id), ort = h('div'), { level, rest, kosten } = stufe(f.punkte), koerper = h('div');
  const malen = () => {
    const tage = [6, 5, 4, 3, 2, 1, 0].map((i) => plusTage(heute_(), -i - wo.fenster * 7)), blaettern = (n) => { wo.fenster += n; wo.tag = plusTage(heute_(), -wo.fenster * 7); malen(); hole(); };
    setze(ort,
      h('div', { class: 'tagkopf' }, h('button', { type: 'button', class: 'rund', 'aria-label': 'Woche davor', disabled: !f.start || tage[0] <= f.start, onclick: () => blaettern(1) }, z('links')), h('h2', null, tagName(wo.tag)), h('button', { type: 'button', class: 'rund', 'aria-label': 'Woche danach', disabled: !wo.fenster, onclick: () => blaettern(-1) }, z('rechts'))),
      h('div', { class: 'tage' }, tage.map((t) => h('button', { type: 'button', 'aria-pressed': String(t === wo.tag), 'aria-label': tagName(t), onclick: () => { wo.tag = t; malen(); } }, tempelchen(tagDaten(id, t)?.wie), wochentag(t).slice(0, 2)))),
      tagAnsicht(id, wo.tag));
  };
  const hole = () => { const bis = plusTage(heute_(), -wo.fenster * 7); Lager.ladeTage(id, plusTage(bis, -6), bis).then((anders) => { if (anders && ort.isConnected) malen(); }).catch(() => {}); };
  malen(); hole();
  if (f.gym_teilen) Lager.koerper(id).then((k) => setze(koerper, koerperKarten(id, gymWerte(k), k.form))).catch(() => {});
  else setze(koerper, h('p', { class: 'leise klein mitteltext', style: 'padding-top:26px' }, `${f.name} teilt keine Gym-Daten.`));
  return [h('div', { class: 'stand freundstand' }, kranz(f.punkte, h('span', { class: 'portraet' }, muenze(f))), h('h1', null, f.name), h('p', { class: 'levelzeile' }, h('b', { class: 'zahl' }, `Level ${level}`), `Noch ${mehr(kosten - rest, 'Punkt', 'Punkte')} bis Level ${level + 1}`), f.flamme > 0 && flammeZahl(f.flamme, 1.1)), ort, koerper, h('button', { type: 'button', class: 'textknopf rot entfernen', onclick: () => freundEntfernen(f) }, 'Aus Freunden entfernen')];
}
/* Fortschritt und Physik aus der Gym-App. Gerechnet wird in kraft.js, dieselbe Datei wie dort */
const meinKoerper = memo(() => ({ gewicht: Lager.alle('app_gewicht').sort((a, b) => (a.tag < b.tag ? -1 : 1)), form: Lager.alle('app_form').sort((a, b) => (a.monat < b.monat ? -1 : 1)), trainings: Lager.alle('app_trainings') }));
function gymWerte({ gewicht, trainings }) {
  const tr = Kraft.lies(trainings), wiegen = gewicht.map((g) => ({ t: +datum(g.tag), kg: Number(g.inhalt.kg) })).filter((w) => w.kg > 0), kg = wiegen.at(-1)?.kg;
  return { tr, kg, wiegen, kraft: Kraft.gesamtstaerke(tr, kg), sprints: Kraft.sprints(tr) };
}
const meineGymWerte = memo(() => gymWerte(meinKoerper()));
const mitPlus = (v, einheit) => { const r = Math.round(v * 10) / 10; return `${r > 0 ? '+' : r < 0 ? '−' : ''}${zahl(Math.abs(r))} ${einheit}`; };
const grosseZahl = (text) => { const [n, e] = text.split(' '); return h('b', { class: 'zahl riesig' }, n, h('small', null, e)); };
const tagText_ = (t) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' }), sek = (x) => `${x.toLocaleString('de-DE', { maximumFractionDigits: 2 })} s`;
// Eine Karte, drei Kurven zum Umschalten: Stärke über alle Übungen, Gewicht, Sprints
function fortschrittKarte(id, { kraft, wiegen, sprints }) {
  const arten = [kraft.length && 'Stärke', wiegen.length && 'Gewicht', sprints.length && 'Sprints'].filter(Boolean), ort = h('section', { class: 'fortschritt' });
  if (!arten.length) return null;
  const teil = (k, gross, satz, gut, punkte, name, format, lies, unten) => {
    const p = h('p', { class: gut ? 'besser' : null, 'aria-live': 'polite' }, satz);
    return [gross && grosseZahl(gross), p, punkte.length > 1 && kurve(`${id}|${k}`, punkte, { name, format, fein: unten ? 0.01 : 0.1, lies: (x) => { p.textContent = x ? `${tagText_(x.t)}: ${lies(x.v)}` : satz; p.classList.toggle('besser', !x && gut); } }), unten && punkte.length > 1 && h('p', { class: 'klein' }, unten)];
  };
  const bauen = {
    Stärke: () => {
      if (!kraft.some((p) => p.n)) return teil('kraft', '', 'Sobald eine Übung zum zweiten Mal drankommt, entsteht hier die Linie.', false, []);
      const l = kraft.at(-1), d = new Date(l.t), z = Kraft.zuwachs(kraft, +new Date(d.getFullYear(), d.getMonth(), 1), Infinity), gesamt = mitPlus(l.v, '%');
      return teil('kraft', z && !z.erster ? mitPlus(z.v, '%') : gesamt, z && !z.erster ? `im ${d.toLocaleDateString('de-DE', { month: 'long' })}, seit dem Start ${gesamt}` : 'seit dem ersten Training', (z && !z.erster ? z.v : l.v) >= 0.05, kraft, 'Stärke', (v) => mitPlus(v, '%'), (v) => `${mitPlus(v, '%')} seit dem Start`);
    },
    Gewicht: () => {
      const a = wiegen[0], l = wiegen.at(-1), d = Math.round((l.kg - a.kg) * 10) / 10;
      return teil('gewicht', `${zahl(l.kg)} kg`, wiegen.length < 2 ? 'Ab dem zweiten Wiegen entsteht hier die Linie.' : d ? `${zahl(Math.abs(d))} kg ${d > 0 ? 'mehr' : 'weniger'} als am ${tagText_(a.t)}` : `Gleich wie am ${tagText_(a.t)}`, false, wiegen.map((w) => ({ t: w.t, v: w.kg })), 'Gewicht', (v) => `${zahl(v)} kg`, (v) => `${zahl(v)} kg`);
    },
    Sprints: () => {
      const x = sprints.find((y) => y.id === S.sprint) || sprints[0], l = x.punkte, d = Math.round((l[0].v - l.at(-1).v) * 100) / 100;
      return [sprints.length > 1 && h('div', { class: 'strecken' }, auswahl(sprints.map((y) => y.name), x.name, (n) => { S.sprint = sprints.find((y) => y.name === n).id; malen(); })),
        teil(`sprint|${x.id}`, sek(l.at(-1).v), l.length < 2 ? `${x.name}. Ab dem zweiten Mal entsteht hier die Linie.` : `${x.name}, ${d ? `${sek(Math.abs(d))} ${d > 0 ? 'schneller' : 'langsamer'} als` : 'gleich schnell wie'} am ${tagText_(l[0].t)}`, d > 0, l, x.name, sek, sek, 'Je tiefer die Linie, desto schneller.')];
    },
  };
  const malen = () => { const k = arten.includes(S.kurve) ? S.kurve : arten[0]; setze(ort, arten.length > 1 && auswahl(arten, k, (n) => { S.kurve = n; malen(); }), bauen[k]()); };
  malen();
  return abschnitt('Fortschritt', null, ort);
}
const koerperKarten = (id, werte_, form) => [
  fortschrittKarte(id, werte_),
  form.length > 0 && abschnitt('Physik', h('span', null, mehr(form.length, 'Bild', 'Bilder')), h('div', { class: 'formbilder' }, [...form].reverse().map((f) => h('figure', null, medium({ art: 'bild', pfad: f.bild }), h('figcaption', null, `${monatName(f.monat)} ${f.monat.slice(0, 4)}`))))),
];
function storyNeu() {
  const b = medienEntwurf([], () => 'story'), m = b.l;
  let text = '';
  const zu = blatt('Neue Story', [b.ort, feld('Text', '', (x) => { text = x; }, { gross: 3, platz: 'Was willst du zeigen?' }), h('p', { class: 'leise klein', style: 'padding:10px 4px 16px' }, 'Deine Freunde sehen sie 24 Stunden.'), h('button', { type: 'button', class: 'haupt', onclick: () => { if (filmWarten()) return; if (!text.trim() && !m.length) { hinweis('Nimm ein Bild oder schreib etwas.'); return; } storyDazu('Story', text, m); b.fest(); zu(); zeige(true); } }, 'Teilen')], b.zurueck);
}
function storyBlatt(id) {
  const x = Lager.hole('app_storys', { id });
  let text = x.text;
  const fest = () => { Lager.sichere('app_storys', x); zu(); zeige(true); };
  const zu = blatt('Story bearbeiten', [x.medium && h('div', { class: 'medienfeld' }, medium(x.medium)), feld('Text', text, (w) => { text = w; }, { gross: 3, max: 2000 }), h('p', { class: 'leise klein', style: 'padding:10px 4px 16px' }, 'Hier änderst du nur die Story, nicht den Eintrag im Tag.'), h('button', { type: 'button', class: 'haupt', onclick: () => { if (!text.trim() && !x.medium) { hinweis('Schreib etwas hinein oder lösch die Story.'); return; } x.text = text.trim(); fest(); } }, 'Sichern'),
    loeschKnopf('Story löschen', () => { x.geloescht = true; if (x.medium) Lager.wegMit(x.medium.pfad); fest(); })]);
}
function storyDazu(art, text, m) { (m.length ? m : [null]).forEach((x, i) => Lager.sichere('app_storys', { id: crypto.randomUUID(), konto: ich(), art, text: i ? '' : text.trim(), medium: x, am: new Date(+jetzt() + i).toISOString(), geloescht: false })); }
// Bilder aus dem Report bekommen für die Story eine eigene Kopie. So bleibt die Story, auch wenn der Eintrag später privat wird.
async function alsStory(art, text, m) { const l = []; for (const x of m) { const b = await Lager.dateiVon(x.pfad); if (b) l.push({ art: x.art, pfad: await Lager.neuesMedium(b, b.type || (x.art === 'video' ? 'video/mp4' : 'image/jpeg'), 'story') }); } storyDazu(art, text, l); }
function story(anfang) {
  const alt = gesehen(), reihenfolge = [ich(), ...andere().map((p) => p.id).sort((a, b) => storys(b).some((s) => !alt.includes(s.id)) - storys(a).some((s) => !alt.includes(s.id)))].filter((id) => storys(id).length), alle = new Map(reihenfolge.map((id) => [id, storys(id)]));
  let p = reihenfolge.indexOf(anfang), i = Math.max(0, alle.get(anfang).findIndex((s) => !alt.includes(s.id)));
  const s = h('div', { class: 'story nacht', role: 'dialog', 'aria-label': 'Story' });
  const zu = () => { s.remove(); removeEventListener('keydown', taste); zeige(true); };
  const vor = () => { if (++i >= alle.get(reihenfolge[p]).length) { i = 0; if (++p >= reihenfolge.length) { zu(); return; } } malen(); };
  const rueck = () => { if (i > 0) i--; else if (p > 0) { p--; i = 0; } malen(); };
  const taste = (e) => { if (e.key === 'Escape') zu(); if (e.key === 'ArrowRight') vor(); if (e.key === 'ArrowLeft') rueck(); };
  const malen = () => {
    const id = reihenfolge[p], f = wer(id), eigen = id === ich(), l = alle.get(id), x = l[i], m = x.medium;
    if (!gesehen().includes(x.id)) Lager.merke('gesehen', [...gesehen(), x.id].slice(-200));
    s.classList.remove('halt');
    s.classList.toggle('mitbild', !!m);
    s.style.setProperty('--ton', `var(--f-${f.ton})`);
    const film = m?.art === 'video' && quelle(h('video', { class: 'hinten', playsinline: true, autoplay: true }), m.pfad), weg = eigen && h('button', { type: 'button', class: 'rund', 'aria-label': 'Story bearbeiten', onclick: () => { zu(); storyBlatt(x.id); } }, z('stift'));
    setze(s, m && (film || quelle(h('img', { class: 'hinten', alt: '' }), m.pfad)),
      h('div', null, h('div', { class: 'balkenzeit' }, l.map((_, n) => h('i', { class: n < i ? 'war' : n === i ? 'jetzt' : '' }))), h('div', { class: 'wer' }, muenze(f), h('div', { class: 'mitte' }, eigen ? 'Du' : f.name, h('div', { class: 'leise klein' }, `${x.art}, ${vorWieLange(x.am)}`)), weg, eigen && h('button', { type: 'button', class: 'rund', 'aria-label': 'Noch eine Story', onclick: () => { zu(); storyNeu(); } }, z('plus')), h('button', { type: 'button', class: 'rund', 'aria-label': 'Schließen', onclick: zu }, z('zu')))),
      h('p', { class: 'spruch' }, x.text), h('div', { class: 'tippen' }, h('button', { type: 'button', 'aria-label': 'Zurück', onclick: rueck }), h('button', { type: 'button', 'aria-label': 'Weiter', onclick: vor })));
    s.querySelector('.jetzt').addEventListener('animationend', vor);
    if (film) { film.onloadedmetadata = () => { s.style.setProperty('--dauer', `${Math.max(3, film.duration)}s`); film.play().catch(() => { film.muted = true; film.play().catch(() => {}); }); }; } else s.style.removeProperty('--dauer');
  };
  s.addEventListener('pointerdown', () => { s.classList.add('halt'); s.querySelector('video')?.pause(); });
  for (const e of ['pointerup', 'pointercancel']) s.addEventListener(e, () => { s.classList.remove('halt'); s.querySelector('video')?.play().catch(() => {}); });
  addEventListener('keydown', taste);
  malen();
  handy.append(s);
}

/* ---------- Threads: Sammlungen für mich und meine Freunde. Alle dürfen Beiträge und Ordner hinzufügen, ändern und löschen nur das Eigene.
   Zu sehen sind Threads von mir und Freunden, darin die Beiträge von mir und Freunden (Regeln in datenbank/07-freunde.sql) ---------- */
const VORSCHLAG = [['Ernährung', 'ziele'], ['Theologie', 'theo'], ['Training', 'sport'], ['Bücher', 'buch']];
const ordnerVon = (t) => Lager.alle('app_ordner').filter((o) => o.thread === t.id).sort((a, b) => new Date(a.am) - new Date(b.am));
const beitraege = (t) => Lager.alle('app_beitraege').filter((b) => b.thread === t.id).sort((a, b) => new Date(b.am) - new Date(a.am));
const threadAnlegen = (titel, ton) => { const t = { id: crypto.randomUUID(), konto: ich(), titel, ton: ton || ['werk', 'woche', 'sport', 'theo', 'buch', 'ziele'][Lager.alle('app_threads').length % 6], am: jetzt().toISOString(), geloescht: false }; Lager.sichere('app_threads', t); return t; };
const threads = () => {
  const l = Lager.alle('app_threads').sort((a, b) => new Date(a.am) - new Date(b.am)), offen = VORSCHLAG.filter(([n]) => !l.some((t) => t.titel.toLowerCase() === n.toLowerCase()));
  return [
    h('header', { class: 'kopf' }, h('div', null, h('h1', null, 'Threads'), h('p', { style: 'margin-top:4px' }, 'Zum Nachlesen, für dich und deine Freunde'))),
    h('div', { class: 'stelen' }, l.map((t) => { const o = ordnerVon(t).length; return h('button', { type: 'button', class: 'stele', lang: 'de', style: farbe(t.ton), onclick: () => seite(() => threadSeite(t)) }, h('b', null, t.titel), h('small', null, t.konto && t.konto !== ich() && [`Von ${wer(t.konto).name}`, h('br')], o > 0 && [mehr(o, 'Ordner', 'Ordner'), h('br')], mehr(beitraege(t).length, 'Beitrag', 'Beiträge'))); }),
      h('button', { type: 'button', class: 'stele leer', onclick: () => threadNeu() }, h('b', null, 'Neuer Thread'), h('small', null, 'Ein Thema für euch'))),
    offen.length > 0 && l.length < 4 && [h('p', { class: 'leise klein mitteltext' }, 'Vorschläge zum Antippen'), h('div', { class: 'arten vorschlag' }, offen.map(([n, ton]) => h('button', { type: 'button', onclick: () => { threadAnlegen(n, ton); zeige(true); } }, z('plus'), n)))],
  ];
};
// Gelöschtes kommt vom anderen Gerät als Zeile mit geloescht = true an
const lebt = (tab, id) => { const x = Lager.hole(tab, { id }); return x && !x.geloescht ? x : null; };
const beitragWeg = (b) => { const alt = b.medien; Object.assign(b, { geloescht: true, titel: '', text: '', medien: [] }); Lager.sichere('app_beitraege', b); alt.forEach((m) => Lager.wegMit(m.pfad)); };
/* Ordner liegen in Ordnern wie in einer Wissensdatenbank (Spalte eltern, null = direkt im Thread). Alles klappt auf und zu, am Anfang ist alles zu.
   Ein gelöschter Ordner nimmt nichts mit: Was darin lag, auch das von Freunden, rückt eine Ebene höher. Dafür wird er hier übersprungen */
const TIEFSTENS = 6;
const elternVon = (o) => {
  const war = new Set(); let da = null;
  for (let id = o.eltern; id && !war.has(id);) {
    if (id === o.id) return null;   // zwei Geräte haben zwei Ordner ineinander gelegt: beide direkt in den Thread
    war.add(id);
    const x = Lager.hole('app_ordner', { id });
    if (!x || x.thread !== o.thread) break;
    if (!da && !x.geloescht) da = x;
    id = x.eltern;
  }
  return da;
};
const ordnerDes = (b) => { const o = b.ordner && Lager.hole('app_ordner', { id: b.ordner }); return !o || o.thread !== b.thread ? null : o.geloescht ? elternVon(o) : o; };
function baumVon(t) {
  const faecher = new Map(), fach = (o) => { const k = o?.id || ''; if (!faecher.has(k)) faecher.set(k, { ordner: [], beitraege: [] }); return faecher.get(k); };
  for (const o of ordnerVon(t)) fach(elternVon(o)).ordner.push(o);
  for (const b of beitraege(t)) fach(ordnerDes(b)).beitraege.push(b);
  const anzahl = (o) => { const f = fach(o); return f.beitraege.length + f.ordner.reduce((n, x) => n + anzahl(x), 0); }, hoehe = (o) => 1 + Math.max(0, ...fach(o).ordner.map(hoehe));
  // alle Ordner von oben nach unten als [Ordner, Weg dorthin, Ebene]
  const alle = (o = null, weg = '', ebene = 1) => fach(o).ordner.flatMap((x) => [[x, weg + x.name, ebene], ...alle(x, `${weg}${x.name} › `, ebene + 1)]);
  return { fach, anzahl, hoehe, alle };
}
const offen = new Set(); let zuletztAuf = null;   // was gerade aufgeklappt ist, gilt bis zum Schließen der App
// der Ordner, in dem man gerade ist: zuletzt geöffnet, oder der des zuletzt geöffneten Beitrags. Zugeklappte zählen nicht
const geradeIn = (t) => { const b = lebt('app_beitraege', zuletztAuf); let o = lebt('app_ordner', zuletztAuf) || (b && ordnerDes(b)); while (o && !offen.has(o.id)) o = elternVon(o); return o && o.thread === t.id ? o : null; };
const klappAuf = (o) => { for (let x = o; x; x = elternVon(x)) offen.add(x.id); if (o) zuletztAuf = o.id; };
// Eine Zeile zum Auf- und Zuklappen. Den Inhalt baut erst das Aufklappen
function klappe(id, zeile, inhalt, rechts) {
  const ast = h('div', { class: 'ast' }), kopf = h('button', { type: 'button', class: 'reihe', onclick: () => um() }, z('rechts', 'winkel'), zeile), n = h('div', { class: 'klappe', 'data-id': id }, h('div', { class: 'mitstift' }, kopf, rechts), ast);
  const malen = () => { const an = offen.has(id); kopf.setAttribute('aria-expanded', String(an)); setze(ast, an && inhalt(() => { um(); kopf.scrollIntoView({ block: 'center' }); })); }, um = () => { if (offen.has(id)) offen.delete(id); else { offen.add(id); zuletztAuf = id; } malen(); };
  malen();
  return n;
}
function threadSeite(t) {
  if (!lebt('app_threads', t.id)) return nichtMehr('Nicht mehr da', 'Diesen Thread gibt es nicht mehr, oder du kannst ihn nicht mehr sehen.');
  const baum = baumVon(t), meins = t.konto === ich();
  const beitrag = (b) => {
    const name = b.titel || Schrift.klar(b.text) || 'Ohne Text', dabei = b.medien?.length > 0 && (b.medien.some((m) => m.art === 'video') ? 'mit Video' : b.medien.length > 1 ? `${b.medien.length} Bilder` : 'mit Bild');
    return klappe(b.id, h('span', { class: 'mitte' }, h('b', { class: b.titel ? null : 'ersatz' }, name), h('small', null, [b.konto === ich() ? 'Du' : wer(b.konto).name, kurzDatum(alsTag(new Date(b.am))), dabei].filter(Boolean).join(', '))),
      (zu) => h('div', { class: 'beitrag' }, b.text && h('div', { class: 'schrift' }, Schrift.zeig(b.text)), medien(b.medien), b.text.length > 900 && h('button', { type: 'button', class: 'textknopf einklappen', onclick: zu }, z('rechts', 'winkel hoch'), 'Einklappen')), b.konto === ich() && stift(name, () => beitragBlatt(t, ordnerDes(b), b)));
  };
  const ordner = (o, ebene) => {
    const n = baum.anzahl(o);
    return klappe(o.id, [z('ordner', 'bunt'), h('span', { class: 'mitte' }, o.name), h('span', { class: 'rechts' }, n ? String(n) : 'leer')], () => [inhalt(o, ebene + 1),
      h('div', { class: 'astknoepfe' }, h('button', { type: 'button', 'aria-label': `Beitrag in ${o.name}`, onclick: () => beitragBlatt(t, o) }, z('plus'), 'Beitrag'), ebene < TIEFSTENS && h('button', { type: 'button', 'aria-label': `Ordner in ${o.name}`, onclick: () => ordnerNeu(t, o) }, z('plus'), 'Ordner'))], o.konto === ich() && stift(o.name, () => ordnerBlatt(t, o)));
  };
  const inhalt = (o, ebene) => { const f = baum.fach(o); return [f.ordner.map((x) => ordner(x, ebene)), f.beitraege.map(beitrag)]; };
  return [
    h('header', { class: 'kopf', style: farbe(t.ton) }, h('div', null, h('h1', { class: 'gemalt' }, t.titel), h('p', { style: 'margin-top:10px' }, meins ? 'Angelegt von dir. Deine Freunde können etwas hinzufügen.' : `Angelegt von ${wer(t.konto).name}. Du kannst etwas hinzufügen.`)), meins && stift('Thread', () => threadBlatt(t))),
    h('div', { class: 'gruppe baum', style: farbe(t.ton) }, inhalt(null, 1), h('button', { type: 'button', class: 'reihe neu', onclick: () => ordnerNeu(t, null) }, z('plus'), h('span', { class: 'mitte leise' }, 'Neuer Ordner'))),
    h('div', { class: 'fest' }, h('button', { type: 'button', class: 'haupt', onclick: () => beitragBlatt(t, geradeIn(t)) }, 'Beitrag hinzufügen')),
  ];
}
// Auswahl, in welchem Ordner etwas liegt. platz = so viele Ebenen braucht es selbst
const liegtIn = (t, jetzt_, setzen, { ohne, platz = 0 } = {}) => {
  const b = baumVon(t), drin = ohne ? new Set([ohne.id, ...b.alle(ohne).map(([o]) => o.id)]) : new Set(), l = b.alle().filter(([o, , ebene]) => !drin.has(o.id) && ebene + platz <= TIEFSTENS);
  return l.length > 0 && h('label', { class: 'feld wahl' }, h('span', null, 'Liegt in'), h('select', { onchange: (e) => setzen(l[e.target.selectedIndex - 1]?.[0] || null) }, h('option', null, `Direkt in „${t.titel}“`), l.map(([o, weg]) => h('option', { selected: o.id === jetzt_?.id }, weg))), z('rechts', 'winkel'));
};
const zeigeBeitrag = (id) => { oben(); seiten.at(-1)?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' }); };
// Neu schreiben oder einen eigenen Beitrag bearbeiten (alt). entwurf = aus Versehen geschlossen und zurückgeholt
function beitragBlatt(t, o, alt, entwurf) {
  const b = { titel: alt?.titel || '', ...entwurf }, text = Schrift.feld('Text', entwurf?.text ?? alt?.text ?? '', { platz: 'So, dass man es später nachlesen kann. Kopierte Texte behalten ihre Absätze und Überschriften.' }), bilder = medienEntwurf(alt?.medien || [], () => 'alle'), vorher = alt?.text ? text.text() : '';
  let ziel = o || null;
  const sichern = () => {
    const neu = { titel: b.titel.trim(), text: text.text(), medien: bilder.l, ordner: ziel?.id || null };
    if (filmWarten()) return;
    if (!neu.titel && !neu.text && !bilder.l.length) { hinweis('Schreib etwas oder nimm ein Bild dazu.'); return; }
    if (neu.text.length > 100000) { hinweis('Das ist zu lang für einen Beitrag. Teil den Text auf zwei auf.'); return; }
    if (!lebt('app_threads', t.id) || (alt && !lebt('app_beitraege', alt.id))) { hinweis(`${alt ? 'Diesen Beitrag' : 'Diesen Thread'} gibt es nicht mehr. Kopier dir den Text.`); return; }
    const x = alt ? Object.assign(Lager.hole('app_beitraege', { id: alt.id }), neu) : { id: crypto.randomUUID(), thread: t.id, konto: ich(), ...neu, am: jetzt().toISOString(), geloescht: false };
    Lager.sichere('app_beitraege', x); bilder.fest(); zu();
    klappAuf(ziel); offen.add(x.id); zeigeBeitrag(x.id);
    if ((ziel?.id || null) !== (o?.id || null)) hinweis(`Liegt jetzt in „${ziel ? ziel.name : t.titel}“.`);
  };
  const zu = blatt(alt ? 'Beitrag bearbeiten' : 'Neuer Beitrag', [feld('Titel', b.titel, (x) => { b.titel = x; }, { platz: 'z. B. Skyr mit Haferflocken', max: 200 }), text.ort, bilder.ort, liegtIn(t, ziel, (x) => { ziel = x; }),
    h('button', { type: 'button', class: 'haupt', style: 'margin-top:14px', onclick: sichern }, alt ? 'Sichern' : 'Hinzufügen'), alt && loeschKnopf('Beitrag löschen', () => { bilder.zurueck(); beitragWeg(Lager.hole('app_beitraege', { id: alt.id })); zu(); oben(); hinweis('Beitrag gelöscht.'); })], () => {
    bilder.zurueck();
    const w = { titel: b.titel, text: text.text() };   // daneben getippt: Ein langer Text darf nicht einfach weg sein
    if ((w.titel.trim() || w.text) && (w.titel !== (alt?.titel || '') || w.text !== vorher)) hinweis('Nicht gesichert.', 'Zurückholen', () => beitragBlatt(t, ziel, alt, w));
  });
}
function ordnerNeu(t, eltern) {
  textBlatt('Neuer Ordner', 'Name', '', { max: 60, platz: 'z. B. Rezepte', leer: 'Gib dem Ordner einen Namen.', info: () => (eltern ? `Kommt in „${eltern.name}“.` : `Kommt direkt in „${t.titel}“.`) }, (name) => { const o = { id: crypto.randomUUID(), thread: t.id, eltern: eltern?.id || null, konto: ich(), name, am: jetzt().toISOString(), geloescht: false }; Lager.sichere('app_ordner', o); klappAuf(o); zeigeBeitrag(o.id); });
}
function ordnerBlatt(t, o) {
  const b = baumVon(t), f = b.fach(o), alt = elternVon(o); let ziel = alt;
  textBlatt('Ordner bearbeiten', 'Name', o.name, { max: 60, leer: 'Gib dem Ordner einen Namen.', info: () => (f.ordner.length + f.beitraege.length ? `Löschst du ihn, bleibt alles darin und liegt dann direkt in „${alt ? alt.name : t.titel}“.` : 'Er ist noch leer.'), dazu: h('div', { style: 'margin-top:10px' }, liegtIn(t, ziel, (x) => { ziel = x; }, { ohne: o, platz: b.hoehe(o) })),
    loeschen: ['Ordner löschen', () => { o.geloescht = true; Lager.sichere('app_ordner', o); oben(); hinweis('Ordner gelöscht.'); }] }, (name) => { Object.assign(o, { name, eltern: ziel?.id || null }); Lager.sichere('app_ordner', o); klappAuf(ziel); zeigeBeitrag(o.id); });
}
const FARBNAMEN = { ziele: 'Grün', woche: 'Türkis', buch: 'Blau', jahr: 'Lila', werk: 'Pink', sport: 'Rot', monat: 'Orange', theo: 'Gelb' };
const farbwahl = (ton, setzen) => { const ort = h('div', { class: 'farbwahl', role: 'group', 'aria-label': 'Farbe' }), malen = () => setze(ort, Object.entries(FARBNAMEN).map(([k, name]) => h('button', { type: 'button', style: farbe(k), 'aria-label': name, 'aria-pressed': String(k === ton), onclick: () => { ton = k; setzen(k); malen(); } }))); malen(); return ort; };
function threadBlatt(t) {
  const l = beitraege(t), fremde = l.filter((b) => b.konto !== ich()).length;
  let ton = t.ton;
  textBlatt('Thread bearbeiten', 'Thema', t.titel, { max: 60, leer: 'Gib dem Thread ein Thema.', dazu: [farbwahl(ton, (k) => { ton = k; }), l.length > 0 && h('p', { class: 'leise klein', style: 'padding:12px 4px 0' }, `Löschst du ihn, ${l.length === 1 ? 'verschwindet auch der Beitrag' : `verschwinden auch die ${l.length} Beiträge`} darin${fremde ? `, ${fremde === l.length ? (fremde === 1 ? 'er ist von einem Freund' : 'alle von Freunden') : `${fremde} davon von Freunden`}` : ''}.`)],
    loeschen: ['Thread löschen', () => { for (const b of l) if (b.konto === ich()) beitragWeg(b); for (const o of ordnerVon(t)) if (o.konto === ich()) { o.geloescht = true; Lager.sichere('app_ordner', o); } t.geloescht = true; Lager.sichere('app_threads', t); zurueck_(); hinweis('Thread gelöscht.'); }] }, (titel) => { Object.assign(t, { titel, ton }); Lager.sichere('app_threads', t); oben(); });
}
function threadNeu() {
  textBlatt('Neuer Thread', 'Welches Thema?', '', { max: 60, platz: 'z. B. Schlaf', leer: 'Gib dem Thread ein Thema.', info: () => 'Deine Freunde sehen ihn und können Beiträge und Ordner hinzufügen.' }, (titel) => { const t = threadAnlegen(titel); zeige(true); seite(() => threadSeite(t)); });
}

/* ---------- Profil ---------- */
const GYM_APP = location.hostname === 'localhost' ? 'http://localhost:8766/' : '/gym-trainer/';
function profil() {
  const p = punkte(), { level, rest, kosten } = stufe(p), ort = h('div'), d = heute_(), f = flamme(), w = meineGymWerte(), teilt = Lager.leute().find((x) => x.id === ich())?.gym_teilen;
  let monat = abFuer('monat', d);
  const kalender = () => {
    const x = raum('monat', monat), leer = (datum(monat).getDay() + 6) % 7, g = h('div', { class: 'gruppe monat' }, ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((t) => h('span', null, t)), Array.from({ length: leer }, () => h('i')));
    for (const tag of tageIn(x)) {
      const t = datum(tag).getDate(), e = tag <= d && tagDaten(ich(), tag), offen = aenderbar(tag) && !e?.fertig, art = offen ? 'heute' : tag > d || !start() || tag < start() ? '' : kategorie(e);
      g.append(e && !e.leer ? h('button', { type: 'button', class: art, 'aria-label': `${t}. ${{ perfekt: 'perfekter Tag', gut: 'guter Tag', schwach: 'schwacher Tag', verpasst: 'ohne Report', heute: 'noch offen' }[art] || ''}, ansehen`, onclick: () => seite(() => [h('header', { class: 'kopf' }, h('div', null, h('p', null, wochentag(tag)), h('h1', null, kurzDatum(tag)))), tagAnsicht(ich(), tag)]) }, String(t)) : h('i', { class: art }, String(t)));
    }
    setze(ort, h('div', { class: 'tagkopf' }, h('button', { type: 'button', class: 'rund', 'aria-label': 'Monat davor', disabled: !start() || monat <= start(), onclick: () => { monat = nachbar(x, -1).ab; kalender(); } }, z('links')), h('h2', null, `${x.name}${monat.slice(0, 4) === d.slice(0, 4) ? '' : ` ${monat.slice(0, 4)}`}`), h('button', { type: 'button', class: 'rund', 'aria-label': 'Monat danach', disabled: monat >= abFuer('monat', d), onclick: () => { monat = nachbar(x, 1).ab; kalender(); } }, z('rechts'))), g,
      h('div', { class: 'erklaert' }, [['perfekt', 'Perfekt'], ['gut', 'Gut'], ['schwach', 'Schwach'], ['verpasst', 'Verpasst']].map(([k, n]) => h('span', null, h('i', { class: k }), n))));
  };
  kalender();
  return [
    h('header', { class: 'kopf', style: 'margin-bottom:0' }, h('span'), h('button', { type: 'button', class: 'rund', 'aria-label': 'Einstellungen', onclick: einstellungen }, z('zahnrad'))),
    h('div', { class: 'stand' }, kranz(p, h('button', { type: 'button', class: 'portraet', 'aria-label': 'Name und Bild ändern', onclick: profilBearbeiten }, muenze(wer(ich())), h('span', { class: 'stift' }, z('stift')))), h('h1', null, wer(ich()).name), h('button', { type: 'button', class: 'levelzeile', onclick: levelErklaert }, h('b', { class: 'zahl' }, `Level ${level}`), `Noch ${mehr(kosten - rest, 'Punkt', 'Punkte')} bis Level ${level + 1}`, z('rechts', 'pfeil'))),
    h('section', { class: 'abschnitt' }, h('div', { class: 'gruppe flammenkarte', style: flammenTon(f) }, flammeZahl(f, 2.1), h('div', { class: 'mitte' }, h('b', null, f === 1 ? 'Tag in Folge' : 'Tage in Folge'), h('small', null, f && !nachAcht() && !istFertig(gestern_()) ? 'Heute um 20 Uhr geht sie aus' : f ? 'Mit jedem Tag wird sie größer und dunkler' : 'Sie brennt nach deinem nächsten Abendreport')))),
    h('section', { class: 'abschnitt' }, ort),
    rueckProfil(),
    koerperKarten(ich(), w, meinKoerper().form),
    abschnitt('Gym-App', h('button', { type: 'button', class: 'sicht', style: 'min-height:0', 'aria-label': `Gym-Daten: ${teilt ? 'Freunde sehen sie' : 'nur für mich'}, ändern`, onclick: einstellungen }, z(teilt ? 'leute' : 'schloss'), teilt ? 'Freunde' : 'Nur ich'), h('div', { class: 'gruppe', style: farbe('sport') }, h('div', { class: 'reihe' }, h('span', { class: 'mitte' }, 'Trainings diese Woche'), h('span', { class: 'zahl gemaltzahl' }, String(Lager.alle('app_trainings').filter((t) => abFuer('woche', t.tag) === abFuer('woche', d)).length))), h('a', { class: 'reihe', href: GYM_APP, target: '_blank', rel: 'noopener' }, h('span', { class: 'mitte' }, 'Gym-App öffnen', h('small', null, w.kraft.length || w.wiegen.length ? 'Training, Gewicht und Physik-Bild eintragen' : 'Trag dort Training und Gewicht ein, dann siehst du hier deine Kurven')), z('rechts', 'pfeil')))),
  ];
}
function profilBearbeiten() {
  const alt = wer(ich());
  let name = alt.name, neu = null, bild = alt.bild, vorschau = null, laeuft = false;
  const kopf = h('div', { class: 'bildwahl' }), malen = () => setze(kopf, muenze({ ...alt, name: name.trim() || '?', bild, vorschau }), h('label', { class: 'dazu' }, z('bild'), bild || neu ? 'Anderes Bild' : 'Bild auswählen', dateiwahl('image/*', (m) => { neu = m; vorschau = URL.createObjectURL(m.blob); malen(); }, [480, true])), (bild || neu) && h('button', { type: 'button', class: 'textknopf leise', onclick: () => { bild = neu = vorschau = null; malen(); } }, 'Bild entfernen'));
  malen();
  const knopf = h('button', { type: 'button', class: 'haupt', style: 'margin-top:14px', onclick: async () => {
    if (!name.trim()) { hinweis('Trag einen Namen ein.'); return; }
    if (laeuft) return;
    laeuft = true; knopf.textContent = 'Einen Moment …';
    try {
      const pfad = neu ? await Lager.neuesMedium(neu.blob, neu.typ, 'profil') : bild;
      await Lager.profil({ name: name.trim().slice(0, 40), bild: pfad });
      Konto.umbenannt(name.trim().slice(0, 40));
      if (alt.bild && alt.bild !== pfad) Lager.wegMit(alt.bild);
      zu(); zeige(true); Lager.abgleich();
    } catch { laeuft = false; knopf.textContent = 'Sichern'; hinweis('Dafür brauchst du Internet. Versuch es gleich noch mal.'); }
  } }, 'Sichern');
  const zu = blatt('Dein Profil', [kopf, feld('Name', name, (x) => { name = x; if (!bild && !neu) malen(); }), knopf]);
}
function levelErklaert() {
  const { level } = stufe(punkte()), zeile1 = (k, a, b, info) => h('div', { class: 'reihe', style: farbe(k) }, h('i', { class: 'punkt' }), h('span', { class: 'mitte' }, a, info && h('small', null, info)), h('span', { class: 'zahl gemaltzahl' }, b));
  blatt('Punkte und Level', [h('div', { class: 'gruppe' }, zeile1('sport', 'Säule', '10', 'Sport, Theologie, Buch, Erschaffen'), zeile1('ziele', 'Tagesziel', '10'), zeile1('woche', 'Wochenziel', '100', 'Beim Rückblick am Sonntag'), zeile1('monat', 'Monatsziel', '500', 'Beim Rückblick am 1.')),
    h('p', { class: 'leise klein', style: 'padding:10px 4px 0' }, 'Teilpunkte: 9 von 10 Seiten geben 9 von 10 Punkten. Je Tag, Woche und Monat zählen die ersten drei Ziele.'),
    h('h2', { style: 'margin:24px 2px 10px' }, 'Die nächsten Level'), h('div', { class: 'gruppe' }, [1, 2, 3, 4].map((i) => zeile1('ziele', `Level ${level + i}`, `${kostet(level + i)}`))), h('p', { class: 'leise klein', style: 'padding:10px 4px 0' }, 'Jedes Level kostet mehr als das davor. Level sinken nie.')]);
}
const gesichertText = () => { const n = Lager.offen(), f = Lager.fehler(); return f ? [`${mehr(f, 'Eintrag wurde', 'Einträge wurden')} nicht angenommen`, 'Auf diesem Gerät ist alles da. Sag Matthias Bescheid.'] : n ? [`${mehr(n, 'Änderung wartet', 'Änderungen warten')} auf Internet`, 'Auf diesem Gerät ist alles gespeichert. Sobald Netz da ist, geht es von selbst raus.'] : ['Alles gesichert', Lager.zuletzt() ? `Zuletzt um ${new Date(Lager.zuletzt()).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : 'Auf diesem Gerät gespeichert']; };
function einstellungen() {
  const imProfil = (t, info, k) => schalter(t, info, !!Lager.leute().find((x) => x.id === ich())?.[k], (x) => { Lager.profil({ [k]: x }).catch(() => hinweis('Dafür brauchst du Internet. Versuch es gleich noch mal.')); });
  const w = Konto.wer(), [t, info] = gesichertText();
  const raus = h('button', { type: 'button', class: 'reihe', onclick: async () => {
    raus.disabled = true;
    await Lager.abgleich();
    if (Lager.offen() && !raus.dataset.sicher) { raus.disabled = false; raus.dataset.sicher = 1; setze(raus, h('span', { class: 'mitte rot' }, 'Trotzdem abmelden?', h('small', null, `${mehr(Lager.offen(), 'Änderung ist', 'Änderungen sind')} noch nicht gesichert und gehen dann verloren.`))); return; }
    await Lager.leeren(); await Konto.abmelden(); location.reload();
  } }, h('span', { class: 'mitte' }, 'Abmelden', h('small', null, w.email)));
  blatt('Einstellungen', [h('div', { class: 'gruppe' }, h('div', { class: 'reihe' }, h('span', { class: 'mitte' }, t, h('small', null, info)))),
    h('div', { class: 'gruppe', style: 'margin-top:12px' }, imProfil('Gym-Daten mit Freunden teilen', 'Trainings, Gewicht und Physik-Bilder', 'gym_teilen'), imProfil('E-Mails von Grow', 'Abendreport, Rückblicke und neue Storys', 'mails')),
    h('div', { class: 'gruppe', style: 'margin-top:12px' }, h('a', { class: 'reihe', href: 'datenschutz.html' }, h('span', { class: 'mitte' }, 'Datenschutz'), z('rechts', 'pfeil')), raus)], () => zeige(true));
}

/* ---------- Abendreport ---------- */
/* Rahmen für alles, was Schritt für Schritt geht: Abendreport und Rückblicke */
function buehne(name, farbwelt, luft) {
  handy.querySelector('.laub')?.remove();
  Lager.halt(true);
  const schliessen = (tab) => { document.activeElement?.blur?.(); f.remove(); Lager.halt(false); if (tab) S.tab = tab; zeige(!tab); };
  const band = maeander(0), inhalt = h('div', { class: 'schritt' }), weiter = h('button', { type: 'button', class: 'haupt' }, 'Weiter'), zurueck = h('button', { type: 'button', class: 'rund', 'aria-label': 'Zurück' }, z('links')), stand = h('span', { class: 'klein' });
  const f = h('div', { class: `report ${farbwelt}`, role: 'dialog', 'aria-label': name }, luft, h('header', null, h('div', null, zurueck, stand, h('button', { type: 'button', class: 'rund', 'aria-label': 'Später weitermachen', onclick: () => schliessen() }, z('zu'))), band), inhalt, h('footer', null, weiter));
  const bandAuf = (a) => { const muster = Math.max(1, Math.round((band.clientWidth || 354) / 18)); band.lastElementChild.style.setProperty('--weit', `${(Math.round(a * muster) / muster) * 100}%`); };   // nur ganze Muster
  return { f, inhalt, weiter, zurueck, stand, bandAuf, schliessen };
}
function report() {
  const tag = reportTag(), folge = plusTage(tag, 1), der = wochentag(tag), danach = wochentag(folge), schonFertig = istFertig(tag), st = reportStand(tag) || { tag, schritt: 0, halt: 0 }, e = (k) => eintrag(tag, k);
  const luft = himmel(0), { f, inhalt, weiter, zurueck, stand, bandAuf, schliessen } = buehne('Abendreport', 'nacht', luft);
  const kopf = (titel, text) => [h('h1', null, titel), h('p', null, text)];
  let t;
  const stelle = () => t?.stelle(reihe_(tag), FLUSS[st.halt]);
  // Textfeld für ein Feld im Eintrag. an() entscheidet, ob die Säule damit steht
  const text = (k, was, name, opt, an) => feld(name, e(k)[was], (w) => { e(k)[was] = w; if (an) e(k).ok = !!an(); merke(tag, k); if (an) stelle(); }, opt);
  const bilder = (k, an) => tagMedien(tag, k, () => { if (an) { e(k).ok = !!an(); setTimeout(stelle); } });
  const theoAn = () => e('theo').was.trim() || e('theo').blieb.trim() || e('theo').m.length, buchAn = () => e('buch').seiten || e('buch').blieb.trim() || e('buch').m.length, werkAn = () => e('werk').text.trim() || e('werk').m.length;
  const STOPPS = {
    ziele: () => {
      const offen = h('div'), malen = () => {
        const morgen = ziele_('tag', folge), rest = ziele_('tag', tag).filter((x) => !anteil(x) && !morgen.some((m) => m.text === x.text)), mit = morgen.some((m) => m.von);
        setze(offen, rest.length > 0 && h('button', { type: 'button', class: 'textknopf', style: 'margin-top:12px', onclick: () => { rest.forEach((x) => neuesZiel('tag', folge, x.text, { von: `Von ${der} mitgenommen` })); malen(); } }, `${rest.length === 1 ? 'Offenes' : `${rest.length} offene`} auf ${danach} verschieben`), !rest.length && mit && h('p', { class: 'leise klein', style: 'padding:14px 4px 0' }, `Was offen ist, steht jetzt bei ${danach}.`));
      };
      malen();
      return [h('div', { style: farbe('ziele') }, zielListe('tag', tag, 'Noch etwas geschafft?', () => { stelle(); malen(); })), offen, bilder('ziele')];
    },
    sport: () => {
      const ort = h('div'), r = e('sport'), malen = () => {
        const zahlen = (a) => h('div', { class: 'zwei' }, a.map(([k, name]) => feld(name, r[k], (w) => { if (k === 'km') eintragen(tag, 'km', w); else { r[k] = w; merke(tag, 'sport'); } stelle(); }, { zahlen: true }))), plan = !r.gym && geplant(tag);
        setze(ort, auswahl(['Gym', 'Laufen', 'Spaziergang', 'Anderes'], r.art, (a) => { r.art = r.art === a ? '' : a; r.ok = !!r.art; r.gymAb = !r.art; merke(tag, 'sport'); stelle(); malen(); }),
          r.art === 'Gym' && h('div', { class: 'feld' }, h('span', null, `Aus der Gym-App, ${der}`), r.gym || 'An diesem Tag ist kein Training eingetragen.'),
          r.art === 'Laufen' && zahlen([['km', 'Kilometer'], ['minuten', 'Minuten']]), r.art === 'Spaziergang' && zahlen([['minuten', 'Minuten'], ['km', 'Kilometer']]),
          r.art === 'Anderes' && [text('sport', 'text', 'Was hast du gemacht?', { platz: 'z. B. Schwimmen' }), zahlen([['minuten', 'Minuten']])],
          rekordKarte(rekorde(tag, tag)),
          r.art !== 'Gym' && r.gym && h('p', { class: 'leise klein', style: 'padding:10px 4px 0' }, `Dazu aus der Gym-App: ${r.gym}`),
          plan?.length > 0 && h('div', { class: 'gruppe', style: `margin-top:12px;${farbe('sport')}` }, plan.map((p) => h('div', { class: 'reihe' }, h('span', { class: 'mitte' }, p.name, h('small', null, `War für ${der} geplant`)), h('button', { type: 'button', class: 'sicht', onclick: () => verlegen(p, tag, malen) }, 'Verlegen')))));
      };
      malen();
      return [ort, bilder('sport')];
    },
    theo: () => {
      const ort = h('div'), malen = () => setze(ort, auswahl(['Gelesen', 'Geschaut', 'Gehört'], e('theo').art, (a) => { e('theo').art = a; merke(tag, 'theo'); malen(); }), text('theo', 'was', `Was hast du ${e('theo').art.toLowerCase()}?`, { platz: e('theo').art === 'Gelesen' ? 'z. B. Markus 4' : 'z. B. Vortrag über Augustinus' }, theoAn));
      malen();
      return [ort, text('theo', 'blieb', 'Was ist hängen geblieben? Was ist das Wichtigste?', { gross: 3 }, theoAn), bilder('theo', theoAn)];
    },
    buch: () => [h('div', { class: 'zwei breit' }, text('buch', 'was', 'Welches Buch?', { platz: 'z. B. Odyssee' }), feld('Seiten', e('buch').seiten, (w) => { eintragen(tag, 'Seiten', w); stelle(); }, { zahlen: true })),
      ziele_('tag', tag).some((x) => x.einheit === 'Seiten') && h('p', { class: 'leise klein', style: 'padding:8px 4px 2px' }, 'Die Seiten zählen auch für deine Ziele.'),
      text('buch', 'blieb', 'Was ist hängen geblieben? Was ist das Wichtigste?', { gross: 3 }, buchAn), bilder('buch', buchAn)],
    werk: () => [text('werk', 'text', 'Was ist heute entstanden?', { gross: 3, platz: 'Gekocht, Klavier gespielt, etwas gebaut' }, werkAn), bilder('werk', werkAn)],
  };
  let stoppMalen;
  const schritte = [
    () => {
      const ort = h('div', { class: 'stopp' });
      t = tempel(reihe_(tag), der, (k) => { st.halt = FLUSS.indexOf(k); stoppMalen(); lauf(); });
      stoppMalen = () => { const k = FLUSS[st.halt]; stelle(); ort.style.setProperty('--farbe', `var(--f-${k})`); setze(ort, h('div', { class: 'feldkopf' }, h('h2', { class: 'gemalt' }, k === 'ziele' ? `Wie lief dein ${der}?` : NAME[k]), sichtKnopf(tag, k)), STOPPS[k]()); ort.style.animation = 'none'; void ort.offsetWidth; ort.style.animation = ''; };
      stoppMalen();
      return [t, ort];
    },
    () => [...kopf('Dein bestes Learning', 'Eine Sache, die du heute verstanden hast.'), text('learning', 'text', '', { gross: 5, platz: 'Heute habe ich gelernt …' }), bilder('learning'), !schonFertig && h('div', { class: 'gruppe', style: 'margin-top:12px' }, schalter('Als Story teilen', 'Deine Freunde sehen sie 24 Stunden', e('learning').story, (x) => { e('learning').story = x; merke(tag, 'learning'); }))],
    () => { const r = e('dank'), zeile1 = (x) => { const n = h('div', { class: 'reihe' }, h('span', { class: 'mitte' }, x), stift(x, () => textBlatt('Dankbar', 'Wofür?', x, { loeschen: ['Löschen', () => { r.liste.splice(r.liste.indexOf(x), 1); merke(tag, 'dank'); n.remove(); }, true] }, (neu) => { r.liste[r.liste.indexOf(x)] = neu; merke(tag, 'dank'); n.replaceWith(zeile1(neu)); }))); return n; }; return [...kopf('Wofür bist du dankbar?', 'So viele Dinge, wie dir einfallen.'), liste(r.liste.map(zeile1), 'Ich bin dankbar für …', (x) => { r.liste.push(x); merke(tag, 'dank'); return zeile1(x); }, false), bilder('dank'), h('div', { class: 'feldkopf' }, h('span'), sichtKnopf(tag, 'dank'))]; },
    () => [h('h1', null, 'Journal'), h('p', { style: 'display:flex;align-items:center;gap:7px' }, z('schloss'), 'Das liest nur du.'), text('journal', 'gut', 'Was lief heute gut?', { gross: 2 }), text('journal', 'schlecht', 'Was lief heute schlecht?', { gross: 2 }), h('div', { class: 'frei' }, text('journal', 'text', 'Und sonst?', { gross: 5, platz: 'Schreib einfach drauflos oder fotografiere deine Seite ab.' })), bilder('journal')],
    () => [...kopf(`Ziele für ${danach}`, 'Drei reichen. Mit einer Zahl gibt es Teilpunkte.'), h('div', { style: farbe('ziele') }, planListe('tag', folge, 'z. B. 10 Seiten lesen')), geplant(folge).length > 0 && h('p', { class: 'leise klein', style: 'padding:12px 4px 0' }, `In der Gym-App geplant: ${geplant(folge).map((p) => p.name).join(', ')}`)],
  ];

  const lauf = () => { const a = (st.schritt + (st.schritt ? 0 : st.halt / 5)) / schritte.length; bandAuf(a); luft.stelle(a); zurueck.style.visibility = st.schritt || st.halt ? '' : 'hidden'; stand.textContent = `Schritt ${st.schritt + 1} von ${schritte.length}`; weiter.textContent = st.schritt === schritte.length - 1 ? (schonFertig ? 'Sichern' : `${der} abschließen`) : 'Weiter'; if (!schonFertig) Lager.merke('report', { ...st }); };
  const malen = () => { inhalt.style.setProperty('--farbe', `var(--f-${['ziele', 'learning', 'dank', 'journal', 'ziele'][st.schritt]})`); setze(inhalt, schritte[st.schritt]()); inhalt.scrollTop = 0; inhalt.style.animation = 'none'; void inhalt.offsetWidth; inhalt.style.animation = ''; lauf(); };
  const imTempel = (d) => { if (st.schritt || st.halt + d < 0 || st.halt + d > 4) return false; st.halt += d; stoppMalen(); inhalt.scrollTop = 0; lauf(); return true; };
  weiter.onclick = () => { document.activeElement?.blur?.(); if (imTempel(1)) return; if (st.schritt === schritte.length - 1) { ende(); return; } st.schritt++; malen(); };
  zurueck.onclick = () => { document.activeElement?.blur?.(); if (imTempel(-1)) return; st.schritt--; malen(); };
  function ende() {
    if (filmWarten()) return;   // sonst fehlt es in der Story
    if (schonFertig) { nachtragen(); schliessen('heute'); hinweis('Gesichert.'); return; }
    const vorPunkte = punkte(), vorher = stufe(vorPunkte), wie = reihe_(tag), l = e('learning'), teile = ertrag(tag);
    Object.assign(e('fertig'), { am: +jetzt(), punkte: summe(teile), wie }); merke(tag, 'fertig'); stempelNachtragen();
    Lager.merke('report', null);
    if (l.story && (l.text.trim() || l.m.length)) alsStory('Tageslearning', l.text, l.m);
    const nachher = stufe(punkte()), perfekt = wie.every((x) => x === 1), tempelEnde = tempel([0, 0, 0, 0, 0], der), k = kranz(vorPunkte), plusPunkte = punkte() - vorPunkte, satz = h('p', null, '\u00a0'), plus = h('b', { class: 'zahl plusse' }, '+0');
    bandAuf(1); luft.stelle(1); stand.textContent = ''; zurueck.style.visibility = 'hidden'; weiter.textContent = tag === heute_() ? 'Gute Nacht' : 'Fertig';
    weiter.onclick = () => schliessen('heute');
    inhalt.className = 'schritt ende';
    setze(inhalt, tempelEnde, h('h1', null, perfekt ? `Perfekter ${der}!` : `${der} ist geschrieben.`), k, satz, h('div', { class: 'gruppe' }, teile.map(([n, p, ton], i) => h('div', { class: 'reihe kommt', style: `${farbe(ton)};animation-delay:${1900 + i * 160}ms` }, ton === 'sport' ? tempelchen(wie.map((x, j) => (j === 2 ? 0 : x))) : h('i', { class: 'punkt gross' }), h('span', { class: 'mitte' }, n), h('span', { class: 'zahl gemaltzahl' }, `+${p}`))), h('div', { class: 'reihe kommt', style: `animation-delay:${1900 + teile.length * 160}ms` }, flammeZahl(flamme(), 1.2), h('span', { class: 'mitte', style: 'text-align:right' }, flamme() === 1 ? 'Tag in Folge' : 'Tage in Folge'))));
    inhalt.scrollTop = 0;
    SAEULEN.forEach((_, i) => setTimeout(() => tempelEnde.stelle(wie.map((x, j) => (j <= i ? x : 0))), 350 + i * 230));
    setTimeout(() => { const auf = nachher.level > vorher.level; setze(k, ...kranz(punkte()).childNodes); setze(satz, plus, auf ? `Du bist jetzt Level ${nachher.level}` : `Noch ${nachher.kosten - nachher.rest} bis Level ${nachher.level + 1}`); hochzaehlen(plus, plusPunkte, '+'); if (auf) k.classList.add('neu'); if (auf || perfekt) laub(); }, 1700);
  }
  malen();
  handy.append(f);
}

/* ---------- Rahmen ---------- */
let seiten = [];
function zurueck_() { seiten.pop()?.remove(); if (seiten.length) { seiten.at(-1).inert = false; oben(); } else zeige(true); }
function seite(bauen) {
  const s = h('div', { class: 'rolle seite' });
  s.malen = () => { const y = s.scrollTop; setze(s, h('button', { type: 'button', class: 'zurueck', onclick: zurueck_ }, z('links'), 'Zurück'), bauen()); s.scrollTop = y; };
  for (const x of handy.children) x.inert = true;   // Verdecktes ist nicht bedienbar
  s.malen(); seiten.push(s); handy.append(s);
}
const oben = () => seiten.at(-1)?.malen();   // oberste Seite neu zeichnen
function blatt(titel, inhalt, danach) { handy.querySelector('.hinweis')?.remove(); const zu = () => { b.remove(); danach?.(); }, b = h('div', { class: 'blatt-unten', role: 'dialog', 'aria-label': titel, onclick: (e) => { if (e.target === b) zu(); } }, h('div', null, h('header', null, h('h2', null, titel), h('button', { type: 'button', class: 'rund', 'aria-label': 'Schließen', onclick: zu }, z('zu'))), inhalt)); handy.append(b); return () => b.remove(); }
const TABS = { heute: ['Heute', 'tempel', heute], ziele: ['Ziele', 'ziel', ziele], freunde: ['Freunde', 'leute', freunde], threads: ['Threads', 'stele', threads], profil: ['Profil', 'person', profil] };
const geh = (t) => { S.tab = t; if (neueFassung()) return; zeige(); if (t === 'freunde') Lager.abgleich(); };
let phase = '';
const phaseJetzt = () => `${heute_()}|${nachAcht()}|${offeneRueck().map((x) => x.key)}`;
function zeige(bleib) {
  if (!Konto.wer() || !Lager.voll()) return;
  gymHolen();
  phase = phaseJetzt(); veraltet = false;
  const alt = handy.querySelector('.rolle:not(.seite)')?.scrollTop || 0, r = h('main', { class: 'rolle' }, TABS[S.tab][2]()), leiste = h('nav', { class: 'leiste', 'aria-label': 'Bereiche' }, Object.entries(TABS).map(([k, [name, bild]]) => h('button', { type: 'button', 'aria-current': k === S.tab ? 'page' : null, onclick: () => geh(k) }, z(bild), name, k === 'freunde' && Lager.anfragen('an_mich').length > 0 && h('i', { class: 'neues', role: 'img', 'aria-label': 'Neue Anfrage' }))));
  seiten = [];
  setze(handy, r, leiste, handy.querySelector('.hinweis'), handy.querySelector('.laub'));
  if (bleib) r.scrollTop = alt;
}
// Neues aus der Datenbank nur zeigen, wenn gerade niemand tippt oder in einem Bogen ist
let veraltet = false;
const frei = () => !handy.querySelector('.report, .story, .blatt-unten') && !document.activeElement?.matches?.('input, textarea');
const neuZeichnen = () => { if (!veraltet || !frei() || !Konto.wer()) return; veraltet = false; if (seiten.length) oben(); else zeige(true); };
Lager.beiNeuem((anders) => { if (!Lager.voll()) return; gymHolen(); if (anders) { veraltet = true; neuZeichnen(); } });
document.addEventListener('focusout', () => setTimeout(neuZeichnen, 200));
const uhrzeit = () => { if (!Konto.wer() || !Lager.voll()) return; if (phase !== phaseJetzt()) veraltet = true; neuZeichnen(); };
setInterval(uhrzeit, 15000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') uhrzeit(); });

/* ---------- Start ---------- */
// Frisch angelegt und im Safari auf dem iPhone: Die App auf dem Home-Bildschirm hat einen eigenen Speicher, dort meldet man sich einmal an
const aufsHandy = () => blatt('Willkommen bei Grow', [h('p', { class: 'leise', style: 'padding:0 4px 14px' }, 'So wird Grow zur App auf deinem iPhone:'), h('ol', { class: 'schritte' }, h('li', null, 'In Safari auf Teilen tippen'), h('li', null, '„Zum Home-Bildschirm“ wählen'), h('li', null, 'Grow dort öffnen und einmal mit derselben E-Mail und demselben Passwort anmelden')), h('button', { type: 'button', class: 'haupt', onclick: () => handy.querySelector('.blatt-unten [aria-label="Schließen"]')?.click() }, 'Verstanden')]);
async function los(neu) {
  const w = Konto.wer(), blank = (...x) => setze(handy, h('main', { class: 'rolle allein' }, x));
  if (!w) { const ort = h('main', { class: 'rolle allein' }); setze(handy, ort); Konto.formular(ort, los); return; }
  await Lager.oeffne(w.id);
  entwurf.clear();
  if (!Lager.voll()) {
    blank(tempel([1, 1, 1, 1, 1], 'Grow'), h('p', { class: 'leise mitteltext' }, 'Deine Einträge werden geladen …'));
    await Lager.abgleich();
    if (!Lager.voll()) { blank(tempel([0, 0, 0, 0, 0], 'Grow'), h('h2', { class: 'mitteltext' }, 'Kein Internet'), h('p', { class: 'leise mitteltext' }, 'Beim ersten Mal auf diesem Gerät braucht Grow einmal Netz.'), h('button', { type: 'button', class: 'haupt', style: 'margin-top:20px', onclick: los }, 'Noch mal versuchen')); return; }
  }
  zeige(); Lager.abgleich();
  if (neu === true && navigator.standalone === false && navigator.maxTouchPoints > 1) aufsHandy();
}
document.body.replaceChildren(handy);
Konto.beiWechsel(() => location.reload());
/* Neue Versionen kommen von selbst: Der Service Worker sucht beim Öffnen und bei jeder Rückkehr aus dem Hintergrund und sagt „neu“.
   Dann lädt Grow einmal neu, aber nie, während jemand tippt, in einem Bogen oder einer Unterseite ist oder ein Video läuft.
   Passt es gerade nicht, holt es der nächste Wechsel des Bereichs oder die nächste Rückkehr nach. */
let liegtBereit = false;
const ungestoert = () => frei() && !seiten.length && !filmArbeit && !document.querySelector('form') && !handy.querySelector('.hinweis');
function neueFassung() {
  if (!liegtBereit || !ungestoert()) return false;
  liegtBereit = false;
  try { sessionStorage.setItem('grow-tab', S.tab); } catch { /* gesperrt, dann geht es auf „Heute“ weiter */ }
  location.reload();
  return true;
}
try { const t = sessionStorage.getItem('grow-tab'); sessionStorage.removeItem('grow-tab'); if (TABS[t]) S.tab = t; } catch { /* gesperrt */ }
if (!window.GROW_DEMO && 'serviceWorker' in navigator && location.protocol === 'https:') {   // die Vorschau (demo.html) läuft abgeschottet, dort gibt es keinen Service Worker
  let zuletzt = Date.now();
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'neu') { liegtBereit = true; neueFassung(); } });
  navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || neueFassung() || Date.now() - zuletzt < 6e5) return;   // höchstens alle zehn Minuten nachsehen
    zuletzt = Date.now();
    navigator.serviceWorker.ready.then((s) => { s.active?.postMessage('pruefe'); s.update().catch(() => {}); });
  });
}
addEventListener('DOMContentLoaded', los);
