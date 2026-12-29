// REM Montage, version navigateur. Tout se passe sur l'appareil : aucun son n'est envoyé.
const $ = i => document.getElementById(i), SR = 48000;
const TEL = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
const memo = { lire: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, ecrire: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };

// Service de fond : page utilisable sans Internet, et transcription plus rapide.
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').then(async () => {
  const r = await navigator.serviceWorker.ready; r.active.postMessage('garder');
  if (!crossOriginIsolated && !memo.lire('recharge') && !S) { memo.ecrire('recharge', '1'); location.reload(); }
}).catch(() => {});

function fil(url) {
  let w, n = 0; const attente = new Map();
  const o = { suivi: null, demander(m, t) { if (!w) { w = new Worker(new URL(url, import.meta.url), { type: 'module' });
    w.onmessage = ({ data: d }) => { if (d.suivi != null) return o.suivi && o.suivi(d); const p = attente.get(d.id); if (!p) return; attente.delete(d.id); d.erreur ? p[1](Error(d.erreur)) : p[0](d); };
    w.onerror = e => { for (const p of attente.values()) p[1](Error(e.message || 'La page a manqué de mémoire.')); attente.clear(); w = null; }; }
    return new Promise((ok, non) => { const id = ++n; attente.set(id, [ok, non]); w.postMessage({ ...m, id }, t || []); }); },
    fermer() { w && w.terminate(); w = null; for (const p of attente.values()) p[1](Error('annulé')); attente.clear(); } };
  return o;
}
const son = fil('son.js'), voix = fil('voix.js'); let voixPrete = null;
const son_ = async (m, t) => (await son.demander(m, t)).r;

let S = null, P = [], props = [], sel = new Set(), coupes = new Set(), bornes = [0, 0], mont = null, mode = 'apres', tour = 0, charge, travail = 0, urls = {};
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const fin = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0').replace('.', ',');
const dit = s => { s = Math.round(s); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0'); };
let mt; const msg = (t, d = 4500) => { $('msg').textContent = t; $('msg').style.display = 'block'; clearTimeout(mt); mt = setTimeout(() => $('msg').style.display = 'none', d); };
const essai = f => async (...a) => { try { await f(...a); } catch (e) { msg(e.message, 8000); } };
const vue = v => document.querySelectorAll('.vue').forEach(x => x.classList.toggle('on', x.id == v));
const avance = (t, p, note) => { $('t-titre').textContent = t; $('t-barre').style.width = Math.max(2, p) + '%'; $('t-note').textContent = note ?? (p > 0 ? Math.round(p) + ' %' : ''); };
const voie = () => document.querySelector('[name=voie]:checked').value;

// ---------- accueil ----------
$('n-texte').textContent = TEL ? "Déconseillé sur téléphone : la page risque de se fermer, faute de mémoire. L'essai télécharge 670 Mo, donc fais-le en wifi." : "La première fois, la page télécharge 670 Mo. Ensuite, elle s'en souvient et marche même sans Internet.";
document.querySelector(`[name=voie][value=${TEL ? 'main' : 'texte'}]`).checked = true;
if (memo.lire('transcription')) { memo.ecrire('transcription', null); document.querySelector('[name=voie][value=main]').checked = true; msg("La page s'est fermée pendant la transcription, sans doute faute de mémoire. Choisis ton passage à la main.", 12000); }
$('depot').onclick = () => $('fichier').click();
$('depot').onkeydown = e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); $('fichier').click(); } };
$('fichier').onchange = e => { const f = e.target.files[0]; importer(f); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); $('depot').classList.add('sur'); }); addEventListener('dragleave', () => $('depot').classList.remove('sur'));
addEventListener('drop', e => { e.preventDefault(); $('depot').classList.remove('sur'); if ($('v-accueil').classList.contains('on')) importer(e.dataTransfer.files[0]); });
function accueil() { travail++; couper(); $('lecteur').pause(); memo.ecrire('transcription', null); S = null; mont = null; for (const k in urls) URL.revokeObjectURL(urls[k]); urls = {}; $('nom').textContent = ''; $('autre').style.display = 'none'; vue('v-accueil'); }
$('autre').onclick = accueil; $('b-reprendre').onclick = accueil; $('b-annuler').onclick = () => { voix.fermer(); voixPrete = null; accueil(); };
function echec(e) { if (e.message == 'annulé') return; vue('v-erreur'); $('e-txt').textContent = e.message; }

