// Lancement et conclusion : la personne enregistre sa voix, l'outil la nettoie et la colle avant ou après le son.
// L'enregistrement est gardé sur l'appareil toutes les 3 secondes : un appel ou un onglet fermé n'en fait perdre qu'un bout.
import { enMots, jetons } from './accord.js?v=41';
import { Son } from './tranches.js?v=41';
import { garderVoix, lireVoix } from './garde.js?v=41';
const SR = 48000, MAX = 180, $ = i => document.getElementById(i), sec = s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const faire = (n, t, c) => { const e = document.createElement(n); if (t) e.textContent = t; if (c) e.className = c; return e; };
const COTES = { a: { titre: 'Lancement', aide: 'Avant le son. Présente le sujet et la personne qu\'on va entendre.' }, z: { titre: 'Conclusion', aide: 'Après le son. Par exemple : « Camille Durand, pour REM, à Langon. »' } };
/** outils : { fil, convertir, filtrer, wavMono, atelier, reglages, pret, taire, changer, msg, FORT, TEL } */
export function creerPrises(o) {
  let V = {}, vie = 0, cours = null; const lect = new Audio(); let joue = null;
  const silence = () => { lect.pause(); if (joue) { joue.classList.remove('joue'); joue.textContent = 'Écouter'; joue = null; } }; lect.onended = silence;
  const garder = c => { const v = V[c]; garderVoix('voix-' + c, v && { i: v.brut.i, M: v.M, x: [...v.x], bouts: v.bouts, sil: v.sil, ote: v.ote }); };
  const occupe = () => !!cours || Object.values(V).some(v => v.calcul);

  // ---------- enregistrer ----------
  async function enregistrer(c) {
    if (cours) return; if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return o.msg('Ce navigateur ne permet pas d\'enregistrer ici. Essaie avec Chrome ou Safari.');
    o.taire(); silence(); const moi = vie, k = cours = { c, B: [], t0: 0 }; peindre(); let flux;
    try { flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch (e) { cours = null; peindre(); return o.msg(/NotAllowed|Security/.test(e.name) ? 'Le micro est bloqué. Autorise-le pour cette page dans ton navigateur, puis réessaie.' : 'Je ne trouve pas de micro sur cet appareil.', 7000); }
    if (moi != vie) { flux.getTracks().forEach(t => t.stop()); return; }
    const type = ['audio/webm;codecs=opus', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported?.(t)), r = k.r = new MediaRecorder(flux, { ...(type && { mimeType: type }), audioBitsPerSecond: 192000 });
    const cx = new (window.AudioContext || window.webkitAudioContext)(), an = cx.createAnalyser(); an.fftSize = 1024; cx.createMediaStreamSource(flux).connect(an); cx.resume?.().catch(() => {}); let veille = null; navigator.wakeLock?.request('screen').then(w => cours == k ? veille = w : w.release()).catch(() => {});
    r.ondataavailable = e => { if (!e.data.size) return; k.B.push(e.data); garderVoix('prise', { c, B: [...k.B] }); };
    const fini = new Promise(f => r.onstop = f); k.arreter = () => { if (r.state != 'inactive') r.stop(); }; for (const t of flux.getTracks()) { t.onended = k.arreter; t.onmute = k.arreter; }
    r.start(3000); k.t0 = performance.now(); peindre(); const y = new Float32Array(1024);
    (function voir() { if (cours != k || r.state == 'inactive') return; an.getFloatTimeDomainData(y); let q = 0; for (const s of y) q += s * s; const db = 10 * Math.log10(q / 1024 + 1e-9), t = (performance.now() - k.t0) / 1000; const j = $('p-niv'); if (j) { j.style.width = Math.max(2, Math.min(100, (db + 60) * 2)) + '%'; $('p-temps').textContent = sec(t); } if (t > MAX) k.arreter(); requestAnimationFrame(voir); })();
    await fini; flux.getTracks().forEach(t => t.stop()); cx.close().catch(() => {}); veille?.release().catch(() => {}); if (cours == k) cours = null; if (moi != vie) return; await recevoir(c, k.B); }
  async function recevoir(c, B) {
    const moi = vie; if (!B.length) return peindre(); let x; try { const d = await new OfflineAudioContext(1, 1, SR).decodeAudioData(await new Blob(B, { type: B[0].type }).arrayBuffer()); x = await o.convertir(d, SR); } catch { peindre(); return o.msg('Cet enregistrement ne se lit pas. Recommence, s\'il te plaît.', 7000); }
    if (moi != vie) return; let m = 0; for (let i = 0; i < x.length; i += 7) m = Math.max(m, Math.abs(x[i])); if (x.length < SR * .6 || m < .003) { garderVoix('prise', null); peindre(); return o.msg(m < .003 ? 'Je n\'ai rien entendu. Vérifie ton micro, puis recommence.' : 'C\'est trop court. Recommence.', 7000); }
    V[c] = { brut: new Son(x.length).mettre(x, 0), nets: new Map(), M: null, x: new Set(), bouts: null, sil: false, ote: false }; garder(c); garderVoix('prise', null); await analyser(c, o.texte()); }

  // ---------- lire les mots et trouver les « euh » ----------
  async function analyser(c, avecMots) {
    const v = V[c], moi = vie, la = () => moi == vie && V[c] == v, F = [], neuf = u => { const f = o.fil(u); F.push(f); return f; }; v.calcul = avecMots ? 'J\'écris les mots…' : 'Je prépare ta voix…'; peindre(); o.changer();
    try {
      const x16 = await o.convertir(enTampon(v.brut), 16000), son = neuf('son.js?v=41'), dire = async (m, t) => (await son.demander(m, t)).r, D = await dire({ type: 'ecouter', pcm: new Son(x16.length).mettre(x16, 0).i, texte: true }), duree = v.brut.length / SR;
      v.bouts = D?.length ? [Math.max(0, D[0][0] - .1), Math.min(duree, D.at(-1)[1] + .25)] : [0, duree];
      if (avecMots) { while (la() && !o.pret()) await new Promise(r => setTimeout(r, 500)); if (!la()) return; const w = neuf('leger.js?v=41'); w.suivi = d => { if (la() && d.neuf && !d.pret) { v.calcul = `Téléchargement de la transcription, une seule fois : ${Math.round(d.suivi * 100)} %`; peindre(); } };
        await w.demander({ type: 'ouvrir', fils: crossOriginIsolated ? 2 : 1, reserve: false }); if (!la()) return; const y = new Float32Array(x16.length + 16000); y.set(x16); const J = jetons(enMots(await w.demander({ type: 'lire', pcm: y }, [y.buffer]), 0), duree), Ph = await dire({ type: 'phrases', morceaux: [J], fin: true }) || []; if (!la()) return;
        const M = Ph.flatMap(p => p.mots).filter(m => m.t);
        if (o.fin()) try { const l = neuf('relire.js?v=41'); await l.demander({ type: 'ouvrir', moteur: 'linto' }); const z = x16.slice(), { euhs } = await l.demander({ type: 'lire', pcm: z }, [z.buffer]); if (euhs?.length) placer(M, await dire({ type: 'bornes', L: euhs })); } catch {}
        v.M = M.map(m => ({ t: m.h ? 'euh' : m.t, a: m.a, b: m.b, h: m.h || 0 })); v.x = new Set(v.M.map((m, k) => euh(m) ? k : -1).filter(k => k >= 0)); } }
    catch (e) { if (la() && avecMots) o.msg('Ta voix est gardée, mais je n\'ai pas réussi à écrire les mots.', 6000); }
    finally { F.forEach(f => f.fermer()); if (la()) { garder(c); await rendre(c); } } }
  const euh = m => m.h && (m.h < 3 || m.b - m.a > .35);
  function placer(M, B) { for (const [x, y] of B) { if (y - x < .12) continue; let k = M.findIndex(m => m.h && m.a < y + .1 && m.b > x - .1), m = M[k]; if (m) { if (m.h == 1) continue; m.a = Math.min(m.a, x); m.b = Math.max(m.b, y); } else { k = M.findIndex(m => m.a >= x - .08); if (k < 0) k = M.length; M.splice(k, 0, m = { t: 'euh', a: x, b: y }); } m.h = 2; if (M[k - 1]?.a < m.a - .04 && M[k - 1].b > m.a) M[k - 1].b = m.a; if (M[k + 1]?.b > m.b + .04 && M[k + 1].a < m.b) M[k + 1].a = m.b; } }
  const enTampon = s => { const b = new AudioBuffer({ length: s.length, sampleRate: SR, numberOfChannels: 1 }); b.copyToChannel(s.slice(), 0); return b; };

  // ---------- couper, filtrer, mettre au volume ----------
  async function rendre(c) {
    const v = V[c], n = v.tour = (v.tour || 0) + 1, moi = vie, la = () => moi == vie && V[c] == v && v.tour == n; v.calcul = 'Je prépare ta voix…'; v.pcm = null; peindre(); o.changer();
    try { const [d, f] = v.bouts || [0, v.brut.length / SR], E = []; let t = d; v.M?.forEach((m, k) => { if (!v.x.has(k)) return; const a = Math.max(d, m.a), b = Math.min(f, m.b); if (a - t > .06) E.push([t, a]); t = Math.max(t, b); }); if (f - t > .06) E.push([t, f]);
      if (!E.length) { v.pcm = null; v.duree = 0; return; } const R = o.reglages(), I = E.map(([a, b]) => [Math.round(a * SR), Math.min(v.brut.length, Math.round(b * SR))]), bruts = I.map(([a, b]) => v.brut.slice(a, b)), nets = await o.filtrer(v, I, la) || bruts; if (!la()) return;
      const { r } = await o.atelier.demander({ type: 'monter', bruts, nets, reglages: { ...R, silence: v.sil } }); if (!la()) return; v.pcm = r.pcm; v.duree = r.duree; if (v.url) URL.revokeObjectURL(v.url); v.url = URL.createObjectURL(new Blob([r.apres], { type: 'audio/wav' })); }
    catch (e) { if (la()) o.msg('Je n\'arrive pas à préparer ta voix : ' + e.message, 7000); }
    finally { if (la()) { v.calcul = null; peindre(); o.changer(true); } } }

  // ---------- écran ----------
  function peindre() { for (const c in COTES) { const e = $('voix-' + c), v = V[c], moi = cours?.c == c, b = (t, f, cl) => { const q = faire('button', t, cl); q.type = 'button'; q.onclick = f; return q; }; e.textContent = ''; const tete = faire('div', '', 'vt'), txt = faire('div'); txt.append(faire('b', COTES[c].titre), faire('small', moi ? 'Parle à une main du micro.' : v ? (v.ote ? 'Retiré du son.' : v.calcul || (v.duree ? `${Math.round(v.duree)} s, ajouté ${c == 'a' ? 'avant' : 'après'} le son.` : 'Tout est barré.')) : COTES[c].aide)); e.classList.toggle('on', !!v && !v.ote); e.classList.toggle('rec', moi);
      if (moi) { const n = faire('div', '', 'barre'), i = faire('i'); i.id = 'p-niv'; n.append(i); const t = faire('span', '0:00'); t.id = 'p-temps'; const s = b('Arrêter', () => cours?.arreter?.(), 'p'); s.disabled = !cours.t0; tete.append(txt, t, s); e.append(tete, n); continue; }
      if (!v) { const r = b('Enregistrer', () => enregistrer(c), 'micro'); r.setAttribute('aria-label', 'Enregistrer : ' + COTES[c].titre.toLowerCase()); r.disabled = !!cours; tete.append(txt, r); e.append(tete); continue; }
      const p = b(joue && joue.dataset.c == c ? 'Pause' : 'Écouter', ev => { const q = ev.currentTarget; if (joue == q) return silence(); silence(); o.taire(); lect.src = v.url; lect.play().catch(() => {}); joue = q; q.classList.add('joue'); q.textContent = 'Pause'; }, 'rond'); p.dataset.c = c; p.disabled = !v.pcm || v.ote; if (joue && joue.dataset.c == c) { silence(); } tete.append(p, txt); e.append(tete);
      if (!v.ote && !v.calcul) { if (v.M?.length) { const l = faire('p', '', 'mots'); v.M.forEach((m, k) => { const w = faire('span', m.t, 'w' + (m.h ? ' e' : '') + (v.x.has(k) ? ' x' : '')); w.onclick = () => { v.x.has(k) ? v.x.delete(k) : v.x.add(k); garder(c); rendre(c); }; l.append(w, ' '); }); e.append(faire('small', 'Touche un mot pour l\'enlever, touche encore pour le remettre.'), l); }
        const Q = (v.M || []).map((m, k) => euh(m) ? k : -1).filter(k => k >= 0), sw = (nom, oui, f) => { const d = faire('div', '', 'lg'), s = b('', f, 'sw'); s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', oui); s.setAttribute('aria-label', nom); d.append(faire('div', nom), s); e.append(d); };
        if (Q.length) { const tous = Q.every(k => v.x.has(k)); sw(`Couper les « euh » (${Q.length})`, tous, () => { Q.forEach(k => tous ? v.x.delete(k) : v.x.add(k)); garder(c); rendre(c); }); } sw('Raccourcir les silences', v.sil, () => { v.sil = !v.sil; garder(c); rendre(c); }); }
      const r = faire('p', '', 'vl'); if (!v.ote && !v.calcul) { if (!v.M) r.append(b('Écrire les mots et couper les « euh »', () => analyser(c, true), 'lien')); r.append(b('Recommencer', () => enregistrer(c), 'lien')); } if (!v.calcul) r.append(b(v.ote ? 'Remettre dans le son' : 'Retirer', () => { v.ote = !v.ote; garder(c); peindre(); o.changer(true); }, 'lien')); r.querySelectorAll('button').forEach(q => q.disabled = !!cours); e.append(r); } }

  return { occupe, silence, arreter: () => cours?.arreter?.(), refaire: () => { for (const c in V) if (V[c].bouts) rendre(c); }, peindre,
    sons: () => { const L = {}; for (const c in V) if (V[c].pcm && !V[c].ote) L[c] = V[c].pcm; return L; },
    fermer() { vie++; cours?.arreter?.(); cours = null; silence(); for (const c in V) if (V[c].url) URL.revokeObjectURL(V[c].url); V = {}; peindre(); },
    async charger() { const moi = ++vie; V = {}; const L = await Promise.all(['a', 'z'].map(c => lireVoix('voix-' + c))), P = await lireVoix('prise'); if (moi != vie) return; ['a', 'z'].forEach((c, k) => { const g = L[k]; if (!g) return; const brut = new Son(0); brut.i = g.i; brut.length = g.i.length; V[c] = { brut, nets: new Map(), M: g.M, x: new Set(g.x), bouts: g.bouts, sil: g.sil, ote: g.ote }; if (P?.c != c) g.bouts ? rendre(c) : analyser(c, o.texte()); });
      if (P?.B?.length) { o.msg(`J'ai retrouvé ton enregistrement interrompu : ${COTES[P.c].titre.toLowerCase()}.`, 7000); await recevoir(P.c, P.B); } peindre(); } };
}
