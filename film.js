'use strict';
/* Videos dürfen lang sein, aber eine Datei höchstens 50 MB groß (Grenze der Datenbank). Darum macht das Handy sie vor dem
   Hochladen selbst kleiner: kurze bleiben scharf, je länger das Video, desto gröber wird das Bild. Es verlässt dafür nie das Gerät.
   Film.vorbereiten(datei, { laut, signal }) → { blob, typ }   laut(0..1) = Fortschritt, signal bricht ab
   Fehler: 'lang' (über eine halbe Stunde) · 'gross' (dieses Handy kann nicht verkleinern) · 'film' (abgebrochen) · 'format' · 'abbruch' */
const Film = (() => {
  const MB = 1024 * 1024, GRENZE = 50 * MB, ZIEL = 44 * MB, SCHARF = 1.6e6, TYPEN = ['video/mp4', 'video/quicktime', 'video/webm'];
  let bib = null;   // Mediabunny, knapp 500 KB: erst laden, wenn wirklich ein Video kommt
  const holeBib = () => (bib ||= new Promise((gut, schlecht) => {
    const s = document.createElement('script');
    s.src = 'mediabunny-1.66.8.js'; s.onload = () => gut(window.Mediabunny); s.onerror = () => { bib = null; s.remove(); schlecht(new Error('film')); };
    document.head.append(s);
  }));
  // Wie viel Bit je Sekunde in 44 MB passen, und welche Bildgröße dazu noch gut aussieht. null = zu lang
  function plan(dauer, klang) {
    const bild = Math.min(SCHARF, (ZIEL * 8 * 0.94) / dauer - klang);
    if (bild < 1.1e5) return null;
    return { bild: Math.round(bild), klang, kante: bild >= 1.1e6 ? 1280 : bild >= 5.5e5 ? 960 : bild >= 2.8e5 ? 640 : 480, bilder: bild >= 2.8e5 ? 30 : 20 };
  }
  async function kleiner(datei, dauer, M, faktor, laut, signal) {
    const ein = new M.Input({ source: new M.BlobSource(datei), formats: [M.MP4, M.QTFF, M.WEBM, M.MATROSKA] });
    const spur = await ein.getPrimaryVideoTrack(), ton = await ein.getPrimaryAudioTrack();
    if (!spur) throw new Error('format');
    const tonNeu = ton && await M.canEncodeAudio('aac', { numberOfChannels: 1, sampleRate: 44100, bitrate: 64e3 }).catch(() => false);
    const p = plan(dauer, !ton ? 0 : tonNeu ? 64e3 : 2e5);   // ältere iPhones können Ton nur unverändert übernehmen
    if (!p) throw new Error('lang');
    const b = await spur.getDisplayWidth(), g = await spur.getDisplayHeight(), f = Math.min(1, p.kante / Math.max(b, g)), gerade = (x) => Math.max(2, Math.round((x * f) / 2) * 2), rate = (await spur.computePacketStats(120)).averagePacketRate;
    const aus = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
    const u = await M.Conversion.init({
      input: ein, output: aus, tracks: 'primary', tags: {}, showWarnings: false,   // tags leer: der Aufnahmeort bleibt auf dem Handy
      video: { width: gerade(b), height: gerade(g), fit: 'fill', codec: 'avc', bitrate: Math.round(p.bild * faktor), forceTranscode: true, keyFrameInterval: 4, allowTransformationMetadata: false, ...(rate > p.bilder * 1.1 ? { frameRate: p.bilder } : {}) },
      audio: tonNeu ? { codec: 'aac', bitrate: 64e3, numberOfChannels: 1, sampleRate: 44100, forceTranscode: true } : { codec: 'aac' },
    });
    const dabei = (art) => u.utilizedTracks.some((t) => t.type === art);
    if (!u.isValid || !dabei('video') || (ton && !dabei('audio'))) throw new Error('kann nicht');   // lieber gar nicht als stumm
    const halt = () => u.cancel();
    signal?.addEventListener('abort', halt);
    u.onProgress = (x) => laut?.(x);
    try { await u.execute(); } finally { signal?.removeEventListener('abort', halt); }
    return new Blob([aus.target.buffer], { type: 'video/mp4' });
  }
  async function vorbereiten(datei, { laut, signal } = {}) {
    const url = URL.createObjectURL(datei), v = document.createElement('video');
    let dauer;
    try {
      v.preload = 'metadata'; v.muted = true; v.src = url;
      dauer = await new Promise((gut, schlecht) => { v.onloadedmetadata = () => gut(v.duration); v.onerror = () => schlecht(new Error('format')); });
    } finally { v.removeAttribute('src'); URL.revokeObjectURL(url); }
    const typ = datei.type.split(';')[0], soWieEsIst = datei.size <= GRENZE && TYPEN.includes(typ) && { blob: datei, typ };
    if (!Number.isFinite(dauer) || dauer <= 0) { if (soWieEsIst) return soWieEsIst; throw new Error('format'); }
    // Schon klein genug? Dann bleibt es, wie es ist
    const p = plan(dauer, 1e5);
    if (soWieEsIst && (datei.size <= 6 * MB || (p && (datei.size * 8) / dauer <= (p.bild + p.klang) * 1.35))) return soWieEsIst;
    const wach = window.GROW_DEMO ? null : await navigator.wakeLock?.request('screen').catch(() => null);   // der Bildschirm bleibt an, sonst hält das iPhone alles an
    try {
      if (!('VideoEncoder' in window)) throw new Error('kann nicht');
      const M = await holeBib();
      if (!await M.canEncodeVideo('avc', { width: 1280, height: 720, bitrate: SCHARF })) throw new Error('kann nicht');
      for (const faktor of [1, 0.7]) {   // manche Handys treffen die Größe nicht genau, dann noch einmal kleiner
        if (signal?.aborted) throw new Error('abbruch');
        const blob = await kleiner(datei, dauer, M, faktor, laut, signal);
        if (blob.size <= GRENZE) return soWieEsIst && soWieEsIst.blob.size <= blob.size ? soWieEsIst : { blob, typ: 'video/mp4' };
      }
      throw new Error('lang');
    } catch (f) {
      if (signal?.aborted) throw new Error('abbruch');
      if (soWieEsIst) return soWieEsIst;
      if (['lang', 'format'].includes(f.message)) throw f;
      if (f.message !== 'kann nicht') console.warn('Grow: Video verkleinern', f);
      throw new Error(f.message === 'kann nicht' ? 'gross' : 'film');
    } finally { wach?.release().catch(() => {}); }
  }
  return { vorbereiten, plan };
})();