const wavMono = x => { const b = new ArrayBuffer(44 + 2 * x.length), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); v.setUint32(4, 36 + 2 * x.length, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, 2 * SR, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, 2 * x.length, true);
  const p = new Int16Array(b, 44); for (let i = 0; i < x.length; i++) p[i] = Math.max(-1, Math.min(1, x[i])) * 32767; return new Blob([b], { type: 'audio/wav' }); };
async function convertir(buf, hz) {
  const c = new OfflineAudioContext(1, Math.max(1, Math.floor(buf.duration * hz)), hz), s = c.createBufferSource(), f = c.createBiquadFilter();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = 70; s.connect(f).connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0);
}
const anglais = /^(the|and|of|is|with|you|this|that|for|two|hours|it's|are|was|have|they|what|we|yes)\W*$/i;
const estAnglais = r => { const m = r.tokens.join('').split('▁').filter(Boolean), n = m.filter(x => anglais.test(x)).length; return n >= 2 && n / m.length > .015; };

// La transcription saute parfois quelques secondes : on relit chaque blanc où quelqu'un parle.
async function combler(res, x, lire) {
  const f = 800, n = x.length / f | 0, e = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = i * f; k < (i + 1) * f; k++) s += x[k] * x[k]; e[i] = 10 * Math.log10(s / f + 1e-12); }
  const seuil = e.slice().sort()[n * .8 | 0] - 18, parle = (a, b) => { let c = 0, t = 0; for (let i = a * 20 | 0; i < b * 20 && i < n; i++) { t++; if (e[i] > seuil) c++; } return t && c / t > .5; };
  const out = [];
  for (const r of res) {
    const abs = t => r.debut + t - r.avance, part = (i, j, a, b) => j > i && out.push({ debut: a, fin: b, avance: 0, tokens: r.tokens.slice(i, j), temps: r.temps.slice(i, j).map(t => abs(t) - a) });
    if (r.avance) { out.push(r); continue; }
    let i0 = 0, a0 = r.debut, der = r.debut;
    for (let i = 0; i <= r.tokens.length; i++) {
      const bout = i == r.tokens.length, t = bout ? r.fin : abs(r.temps[i]);
      if ((bout || r.tokens[i][0] == '▁' || r.tokens[i][0] == ' ') && t - der > 2.5 && parle(der, t)) {
        const m = [Math.max(r.debut, der - .05), Math.min(r.fin, t + .05)], y = await lire(m);
        if (y.tokens.length && !estAnglais(y)) { part(i0, i, a0, m[0]); out.push(y); i0 = i; a0 = Math.min(t, m[1]); }
      }
      if (!bout && /[\p{L}\d]/u.test(r.tokens[i])) der = t + .35;
    }
    part(i0, r.tokens.length, a0, r.fin);
  }
  return out;
}

