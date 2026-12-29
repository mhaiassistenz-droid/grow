'use strict';
/* Speicher von Grow. Regel: Was man eintippt, liegt sofort auf dem Handy (IndexedDB) und geht danach in die Datenbank.
   Lager.oeffne(konto)        lädt die Kopie vom Handy. Danach ist alles ohne Warten da, auch ohne Netz
   Lager.voll()               true, sobald dieses Gerät einmal alles vom Server geholt hat. Vorher nichts bearbeiten lassen!
   Lager.hole(tab, teile)     eine eigene Zeile · Lager.alle(tab) alle Zeilen einer Tabelle
   Lager.sichere(tab, zeile)  speichert und schickt ab. Die Zeile darf dafür direkt geändert werden
   Lager.abgleich()           holt Neues und schickt Offenes, läuft auch von selbst
   Lager.freund(was, daten)   Anfrage schicken, beantworten, Freundschaft beenden. Braucht Netz, wirft nie · Lager.anfragen() die offenen
   Lager.halt(an)             solange ein Bogen offen ist, wird nur geschickt, damit sich unter den Fingern nichts ändert
   Bilder: neuesMedium(blob, typ, ordner) → Pfad · mediumUrl(pfad) · umziehen(von, ordner) · wegMit(pfad) · hochStand(pfad) */

// Alle Uhrzeiten der App kommen von hier. GROW_VERSATZ gibt es nur in den Tests, um Monate durchzuspielen.
const jetzt = () => new Date(Date.now() + (window.GROW_VERSATZ || 0));

