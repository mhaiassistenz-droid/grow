'use strict';
/* Formatierter Text für die Beiträge in den Threads. Gespeichert wird lesbarer Text mit einfachen Zeichen (Markdown):
   # Überschrift · **fett** · _kursiv_ · <u>unterstrichen</u> · ~~durch~~ · ==markiert== · - Punkt · 1. Punkt · > Zitat · --- · | Tabelle |
   Schrift.zeig(text)      Elemente zum Lesen. Baut nur eigene Elemente, fremdes HTML kommt nie in die Seite
   Schrift.klar(text)      der Anfang ohne Zeichen, für eine Zeile Vorschau
   Schrift.ausHtml(html)   Kopiertes (Notizen, Docs, Word, ChatGPT, Webseiten) → Text
   Schrift.feld(…)         Schreibfeld, das Formatierung zeigt und beim Einfügen übernimmt. .text() liest es aus
   Einfache alte Texte ohne Zeichen zeigt zeig() genauso richtig an, mit ihren Absätzen. */
const Schrift = (() => {
  /* ---------- Text → Elemente ---------- */
  const TITEL = /^(#{1,6})\s+(.+)$/, STRICH = /^([-*_])(?:\s?\1){2,}$/, LISTE = /^([-*+•◦▪‣●○–]|\d{1,3}[.)])\s+(\S.*)$/, TRENN = /^\|?\s?:?-{2,}/, ADRESSE = /^https?:\/\/[^\s<>]+/;
  const wort = (c) => !!c && /[\p{L}\p{N}]/u.test(c), leer = (c) => !c || /\s/.test(c);
  const weit = (l) => { let n = 0; for (const c of l) { if (c === ' ' || c === '\u00a0') n++; else if (c === '\t') n += 4; else break; } return n; };
  const gutLink = (u) => /^(https?:\/\/|mailto:)/i.test(u);
  const link = (u, inhalt) => h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, inhalt);
  // Wo endet, was bei „ab“ mit n Zeichen c begonnen hat? −1 = gar nicht, dann ist es ein normales Zeichen. innen = noch offene Zeichen darin
  function schluss(t, ab, c, n) {
    const innen = [];
    for (let j = ab; j < t.length && j < ab + 6000;) {
      if (t[j] === '\\') { j += 2; continue; }
      if (t[j] !== c) { j++; continue; }
      let m = 1; while (t[j + m] === c) m++;
      const alle = m, auf = !leer(t[j + m]) && (c !== '_' || !wort(t[j - 1]));
      if (j > ab && !leer(t[j - 1]) && (c !== '_' || !wort(t[j + m]))) {
        while (innen.length && innen.at(-1) <= m) m -= innen.pop();
        if (m === n || (n === 2 && m === 3)) return j + alle - n;
        if (m && m < alle) return -1;   // schließt nur einen Teil von uns: ***a** b* ist außen kursiv, nicht fett
      }
      if (auf && m === alle) innen.push(m);
      j += alle;
    }
    return -1;
  }
  const MARKEN = { '*': { 1: 'em', 2: 'strong' }, _: { 1: 'em', 2: 'strong' }, '~': { 2: 's' }, '=': { 2: 'mark' } };
  function zeile(t, tief = 0) {
    const aus = []; let roh_ = '';
    const weg = () => { if (roh_) { aus.push(roh_); roh_ = ''; } }, dazu = (x) => { weg(); aus.push(x); };
    for (let i = 0; i < t.length;) {
      const c = t[i];
      if (c === '\n') { dazu(h('br')); i++; continue; }
      if (c === '\\' && /[!-/:-@[-`{-~]/.test(t[i + 1] || '')) { roh_ += t[i + 1]; i += 2; continue; }
      if (c === '`') { const e = t.indexOf('`', i + 1); if (e > i + 1 && !t.slice(i, e).includes('\n')) { dazu(h('code', null, t.slice(i + 1, e))); i = e + 1; continue; } }
      if (c === 'h' && !wort(t[i - 1])) { const m = ADRESSE.exec(t.slice(i, i + 2000)); if (m) { let u = m[0].replace(/[.,;:!?'"“”*_~=\]]+$/, ''); if (!u.includes('(')) u = u.replace(/\)+$/, ''); dazu(link(u, u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))); i += u.length; continue; } }
      if (c === '[' && tief < 6) { const m = /^\[([^\]\n]{1,600})\]\(<?([^\s)<>]+)>?(?: "[^"\n]*")?\)/.exec(t.slice(i, i + 3000)); if (m && gutLink(m[2])) { dazu(link(m[2], zeile(m[1], 6))); i += m[0].length; continue; } }
      if (c === '<' && tief < 6 && t.startsWith('<u>', i)) { const e = t.indexOf('</u>', i); if (e > i + 3) { dazu(h('u', null, zeile(t.slice(i + 3, e), tief + 1))); i = e + 4; continue; } }
      if (MARKEN[c] && tief < 6) {
        let n = 1; while (t[i + n] === c) n++;
        const darf = !leer(t[i + n]) && (c !== '_' || !wort(t[i - 1])) && !(c === '*' && n === 1 && /\d/.test(t[i - 1] || '') && /\d/.test(t[i + 1]));
        let fertig = false;
        for (const k of n > 3 || !darf ? [] : n === 3 ? [3, 2, 1] : [n]) {
          const e = k < 3 && !MARKEN[c][k] ? -1 : schluss(t, i + k, c, k);
          if (e < 0) continue;
          const innen = t.slice(i + k, e);
          dazu(k === 3 ? h('strong', null, h('em', null, zeile(innen, tief + 1))) : h(MARKEN[c][k], null, zeile(innen, tief + 1)));
          i = e + k; fertig = true; break;
        }
        if (fertig) continue;
        roh_ += c.repeat(n); i += n; continue;
      }
      roh_ += c; i++;
    }
    weg();
    return aus;
  }
  const zellen = (l) => { const z = []; let x = ''; const t = l.replace(/^\|/, '').replace(/\|$/, ''); for (let i = 0; i < t.length; i++) { if (t[i] === '\\' && t[i + 1] === '|') { x += '|'; i++; } else if (t[i] === '|') { z.push(x.trim()); x = ''; } else x += t[i]; } z.push(x.trim()); return z; };
  // Zählt Zeile i als Punkt einer neuen Liste? „24. Dezember“ allein ist keiner, „1.“ und fortlaufende Nummern schon
  function punkt(z, i) {
    const m = LISTE.exec(z[i].trim());
    if (!m || STRICH.test(z[i].trim())) return null;
    const nr = parseInt(m[1], 10);
    if (nr > 1) { let j = i + 1; while (j < z.length && !z[j].trim()) j++; const n = j < z.length && LISTE.exec(z[j].trim()); if (!n || parseInt(n[1], 10) !== nr + 1) return null; }
    return m;
  }
  const tafel = (z, i) => z[i].includes('|') && i + 1 < z.length && z[i + 1].includes('|') && TRENN.test(z[i + 1].trim()) && /^[\s|:-]+$/.test(z[i + 1]);
  const neu = (z, i) => { const l = z[i].trim(); return (l.length < 400 && TITEL.test(l)) || (l.length < 400 && STRICH.test(l)) || l[0] === '>' || l.startsWith('```') || !!punkt(z, i) || tafel(z, i); };
  function liste(z, i, tiefe) {
    const tief = weit(z[i]), zahlen = /^\s*\d/.test(z[i]), start = parseInt(z[i], 10), el = h(zahlen ? 'ol' : 'ul', zahlen && start !== 1 ? { start } : null);
    let li = null;
    while (i < z.length) {
      if (!z[i].trim()) {   // Leerzeile: Die Liste geht weiter, wenn danach noch ein Punkt oder etwas Eingerücktes kommt
        let j = i; while (j < z.length && !z[j].trim()) j++;
        if (j < z.length && (weit(z[j]) > tief + 1 || (LISTE.test(z[j].trim()) && /^\s*\d/.test(z[j]) === zahlen && weit(z[j]) >= tief))) { i = j; continue; }
        break;
      }
      const w = weit(z[i]), m = LISTE.exec(z[i].trim());
      if (m && w <= tief + 1) { if (w < tief || /^\d/.test(m[1]) !== zahlen) break; const kasten = /^\[([ xX])\]\s+(.*)$/.exec(m[2]); li = h('li', null, kasten ? [kasten[1] === ' ' ? '☐ ' : '☑ ', zeile(kasten[2])] : zeile(m[2])); el.append(li); i++; continue; }
      if (w <= tief || !li) break;
      if (m && w > tief + 1 && tiefe < 8) { const [k, n] = liste(z, i, tiefe + 1); li.append(k); i = n; continue; }
      li.append(h('br'), ...sauber(zeile(z[i].trim()))); i++;
    }
    return [el, i];
  }
  /* schreiben = true: für das Schreibfeld. Dort ist jede Zeile ein eigener Kasten und eine Leerzeile eine echte leere Zeile */
  function baue(text, schreiben, tiefe = 0) {
    const z = String(text || '').replace(/\r\n?/g, '\n').replace(/[\u2028\u2029]/g, '\n').split('\n'), aus = []; let absatz = false;
    for (let i = 0; i < z.length;) {
      const l = z[i].trim();
      if (!l) { i++; continue; }
      const t = l.length < 400 && TITEL.exec(l), vorAbsatz = absatz; absatz = false;
      if (t) { aus.push(h(`h${Math.min(t[1].length, 3) + 2}`, null, zeile(t[2].replace(/\s+#+$/, '')))); i++; continue; }
      if (l.length < 400 && STRICH.test(l)) { aus.push(h('hr')); i++; continue; }
      if (l.startsWith('```')) { const c = []; i++; while (i < z.length && !z[i].trim().startsWith('```')) c.push(z[i++]); i++; aus.push(h('pre', null, h('code', null, c.join('\n')))); continue; }
      if (l[0] === '>' && tiefe < 4) { const c = []; while (i < z.length && z[i].trim()[0] === '>') c.push(z[i++].trim().replace(/^>\s?/, '')); aus.push(h('blockquote', null, baue(c.join('\n'), schreiben, tiefe + 1))); continue; }
      if (tafel(z, i)) { const kopf = zellen(z[i].trim()), r = []; i += 2; while (i < z.length && z[i].includes('|')) r.push(zellen(z[i++].trim())); aus.push(h('div', { class: 'tafel' }, h('table', null, h('thead', null, h('tr', null, kopf.map((x) => h('th', null, zeile(x))))), h('tbody', null, r.map((y) => h('tr', null, kopf.map((_, n) => h('td', null, zeile(y[n] || ''))))))))); continue; }
      if (punkt(z, i)) { const [el, n] = liste(z, i, 0); aus.push(el); i = n; continue; }
      const c = [l]; i++;
      while (i < z.length && z[i].trim() && !neu(z, i)) c.push(z[i++].trim());
      if (!schreiben) aus.push(h('p', null, zeile(c.join('\n')))); else { if (vorAbsatz) aus.push(h('div', null, h('br'))); c.forEach((x) => aus.push(h('div', null, zeile(x)))); }
      absatz = true;
    }
    return aus;
  }
  const zeig = (text) => baue(text, false);
  const klar = (text, max = 90) => {
    const n = zeig(String(text || '').trim().slice(0, 600)).find((x) => x.textContent.trim()); if (!n) return '';
    n.querySelectorAll('li ul, li ol').forEach((x) => x.remove()); n.querySelectorAll('br').forEach((x) => x.replaceWith('\n'));
    const t = n.matches('ul, ol') ? [...n.children].map((x) => x.textContent.trim().split('\n')[0]).join(', ') : n.textContent.trim().split('\n')[0];
    return t.length > max ? `${t.slice(0, max).replace(/\s+\S*$/, '')} …` : t;
  };

  /* ---------- Elemente → Text ---------- */
  const BLOCK = new Set('P DIV SECTION ARTICLE HEADER FOOTER MAIN ASIDE NAV FIGURE FIGCAPTION ADDRESS DETAILS SUMMARY DL DT DD CENTER FORM FIELDSET TBODY THEAD TFOOT TR TD TH CAPTION'.split(' ')), NIE = new Set('STYLE SCRIPT HEAD TITLE META LINK TEMPLATE NOSCRIPT SVG IMG PICTURE VIDEO AUDIO CANVAS IFRAME OBJECT BUTTON SELECT TEXTAREA INPUT'.split(' '));
  const letzte = (s, muster) => [...s.matchAll(muster)].at(-1)?.[1];   // steht etwas doppelt da, gilt wie im Browser das Letzte
  const groesse = (s) => { const m = [...s.matchAll(/(?:^|;)\s*font(?:-size)?\s*:[^;]*?([\d.]+)(px|pt)/gi)].at(-1); return m ? parseFloat(m[1]) * (m[2].toLowerCase() === 'pt' ? 4 / 3 : 1) : 0; };
  // Notizen und Word schreiben Schriftgrößen in Klassen: p.p1 { font: 18px … }
  const klassen = (d) => { const k = new Map(); for (const s of d.querySelectorAll('style')) for (const m of s.textContent.slice(0, 200000).matchAll(/([a-z0-9]*)\.([\w-]+)[^{},]*\{([^{}]*)\}/gi)) k.set(`${m[1].toUpperCase()}.${m[2]}`, m[3]); return k; };
  const AUSSEN = [['b', '**'], ['s', '~~'], ['m', '=='], ['u', 'u'], ['i', '_']];
  // Stücke einer Zeile mit gleichen Eigenschaften zusammenfassen und die Zeichen darum setzen
  function schreibe(r, k = -1) {
    if (k === AUSSEN.length) return r.map((x) => (x.c && x.t.trim() && !x.t.includes('`') ? `\`${x.t}\`` : x.t)).join('');
    const feld = k < 0 ? 'href' : AUSSEN[k][0]; let aus = '';
    for (let i = 0; i < r.length;) {
      let j = i + 1; while (j < r.length && (r[j][feld] || '') === (r[i][feld] || '')) j++;
      const wert = r[i][feld], innen = schreibe(r.slice(i, j), k + 1), [, vor, mitte, nach] = /^(\s*)([\s\S]*?)(\s*)$/.exec(innen);
      if (!wert || !mitte) aus += innen;
      else if (k < 0) aus += mitte === wert || mitte === wert.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') ? vor + wert + nach : mitte.includes(']') || /[()\s]/.test(wert) ? innen : `${vor}[${mitte}](${wert})${nach}`;
      else if (feld === 'u') aus += `${vor}<u>${mitte}</u>${nach}`;
      else { const eng = feld === 'i' && ((!vor && wort(aus.slice(-1))) || (!nach && wort(r[j]?.t[0]))), z = eng ? '*' : AUSSEN[k][1]; aus += vor + z + mitte + z + nach; }
      i = j;
    }
    return aus;
  }
  /* genau = true: das eigene Schreibfeld, dort gilt jede Zeile, wie sie dasteht */
  function lies(wurzel, { genau, regeln = new Map() } = {}) {
    const bl = []; let runs = [], um = { li: null, titel: 0 };
    const stil = (n) => { let s = ''; for (const c of n.classList || []) s += `${regeln.get(`.${c}`) || ''};${regeln.get(`${n.tagName}.${c}`) || ''};`; return s + (n.getAttribute('style') || ''); };
    const spuele = (art, leereZeile) => {
      const zeilen = [[]], umbruch = runs.some((x) => x.br); for (const x of runs) if (x.br) zeilen.push([]); else zeilen.at(-1).push(x);
      runs = [];
      if (zeilen.length > 1 && !zeilen.at(-1).some((x) => x.t.trim())) zeilen.pop();   // das <br> am Ende eines Kastens zählt nicht
      zeilen.forEach((r, n) => {
        r = r.filter((x) => x.t);
        if (r.length) { r[0].t = r[0].t.trimStart(); r.at(-1).t = r.at(-1).t.trimEnd(); r = r.filter((x) => x.t); }
        const lang = r.reduce((s, x) => s + x.t.length, 0);
        if (!r.some((x) => x.t.trim())) { if (leereZeile || umbruch) bl.push({ art: 'leer' }); return; }
        if (um.li) { bl.push({ art: 'liste', r, lang, tief: um.li.tief, vorne: um.li.erste ? um.li.marke : null }); um.li.erste = false; return; }
        const px = r.every((x) => x.px) ? Math.min(...r.map((x) => x.px)) : 0;
        bl.push({ art: um.titel ? 'titel' : 'zeile', stufe: um.titel, absatz: art === 'absatz', weich: n > 0, r, lang, px });
      });
    };
    const mit = (x, tun) => { const alt = um; um = { ...um, ...x }; tun(); um = alt; };
    function geh(n, f) {
      if (n.nodeType === 3) {
        const t = n.data.replace(/\u200b|\ufeff/g, '');
        if (f.pre) t.split(/\r?\n/).forEach((x, i) => { if (i) runs.push({ br: true }); if (x) runs.push({ ...f, t: x.replace(/[\t\u00a0 ]+/g, ' ') }); });
        else { let x = t.replace(/[ \t\r\n\f\u00a0]+/g, ' '); const v = runs.at(-1); if (x[0] === ' ' && (!v || v.br || v.t.endsWith(' '))) x = x.slice(1); if (x) runs.push({ ...f, t: x }); }
        return;
      }
      if (n.nodeType !== 1) return;
      const T = n.tagName.toUpperCase(), s = genau ? n.getAttribute('style') || '' : stil(n);
      if (T === 'INPUT' && n.type === 'checkbox') { runs.push({ t: n.checked || n.hasAttribute('checked') ? '☑ ' : '☐ ' }); return; }
      if (NIE.has(T) || /display\s*:\s*none|mso-list\s*:\s*ignore/i.test(s) || (!genau && n.getAttribute('aria-hidden') === 'true')) return;
      if (T === 'BR') { runs.push({ br: true }); return; }
      if (T === 'HR') { spuele('zeile'); bl.push({ art: 'strich' }); return; }
      const g = { ...f }, dick = letzte(s, /font-weight\s*:\s*(\w+)/gi), ws = letzte(s, /white-space(?:-collapse)?\s*:\s*([\w-]+)/gi), neigung = letzte(s, /font-style\s*:\s*(\w+)/gi), strich = letzte(s, /text-decoration[\w-]*\s*:\s*([^;]+)/gi);
      if (T === 'B' || T === 'STRONG' || T === 'TH') g.b = true; if (T === 'I' || T === 'EM') g.i = true; if (T === 'S' || T === 'STRIKE' || T === 'DEL') g.s = true; if (T === 'MARK') g.m = true;
      if (T === 'U' || T === 'INS') g.u = true; if (T === 'CODE' || T === 'KBD' || T === 'TT' || T === 'SAMP') g.c = true;
      if (dick) g.b = /bold/i.test(dick) || Number(dick) >= 600; if (neigung) g.i = /italic|oblique/i.test(neigung);
      if (strich) { if (/line-through/i.test(strich)) g.s = true; if (/underline/i.test(strich)) g.u = true; if (/none/i.test(strich)) g.u = g.s = false; }
      if (ws) g.pre = /^(pre|preserve|break)/i.test(ws); const px = groesse(s); if (px) g.px = px;
      if (T === 'A') { const u = n.getAttribute('href') || ''; g.u = false; if (gutLink(u)) g.href = u; }
      if (g.href) g.u = false;
      const kinder = (w = g) => { for (const k of [...n.childNodes]) geh(k, w); };
      const titel = /^H([1-6])$/.exec(T);
      if (titel) { spuele('zeile'); mit(um.li ? {} : { titel: genau ? Math.max(1, Number(titel[1]) - 2) : Number(titel[1]) }, () => { kinder({ ...g, b: um.li ? true : false, px: 0 }); spuele('zeile'); }); return; }
      if (T === 'UL' || T === 'OL' || T === 'MENU') { spuele('zeile'); let nr = parseInt(n.getAttribute('start'), 10) || 1; const tief = f.liste === undefined ? 0 : f.liste + 1; for (const k of [...n.childNodes]) { if (k.nodeName.toUpperCase() === 'LI') { mit({ li: { tief, marke: T === 'OL' ? `${nr++}.` : '-', erste: true }, titel: 0 }, () => { geh(k, { ...g, liste: tief }); spuele('zeile'); }); } else geh(k, { ...g, liste: tief }); } return; }
      if (T === 'LI') { kinder(); return; }
      const word = !genau && /mso-list\s*:\s*l\d+\s+level(\d+)/i.exec(s);
      if (word) { spuele('zeile'); const zeichen = [...n.querySelectorAll('[style]')].find((x) => /mso-list\s*:\s*ignore/i.test(x.getAttribute('style')))?.textContent || '', nr = /^\s*\(?(\d+)[.)]/.exec(zeichen); mit({ li: { tief: Number(word[1]) - 1, marke: nr ? `${nr[1]}.` : '-', erste: true } }, () => { kinder(); spuele('zeile'); }); return; }
      if (T === 'BLOCKQUOTE' && !um.li) { spuele('zeile'); const md = lies({ childNodes: n.childNodes, tagName: 'DIV' }, { genau, regeln }); if (md) bl.push({ art: 'zitat', md: md.split('\n').map((l) => `> ${l}`.trimEnd()).join('\n') }); return; }
      if (T === 'PRE') { spuele('zeile'); if (n.querySelector('code') && !um.li) bl.push({ art: 'code', md: `\`\`\`\n${n.textContent.replace(/\n$/, '')}\n\`\`\`` }); else { kinder({ ...g, pre: true, c: false }); spuele('zeile'); } return; }
      if (T === 'TABLE') {
        const reihen = [...n.querySelectorAll('tr')].map((r) => [...r.children].filter((x) => /^T[DH]$/i.test(x.tagName))), breite = Math.max(0, ...reihen.map((r) => r.length));
        if (breite > 1 && breite < 13 && !um.li && !n.querySelector('table, ul, ol')) {
          spuele('zeile'); const z = reihen.filter((r) => r.length).map((r) => Array.from({ length: breite }, (_, i) => (r[i] ? lies({ childNodes: r[i].childNodes, tagName: 'DIV' }, { genau, regeln }).replace(/^#+ /, '').replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|') : '')));
          if (z.some((r) => r.some(Boolean))) bl.push({ art: 'tafel', md: [z[0], Array(breite).fill('---'), ...z.slice(1)].map((r) => `| ${r.join(' | ')} |`).join('\n') }); return;
        }
        spuele('zeile'); kinder(); spuele('zeile'); return;
      }
      if (BLOCK.has(T)) { const art = T === 'P' && !/margin(-top|-bottom)?\s*:\s*0/i.test(s) ? 'absatz' : 'zeile'; spuele('zeile'); const vorher = bl.length; kinder(T === 'TH' ? { ...g, b: false } : g); spuele(art, bl.length === vorher && !um.li && (T === 'P' || T === 'DIV') && !n.querySelector('p, div')); return; }
      kinder();
    }
    for (const k of [...wurzel.childNodes]) geh(k, {});
    spuele('zeile');
    // Notizen kennen keine echten Überschriften, nur größere Schrift: Was deutlich größer ist als der meiste Text, wird eine
    if (!genau) {
      const n = new Map(); for (const b of bl) if (b.art === 'zeile' && b.px) n.set(b.px, (n.get(b.px) || 0) + b.lang);
      const normal = [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (normal && n.size > 1) for (const b of bl) if (b.art === 'zeile' && b.px >= normal * 1.18 && b.lang < 140) { b.art = 'titel'; b.stufe = b.px >= normal * 1.6 ? 1 : 2; }
    }
    let aus = '', vor = null, luecke = false;
    for (const b of bl) {
      if (b.art === 'leer') { luecke = true; continue; }
      let md = b.md;
      if (b.art === 'titel') md = `${'#'.repeat(b.stufe)} ${schreibe(b.r.map((x) => ({ ...x, b: false })))}`;
      if (b.art === 'zeile') md = schreibe(b.r);
      if (b.art === 'liste') md = '   '.repeat(b.tief + (b.vorne ? 0 : 1)) + (b.vorne ? `${b.vorne} ` : '') + schreibe(b.r);
      if (b.art === 'strich') md = '---';
      // Zwei Zeilen direkt untereinander bleiben Zeilen. Beim Einfügen werden lange Zeilen zu Absätzen, sonst klebt alles aneinander
      const eng = vor && (vor.art === 'liste' && b.art === 'liste' ? b.vorne || !luecke : vor.art === 'zeile' && b.art === 'zeile' && !luecke && (b.weich || (!b.absatz && !vor.absatz && (genau || (vor.lang <= 90 && b.lang <= 90)))));
      aus += (vor ? (eng || (vor.art === 'liste' && b.art === 'liste') ? '\n' : '\n\n') : '') + md; vor = b; luecke = false;
    }
    return aus.replace(/[ \t]+\n/g, '\n').trim();
  }
  const ausHtml = (html) => { const d = new DOMParser().parseFromString(html, 'text/html'); return lies(d.body, { regeln: klassen(d) }); };
  // Aus der Zwischenablage: am liebsten mit Formatierung. Kennt sie keine Zeilen, der einfache Text aber schon, gilt der
  function ausAblage(d) {
    const html = d.getData('text/html'), text = d.getData('text/plain').replace(/\r\n?/g, '\n').trim(), md = html ? ausHtml(html) : '';
    return !md || (!md.includes('\n') && text.includes('\n')) ? text : md;
  }

  /* ---------- Schreibfeld ---------- */
  function feld(name, wert, { platz } = {}) {
    const ort = h('div', { class: 'schreib schrift', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': name, 'data-platz': platz, spellcheck: 'true', autocapitalize: 'sentences' });
    const stelle = () => { const s = getSelection(); return s.rangeCount && ort.contains(s.anchorNode) ? s : null; }, in_ = (was) => { const s = stelle(), n = s && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement)?.closest(was); return n && ort.contains(n) && n !== ort ? n : null; };
    const knoepfe = [['Überschrift', () => in_('h3, h4, h5'), () => document.execCommand('formatBlock', false, in_('h3, h4, h5') ? 'div' : 'h4')], ['Fett', () => stelle() && !in_('h3, h4, h5') && document.queryCommandState('bold'), () => document.execCommand('bold')], ['Liste', () => in_('ul, ol'), () => document.execCommand('insertUnorderedList')]]
      .map(([text, an, tun]) => { const k = h('button', { type: 'button', 'aria-pressed': 'false', onmousedown: (e) => e.preventDefault(), onclick: () => { if (!stelle()) ans(); tun(); stand(); } }, text); k.an = an; return k; });
    const stand = () => { ort.classList.toggle('leer', !ort.textContent.trim() && !ort.querySelector('li, hr, h3, h4, h5, blockquote')); for (const k of knoepfe) k.setAttribute('aria-pressed', String(!!k.an())); };
    const cursor = (n) => { const r = document.createRange(); r.selectNodeContents(n); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }, ans = () => { ort.focus(); cursor(ort.lastElementChild || ort); };
    const nichts = (n) => n && n.nodeType === 1 && !n.textContent.trim() && !n.querySelector('hr, td') && n.tagName !== 'HR';
    // Selbst einsetzen statt über den Browser: Der klebt sonst eigene Schriftgrößen und Farben daran
    function rein(md) {
      const s = stelle() || (ans(), getSelection()), r = s.getRangeAt(0); r.deleteContents();
      const teile = baue(md, true), eine = teile.length === 1 && teile[0].tagName === 'DIV' && !nichts(ort) && ort.textContent.trim();
      if (eine) { const k = [...teile[0].childNodes], f = document.createDocumentFragment(); f.append(...k); r.insertNode(f); const n = document.createRange(); n.setStartAfter(k.at(-1)); n.collapse(true); s.removeAllRanges(); s.addRange(n); stand(); return; }
      r.setEnd(ort, ort.childNodes.length); const rest = r.extractContents();
      while (ort.lastChild && (nichts(ort.lastChild) || (ort.lastChild.nodeType === 3 && !ort.lastChild.data.trim()) || ort.lastChild.nodeName === 'BR')) ort.lastChild.remove();
      const danach = [...rest.childNodes]; while (danach.length && (nichts(danach[0]) || !danach[0].textContent.trim())) danach.shift();
      ort.append(...teile, ...danach); cursor(teile.at(-1)); teile.at(-1).scrollIntoView({ block: 'nearest' }); stand();
    }
    ort.append(...baue(wert, true));
    ort.addEventListener('focus', () => { document.execCommand('defaultParagraphSeparator', false, 'div'); document.execCommand('styleWithCSS', false, 'false'); });
    ort.addEventListener('input', stand);
    ort.addEventListener('paste', (e) => { if (!e.clipboardData) return; e.preventDefault(); const md = ausAblage(e.clipboardData); if (md) rein(md); else if (e.clipboardData.files.length) hinweis('Bilder nimmst du unten dazu.'); });
    ort.addEventListener('drop', (e) => { if (e.dataTransfer?.files.length) e.preventDefault(); });
    const wechsel = () => { if (ort.isConnected) stand(); else if (warDa) document.removeEventListener('selectionchange', wechsel); warDa ||= ort.isConnected; }; let warDa = false; document.addEventListener('selectionchange', wechsel);
    stand();
    return { ort: h('div', { class: 'feld' }, h('div', { class: 'schreibkopf' }, h('span', null, name), h('div', { class: 'werkzeug', role: 'group', 'aria-label': 'Formatieren' }, knoepfe)), ort), text: () => lies(ort, { genau: true }), rein };
  }
  return { zeig, klar, ausHtml, ausAblage, feld, lies };
})();