async function importer(f) {
  if (!f) return; const moi = ++travail, texte = voie() == 'texte', stop = () => { if (moi != travail) throw Error('annulé'); };
  try {
    vue('v-travail'); avance('Lecture du son', 0, '');
    if (f.size > 1.5e9) throw Error('Ce fichier est trop gros pour la page. Exporte le son seul, en MP3.');
    let buf; try { buf = await new OfflineAudioContext(1, 1, SR).decodeAudioData(await f.arrayBuffer()); } catch { throw Error('Ce fichier ne contient pas de son lisible ici. Essaie avec un MP3, un WAV ou le fichier du téléphone (M4A).'); }
    stop(); if (buf.duration < 1) throw Error("Ce son est vide ou dure moins d'une seconde.");
    const max = TEL ? 30 : 120; if (buf.duration > max * 60) throw Error(`Ce son dure plus de ${max} minutes : c'est trop pour ${TEL ? 'un téléphone' : 'la page'}. Coupe-le d'abord en deux.`);
    const brut = await convertir(buf, SR); stop(); const x16 = await convertir(buf, 16000); buf = null; stop();
    const s = { nom: f.name.replace(/\.[^.]+$/, ''), brut, duree: brut.length / SR, texte, nets: new Map() };
    const morceaux = await son_({ type: 'ecouter', pcm: x16, texte }); stop();
    if (texte) {
      memo.ecrire('transcription', '1');
      try { navigator.storage?.persist?.(); } catch {}
      voix.suivi = d => { if (moi != travail) return; if (d.pret) avance('Démarrage de la transcription', 100, 'Cela prend quelques secondes.'); else avance(d.neuf ? 'Téléchargement de la transcription, une seule fois' : 'Ouverture de la transcription', d.suivi * 100); };
      const fils = crossOriginIsolated ? Math.max(1, Math.min(8, navigator.hardwareConcurrency > 4 ? navigator.hardwareConcurrency >> 1 : navigator.hardwareConcurrency || 1)) : 1;
      voixPrete ??= voix.demander({ type: 'ouvrir', fils }).catch(e => { voixPrete = null; voix.fermer(); throw e; });
      await voixPrete; stop();
      const res = [], t0 = performance.now(); let ref = null;
      const lire = async (m, avant) => { const p = [...(avant ? [avant] : []), m].map(([a, b]) => x16.subarray(a * 16000 | 0, b * 16000 | 0)), x = new Float32Array(p.reduce((n, y) => n + y.length, 0)); let o = 0; for (const y of p) { x.set(y, o); o += y.length; }
        const r = await voix.demander({ type: 'lire', pcm: x }, [x.buffer]); stop(); return { debut: m[0], fin: m[1], avance: avant ? avant[1] - avant[0] : 0, tokens: r.tokens, temps: r.temps }; };
      for (const m of morceaux) {
        const reste = m[0] ? (performance.now() - t0) / 1000 / m[0] * (s.duree - m[0]) : 0;
        avance('Transcription', 100 * m[0] / s.duree, m[0] ? (reste > 75 ? `Encore ${Math.ceil(reste / 60)} minutes environ` : 'Encore une minute au plus') : 'Écoute du début');
        const r = await lire(m); res.push(r);
        if (!ref && !estAnglais(r)) { const k = r.tokens.findIndex((t, i) => t == '.' && r.temps[i] > 6 && r.temps[i] < 20 && r.temps[i + 1] - r.temps[i] > .3); if (k > 0) ref = [m[0], m[0] + (r.temps[k] + r.temps[k + 1]) / 2]; }
      }
      if (ref) for (let i = 0; i < res.length; i++) if (estAnglais(res[i])) { const r = await lire(morceaux[i], ref); if (r.tokens.length && !estAnglais(r)) res[i] = r; }
      const complet = await combler(res, x16, m => lire(m, ref));
      s.phrases = await son_({ type: 'phrases', morceaux: complet }); stop(); memo.ecrire('transcription', null);
      if (!s.phrases || !s.phrases.length) { s.texte = false; msg("Je n'ai entendu aucune parole. Choisis ton passage à la main.", 9000); }
    }
    urls.brut = URL.createObjectURL(wavMono(brut)); S = s; ouvrir();
  } catch (e) { memo.ecrire('transcription', null); if (moi == travail) echec(e); }
}

// ---------- écoute ----------
const brut = new Audio(); let arret = null, lu = -1, bouton = null, libelle = '';
function couper() { brut.pause(); arret = null; if (bouton) { bouton.textContent = libelle; bouton = null; } marque(-1); }
function marque(i) { if (i == lu) return; document.querySelector('.ph.lu')?.classList.remove('lu'); lu = i; if (i >= 0) document.querySelector(`.ph[data-i="${i}"]`)?.classList.add('lu'); }
function ecouter(a, b, bt) { const meme = bt && bt == bouton; couper(); if (meme) return; $('lecteur').pause(); brut.currentTime = a; arret = b; brut.play().catch(() => {}); if (bt) { bouton = bt; libelle = bt.textContent; bt.textContent = 'Arrêter'; } }
(function suivre() { if (!brut.paused) { const t = brut.currentTime; if (arret != null && t >= arret) couper(); else if (S?.texte) marque(P.findIndex(p => t >= p.coupeA && t < p.coupeB)); else dessiner(); } requestAnimationFrame(suivre); })();
brut.onended = couper; $('lecteur').onplay = couper;

