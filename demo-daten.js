'use strict';
/* Erfundene Daten für die Vorschau (demo.html). Diese Datei ersetzt dort konto.js, zugang.js und die Datenbank: Sie bringt ein
   Konto „Max“ mit vier Freunden mit und eine Datenbank, die nur im Speicher liegt. Alles andere ist die echte App.
   Was da ist, hängt nur vom Datum ab. So passen die Situationen zusammen: Der Sonntag kennt die Einträge vom Mittwoch davor. */
window.GROW_DEMO = true;
window.Konto = (() => {
  const JETZT = new Date(), LAGE = window.LAGE, ID = (n) => `0000000${n}-0000-4000-8000-000000000000`;
  const ICH = ID('a'), JANNIS = ID(0), EMIL = ID(1), RUBEN = ID(2), PAUL = ID(3), NOAH = ID(4);
  const zwei = (n) => String(n).padStart(2, '0'), text = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`, datum = (t) => { const [j, m, d] = t.split('-').map(Number); return new Date(j, m - 1, d); };
  const plus = (t, n) => { const d = datum(t); d.setDate(d.getDate() + n); return text(d); }, um = (t, st, min = 0) => { const d = datum(t); d.setHours(st, min); return d; };
  const START = '2026-12-28', HEUTE = text(JETZT), GESTERN = plus(HEUTE, -1), nr = (t) => Math.round((datum(t) - datum(START)) / 864e5);
  // Würfel, der bei gleicher Frage immer gleich fällt: 0 bis 1
  const wurf = (...x) => { let a = 2166136261; for (const c of x.join('|')) a = Math.imul(a ^ c.charCodeAt(0), 16777619); a ^= a >>> 13; a = Math.imul(a, 1540483477); return ((a ^ (a >>> 15)) >>> 0) / 4294967296; };
  const aus = (l, ...x) => l[Math.floor(wurf(...x) * l.length)], reihum = (l, n) => l[((n % l.length) + l.length) % l.length];

  /* ---------- Gezeichnete Bilder ---------- */
  const figur = (haut, grund, b) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><rect width="300" height="400" fill="${grund}"/><rect y="330" width="300" height="70" fill="#000" opacity=".12"/><g fill="${haut}"><circle cx="150" cy="78" r="33"/><path d="M136 100h28v28h-28z"/><path d="M${150 - b} 142q${b - 14}-22 ${b} -22t${b} 22l-${b * 0.36} 118h-${b * 1.28}z"/><path d="M${150 - b} 138q-24 8-26 44l-4 78h20l12-84zM${150 + b} 138q24 8 26 44l4 78h-20l-12-84z"/></g><path d="M${150 - b * 0.68} 254h${b * 1.36}l6 72h-${b * 0.68 - 4}l-8-34-8 34h-${b * 0.68 - 4}z" fill="#2d3440"/></svg>`;
  const BILDER = {
    brot: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#e9d8bf"/><rect y="205" width="400" height="95" fill="#a9714b"/><ellipse cx="200" cy="226" rx="150" ry="16" fill="#7d4f33"/><path d="M62 210C54 126 118 74 200 74s146 52 138 136c-3 20-273 20-276 0z" fill="#c98544"/><path d="M76 198C76 128 130 90 200 88c-58 12-102 52-104 118z" fill="#e2a968"/><g fill="none" stroke="#8d5528" stroke-width="10" stroke-linecap="round"><path d="M136 120c16 20 24 42 24 70M190 102c16 24 24 54 24 88M246 110c14 22 20 48 20 78"/></g></svg>',
    huegel: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#5b7fa6"/><stop offset=".55" stop-color="#f0b48a"/></linearGradient></defs><rect width="400" height="700" fill="url(#a)"/><circle cx="276" cy="266" r="50" fill="#fff1d6"/><path d="M0 366 96 288l84 62 92-92 128 112v330H0z" fill="#a77a86"/><path d="M0 446c90-62 176-44 236-8s112 30 164-14v276H0z" fill="#6c6a57"/><path d="M0 548c120-70 262-62 400 6v146H0z" fill="#3a4a35"/><path d="M182 700c6-62 46-84 40-132 22 46-2 78 18 132z" fill="#d9c49a"/></svg>',
    seite: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#40586e"/><g transform="rotate(-4 200 150)"><path d="M36 40h160v224H36z" fill="#f7f1e3"/><path d="M204 40h160v224H204z" fill="#efe7d3"/><g stroke="#8c8472" stroke-width="5" stroke-linecap="round"><path d="M56 72h118M56 92h122M56 112h104M56 132h120M56 152h112M56 172h122M56 192h80M224 72h120M224 92h110M224 112h118M224 172h120M224 192h96"/></g><path d="M222 126h122v24H222z" fill="#f0cf5a"/><path d="M226 138h112" stroke="#6b5a1c" stroke-width="5" stroke-linecap="round"/></g></svg>',
    form0: figur('#d9a47e', '#c9d3da', 46), form1: figur('#d9a47e', '#d5d0c4', 50), form2: figur('#d9a47e', '#cdd6cd', 54),
  };
  const bild = (wer, name) => ({ art: 'bild', pfad: `${wer}/alle/${name}.svg` });

  /* ---------- Was die fünf so machen ---------- */
  const THEO = [['Gelesen', 'Markus 4', 'Aus dem kleinsten Korn wird der größte Strauch.'], ['Gelesen', 'Psalm 23', 'Auch im dunklen Tal geht jemand mit.'], ['Gehört', 'Folge über Augustinus', 'Er hat seine Fehler einfach aufgeschrieben.'], ['Gelesen', 'Lukas 15', 'Der Vater läuft dem Sohn entgegen.'], ['Geschaut', 'Vortrag über die Propheten', 'Die meisten wollten den Auftrag erst gar nicht.'], ['Gelesen', 'Sprüche 6', 'Die Ameise hat keinen Aufseher und sammelt trotzdem.'], ['Gelesen', 'Matthäus 6', 'Morgen sorgt für sich selbst.']];
  const BUECHER = ['Odyssee', 'Momo', 'Der alte Mann und das Meer', 'Der kleine Prinz', 'Krabat', 'Siddhartha'], BLIEB = { Odyssee: ['Odysseus baut sich das Floß selbst.', 'Er sagt den Phäaken erst spät, wer er ist.', 'Die Gefährten hören nicht auf ihn und zahlen dafür.'], Momo: ['Zuhören ist schwerer als reden.', 'Wer Zeit spart, hat am Ende keine.'], 'Der alte Mann und das Meer': ['Er redet mit dem Fisch wie mit einem Freund.', 'Er kommt mit leeren Händen heim und hat trotzdem gewonnen.'], 'Der kleine Prinz': ['Verantwortung kommt vom Vertrautmachen.'], Krabat: ['Freiheit kostet Mut, und den hat er nicht allein.'], Siddhartha: ['Wissen kann man weitergeben, Weisheit nicht.'] };
  const WERK = ['Kartoffelsuppe gekocht', 'Regal gebaut', 'Eine Stunde Klavier', 'Ein Gedicht geschrieben', 'Lied auf der Gitarre gelernt', 'Skizze vom Hafen gezeichnet', 'Fahrrad repariert', 'Pizza vom Teig an selbst gemacht'];
  const LEARNING = ['Wer früh anruft, bekommt noch am selben Tag eine Antwort.', 'Kalt duschen ist nur die ersten zehn Sekunden schlimm.', 'Ich höre besser zu, wenn das Handy in der Jacke bleibt.', 'Eine Pause ohne Bildschirm wirkt länger.', 'Fragen kostet weniger Zeit als Raten.', 'Müde Entscheidungen verschiebe ich auf morgens.', 'Zehn Minuten aufräumen hilft mir beim Anfangen.', 'Wer zuerst grüßt, bekommt fast immer ein Lächeln.', 'Ein kurzer Plan schlägt eine lange Liste.', 'Ich lese mehr, wenn das Buch auf dem Kissen liegt.', 'Ruhe ist auch Training.', 'Danke sagen verändert den ganzen Abend.', 'Neues lerne ich morgens doppelt so schnell.', 'Ein Nein spart drei Ausreden.'];
  const DANK = [['Abendessen mit allen am Tisch'], ['Gutes Gespräch auf dem Heimweg', 'Sonne in der Pause'], ['Ein Lehrer hat mir Zeit geschenkt'], ['Gesund aufgewacht', 'Tee mit Oma'], ['Mein Bruder hat mir geholfen', 'Der Bus kam pünktlich']];
  const GUT = ['Früh angefangen und den Vormittag genutzt.', 'Das Gespräch, vor dem ich mich gedrückt hatte.', 'Training durchgezogen, obwohl ich müde war.', 'Kein Handy beim Essen.'], SCHLECHT = ['Zu spät ins Bett.', 'Eine Stunde am Handy verloren.', 'Beim Lernen dreimal unterbrochen.', ''], JOURNAL = ['Heute war ich unruhig, bis ich angefangen habe. Danach lief es.', 'Viel geschafft, aber zu wenig Pausen.', 'Der Streit von gestern ist geklärt.', ''];
  const GYM = { 1: ['Push', 62], 3: ['Pull', 55], 5: ['Beine', 65] };   // Montag, Mittwoch, Freitag, Training um 18 Uhr
  // Wie zuverlässig jemand ist: Sport, Theologie, Buch, Erschaffen, Tagesziele, Report
  const ART = { [ICH]: [0.88, 0.82, 0.62, 0.7, 0.72, 0.96], [JANNIS]: [0.95, 0.94, 0.95, 0.9, 0.92, 1], [EMIL]: [0.6, 0.45, 0.85, 0.9, 0.6, 0.86], [RUBEN]: [0.95, 0.85, 0.4, 0.75, 0.85, 0.97], [PAUL]: [0.35, 0.3, 0.3, 0.4, 0.4, 0.5] };
  const TAGESZIELE = { [ICH]: ['Klavier üben', '10 Seiten lesen', 'Vokabeln wiederholen'], [JANNIS]: ['Kein Handy vor 9 Uhr', '20 Seiten lesen', 'Physik lernen'], [EMIL]: ['Bewerbung schreiben', '30 Minuten Englisch'], [RUBEN]: ['Klavier: linke Hand', '30 Minuten Mathe', 'Mama anrufen'], [PAUL]: ['Früh aufstehen'] };
  const zielAus = (t) => { const m = t.match(/^(\d+)(?:-mal| (Seiten|Minuten|km))/); return m ? { text: t, soll: Number(m[1]), einheit: m[2] || 'mal' } : { text: t, soll: null, einheit: null }; };

  const TAB = {}, dazu = (tab, z) => { (TAB[tab] ||= []).push({ geloescht: false, stand: +JETZT - 9e7, ...z }); }, zahl = { ziel: 0 };
  const ziel = (konto, art, ab, t, wert = 0, extra) => { const z = zielAus(t), n = ++zahl.ziel; dazu('app_ziele', { id: `0000000f-0000-4000-8000-${String(n).padStart(12, '0')}`, konto, art, ab, ...z, ist: z.soll ? wert : 0, ok: !z.soll && !!wert, nr: n, von: null, nur_ich: false, ...extra }); };

  const punkteVon = new Map(), fertigAm = new Map();
  /* Ein ganzer Tag. teil = der Tag läuft noch oder wurde vergessen: Dann sind nur diese Säulen da und kein Report */
  function tag(konto, t, teil) {
    const n = nr(t), p = ART[konto], eigen = konto === ICH, w = datum(t).getDay(), da = (i, k) => (teil ? teil.includes(k) : wurf(konto, t, k) < p[i]);
    const e = (feld, inhalt) => { if (feld !== 'journal' || eigen) dazu('app_eintraege', { konto, tag: t, feld, inhalt, nur_ich: feld === 'journal' }); };
    const geschrieben = !teil && (wurf(konto, t, 'report') < p[5] || (eigen && nr(HEUTE) - n < 12)), ok = {};
    if (!teil && !geschrieben && wurf(konto, t, 'leer') < 0.5) return;
    // Sport
    const gym = eigen ? GYM[w] : !(n % 2) && [reihum(['Oberkörper', 'Beine', 'Ganzkörper'], n), 50 + n % 17], gymDa = gym && (eigen ? um(t, 19) < JETZT : da(0, 'sport'));
    if (ok.sport = gymDa || (da(0, 'sport') && !(eigen && gym))) {
      const km = 3 + Math.floor(wurf(konto, t, 'km') * 5), lauf = w === 2 || w === 6 || w === 4;
      e('sport', { art: gymDa ? 'Gym' : lauf ? 'Laufen' : 'Spaziergang', km: gymDa ? 0 : lauf ? km : 0, minuten: gymDa ? 0 : lauf ? Math.round(km * 5.7) : 30 + 5 * km, text: '', gym: gymDa ? `${gym[0]}, ${gym[1]} Minuten` : '', ok: true, m: !gymDa && lauf && wurf(konto, t, 'foto') < 0.4 ? [bild(konto, 'huegel')] : [] });
    }
    if (ok.theo = da(1, 'theo')) { const [art, was, blieb] = aus(THEO, konto, t); e('theo', { art, was, blieb, ok: true, m: [] }); }
    let seiten = 0;
    if (ok.buch = da(2, 'buch')) { const was = reihum(BUECHER, Math.floor(n / 24) + 'a0123'.indexOf(konto[7])); seiten = 6 + Math.floor(wurf(konto, t, 'seiten') * 14); e('buch', { was, seiten, blieb: reihum(BLIEB[was], n), ok: true, m: wurf(konto, t, 'seite') < 0.15 ? [bild(konto, 'seite')] : [] }); }
    if (ok.werk = da(3, 'werk')) { const brot = konto === EMIL && n % 3 === 1; e('werk', { text: brot ? 'Sauerteigbrot gebacken' : aus(WERK, konto, t, 'w'), ok: true, m: brot ? [bild(konto, 'brot')] : [] }); }
    // Tagesziele. „10 Seiten lesen“ zählt mit den Seiten aus dem Buch
    const werte = TAGESZIELE[konto].slice(0, 2 + (n % 3 !== 0)).map((x, i) => { const { soll, einheit } = zielAus(x), an = teil ? teil.includes(`ziel${i}`) : wurf(konto, t, x) < p[4], wert = einheit === 'Seiten' ? seiten : soll ? (an ? soll : Math.round(soll * wurf(t, x, 'teil') * 0.8)) : an ? 1 : 0; ziel(konto, 'tag', t, x, teil && soll && einheit !== 'Seiten' && !an ? 0 : wert); return soll ? Math.min(1, wert / soll) : wert; });
    if (!geschrieben) return;
    const learning = reihum(LEARNING, n * 5 + parseInt(konto[7], 16) * 3), wie = ['sport', 'theo', 'ziele', 'buch', 'werk'].map((k) => (k === 'ziele' ? werte.reduce((a, x) => a + x, 0) / werte.length : ok[k] ? 1 : 0));
    e('learning', { text: learning, story: true, m: [] });
    e('dank', { liste: reihum(DANK, n + parseInt(konto[7], 16)), m: [] });
    e('journal', { gut: reihum(GUT, n), schlecht: reihum(SCHLECHT, n * 3), text: reihum(JOURNAL, n * 7), m: [] });
    const punkte = ['sport', 'theo', 'buch', 'werk'].filter((k) => ok[k]).length * 10 + werte.slice(0, 3).reduce((a, x) => a + Math.round(x * 10), 0);
    e('fertig', { am: +um(t, 21, n % 50), punkte, wie });
    punkteVon.set(konto, (punkteVon.get(konto) || 0) + punkte); fertigAm.set(konto, [...(fertigAm.get(konto) || []), t]);
  }

  /* ---------- Die Tage bis heute ---------- */
  for (let t = START; t < GESTERN; t = plus(t, 1)) for (const k of Object.keys(ART)) tag(k, t);
  const abends = JETZT.getHours() >= 20, vergessen = LAGE === 'gestern' || LAGE === 'beides';
  for (const k of Object.keys(ART)) tag(k, GESTERN, k === ICH && vergessen ? ['theo', 'ziel0'] : k === PAUL ? [] : null);
  tag(ICH, HEUTE, abends ? ['theo', 'ziel0'] : ['theo', 'ziel2']);
  tag(JANNIS, HEUTE, abends ? null : ['sport', 'theo', 'ziel0']); tag(EMIL, HEUTE, abends ? null : ['werk']); tag(RUBEN, HEUTE, ['sport', 'ziel0', 'ziel2']);

  /* ---------- Wochen, Monate, Jahr: Ziele und fertige Rückblicke ---------- */
  const bogen = (raum, feld, inhalt) => dazu('app_bogen', { konto: ICH, raum, feld, inhalt }), sonntag = plus(HEUTE, (7 - JETZT.getDay()) % 7);
  const W = { gut: ['Dreimal im Gym, ohne zu verhandeln.', 'Jeden Morgen vor der Schule gelesen.', 'Ich habe zwei Abende ganz ohne Handy geschafft.'], schlecht: ['Zu oft nach Mitternacht im Bett.', 'Das Buch lag drei Tage lang nur herum.', 'Am Wochenende gar nichts erschaffen.'], besser: ['Beim Dranbleiben.', 'Beim frühen Aufstehen.', 'Ich fange schneller an.'], anders: ['Das Buch abends auf das Kissen legen.', 'Handy ab 22 Uhr in die Küche.', 'Am Samstag etwas Eigenes bauen.'], wechsel: ['Vor dem Anruf bei meinem Onkel.', 'Ruben beim Umzug, und Jannis mir bei Mathe.', 'Das mit Oma über früher.'] };
  for (let ab = '2027-01-03', i = 0; ab <= plus(sonntag, 7); ab = plus(ab, 7), i++) {
    const naechste = ab > sonntag, vorbei = ab < sonntag || (LAGE === 'jahr' && ab < HEUTE);
    if (naechste) break;
    ziel(ICH, 'woche', ab, '3-mal ins Gym'); ziel(ICH, 'woche', ab, i % 2 ? '60 Seiten lesen' : '50 Seiten lesen'); ziel(ICH, 'woche', ab, reihum(['Schrank ausmisten', 'Oma besuchen', 'Fahrrad putzen', 'Zimmer umräumen'], i), vorbei && i % 3 !== 1);
    if (!vorbei) continue;
    for (const k of Object.keys(W)) bogen(`woche:${ab}`, k, { text: reihum(W[k], i), m: [] });
    bogen(`woche:${ab}`, 'stand', { schritt: 0, learning: reihum(LEARNING, i * 3 + 2), story: true, grund: 'Vergessen', was: 'Behalten', lief: i % 3 ? 'Gut' : 'Geht so', vergleich: { anders: 'Teilweise', schlecht: 'Besser' }, fort: false });
    bogen(`woche:${ab}`, 'stempel', { am: +um(ab, 18), punkte: 170 + 10 * (i % 9) }); punkteVon.set(ICH, punkteVon.get(ICH) + 170 + 10 * (i % 9));
  }
  const M = { gut: 'Ich bin fast jeden Tag drangeblieben.', schlecht: 'Zu wenig gelesen, zu viel am Handy.', besser: 'Im Training und beim frühen Aufstehen.', moment: ['Der erste Schnee auf dem Heimweg.', 'Nachts mit allen auf dem Dach.', 'Der Lauf am Rhein bei Sonnenaufgang.', 'Omas Geburtstag.'], stolz: 'Dass ich mich entschuldigt habe, obwohl es schwer war.', kraft: 'Die Klausuren. Ja, das war es wert.', menschen: 'Jannis. Ich habe es ihm gesagt.', gewohnheit: 'Morgens lesen bringt mich weiter. Abends scrollen bremst mich.', gedanke: 'Wer im Kleinen treu ist, ist es auch im Großen.' };
  const VORSATZ = ['Vor 23 Uhr das Handy weglegen', 'Jeden Tag eine Seite, egal wie müde', 'Zuerst das Schwere', 'Weniger reden, mehr machen'];
  for (let i = 0; i < 24; i++) {
    const ab = text(new Date(2027, i, 1)), key = `monat:${ab.slice(0, 7)}`, ende = text(new Date(2027, i + 1, 0));
    if (ab > HEUTE) break;
    const vorbei = ende < HEUTE, offen = LAGE === 'monat' && ende === GESTERN;
    ziel(ICH, 'monat', ab, '60 km laufen'); ziel(ICH, 'monat', ab, reihum(['Ein Klavierstück auswendig', 'Einen Brief schreiben', 'Etwas aus Holz bauen'], i), vorbei && i % 3 === 0);
    if (offen || ab !== HEUTE) bogen(key, 'vorsatz', { text: reihum(VORSATZ, i) });
    if (!vorbei || offen) continue;
    for (const [k, w] of Object.entries(M)) bogen(key, k, { text: Array.isArray(w) ? reihum(w, i) : w, m: [] });
    bogen(key, 'stand', { schritt: 0, learning: reihum(LEARNING, i * 4 + 1), story: true, grund: 'Keine Zeit', was: 'Kleiner machen', lief: i % 4 ? 'Gut' : 'Geht so', vergleich: { schlecht: 'Besser' }, fort: true });
    bogen(key, 'stempel', { am: +um(plus(ende, 1), 12, 10), punkte: 640 + 20 * (i % 5) }); punkteVon.set(ICH, punkteVon.get(ICH) + 640 + 20 * (i % 5));
  }
  ziel(ICH, 'jahr', '2027-01-01', 'Halbmarathon laufen', LAGE === 'jahr'); ziel(ICH, 'jahr', '2027-01-01', '700 km laufen'); ziel(ICH, 'jahr', '2027-01-01', 'Ein eigenes Lied schreiben');
  bogen('jahr:2027', 'vorsatz', { text: 'Erst machen, dann reden' });

  /* ---------- Gym-App: Trainings, Gewicht, Physik ---------- */
  const PLAN = { Push: [['bank', 'Bankdrücken', 60], ['schulter', 'Schulterdrücken', 35]], Pull: [['latzug', 'Latzug', 50], ['rudern', 'Rudern', 45]], Beine: [['kniebeuge', 'Kniebeuge', 70], ['sprint', 'Sprint 40 m', 0]] };
  const training = (konto, t, name, minuten, faktor) => {
    const woche = nr(t) / 7, uebungen = PLAN[name].map(([id, titel, kg]) => {
      if (!kg) return { id, name: titel, art: 'zeit', saetze: [0, 1, 2, 3].map((i) => ({ kg: 0, wdh: 1, zeit: Math.round((5.95 - 0.55 * (1 - Math.exp(-woche / 14)) * faktor + 0.05 * wurf(konto, t, i)) * 100) / 100 })) };
      const stufe = Math.floor(kg * 0.45 * (1 - Math.exp(-woche / 20)) * faktor / 2.5 * 3), last = kg + 2.5 * Math.floor(stufe / 3);
      return { id, name: titel, saetze: [{ kg: last, wdh: 6 + (stufe % 3) }, { kg: last, wdh: 5 + (stufe % 3) }] };
    });
    dazu('app_trainings', { konto, id: `t${t}`, tag: t, inhalt: { name, minuten, start: +um(t, 18), ende: +um(t, 18, 30) + minuten * 3e4, uebungen } });
  };
  for (let t = START; t <= HEUTE; t = plus(t, 1)) {
    const w = datum(t).getDay(), [name, minuten] = GYM[w] || [];
    if (name && um(t, 19) < JETZT) { training(ICH, t, name, minuten, 1); training(JANNIS, t, name, minuten + 4, 1.25); }
    // Diesen Sonntag fehlt das Wiegen noch: Das ist ein Schritt im Wochenrückblick
    if ((w === 0 && t !== HEUTE) || t === START) { const v = nr(t) / 7; dazu('app_gewicht', { konto: ICH, tag: t, inhalt: { kg: Math.round((71.8 + 5 * (1 - Math.exp(-v / 16)) + 0.5 * wurf(t) - 0.25) * 10) / 10 } }); dazu('app_gewicht', { konto: JANNIS, tag: t, inhalt: { kg: Math.round((78.4 - 3 * (1 - Math.exp(-v / 12)) + 0.4 * wurf(t, 1)) * 10) / 10 } }); }
  }
  for (let i = -1; i < 12; i++) { const m = text(new Date(2027, i, 1)); if (m < `${HEUTE.slice(0, 7)}-01` || (m === `${HEUTE.slice(0, 7)}-01` && HEUTE !== m)) dazu('app_form', { konto: ICH, monat: m, tag: m < START ? START : m, bild: `${ICH}/form/form${i < 2 ? 0 : i < 7 ? 1 : 2}.svg` }); }
  dazu('app_gym', { konto: ICH, inhalt: { plan: Object.entries(GYM).map(([w, [name]]) => ({ name, tage: [Number(w)] })) } });

  /* ---------- Storys und Threads ---------- */
  const vor = (stunden) => new Date(+JETZT - stunden * 36e5).toISOString();
  [[JANNIS, 'Tageslearning', 'Erst die schwere Aufgabe, dann das Handy. Heute zum ersten Mal durchgezogen.', null, 15], [JANNIS, 'Story', 'Sechs Kilometer vor der Schule.', 'huegel', 5], [EMIL, 'Tageslearning', 'Brotteig braucht Zeit und nicht mehr Mehl.', 'brot', 16], [RUBEN, 'Tageslearning', 'Ich lerne ein Stück schneller, wenn ich mit dem Schluss anfange.', null, 14]]
    .forEach(([konto, art, t, b, st], i) => dazu('app_storys', { id: `0000000e-0000-4000-8000-00000000000${i}`, konto, art, text: t, medium: b && { art: 'bild', pfad: `${konto}/story/${b}.svg` }, am: vor(st) }));
  let lfd = 0;
  const neu = () => `0000000d-0000-4000-8000-${String(++lfd).padStart(12, '0')}`, am = (n) => um(plus(START, n), 19).toISOString();
  const beitrag = (thread, ordner, konto, n, titel, inhalt, b) => dazu('app_beitraege', { id: neu(), thread, ordner, konto, titel, text: inhalt, medien: b ? [bild(konto, b)] : [], am: am(n) });
  const thread = (konto, titel, ton, n, lose, ordner) => { const id = neu(); dazu('app_threads', { id, konto, titel, ton, am: am(n) }); lose.forEach((b) => beitrag(id, null, ...b)); const faecher = (l, eltern) => { for (const [name, wer, drin, unter] of l) { const o = neu(); dazu('app_ordner', { id: o, thread: id, eltern, konto: wer, name, am: am(n + 1) }); drin.forEach((b) => beitrag(id, o, ...b)); faecher(unter || [], o); } }; faecher(ordner, null); };
  const BROT = `## Zutaten

- 500 g Mehl, am besten Type 1050
- 350 g lauwarmes Wasser
- 100 g Sauerteig
- 10 g Salz

## Am Abend

1. Mehl und Wasser mischen und **30 Minuten stehen lassen**.
2. Sauerteig und Salz dazu, fünf Minuten kneten.
3. Den Teig dreimal falten, immer mit einer halben Stunde Pause.
   - Hände nass machen, dann klebt nichts.
   - Der Teig soll jedes Mal straffer werden.
4. In die Schüssel legen, abdecken und über Nacht in den Kühlschrank.

## Am Morgen

Den Ofen mit dem Topf auf 240 Grad vorheizen. Das dauert länger, als man denkt, also **mindestens 40 Minuten**.

Brot einschneiden, in den heißen Topf legen und mit Deckel 25 Minuten backen. Danach ohne Deckel noch einmal 20 Minuten, bis die Kruste richtig dunkel ist.

> Vor dem Anschneiden eine Stunde warten. Das ist der schwerste Schritt.

| Mehl | Wasser | Ergebnis |
| --- | --- | --- |
| Type 550 | 330 g | mild und luftig |
| Type 1050 | 350 g | kräftig |
| Vollkorn | 400 g | dicht und saftig |`;
  thread(JANNIS, 'Ernährung', 'ziele', 0, [[PAUL, 11, 'Wasser', 'Eine volle Flasche auf den Schreibtisch stellen. Ist sie mittags leer, passt es.']], [
    ['Frühstück', JANNIS, [[JANNIS, 2, 'Skyr mit Haferflocken', '250 g Skyr, 60 g Haferflocken, Beeren. Rund 35 g Eiweiß und in drei Minuten fertig.'], [RUBEN, 8, 'Rührei für unterwegs', 'Drei Eier abends braten, morgens kalt ins Brot. Schmeckt besser, als es klingt.']]],
    ['Backen', EMIL, [], [['Brot', EMIL, [[JANNIS, 9, 'Fladenbrot aus der Pfanne', '300 g Mehl, 180 g Wasser, 1 TL Salz.\nZehn Minuten ruhen lassen, dünn ausrollen, zwei Minuten je Seite.']], [['Sauerteig', EMIL, [[EMIL, 10, 'Sauerteigbrot, Schritt für Schritt', BROT, 'brot'], [ICH, 12, 'Wenn der Teig nicht aufgeht', 'Meistens ist es zu kalt. Stell die Schüssel in den **ausgeschalteten Ofen** und mach nur das Licht an.']]]]]]],
    ['Einkaufen', JANNIS, [[JANNIS, 5, 'Meine feste Liste', 'Linsen, Eier, Skyr, Haferflocken, Thunfisch, Tiefkühlgemüse. Damit komme ich eine Woche hin.']]]]);
  thread(RUBEN, 'Theologie', 'theo', 1, [], [['Gleichnisse', RUBEN, [[RUBEN, 6, 'Der verlorene Sohn, Lukas 15', 'Der Vater läuft ihm entgegen, bevor der Sohn sich entschuldigen kann.'], [ICH, 12, 'Das Senfkorn, Markus 4', 'Aus dem kleinsten Korn wird der größte Strauch.']]], ['Psalmen', JANNIS, [[JANNIS, 9, 'Psalm 121', 'Lese ich vor Prüfungen. Kurz und beruhigt mich jedes Mal.']]]]);
  thread(ICH, 'Training', 'sport', 2, [[ICH, 7, 'Aufwärmen', 'Fünf Minuten Rad, dann zwei leichte Sätze von der ersten Übung.']], [['Laufen', JANNIS, [[JANNIS, 12, 'Runde über die Hügel', '6 Kilometer, zwei Anstiege. Am schönsten vor acht Uhr.', 'huegel']]]]);
  thread(EMIL, 'Bücher', 'buch', 3, [[EMIL, 4, 'Momo', 'Leicht zu lesen, und man denkt danach anders über Zeit nach.'], [ICH, 13, 'Odyssee', 'Mit einer Übersetzung in Prosa anfangen, dann kommt man gut rein.', 'seite']], []);

  /* ---------- Leute ---------- */
  const profil = (id, name, teilen) => ({ id, name, bild: null, gym_teilen: teilen, mails: true, erstellt_am: am(0) });
  TAB.app_profile = [profil(ICH, 'Max', true), profil(JANNIS, 'Jannis', true), profil(EMIL, 'Emil', false), profil(RUBEN, 'Ruben', false), profil(PAUL, 'Paul', false)];
  let anfragen = [{ art: 'an_mich', konto: NOAH, name: 'Noah', email: 'noah@beispiel.de', am: vor(3) }];
  const rpc = {
    app_staende: () => TAB.app_profile.map(({ id }) => { const l = fertigAm.get(id) || []; let serie = l.length ? 1 : 0; while (serie && l.at(-serie - 1) === plus(l.at(-1), -serie)) serie++; return { konto: id, punkte: Math.round((punkteVon.get(id) || 0) * (id === JANNIS ? 1.7 : id === RUBEN ? 1.35 : 1)), start: id === NOAH ? null : START, letzter: l.at(-1) || null, serie }; }),
    app_freund_anfragen_offen: () => anfragen,
    app_freund_anfragen: ({ p_email }) => { if (anfragen.some((a) => a.email === p_email)) return 'laeuft'; anfragen.push({ art: 'von_mir', konto: crypto.randomUUID(), name: null, email: p_email, am: new Date().toISOString() }); return 'ok'; },
    app_freund_antwort: ({ p_konto, p_ja }) => { anfragen = anfragen.filter((a) => a.konto !== p_konto); if (p_ja) TAB.app_profile.push(profil(p_konto, 'Noah', false)); return true; },
    app_freund_weg: ({ p_konto }) => { anfragen = anfragen.filter((a) => a.konto !== p_konto); TAB.app_profile = TAB.app_profile.filter((p) => p.id !== p_konto); return true; },
  };

  /* ---------- Datenbank im Speicher: genau das, was lager.js davon benutzt ---------- */
  let uhr = +JETZT - 1e7;
  for (const l of Object.values(TAB)) for (const z of l) z.geaendert_am = new Date(uhr++).toISOString();
  const antwort = (tun) => ({ then: (gut, schlecht) => new Promise((r) => { r({ data: structuredClone(tun() ?? null), error: null, status: 200 }); }).then(gut, schlecht) });
  function von(tab) {
    const filter = [], ordnung = [];
    let grenze = Infinity, tun = () => (TAB[tab] || []).filter((z) => filter.every((f) => f(z)));
    const wenn = (f) => { filter.push(f); return q; }, q = {
      select: () => q, eq: (k, w) => wenn((z) => z[k] === w), neq: (k, w) => wenn((z) => z[k] !== w), gte: (k, w) => wenn((z) => z[k] >= w), lte: (k, w) => wenn((z) => z[k] <= w),
      order: (k, o) => { ordnung.push([k, o?.ascending === false ? -1 : 1]); return q; }, limit: (n) => { grenze = n; return q; },
      update: (felder) => { const lies = tun; tun = () => lies().map((z) => Object.assign(z, felder)); return q; },
      upsert: (neue, { onConflict }) => { const ks = onConflict.split(','); tun = () => neue.map(({ vorher, ...z }) => { const l = (TAB[tab] ||= []), alt = l.find((x) => ks.every((k) => x[k] === z[k])), am_ = { geaendert_am: new Date().toISOString() }; return alt ? Object.assign(alt, z, am_) : (l.push({ ...z, ...am_ }), l.at(-1)); }); return q; },
      then: (gut, schlecht) => antwort(() => { const l = [...tun()]; for (const [k, r] of [...ordnung].reverse()) l.sort((a, b) => (a[k] < b[k] ? -r : a[k] > b[k] ? r : 0)); return l.slice(0, grenze); }).then(gut, schlecht),
    };
    return q;
  }
  const dateien = new Map(), datei = (pfad) => { const name = pfad.split('/').at(-1).replace('.svg', ''); return dateien.get(pfad) || (BILDER[name] && new Blob([BILDER[name]], { type: 'image/svg+xml' })); };
  const eimer = {
    upload: async (pfad, blob) => { dateien.set(pfad, blob); return { error: null }; }, move: async (a, b) => { const d = datei(a); if (d) dateien.set(b, d); dateien.delete(a); return { error: null }; }, remove: async (l) => { l.forEach((p) => dateien.delete(p)); return { error: null }; },
    download: async (pfad) => ({ data: datei(pfad) || null }), createSignedUrl: async (pfad) => { const d = datei(pfad); return { data: d ? { signedUrl: URL.createObjectURL(d) } : null }; },
  };

  // Links, die hier nirgends hinführen könnten: Die Gym-App öffnet ihre eigene Vorschau, einen echten Einladungslink gibt es nicht
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href], button');
    if (!a) return;
    if (a.matches('button')) { if (a.textContent === 'Einladungslink teilen') { e.stopPropagation(); hinweis('In der Vorschau gibt es keinen echten Link.'); } return; }
    if (a.getAttribute('href').includes('gym-trainer') || a.href.includes(':8766')) { e.preventDefault(); parent.postMessage({ app: 'gym', lage: /hochladen|Physik/.test(a.textContent) ? 'form' : /eintragen|ändern/.test(a.textContent) ? 'wiegen' : 'training' }, '*'); } else a.target = '_blank';
  }, true);

  const person = { id: ICH, name: 'Max', email: 'max@beispiel.de' };
  return { db: { from: von, rpc: (name, daten = {}) => antwort(() => rpc[name]?.(daten)), storage: { from: () => eimer }, auth: { getSession: async () => ({ data: { session: {} } }) } }, wer: () => person, umbenannt: (name) => { person.name = name; }, formular() {}, abmelden: async () => {}, beiWechsel() {} };
})();