const Lager = (() => {
  const { db } = Konto, EIMER = 'app-medien';
  // Schlüssel und Spalten je Tabelle. Reihenfolge = Reihenfolge beim Schicken: ein Ordner braucht erst seinen Thread.
  const TAB = {
    app_eintraege: ['konto,tag,feld', 'inhalt,nur_ich'], app_ziele: ['id', 'konto,art,ab,text,soll,einheit,ist,ok,nr,von,nur_ich,geloescht'], app_bogen: ['konto,raum,feld', 'inhalt'], app_storys: ['id', 'konto,art,text,medium,am,geloescht'],
    app_threads: ['id', 'konto,titel,ton,am,geloescht'], app_ordner: ['id', 'thread,eltern,konto,name,am,geloescht'], app_beitraege: ['id', 'thread,ordner,konto,titel,text,medien,am,geloescht'],
    app_verlegt: ['konto,tag,plan', 'auf'], app_trainings: ['konto,id', 'tag,inhalt,geloescht'], app_gewicht: ['konto,tag', 'inhalt,geloescht'], app_form: ['konto,monat', 'tag,bild,geloescht'], app_gym: ['konto', 'inhalt'],
  };
  const GEMEINSAM = ['app_threads', 'app_ordner', 'app_beitraege'];
  for (const t of Object.keys(TAB)) TAB[t] = { schluessel: TAB[t][0].split(','), spalten: [...TAB[t][0].split(','), ...TAB[t][1].split(','), 'stand'] };
  const schluessel = (tab, z) => `${tab}|${TAB[tab].schluessel.map((k) => z[k]).join('|')}`;

  let ich = null, idb = null, version = 0, haltAn = false, zustand = 'neu', zuletzt = 0, gruppeNr = 0, melde = () => {};
  let zeilen = new Map(), raus = new Map(), basis = new Map(), hoch = new Map(), fremd = new Map(), merk = new Map();
  const urls = new Map(), imKopf = new Map();   // Adressen für Bilder · Dateien, falls das Handy sie nicht speichern konnte

  /* ---------- Speicher auf dem Handy ---------- */
  const FAECHER = ['zeilen', 'raus', 'fremd', 'medien', 'hoch', 'merk'];
  const auf = (konto) => new Promise((gut) => {
    const uhr = setTimeout(() => gut(null), 4000), fertig = (x) => { clearTimeout(uhr); gut(x); };
    try {
      const r = indexedDB.open(`grow-${konto}`, 1);
      r.onupgradeneeded = () => FAECHER.forEach((f) => r.result.createObjectStore(f));
      r.onsuccess = () => { r.result.onclose = () => { idb = null; }; r.result.onversionchange = () => { r.result.close(); idb = null; }; fertig(r.result); };
      r.onerror = () => fertig(null);
    } catch { fertig(null); }
  });
  const lies = (fach) => new Promise((gut) => { try { const t = idb.transaction(fach).objectStore(fach), k = t.getAllKeys(), w = t.getAll(); w.onsuccess = () => gut(new Map(k.result.map((x, i) => [x, w.result[i]]))); w.onerror = () => gut(new Map()); } catch { gut(new Map()); } });
  const liesEins = (fach, k) => new Promise((gut) => { try { const r = idb.transaction(fach).objectStore(fach).get(k); r.onsuccess = () => gut(r.result); r.onerror = () => gut(undefined); } catch { gut(undefined); } });
  // Bilder und Videos liegen als reine Bytes im Speicher: Dateien (Blob) nimmt Safari im privaten Modus nicht an
  const alsBytes = async (blob) => ({ puffer: await blob.arrayBuffer(), typ: blob.type, am: Date.now() });
  const alsDatei = (m) => m && (m.blob || new Blob([m.puffer], { type: m.typ }));
  // was = [[fach, schlüssel, wert]], ohne Wert wird gelöscht. Alles zusammen oder gar nicht.
  async function schreibe(was, nochmal = true) {
    if (!was.length) return true;
    if (!idb && ich) idb = await auf(ich);
    const klappt = idb && await new Promise((gut) => { try { const t = idb.transaction([...new Set(was.map((w) => w[0]))], 'readwrite'); for (const [f, k, w] of was) { if (w === undefined) t.objectStore(f).delete(k); else t.objectStore(f).put(w, k); } t.oncomplete = () => gut(true); t.onerror = t.onabort = () => gut(false); } catch { gut(false); } });
    if (klappt || !nochmal) return !!klappt;
    idb = null;   // iPhones schließen die Verbindung im Hintergrund manchmal: einmal neu öffnen
    return schreibe(was, false);
  }

  /* ---------- Zeilen ---------- */
  // gleiche Inhalte ergeben den gleichen Text, egal in welcher Reihenfolge die Felder stehen
  const kanon = (x) => JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
  const kopie = (tab, z) => Object.fromEntries(TAB[tab].spalten.filter((k) => z[k] !== undefined).map((k) => [k, z[k]]));
  const ersetze = (ziel, quelle) => { for (const k of Object.keys(ziel)) if (!(k in quelle)) delete ziel[k]; return Object.assign(ziel, quelle); };
  const merkeBasis = (k, z) => { if (z.inhalt) basis.set(k, kanon(z.inhalt)); };

  function sichere(tab, z) {
    z.konto ??= ich;
    const k = schluessel(tab, z), vorher = raus.has(k) ? raus.get(k).vorher : z.stand ?? null;   // Stand, den die Datenbank zuletzt hatte
    z.stand = Math.max(+jetzt(), (z.stand || 0) + 1);
    zeilen.set(k, z);
    raus.set(k, { tab, vorher, basis: raus.get(k)?.basis ?? basis.get(k) ?? null });
    version++;
    const { stand } = z;
    notiere(k, { tab, vorher, basis: raus.get(k).basis, z: kopie(tab, z) });
    const fest = schreibe([['zeilen', k, { tab, ...kopie(tab, z) }], ['raus', k, raus.get(k)]]);
    fest.then((klappt) => { if (klappt && zeilen.get(k)?.stand === stand) notiere(k); });
    bald();
    return fest;
  }
  /* IndexedDB schreibt nebenbei. Wer die App im selben Moment schließt, hätte das Letzte verloren. Darum steht jede Änderung
     sofort als Notiz im localStorage, bis sie wirklich gespeichert ist. Beim nächsten Start wird nachgeholt, was dort noch liegt. */
  const NOTIZ = 'grow-notiz|';
  const notiere = (k, w) => { try { if (w) localStorage.setItem(`${NOTIZ}${ich}|${k}`, JSON.stringify(w)); else localStorage.removeItem(`${NOTIZ}${ich}|${k}`); } catch { /* voll oder gesperrt: IndexedDB reicht */ } };
  const notizen = (konto) => { try { return Object.keys(localStorage).filter((x) => x.startsWith(`${NOTIZ}${konto}|`)); } catch { return []; } };
  async function notizenHolen() {
    const neu = [], fertig = notizen(ich);
    for (const x of fertig) {
      try {
        const { tab, vorher, basis: b, z } = JSON.parse(localStorage.getItem(x)), k = schluessel(tab, z), l = zeilen.get(k);
        if (l && l.stand >= z.stand) continue;
        zeilen.set(k, z); raus.set(k, { tab, vorher, basis: b }); neu.push(['zeilen', k, { tab, ...z }], ['raus', k, raus.get(k)]);
      } catch { /* unlesbar */ }
    }
    if (await schreibe(neu)) for (const x of fertig) localStorage.removeItem(x);
  }

  /* Zeile vom Server. Gibt es hier noch Ungesendetes, gewinnt je Feld im Inhalt, was sich hier geändert hat. So geht nichts
     verloren, wenn man auf zwei Geräten am selben Tag schreibt. */
  function nimm(tab, s, neu) {
    const k = schluessel(tab, s), l = zeilen.get(k), r = raus.get(k);
    if (l && l.stand === s.stand) {   // war schon angekommen
      if (r) { raus.delete(k); merkeBasis(k, s); neu.push(['raus', k]); }
      const fehlt = TAB[tab].spalten.filter((f) => s[f] != null && l[f] === undefined);   // Spalte, die eine ältere Fassung der App noch nicht kannte
      if (!fehlt.length) return false;
      for (const f of fehlt) l[f] = s[f];
      neu.push(['zeilen', k, { tab, ...kopie(tab, l) }]);
      return true;
    }
    if (r) {
      if (r.vorher !== s.stand) { r.vorher = s.stand; neu.push(['raus', k, r]); }
      if (!s.inhalt) { if (s.stand < l.stand) return false; } else {
        const vorher = JSON.parse(r.basis || '{}'), misch = { ...s.inhalt };
        if (kanon(s.inhalt) === r.basis) return false;
        // Auf beiden Geräten neu angelegt: Was hier leer blieb, überschreibt nicht, was dort steht
        const leer = (v) => v == null || v === '' || v === 0 || v === false || (Array.isArray(v) && !v.length);
        for (const f of new Set([...Object.keys(l.inhalt), ...Object.keys(vorher)])) if (kanon(l.inhalt[f]) !== kanon(vorher[f]) && (r.basis || !leer(l.inhalt[f]))) { if (f in l.inhalt) misch[f] = l.inhalt[f]; else delete misch[f]; }
        r.basis = kanon(s.inhalt);
        if (kanon(misch) !== r.basis || !!l.nur_ich !== !!s.nur_ich) {
          if (s.nur_ich) l.nur_ich = true;   // im Zweifel privat
          ersetze(l.inhalt, misch); l.stand = Math.max(l.stand, s.stand) + 1;
          neu.push(['zeilen', k, { tab, ...kopie(tab, l) }], ['raus', k, r]);
          return true;
        }
      }
      raus.delete(k); neu.push(['raus', k]);
    }
    const z = kopie(tab, s);
    if (l) { if (l.inhalt && z.inhalt) z.inhalt = ersetze(l.inhalt, z.inhalt); ersetze(l, z); } else zeilen.set(k, z);
    merkeBasis(k, z);
    neu.push(['zeilen', k, { tab, ...kopie(tab, z) }]);
    return true;
  }

  /* ---------- Abgleich mit der Datenbank ---------- */
  const NETZ = new Error('netz');
  const pruefe = ({ data, error, status }) => { if (error) { if (!error.code || status >= 500 || status === 429 || status === 401 || status === 0) throw NETZ; throw error; } return data; };
  const tagText = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const tagVor = (n) => { const d = jetzt(); d.setDate(d.getDate() - n); return tagText(d); };

  // ganz = Menge: noch einmal alles holen und darin sammeln, was es für mich gibt
  async function holenTab(tab, neu, ganz) {
    let ab = ganz ? null : merk.get(`ab|${tab}`), anders = false;
    for (;;) {
      let f = db.from(tab).select('*').order('geaendert_am').limit(1000);
      if (!GEMEINSAM.includes(tab)) f = f.eq('konto', ich);
      if (ab) f = f.gte('geaendert_am', ab);
      const l = pruefe(await f);
      for (const s of l) { anders = nimm(tab, s, neu) || anders; if (ganz) ganz.add(schluessel(tab, s)); }
      if (l.length) { const letzte = l.at(-1).geaendert_am, weiter = l.length === 1000 ? letzte : new Date(Date.parse(letzte) - 5000).toISOString(); if (l.length === 1000 && weiter === ab) throw new Error('hängt'); ab = weiter; merk.set(`ab|${tab}`, ab); neu.push(['merk', `ab|${tab}`, ab]); }
      if (l.length < 1000) return anders;
    }
  }
  function nimmTage(konten, von, bis, eintraege, ziele, neu) {
    let anders = false;
    for (const konto of konten) for (let d = new Date(`${von}T12:00`); tagText(d) <= bis; d.setDate(d.getDate() + 1)) {
      const tag = tagText(d), k = `${konto}|${tag}`, w = { e: Object.fromEntries(eintraege.filter((x) => x.konto === konto && x.tag === tag).map((x) => [x.feld, { inhalt: x.inhalt }])), z: ziele.filter((x) => x.konto === konto && x.ab === tag).sort((a, b) => a.nr - b.nr) };
      if (kanon(w) === kanon(fremd.get(k) || null)) continue;
      fremd.set(k, w); neu.push(['fremd', k, w]); anders = true;
    }
    return anders;
  }
  const ZIELFELDER = 'id,konto,art,ab,text,soll,einheit,ist,ok,nr';
  async function holenGruppe(neu) {
    const gestern = tagVor(1), heute = tagVor(0), nr = ++gruppeNr;
    const [leute, staende, storys, eintraege, ziele, anfragen] = (await Promise.all([
      db.from('app_profile').select('id,name,bild,gym_teilen,mails,erstellt_am'), db.rpc('app_staende'),
      db.from('app_storys').select('id,konto,art,text,medium,am').neq('konto', ich).eq('geloescht', false).order('am'),
      db.from('app_eintraege').select('konto,tag,feld,inhalt').neq('konto', ich).gte('tag', gestern).lte('tag', heute),
      db.from('app_ziele').select(ZIELFELDER).neq('konto', ich).eq('art', 'tag').gte('ab', gestern).lte('ab', heute), db.rpc('app_freund_anfragen_offen')])).map(pruefe);
    if (nr !== gruppeNr || !leute.some((p) => p.id === ich)) return false;   // eine ältere Antwort überschreibt keine neuere
    const gruppe = { leute: leute.map((p) => ({ ...p, ...staende.find((s) => s.konto === p.id) })), storys, anfragen };
    let anders = nimmTage(leute.map((p) => p.id).filter((p) => p !== ich), gestern, heute, eintraege, ziele, neu);
    if (kanon(gruppe) !== kanon(merk.get('gruppe') || null)) { merk.set('gruppe', gruppe); neu.push(['merk', 'gruppe', gruppe]); anders = true; }
    return anders;
  }
  /* Ändert sich der Freundeskreis, passt „nur Neues holen“ für Threads nicht mehr: Von neuen Freunden kommt Altes dazu, von früheren
     fällt etwas weg. Dann wird einmal alles geholt, und was nicht mehr dabei ist, verschwindet auch von diesem Gerät. */
  const kreis = () => `v2|${(merk.get('gruppe')?.leute || []).map((p) => p.id).sort().join()}`;   // neue Nummer = jedes Gerät holt Threads, Ordner und Beiträge einmal neu (v2: Ordner in Ordnern)
  async function raeumeAuf(da, neu) {
    const kenne = new Set([ich, ...merk.get('gruppe').leute.map((p) => p.id)]), vorher = neu.length;
    for (const [k, z] of zeilen) {
      const tab = k.split('|')[0];
      if (GEMEINSAM.includes(tab) && !da.has(k) && !raus.has(k)) { zeilen.delete(k); basis.delete(k); neu.push(['zeilen', k]); }
    }
    for (const [k, r] of raus) {   // ungesendeter Ordner in einem verschwundenen Thread: würde nie angenommen. Beiträge darin bleiben, ohne Ordner
      const o = zeilen.get(k);
      if (r.tab !== 'app_ordner' || zeilen.has(`app_threads|${o?.thread}`)) continue;
      raus.delete(k); zeilen.delete(k); notiere(k); neu.push(['raus', k], ['zeilen', k]);
      for (const [b, z] of zeilen) if (o && b.startsWith('app_beitraege|') && z.ordner === o.id) { z.ordner = null; sichere('app_beitraege', z); }
    }
    for (const k of [...fremd.keys()]) if (!kenne.has(k.split('|')[0])) { fremd.delete(k); neu.push(['fremd', k]); }
    for (const [pfad, u] of urls) if (!kenne.has(pfad.split('/')[0])) { if (u.startsWith('blob:')) URL.revokeObjectURL(u); urls.delete(pfad); }
    const pfade = await new Promise((gut) => { try { const q = idb.transaction('medien').objectStore('medien').getAllKeys(); q.onsuccess = () => gut(q.result); q.onerror = () => gut([]); } catch { gut([]); } });
    for (const pfad of pfade) if (!kenne.has(pfad.split('/')[0])) neu.push(['medien', pfad]);
    return neu.length > vorher;
  }
  async function holen() {
    const neu = [], stand = kreis(), ganz = stand !== merk.get('kreis') && new Set(), l = await Promise.allSettled([...Object.keys(TAB).map((t) => holenTab(t, neu, GEMEINSAM.includes(t) && ganz)), holenGruppe(neu)]), fehler = l.find((x) => x.status === 'rejected');
    let geraeumt = false;
    if (!fehler && merk.get('gruppe')) {
      if (ganz) { geraeumt = await raeumeAuf(ganz, neu); merk.set('kreis', stand); neu.push(['merk', 'kreis', stand]); }
      if (kreis() !== stand) nochmal = true;   // hat sich gerade eben geändert: gleich noch eine Runde
    }
    if (!fehler && !merk.get('voll')) { merk.set('voll', true); neu.push(['merk', 'voll', true]); }
    version++;
    await schreibe(neu);   // auch wenn das Netz mittendrin weg war: was schon da ist, bleibt da
    if (fehler) throw fehler.reason;
    return geraeumt || l.some((x) => x.value);
  }
  async function schicke(tab, ks) {
    const z = ks.map((k) => structuredClone({ ...kopie(tab, zeilen.get(k)), vorher: raus.get(k).vorher ?? null })), a = await db.from(tab).upsert(z, { onConflict: TAB[tab].schluessel.join(','), defaultToNull: false }).select([...TAB[tab].schluessel, 'stand'].join(','));
    let da;
    try { da = new Map(pruefe(a).map((x) => [schluessel(tab, x), x.stand])); } catch (f) {
      if (f === NETZ) throw f;
      if (ks.length > 1) { let alt = false; for (const k of ks) alt = await schicke(tab, [k]) || alt; return alt; }   // eine kaputte Zeile hält die anderen nicht auf
      raus.get(ks[0]).fehler = f.message; console.warn('Grow: nicht angenommen', tab, f.message);
      return false;
    }
    const neu = [];
    let aelter = false;
    z.forEach((x, i) => {
      if (da.get(ks[i]) !== x.stand) { aelter = true; return; }   // dort steht etwas, das wir noch nicht kennen: erst holen und zusammenführen
      if (zeilen.get(ks[i]).stand === x.stand) { raus.delete(ks[i]); neu.push(['raus', ks[i]]); merkeBasis(ks[i], x); } else { raus.get(ks[i]).vorher = x.stand; if (x.inhalt) raus.get(ks[i]).basis = kanon(x.inhalt); neu.push(['raus', ks[i], raus.get(ks[i])]); }
    });
    await schreibe(neu);
    return aelter;
  }
  async function schicken() {
    let aelter = false;
    for (const tab of Object.keys(TAB)) {
      const ks = [...raus].filter(([, r]) => r.tab === tab && !r.fehler).map(([k]) => k);
      if (tab === 'app_ordner') { const tief = (k) => { let n = 0; for (let x = zeilen.get(k)?.eltern; x && n < 50 && raus.has(`app_ordner|${x}`); x = zeilen.get(`app_ordner|${x}`)?.eltern) n++; return n; }; ks.sort((a, b) => tief(a) - tief(b)); }   // der äußere Ordner zuerst
      for (let i = 0; i < ks.length; i += 100) aelter = await schicke(tab, ks.slice(i, i + 100)) || aelter;
    }
    return aelter;
  }
  /* Große Dateien gehen in Stücken hoch (TUS, Supabase will genau 6 MB je Stück). Reißt das Netz ab oder geht die App zu, geht es
     beim nächsten Mal dort weiter. Zwischen zwei Stücken darf anderes vor, damit ein langes Video keinen Text aufhält. */
  const STUECK = 6 * 1024 * 1024;
  async function stueckweise(pfad, blob, w) {
    const { url, schluessel: apikey } = window.ZUGANG, ort = `${url}/storage/v1/upload/resumable`;
    const ruf = async (adresse, method, kopf, body) => {
      const { data } = await db.auth.getSession();
      if (!data.session) throw NETZ;
      const a = await fetch(adresse, { method, body, headers: { Authorization: `Bearer ${data.session.access_token}`, apikey, 'Tus-Resumable': '1.0.0', ...kopf } }).catch(() => { throw NETZ; });
      if (a.status >= 500 || a.status === 429 || a.status === 401) throw NETZ;
      return a;
    };
    let ab = null;
    if (w.tus) { const a = await ruf(w.tus, 'HEAD', {}); if (a.ok) ab = Number(a.headers.get('Upload-Offset')); else delete w.tus; }   // nach einem Tag vergisst der Server angefangene
    if (ab === null) {
      const a = await ruf(ort, 'POST', { 'Upload-Length': String(blob.size), 'x-upsert': 'true', 'Upload-Metadata': Object.entries({ bucketName: EIMER, objectName: pfad, contentType: w.typ, cacheControl: '31536000' }).map(([k, v]) => `${k} ${btoa(v)}`).join() });
      if (!a.ok) return { error: { message: (await a.text()).slice(0, 200) || String(a.status), statusCode: a.status } };
      w.tus = new URL(a.headers.get('Location'), ort).href; ab = 0;
      await schreibe([['hoch', pfad, w]]);
    }
    while (ab < blob.size) {
      w.anteil = ab / blob.size;
      if (hoch.get(pfad) !== w) return { fort: true };   // inzwischen verschoben oder gelöscht
      const a = await ruf(w.tus, 'PATCH', { 'Upload-Offset': String(ab), 'Content-Type': 'application/offset+octet-stream' }, blob.slice(ab, ab + STUECK));
      if (a.status === 409) { const s = await ruf(w.tus, 'HEAD', {}); if (s.ok) { ab = Number(s.headers.get('Upload-Offset')); continue; } }
      if (!a.ok) { delete w.tus; if ([404, 409, 410].includes(a.status)) throw NETZ; return { error: { message: (await a.text()).slice(0, 200) || String(a.status), statusCode: a.status } }; }
      ab = Number(a.headers.get('Upload-Offset'));
      if (nochmal && ab < blob.size) { w.anteil = ab / blob.size; return { spaeter: true }; }
    }
    return { error: null };
  }
  async function schickeMedien() {
    const ort = db.storage.from(EIMER);
    for (const [pfad, w] of [...hoch]) {
      if (w.fehler || hoch.get(pfad) !== w) continue;
      let a;
      if (w.was === 'hoch') { const blob = imKopf.get(pfad) || alsDatei(await liesEins('medien', pfad)) || (w.quelle && alsDatei(await liesEins('medien', w.quelle))); if (!blob) { w.fehler = 'Datei fehlt'; continue; } a = blob.size > STUECK && !window.GROW_DEMO ? await stueckweise(pfad, blob, w) : await ort.upload(pfad, blob, { contentType: w.typ, upsert: true, cacheControl: '31536000' }); if (a.spaeter) return; if (a.fort) continue; }
      else if (w.was === 'um') a = await ort.move(w.von, pfad); else a = await ort.remove([pfad]);
      const s = Number(a.error?.statusCode || a.error?.status || 0);
      if (a.error && !(w.was === 'um' && s === 404)) { if (!s || s >= 500 || s === 429 || s === 401) throw NETZ; w.fehler = a.error.message; console.warn('Grow: Datei nicht angenommen', a.error.message); continue; }
      if (hoch.get(pfad) !== w) { if (w.was === 'hoch') await ort.remove([pfad]); continue; }   // inzwischen verschoben oder gelöscht
      hoch.delete(pfad); await schreibe([['hoch', pfad]]);
    }
  }

  let laeuft = null, nochmal = false, uhr, seit = 0, pause = 4000;
  function abgleich() {
    if (!ich) return Promise.resolve();
    if (laeuft) { nochmal = true; return laeuft; }
    const fuer = ich;
    clearTimeout(uhr); uhr = null; seit = 0;
    laeuft = (async () => {
      let anders = false;
      try {
        for (let i = 0; i < 5; i++) {
          nochmal = false;
          if (!(await db.auth.getSession()).data.session) throw NETZ;   // abgemeldet oder Sitzung gerade nicht erneuerbar: später
          if (!haltAn) anders = await holen() || anders;
          if (ich !== fuer) return;
          const aelter = await schicken();
          await schickeMedien();
          if (!nochmal && !(aelter && !haltAn)) break;
        }
        zustand = 'gut'; zuletzt = Date.now(); pause = 4000;
      } catch (f) {
        if (f !== NETZ) console.warn('Grow: Abgleich', f);
        zustand = 'netz';
        uhr = setTimeout(abgleich, pause); pause = Math.min(pause * 2, 60000);
      }
      if (ich === fuer) melde(anders);
    })().finally(() => { laeuft = null; if (nochmal && zustand === 'gut') bald(); });
    return laeuft;
  }
  // Beim Tippen kurz warten, aber nie länger als vier Sekunden
  function bald() { const t = Date.now(); seit ||= t; clearTimeout(uhr); uhr = setTimeout(abgleich, Math.max(0, Math.min(900, seit + 4000 - t))); }

  /* ---------- Bilder und Videos ---------- */
  const ENDUNG = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };
  async function neuesMedium(blob, typ, ordner) {
    const art = typ.split(';')[0];
    if (!ENDUNG[art]) throw new Error('format');
    if (blob.size > 50 * 1024 * 1024) throw new Error('gross');
    const pfad = `${ich}/${ordner}/${crypto.randomUUID()}.${ENDUNG[art]}`, w = { was: 'hoch', typ: art };
    urls.set(pfad, URL.createObjectURL(blob)); hoch.set(pfad, w);
    imKopf.set(pfad, blob);   // bis es sicher auf dem Handy liegt
    if (await schreibe([['medien', pfad, await alsBytes(blob)], ['hoch', pfad, w]])) imKopf.delete(pfad);
    bald();
    return pfad;
  }
  const dateiVon = async (pfad) => { const b = imKopf.get(pfad) || alsDatei(await liesEins('medien', pfad)); if (b) return b; const { data } = await db.storage.from(EIMER).download(pfad); return data || null; };
  const holtGerade = new Map();
  // Adresse zum Anzeigen: sofort, wenn schon da, sonst als Versprechen. null = (noch) nicht zu bekommen
  function mediumUrl(pfad) {
    if (urls.has(pfad)) return urls.get(pfad);
    if (holtGerade.has(pfad)) return holtGerade.get(pfad);
    const p = (async () => {
      const da = imKopf.get(pfad) || alsDatei(await liesEins('medien', pfad));
      if (da) { const u = URL.createObjectURL(da); urls.set(pfad, u); return u; }
      if (/\.(mp4|mov|webm)$/.test(pfad)) { const { data } = await db.storage.from(EIMER).createSignedUrl(pfad, 3600); if (data) { urls.set(pfad, data.signedUrl); setTimeout(() => urls.delete(pfad), 3300e3); } return data?.signedUrl || null; }   // Videos nicht ganz laden
      const blob = await dateiVon(pfad);
      if (!blob) return null;
      alsBytes(blob).then((m) => schreibe([['medien', pfad, m]])).catch(() => {});
      const u = URL.createObjectURL(blob); urls.set(pfad, u);
      return u;
    })().catch(() => null).finally(() => holtGerade.delete(pfad));
    holtGerade.set(pfad, p);
    return p;
  }
  // In einen anderen Ordner, z. B. von „alle“ nach „privat“. Gibt den neuen Pfad zurück.
  function umziehen(von, ordner) {
    const [konto, , name] = von.split('/'), nach = `${konto}/${ordner}/${name}`, alt = hoch.get(von), w = alt?.was === 'hoch' ? alt : { was: 'um', von: alt?.von || von };
    if (nach === von) return von;
    if (w.was === 'hoch') { w.quelle = von; delete w.tus; delete w.anteil; }   // Angefangenes liegt unter dem alten Namen, also von vorn
    hoch.delete(von);
    if (w.von === nach) schreibe([['hoch', von]]); else { hoch.set(nach, w); schreibe([['hoch', von], ['hoch', nach, w]]); }
    if (urls.has(von)) urls.set(nach, urls.get(von));
    if (imKopf.has(von)) { imKopf.set(nach, imKopf.get(von)); imKopf.delete(von); }
    liesEins('medien', von).then((m) => m && schreibe([['medien', nach, m], ['medien', von]])).then(bald);
    return nach;
  }
  function wegMit(pfad) {
    const nurHier = hoch.get(pfad)?.was === 'hoch', w = { was: 'weg' };
    if (nurHier) hoch.delete(pfad); else hoch.set(pfad, w);
    imKopf.delete(pfad);
    schreibe([['medien', pfad], ['hoch', pfad, nurHier ? undefined : w]]);
    bald();
  }

  /* ---------- Auf und zu ---------- */
  async function oeffne(konto) {
    if (ich === konto) return;
    ich = konto; zustand = 'neu'; pause = 4000;
    idb = await auf(konto);
    [zeilen, raus, fremd, hoch, merk] = idb ? await Promise.all(['zeilen', 'raus', 'fremd', 'hoch', 'merk'].map(lies)) : [new Map(), new Map(), new Map(), new Map(), new Map()];
    basis = new Map();
    for (const [k, z] of zeilen) { delete z.tab; if (!raus.has(k)) merkeBasis(k, z); }
    await notizenHolen();
    for (const r of [...raus.values(), ...hoch.values()]) delete r.fehler;   // beim nächsten Start noch mal versuchen
    version++;
    navigator.storage?.persist?.().catch(() => {});
    lies('medien').then((m) => schreibe([...m].filter(([p, w]) => w.am < Date.now() - 30 * 864e5 && !hoch.has(p)).map(([p]) => ['medien', p])));
  }
  // Abmelden: Tagebuch und Bilder verschwinden von diesem Gerät. In der Datenbank bleibt alles.
  async function leeren() {
    const konto = ich;
    notizen(konto).forEach((x) => localStorage.removeItem(x));
    ich = null; clearTimeout(uhr); idb?.close(); idb = null;
    zeilen = new Map(); raus = new Map(); basis = new Map(); hoch = new Map(); fremd = new Map(); merk = new Map();
    urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); imKopf.clear(); version++;
    await new Promise((gut) => { const r = indexedDB.deleteDatabase(`grow-${konto}`); r.onsuccess = r.onerror = r.onblocked = gut; });
  }
  addEventListener('online', () => { pause = 4000; abgleich(); });
  addEventListener('pagehide', () => { if (raus.size) abgleich(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' || raus.size) abgleich(); });
  setInterval(() => { if (document.visibilityState === 'visible') abgleich(); }, 60000);

  return {
    oeffne, leeren, abgleich, sichere, neuesMedium, mediumUrl, dateiVon, umziehen, wegMit,
    hole: (tab, teile) => zeilen.get(schluessel(tab, { konto: ich, ...teile })), alle: (tab) => { const l = []; for (const [k, z] of zeilen) if (k.startsWith(`${tab}|`) && !z.geloescht) l.push(z); return l; },
    voll: () => !!merk.get('voll'), version: () => version, halt: (an) => { haltAn = an; if (!an) abgleich(); }, beiNeuem: (f) => { melde = f; },
    // Wie viel von einer Datei schon oben ist (0 bis 1), null = ganz da
    hochStand: (pfad) => { const w = hoch.get(pfad); return w?.was === 'hoch' && !w.fehler ? w.anteil || 0 : null; },
    offen: () => raus.size + hoch.size, fehler: () => [...raus.values(), ...hoch.values()].filter((r) => r.fehler).length, zustand: () => zustand, zuletzt: () => zuletzt,
    merke: (k, w) => { merk.set(k, w); return schreibe([['merk', k, w]]); }, gemerkt: (k) => merk.get(k),
    leute: () => merk.get('gruppe')?.leute || [], anfragen: (art) => (merk.get('gruppe')?.anfragen || []).filter((a) => a.art === art), storys: () => merk.get('gruppe')?.storys || [], fremd: (konto, tag) => fremd.get(`${konto}|${tag}`),
    async ladeTage(konto, von, bis) {
      const [e, z] = (await Promise.all([db.from('app_eintraege').select('konto,tag,feld,inhalt').eq('konto', konto).gte('tag', von).lte('tag', bis), db.from('app_ziele').select(ZIELFELDER).eq('konto', konto).eq('art', 'tag').gte('ab', von).lte('ab', bis)])).map(pruefe), neu = [];
      const anders = nimmTage([konto], von, bis, e, z, neu); if (anders) version++; schreibe(neu); return anders;
    },
    // was = anfragen {p_email} · antwort {p_konto, p_ja} · weg {p_konto}. Gibt ein Wort zurück, die Texte dazu stehen in app.js (FREUND)
    async freund(was, daten) {
      let s;
      try { s = pruefe(await db.rpc(`app_freund_${was}`, daten)); } catch (f) { return f === NETZ ? 'netz' : 'sonst'; }
      const neu = [];
      await holenGruppe(neu).catch(() => {}); version++; await schreibe(neu);
      abgleich();   // danach die Threads
      return s === false ? 'weg' : typeof s === 'string' ? s : 'ok';
    },
    // Schlüssel für den Einladungslink, null ohne Netz
    einladung: async () => { try { return pruefe(await db.rpc('app_einladung')); } catch { return null; } },
    // Gewicht, Formbilder und Trainings eines Freundes, leer, wenn sie nicht teilt. Bleibt nicht auf dem Gerät. Die Kurven brauchen immer alle Trainings
    async koerper(konto) { const [g, f, t] = (await Promise.all([db.from('app_gewicht').select('tag,inhalt').eq('konto', konto).eq('geloescht', false).order('tag'), db.from('app_form').select('monat,tag,bild').eq('konto', konto).eq('geloescht', false).order('monat'),
      db.from('app_trainings').select('tag,inhalt').eq('konto', konto).eq('geloescht', false).order('tag', { ascending: false }).limit(1000)])).map(pruefe); return { gewicht: g, form: f, trainings: t }; },
    async profil(felder) {
      const a = await db.from('app_profile').update(felder).eq('id', ich);
      if (a.error) throw a.error;
      const g = merk.get('gruppe'); if (g) { Object.assign(g.leute.find((p) => p.id === ich) || {}, felder); version++; await schreibe([['merk', 'gruppe', g]]); }
    },
  };
})();
const memo = (f) => { let v = -1, m; return (...a) => { if (v !== Lager.version()) { v = Lager.version(); m = new Map(); } const k = a.join(); if (!m.has(k)) m.set(k, f(...a)); return m.get(k); }; };