// ---------- atelier ----------
function ouvrir() {
  vue('atelier'); couper(); brut.src = urls.brut; $('nom').textContent = S.nom; $('autre').style.display = ''; $('angle').value = ''; $('props').textContent = ''; $('texte').textContent = $('mots').textContent = ''; affiche = ''; props = []; P = S.phrases || []; sel = new Set(); coupes = new Set(); mont = null;
  $('p-texte').hidden = !S.texte; $('p-main').hidden = S.texte; $('gauche').scrollTop = 0; scrollTo(0, 0);
  if (!S.texte) { bornes = [0, Math.min(S.duree, 60)]; pics(); maj(); return; }
  let d; P.forEach((p, i) => { if (p.para || !d) { const l = document.createElement('div'); l.className = 'para'; const h = document.createElement('button'); h.className = 'heure'; h.textContent = mmss(p.debut); h.title = "Écouter à partir d'ici"; h.onclick = () => ecouter(p.coupeA, null); d = document.createElement('div'); l.append(h, d); $('texte').append(l); }
    const s = document.createElement('span'); s.className = 'ph'; s.dataset.i = i; s.tabIndex = 0; s.setAttribute('role', 'button'); s.textContent = p.texte; s.onclick = () => { if (!String(getSelection())) bascule(i); }; s.onkeydown = e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); bascule(i); } }; d.append(s, ' '); });
  essai(chercher)(true);
}
const bascule = i => { sel.has(i) ? sel.delete(i) : sel.add(i); maj(); };
async function chercher(prem) {
  props = await son_({ type: 'proposer', duree: +$('duree').value, angle: $('angle').value }); $('props').textContent = '';
  for (const q of props) { const e = (t, x) => { const n = document.createElement(t); n.textContent = x; return n; }, l = e('div', ''), b = e('div', ''), ec = e('button', 'Écouter'), ch = e('button', 'Choisir'); l.className = 'prop';
    ec.onclick = () => ecouter(q.debut, q.fin, ec); ch.onclick = () => { sel = new Set(q.phrases); maj(); (TEL ? $('droite') : document.querySelector('.ph.on'))?.scrollIntoView({ block: TEL ? 'start' : 'center', behavior: 'smooth' }); };
    b.append(ec, ch); l.append(e('small', mmss(q.debut) + ', ' + dit(q.duree) + (q.raisons ? ' : ' + q.raisons : '')), b, e('p', q.phrases.map(i => P[i].texte).join(' '))); $('props').append(l); }
  if (prem === true && props[0] && !sel.size) sel = new Set(props[0].phrases); maj();
}
$('b-prop').onclick = essai(() => chercher()); $('duree').onchange = essai(() => chercher()); $('angle').onkeydown = e => { if (e.key == 'Enter') essai(chercher)(); };
const suites = () => { const o = []; [...sel].sort((a, b) => a - b).forEach((i, k, L) => { if (k && L[k - 1] == i - 1) o[o.length - 1].push(i); else o.push([i]); }); return o; };
// Chaque extrait : [début, fin, suite de phrases d'où il vient]. Les mots enlevés sont retirés de la suite.
function extraits() {
  if (!S.texte) return [[...bornes, bornes.slice()]]; const o = [];
  for (const L of suites()) { const r = [P[L[0]].coupeA, P[L[L.length - 1]].coupeB]; let t = r[0];
    for (const i of L) P[i].mots.forEach((m, k) => { if (!coupes.has(i + ':' + k)) return; const a = Math.max(r[0], m.a), b = Math.min(r[1], m.b); if (a - t > .06) o.push([t, a, r]); t = Math.max(t, b); });
    if (r[1] - t > .06) o.push([t, r[1], r]); }
  return o;
}
let affiche = '';
function retouche() {
  const cle = [...sel].sort((a, b) => a - b).join();
  if (cle != affiche || !$('mots').firstChild) { affiche = cle; $('mots').textContent = '';
    suites().forEach((L, n) => { const d = document.createElement('p'); d.style.margin = n ? '10px 0 0' : '0'; for (const i of L) P[i].mots.forEach((m, k) => { const s = document.createElement('span'); s.className = 'm' + (m.h ? ' e' : ''); s.dataset.m = i + ':' + k; s.textContent = m.h > 1 ? 'euh ?' : m.t.replace(/([^\s])([?!])/g, '$1\u00a0$2'); d.append(s, ' '); }); $('mots').append(d); }); }
  document.querySelectorAll('#mots .m').forEach(s => s.classList.toggle('x', coupes.has(s.dataset.m)));
  const E = [...sel].sort((a, b) => a - b).flatMap(i => P[i].mots.map((m, k) => ({ m, i, k, c: i + ':' + k })).filter(x => x.m.h)), l = $('e-liste'); l.textContent = ''; $('euhs').hidden = !E.length;
  $('e-titre').textContent = E.length > 1 ? E.length + ' hésitations repérées' : 'Une hésitation repérée'; const F = E.filter(x => x.m.h < 3), tous = F.every(x => coupes.has(x.c)); $('b-euhs').hidden = !F.length; $('b-euhs').textContent = tous ? 'Remettre les « euh »' : F.length > 1 ? `Couper les ${F.length} « euh »` : 'Couper le « euh »'; $('b-euhs').onclick = () => { F.forEach(x => tous ? coupes.delete(x.c) : coupes.add(x.c)); maj(); };
  for (const { m, i, k, c } of E) { const r = document.createElement('div'), t = document.createElement('span'), e = document.createElement('button'), x = document.createElement('button'), o = coupes.has(c); r.className = 'euh' + (o ? ' x' : '');
    const av = [...(P[i - 1]?.mots || []), ...P[i].mots.slice(0, k)].slice(-3).map(q => q.t).join(' '), ap = [...P[i].mots.slice(k + 1), ...(P[i + 1]?.mots || [])].slice(0, 3).map(q => q.t).join(' ');
    t.append(mmss(m.a) + ' : ' + av + ' ', Object.assign(document.createElement('b'), { textContent: 'euh' }), ' ' + ap + (m.h == 3 ? ' (à vérifier)' : '')); e.textContent = 'Écouter'; e.onclick = () => ecouter(Math.max(0, m.a - .8), m.b + .8, e); x.textContent = o ? 'Remettre' : 'Couper'; x.onclick = () => { o ? coupes.delete(c) : coupes.add(c); maj(); }; r.append(t, e, x); l.append(r); }
  $('b-remettre').disabled = !coupes.size;
}
const choisis = () => { const g = getSelection(); if (!g.rangeCount || g.isCollapsed) return []; const r = g.getRangeAt(0); return [...document.querySelectorAll('#mots .m')].filter(s => { if (!r.intersectsNode(s)) return false; const q = document.createRange(); q.selectNodeContents(s); return r.compareBoundaryPoints(Range.START_TO_END, q) > 0 && r.compareBoundaryPoints(Range.END_TO_START, q) < 0; }); };
document.addEventListener('selectionchange', () => { $('b-oter').disabled = !choisis().length; });
const oter = () => { const L = choisis(); if (!L.length) return; L.forEach(s => coupes.add(s.dataset.m)); getSelection().removeAllRanges(); maj(); };
$('b-oter').onpointerdown = e => e.preventDefault(); $('b-oter').onclick = oter; $('b-remettre').onclick = () => { coupes.clear(); maj(); };
addEventListener('keydown', e => { if ((e.key == 'Delete' || e.key == 'Backspace') && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && choisis().length) { e.preventDefault(); oter(); } });
$('mots').onclick = e => { const c = e.target.dataset?.m; if (!c || !getSelection().isCollapsed) return; coupes.has(c) ? coupes.delete(c) : coupes.add(c); maj(); };
function maj() {
  document.querySelectorAll('.ph').forEach(s => { const o = sel.has(+s.dataset.i); s.classList.toggle('on', o); s.setAttribute('aria-pressed', o); });
  const L = [...sel].sort((a, b) => a - b).join(); document.querySelectorAll('.prop').forEach((x, k) => x.classList.toggle('on', props[k]?.phrases.join() == L));
  const E = extraits(), t = E.reduce((n, [a, b]) => n + b - a, 0); $('resume').textContent = !E.length ? 'Aucune phrase choisie.' : (S.texte ? sel.size + (sel.size > 1 ? ' phrases, ' : ' phrase, ') : '') + dit(t);
  if (S.texte) retouche(); else { $('h-a').textContent = fin(bornes[0]); $('h-b').textContent = fin(bornes[1]); dessiner(); }
  preparer();
}
async function nettoye([a, b]) { // le filtre écoute une seconde de plus de chaque côté
  const k = a.toFixed(3) + '-' + b.toFixed(3); if (S.nets.has(k)) return S.nets.get(k);
  const i = Math.round(a * SR), j = Math.min(S.brut.length, Math.round(b * SR)), d = Math.max(0, i - SR), x = S.brut.slice(d, Math.min(S.brut.length, j + SR)), s = S;
  const y = await son_({ type: 'nettoyer', x }, [x.buffer]), r = y.slice(i - d, i - d + j - i); s.nets.set(k, r); if (s.nets.size > 6) s.nets.delete(s.nets.keys().next().value); return r;
}
let enCours = null;
function preparer() {
  clearTimeout(charge); const n = ++tour; mont = null; $('b-garder').disabled = $('b-wav').disabled = true; const E = extraits();
  if (!E.length) { $('lecteur').pause(); $('lecteur').removeAttribute('src'); $('lecteur').load(); $('etat-son').textContent = ''; return; }
  if (E.reduce((t, [a, b]) => t + b - a, 0) > (TEL ? 600 : 1200)) { $('etat-son').textContent = `Ton passage dépasse ${TEL ? 10 : 20} minutes : raccourcis-le.`; return; }
  $('etat-son').textContent = 'Préparation du son…';
  charge = setTimeout(async () => { while (enCours) await enCours.catch(() => {}); if (n != tour || !S) return;
    enCours = (async () => { const nets = []; for (const [a, b, r] of E) { const y = await nettoye(r), o = Math.round(r[0] * SR), i = Math.round(a * SR) - o; if (n != tour || !S) return; nets.push(y.slice(i, Math.min(S.brut.length - o, Math.round(b * SR) - o))); }
      const r = await son_({ type: 'monter', bruts: E.map(([a, b]) => { const i = Math.round(a * SR); return S.brut.slice(i, Math.min(S.brut.length, Math.round(b * SR))); }), nets, reglages: { bruit: +$('bruit').value, niveau: $('niveau').checked, silence: $('silence').checked } });
      if (n != tour || !S) return; mont = r; for (const m of ['avant', 'apres']) { if (urls[m]) URL.revokeObjectURL(urls[m]); urls[m] = URL.createObjectURL(new Blob([r[m]], { type: 'audio/wav' })); }
      $('etat-son').textContent = 'Prêt. Durée : ' + dit(r.duree) + '.'; $('b-garder').disabled = $('b-wav').disabled = false; poser(); })();
    try { await enCours; } catch (e) { if (n == tour) $('etat-son').textContent = e.message; } finally { enCours = null; } }, S.texte ? 350 : 700);
}
function poser() { const l = $('lecteur'), t = l.currentTime, j = !l.paused; l.src = urls[mode]; l.onloadedmetadata = () => { if (t < l.duration) l.currentTime = t; if (j) l.play().catch(() => {}); }; }
for (const m of ['avant', 'apres']) $('b-' + m).onclick = () => { if (mode == m) return; mode = m; $('b-avant').classList.toggle('on', m == 'avant'); $('b-apres').classList.toggle('on', m == 'apres'); if (mont) poser(); };
const force = () => { const v = +$('bruit').value; $('bruit-mot').textContent = v == 0 ? 'aucun' : v <= 35 ? 'léger' : v <= 60 ? 'moyen' : v <= 85 ? 'fort' : 'total'; };
$('bruit').oninput = force; force(); $('bruit').onchange = $('niveau').onchange = $('silence').onchange = preparer;

// ---------- coupe à la main ----------
let crete = null;
function pics() { const n = Math.min(1600, S.brut.length), w = S.brut.length / n; crete = new Float32Array(n); let h = 0; for (let i = 0; i < n; i++) { let m = 0; for (let k = i * w | 0; k < ((i + 1) * w | 0); k += 8) m = Math.max(m, Math.abs(S.brut[k])); crete[i] = m; h = Math.max(h, m); } for (let i = 0; i < n; i++) crete[i] = Math.sqrt(crete[i] / (h || 1)); }
function dessiner() {
  const c = $('onde'), r = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W || !S || !crete || S.texte) return; if (c.width != W * r | 0) { c.width = W * r; c.height = H * r; }
  const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); const px = t => t / S.duree * W, a = px(bornes[0]), b = px(bornes[1]);
  g.fillStyle = '#fbe3a6'; g.fillRect(a, 0, b - a, H); for (let x = 0; x < W; x += 2) { const v = crete[x / W * crete.length | 0] * (H - 26) / 2; g.fillStyle = x >= a && x <= b ? '#175a96' : '#9fb9d1'; g.fillRect(x, H / 2 - v, 1.4, Math.max(1, 2 * v)); }
  g.fillStyle = '#0f4678'; for (const x of [a, b]) { g.fillRect(x - 1.5, 0, 3, H); g.beginPath(); g.arc(x, H - 13, 11, 0, 7); g.fill(); }
  if (!brut.paused) { g.fillStyle = '#c2452d'; g.fillRect(px(brut.currentTime) - 1, 0, 2, H); }
}
addEventListener('resize', dessiner); let prise = -1;
const temps = e => { const b = $('onde').getBoundingClientRect(); return Math.max(0, Math.min(S.duree, (e.clientX - b.left) / b.width * S.duree)); };
function placer(i, t) { bornes[i] = i ? Math.max(bornes[0] + .5, Math.min(S.duree, t)) : Math.max(0, Math.min(bornes[1] - .5, t)); $('h-a').textContent = fin(bornes[0]); $('h-b').textContent = fin(bornes[1]); $('resume').textContent = dit(bornes[1] - bornes[0]); dessiner(); }
$('onde').onpointerdown = e => { const t = temps(e); prise = Math.abs(t - bornes[0]) < Math.abs(t - bornes[1]) ? 0 : 1; $('onde').setPointerCapture(e.pointerId); placer(prise, t); };
$('onde').onpointermove = e => { if (prise >= 0) placer(prise, temps(e)); };
$('onde').onpointerup = $('onde').onpointercancel = essai(async () => { if (prise < 0) return; const i = prise; prise = -1; placer(i, await son_({ type: 'caler', t: bornes[i] })); maj(); });
document.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { placer(b.dataset.b == 'a' ? 0 : 1, bornes[b.dataset.b == 'a' ? 0 : 1] + +b.dataset.d); maj(); });
$('e-a').onclick = () => ecouter(bornes[0], Math.min(bornes[1], bornes[0] + 4), $('e-a')); $('e-b').onclick = () => ecouter(Math.max(bornes[0], bornes[1] - 4), bornes[1], $('e-b')); $('e-tout').onclick = () => ecouter(0, null, $('e-tout'));

// ---------- sorties ----------
function telecharger(b, nom) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nom.replace(/[<>:"/\\|?*]/g, ''); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
$('b-garder').onclick = essai(async () => { const m = mont, n = S.nom; if (!m) return; $('b-garder').disabled = true; try { telecharger(await son_({ type: 'mp3', x: m.pcm }), n + ' - montage.mp3'); msg('Ton MP3 est dans tes téléchargements.'); } finally { $('b-garder').disabled = !mont; } });
$('b-wav').onclick = () => { if (mont) { telecharger(new Blob([mont.apres], { type: 'audio/wav' }), S.nom + ' - montage.wav'); msg('Ton WAV est dans tes téléchargements.'); } };
const entier = () => P.map((p, i) => (p.para || !i ? (i ? '\n\n' : '') + '[' + mmss(p.debut) + '] ' : ' ') + p.texte).join('');
$('b-copier').onclick = essai(async () => { const t = entier(); try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) throw Error('La copie a échoué. Utilise « Enregistrer le texte ».'); } msg("Toute l'interview est copiée. Colle-la où tu veux."); });
$('b-txt').onclick = () => telecharger(new Blob(['\ufeff' + entier()], { type: 'text/plain' }), S.nom + ' - transcription.txt');
