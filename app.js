import { enMots, accorder, jetons } from './accord.js?v=5';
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
// Sur un téléphone ou un ordinateur à petite mémoire : moteur léger (70 Mo). Ailleurs : le plus juste (670 Mo).
const LEGER = TEL || (navigator.deviceMemory || 8) < 6;
const son = fil('son.js?v=5'), voix = fil('voix.js?v=5'), francais = fil('leger.js?v=5'); let voixPrete = null;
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
$('n-texte').textContent = `La première fois, la page télécharge ${LEGER ? 70 : 740} Mo. Ensuite, elle s'en souvient et marche même sans Internet.`;
document.querySelector('[name=voie][value=texte]').checked = true;
if (memo.lire('transcription')) { memo.ecrire('transcription', null); document.querySelector('[name=voie][value=main]').checked = true; msg("La page s'est fermée pendant la transcription, sans doute faute de mémoire. Choisis ton passage à la main.", 12000); }
$('depot').onclick = () => $('fichier').click();
$('depot').onkeydown = e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); $('fichier').click(); } };
$('fichier').onchange = e => { const f = e.target.files[0]; importer(f); e.target.value = ''; };
addEventListener('dragover', e => { e.preventDefault(); $('depot').classList.add('sur'); }); addEventListener('dragleave', () => $('depot').classList.remove('sur'));
addEventListener('drop', e => { e.preventDefault(); $('depot').classList.remove('sur'); if ($('v-accueil').classList.contains('on')) importer(e.dataTransfer.files[0]); });
function accueil() { travail++; couper(); $('lecteur').pause(); memo.ecrire('transcription', null); S = null; mont = null; for (const k in urls) URL.revokeObjectURL(urls[k]); urls = {}; $('nom').textContent = ''; $('autre').style.display = 'none'; vue('v-accueil'); }
$('autre').onclick = accueil; $('b-reprendre').onclick = accueil; $('b-annuler').onclick = () => { francais.fermer(); voix.fermer(); voixPrete = null; accueil(); };
function echec(e) { if (e.message == 'annulé') return; vue('v-erreur'); $('e-txt').textContent = e.message; }

const wavMono = x => { const b = new ArrayBuffer(44 + 2 * x.length), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); v.setUint32(4, 36 + 2 * x.length, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, 2 * SR, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, 2 * x.length, true);
  const p = new Int16Array(b, 44); for (let i = 0; i < x.length; i++) p[i] = Math.max(-1, Math.min(1, x[i])) * 32767; return new Blob([b], { type: 'audio/wav' }); };
async function convertir(buf, hz) {
  const c = new OfflineAudioContext(1, Math.max(1, Math.floor(buf.duration * hz)), hz), s = c.createBufferSource(), f = c.createBiquadFilter();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = 70; s.connect(f).connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0);
}
async function importer(f) {
  if (!f) return; const moi = ++travail, texte = voie() == 'texte', stop = () => { if (moi != travail) throw Error('annulé'); };
  try {
    vue('v-travail'); avance('Lecture du son', 0, '');
    if (f.size > 1.5e9) throw Error('Ce fichier est trop gros pour la page. Exporte le son seul, en MP3.');
    let buf; try { buf = await new OfflineAudioContext(1, 1, SR).decodeAudioData(await f.arrayBuffer()); } catch { throw Error('Ce fichier ne contient pas de son lisible ici. Essaie avec un MP3, un WAV ou le fichier du téléphone (M4A).'); }
    stop(); if (buf.duration < 1) throw Error("Ce son est vide ou dure moins d'une seconde.");
    const max = TEL ? 20 : 120; if (buf.duration > max * 60) throw Error(`Ce son dure plus de ${max} minutes : c'est trop pour ${TEL ? 'un téléphone' : 'la page'}. Coupe-le d'abord en deux.`);
    const brut = await convertir(buf, SR); stop(); const x16 = await convertir(buf, 16000); buf = null; stop();
    const s = { nom: f.name.replace(/\.[^.]+$/, ''), brut, duree: brut.length / SR, texte, nets: new Map() };
    const morceaux = await son_({ type: 'ecouter', pcm: Int16Array.from(x16, v => Math.max(-1, Math.min(1, v)) * 32767), texte }); stop();
    if (texte) {
      memo.ecrire('transcription', '1');
      try { navigator.storage?.persist?.(); } catch {}
      let t0 = 0, part = [0, 1]; const reste = p => { const r = (performance.now() - t0) / 1000 / p * (1 - p); return r > 75 ? `Encore ${Math.ceil(r / 60)} minutes environ` : 'Encore une minute au plus'; };
      const suivre = (n, sur) => d => { if (moi != travail) return; if (d.lecture) { const p = d.suivi * part[1]; avance('Transcription', p * 100, p > .03 ? reste(p) : 'Écoute du début'); } else if (d.pret) avance('Démarrage de la transcription', 100, 'Cela prend quelques secondes.'); else avance(d.neuf ? 'Téléchargement de la transcription, une seule fois' : 'Ouverture de la transcription', d.suivi * 100, d.neuf && sur > 1 ? `Fichier ${n} sur ${sur}, ${Math.round(d.suivi * 100)} %` : undefined); };
      const cpu = navigator.hardwareConcurrency || 1, fils = crossOriginIsolated ? Math.max(1, Math.min(8, cpu > 4 ? cpu >> 1 : cpu)) : 1;
      // 1. Le moteur français, léger, lit tout le son d'un trait.
      francais.suivi = suivre(1, LEGER ? 1 : 2); part[1] = LEGER ? 1 : .2;
      await francais.demander({ type: 'ouvrir', fils: Math.min(fils, 4) }); stop(); t0 = performance.now();
      const B = enMots(await francais.demander({ type: 'lire', pcm: x16 }), 0); stop(); francais.fermer();
      // 2. Sur ordinateur, le moteur précis lit à son tour, et les deux textes sont comparés.
      let M = B;
      if (!LEGER) {
        const pause = performance.now(); voix.suivi = suivre(2, 2);
        voixPrete ??= voix.demander({ type: 'ouvrir', fils }).catch(e => { voixPrete = null; voix.fermer(); throw e; });
        await voixPrete; stop(); t0 += performance.now() - pause; const A = [];
        for (const [a, b] of morceaux) { const p = .2 + .8 * a / s.duree; avance('Transcription', p * 100, reste(p)); const x = x16.slice(a * 16000 | 0, b * 16000 | 0); A.push(...enMots(await voix.demander({ type: 'lire', pcm: x }, [x.buffer]), a)); stop(); }
        const r = accorder(A, B); M = r.mots; console.info('Passages repris du moteur français :', r.anglais, 'en anglais,', r.trous, 'sautés');
      }
      avance('Dernières vérifications', 100, 'Je cherche les « euh ».'); const complet = [jetons(M, s.duree)];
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
let saut = null;
function ecouter(a, b, bt, sans) { const meme = bt && bt == bouton; couper(); if (meme) return; $('lecteur').pause(); brut.currentTime = a; arret = b; saut = sans || null; brut.play().catch(() => {}); if (bt) { bouton = bt; libelle = bt.textContent; bt.textContent = 'Arrêter'; } }
(function suivre() { if (!brut.paused) { let t = brut.currentTime; if (saut && t >= saut[0]) { t = brut.currentTime = Math.max(t, saut[1]); saut = null; } if (arret != null && t >= arret) couper(); else if (S?.texte) marque(P.findIndex(p => t >= p.coupeA && t < p.coupeB)); else dessiner(); } requestAnimationFrame(suivre); })();
brut.onended = couper; $('lecteur').onplay = couper;

// ---------- atelier ----------
function ouvrir() {
  vue('atelier'); couper(); brut.src = urls.brut; $('nom').textContent = S.nom; $('autre').style.display = ''; $('angle').value = ''; $('props').textContent = ''; $('texte').textContent = ''; props = []; P = S.phrases || []; sel = new Set(); coupes = new Set(); mont = null;
  $('p-texte').hidden = !S.texte; $('p-main').hidden = S.texte; $('gauche').scrollTop = 0; scrollTo(0, 0);
  if (!S.texte) { bornes = [0, Math.min(S.duree, 60)]; pics(); maj(); return; }
  let d; P.forEach((p, i) => { if (p.para || !d) { const l = document.createElement('div'); l.className = 'para'; const h = document.createElement('button'); h.className = 'heure'; h.textContent = mmss(p.debut); h.title = "Écouter à partir d'ici"; h.onclick = () => ecouter(p.coupeA, null); d = document.createElement('div'); l.append(h, d); $('texte').append(l); }
    const s = document.createElement('span'); s.className = 'ph'; s.dataset.i = i; ecrire(s, i); d.append(s, ' '); });
  relire(false); essai(chercher)(true);
}
// Un clic sur un mot gardé l'enlève du son. Un clic sur un mot barré le remet. Un clic hors du passage ajoute la phrase.
$('texte').onclick = e => {
  const w = e.target.closest?.('.w'), c = w?.dataset.w; if (!c || !getSelection().isCollapsed) return; if (relit) return mot(c).h > 1 || fiche(c);
  const i = +c.split(':')[0]; if (!sel.has(i)) { sel.add(i); P[i].mots.forEach((m, k) => coupes.delete(i + ':' + k)); } else coupes.has(c) ? coupes.delete(c) : coupes.add(c); ranger(); maj(); };
const cles = i => P[i].mots.map((m, k) => i + ':' + k), entiere = i => cles(i).every(c => coupes.has(c));
function ranger() { for (const i of [...sel]) if (entiere(i)) { sel.delete(i); cles(i).forEach(c => coupes.delete(c)); } } // une phrase vidée sort du passage
// Texte surligné : le garder, l'ajouter ou l'enlever.
const choisis = () => { const g = getSelection(); if (!g.rangeCount || g.isCollapsed) return []; const r = g.getRangeAt(0), a = r.startContainer.parentElement?.closest('#texte') || r.endContainer.parentElement?.closest('#texte'); if (!a) return []; return [...document.querySelectorAll('#texte .w')].filter(s => { if (!r.intersectsNode(s) || !s.offsetParent) return false; const q = document.createRange(); q.selectNodeContents(s); return r.compareBoundaryPoints(Range.START_TO_END, q) > 0 && r.compareBoundaryPoints(Range.END_TO_START, q) < 0; }).map(s => s.dataset.w); };
let attend; document.addEventListener('selectionchange', () => { clearTimeout(attend); attend = setTimeout(() => { const L = S?.texte && !relit ? choisis() : []; $('barre-choix').hidden = !L.length; if (L.length) $('c-oter').disabled = !L.some(c => sel.has(+c.split(':')[0]) && !coupes.has(c)); }, 120); });
function surSelection(f) { const L = choisis(); if (!L.length) return; const m = new Set(L), ph = [...new Set(L.map(c => +c.split(':')[0]))]; f(L, m, ph); getSelection().removeAllRanges(); $('barre-choix').hidden = true; ranger(); maj(); }
const ajouter = (L, m, ph) => ph.forEach(i => { const neuf = !sel.has(i), C = cles(i), d = C.findIndex(c => m.has(c)), f = C.findLastIndex(c => m.has(c)); sel.add(i); C.forEach((c, k) => { if (m.has(c)) coupes.delete(c); else if (neuf && (k < d || k > f)) coupes.add(c); }); });
const oter = () => surSelection(L => L.forEach(c => sel.has(+c.split(':')[0]) && coupes.add(c)));
for (const b of ['c-seul', 'c-ajouter', 'c-oter', 'c-ecouter']) $(b).onpointerdown = e => e.preventDefault();
$('c-seul').onclick = () => surSelection((L, m, ph) => { sel.clear(); coupes.clear(); ajouter(L, m, ph); }); $('c-ajouter').onclick = () => surSelection(ajouter); $('c-oter').onclick = oter;
$('c-ecouter').onclick = () => { const L = choisis(); if (L.length) ecouter(mot(L[0]).a, mot(L[L.length - 1]).b, $('c-ecouter')); };
addEventListener('keydown', e => { if ((e.key == 'Delete' || e.key == 'Backspace') && !relit && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && choisis().length) { e.preventDefault(); oter(); } });
$('b-toutgarder').onclick = () => { sel = new Set(P.keys()); coupes.clear(); maj(); }; $('b-vider').onclick = () => { sel.clear(); coupes.clear(); maj(); }; $('b-remettre').onclick = () => { coupes.clear(); maj(); };
async function chercher(prem) {
  props = await son_({ type: 'proposer', duree: +$('duree').value, angle: $('angle').value }); $('props').textContent = '';
  for (const q of props) { const e = (t, x) => { const n = document.createElement(t); n.textContent = x; return n; }, l = e('div', ''), b = e('div', ''), ec = e('button', 'Écouter'), ch = e('button', 'Choisir'); l.className = 'prop';
    ec.onclick = () => ecouter(q.debut, q.fin, ec); ch.onclick = () => { sel = new Set(q.phrases); coupes.clear(); maj(); (TEL ? $('droite') : document.querySelector('.ph.on'))?.scrollIntoView({ block: TEL ? 'start' : 'center', behavior: 'smooth' }); };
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
function retouche() {
  document.querySelectorAll('#texte .ph').forEach(s => { const i = +s.dataset.i; if (sel.has(i) || s.dataset.vu) { s.dataset.vu = sel.has(i) ? 1 : ''; for (const w of s.children) w.classList.toggle('x', coupes.has(w.dataset.w)); } });
  const E = [...sel].sort((a, b) => a - b).flatMap(i => P[i].mots.map((m, k) => ({ m, i, k, c: i + ':' + k })).filter(x => x.m.h)), l = $('e-liste'); l.textContent = ''; $('euhs').hidden = !E.length;
  $('e-titre').textContent = E.length > 1 ? E.length + ' hésitations repérées' : 'Une hésitation repérée'; const nc = E.filter(x => coupes.has(x.c)).length; if (nc) $('e-titre').textContent += nc > 1 ? `, ${nc} coupées` : ', une coupée'; const F = E.filter(x => x.m.h < 3), tous = F.every(x => coupes.has(x.c)); $('b-euhs').hidden = !F.length; $('b-euhs').textContent = tous ? 'Remettre les « euh »' : F.length > 1 ? `Couper les ${F.length} « euh »` : 'Couper le « euh »'; $('b-euhs').onclick = () => { F.forEach(x => tous ? coupes.delete(x.c) : coupes.add(x.c)); maj(); };
  for (const { m, i, k, c } of E) { const r = document.createElement('div'), t = document.createElement('span'), e = document.createElement('button'), x = document.createElement('button'), o = coupes.has(c); r.className = 'euh' + (o ? ' x' : '');
    const av = [...(P[i - 1]?.mots || []), ...P[i].mots.slice(0, k)].slice(-3).map(q => q.t).join(' '), ap = [...P[i].mots.slice(k + 1), ...(P[i + 1]?.mots || [])].slice(0, 3).map(q => q.t).join(' ');
    t.append(mmss(m.a) + ' : ' + av + ' ', Object.assign(document.createElement('b'), { textContent: 'euh' }), ' ' + ap + (m.h == 3 ? ' (à vérifier)' : '')); e.textContent = o ? 'Écouter la coupe' : 'Écouter'; e.onclick = () => ecouter(Math.max(0, m.a - 1), m.b + 1, e, o && [m.a, m.b]); x.textContent = o ? 'Remettre' : 'Couper'; x.onclick = () => { o ? coupes.delete(c) : coupes.add(c); maj(); }; r.append(t, e, x); l.append(r); }
  $('b-remettre').disabled = !coupes.size; $('b-vider').disabled = !sel.size;
}
function maj() {
  document.querySelectorAll('.ph').forEach(s => s.classList.toggle('on', sel.has(+s.dataset.i)));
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

// ---------- correction du texte (le son ne change pas) ----------
const DOUTE = .95, espace = t => t.replace(/([^\s])([?!])/g, '$1\u00a0$2'), nu = t => t.replace(/^[«"(]+|[.,;:!?…»")]+$/g, '');
const NOMBRE = /\d|^(onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cents?|mille|millions?)$/i;
let relit = false, file = [], ouverte = null;
const mot = c => { const [i, k] = c.split(':'); return P[i].mots[k]; };
function nature(i, k) { const m = P[i].mots[k], t = nu(m.t); if (m.h || m.ok) return ''; if (m.s < DOUTE) return 'doute'; if (NOMBRE.test(t)) return 'nom'; const v = P[i].mots[k - 1]; return k && v && !/[.?!…]$/.test(v.t) && /^([ldnmsjc]'|qu')?\p{Lu}/u.test(t) && t.length > 1 ? 'nom' : ''; }
function ecrire(s, i) { s.textContent = ''; P[i].mots.forEach((m, k) => { if (!m.t) return; const w = document.createElement('span'), n = nature(i, k); w.className = 'w' + (n ? ' ' + n : '') + (m.h ? ' e' : '') + (m.h > 1 ? ' e2' : '') + (coupes.has(i + ':' + k) ? ' x' : ''); w.dataset.w = i + ':' + k; w.textContent = m.h > 1 ? 'euh' : espace(m.t); if (s.firstChild) s.append(' '); s.append(w); }); P[i].texte = P[i].mots.filter(m => m.h != 2 && m.h != 3 && m.t).map(m => m.t.replace(/([^\s])([?!])/g, '$1 $2')).join(' '); }
const liste = n => { const vus = new Set(), o = []; P.forEach((p, i) => p.mots.forEach((m, k) => { if (nature(i, k) != n) return; const c = nu(m.t).toLowerCase(); if (n == 'nom' && vus.has(c)) return; vus.add(c); o.push(i + ':' + k); })); return o; };
function relire(oui) {
  relit = oui; $('texte').classList.toggle('relit', oui); $('b-choisir').classList.toggle('on', !oui); $('b-corriger').classList.toggle('on', oui); $('n-choisir').hidden = $('euhs').hidden = oui; if (!oui && S?.texte) retouche(); getSelection().removeAllRanges(); $('texte').classList.toggle('monte', !oui); $('n-corriger').hidden = !oui; if (!oui) fermerFiche();
  const d = liste('doute').length, n = liste('nom').length; $('b-doutes').textContent = d ? `Relire ${d > 1 ? 'les ' + d + ' mots douteux' : 'le mot douteux'}` : 'Aucun mot douteux'; $('b-doutes').disabled = !d; $('b-noms').textContent = n ? `Relire les noms et les nombres (${n})` : 'Aucun nom à relire'; $('b-noms').disabled = !n;
}
$('b-choisir').onclick = () => relire(false); $('b-corriger').onclick = () => relire(true);
$('b-doutes').onclick = () => { file = liste('doute'); fiche(file[0]); }; $('b-noms').onclick = () => { file = liste('nom'); fiche(file[0]); };
function fermerFiche() { ouverte = null; file = []; $('fiche').hidden = true; document.querySelector('.w.la')?.classList.remove('la'); }
const autour = c => { const [i, k] = c.split(':').map(Number), av = [...(P[i - 1]?.mots || []), ...P[i].mots.slice(0, k)].filter(m => !(m.h > 1)).slice(-6), ap = [...P[i].mots.slice(k + 1), ...(P[i + 1]?.mots || [])].filter(m => !(m.h > 1)).slice(0, 6); return [av, ap]; };
function jouer() { if (!ouverte) return; const m = mot(ouverte), [av, ap] = autour(ouverte); ecouter(Math.max(m.a - 1.6, (av.at(-3) || m).a), Math.min(m.b + 1.4, (ap[2] || m).b), $('f-ecouter')); }
function fiche(c) {
  if (!file.includes(c)) file = []; ouverte = c; const m = mot(c), [av, ap] = autour(c), T = a => a.map(x => espace(x.t)).join(' ');
  document.querySelector('.w.la')?.classList.remove('la'); const w = document.querySelector(`.w[data-w="${c}"]`); w?.classList.add('la'); $('fiche').hidden = false; w?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  $('f-rang').textContent = file.length ? `${file.indexOf(c) + 1} sur ${file.length}` : 'Corriger ce mot'; $('f-phrase').replaceChildren(T(av) + ' ', Object.assign(document.createElement('b'), { textContent: espace(m.t) }), ' ' + T(ap)); $('f-mot').value = m.t;
  const n = P.reduce((s, p) => s + p.mots.filter(x => x != m && x.t && nu(x.t) == nu(m.t)).length, 0), nom = /\p{Lu}/u.test(nu(m.t)); $('f-partout').hidden = !n || nu(m.t).length < 3; $('f-tous').checked = nom && n > 0; $('f-n').textContent = n > 1 ? `Corriger aussi les ${n} autres « ${nu(m.t)} »` : `Corriger aussi l'autre « ${nu(m.t)} »`;
  $('f-suite').textContent = file.length ? 'Passer' : 'Fermer'; if (!TEL) { $('f-mot').focus({ preventScroll: true }); $('f-mot').select(); } jouer();
}
function suite() { const i = file.indexOf(ouverte); if (i >= 0 && i + 1 < file.length) return fiche(file[i + 1]); const f = file.length; couper(); fermerFiche(); relire(true); if (f) msg('Relecture terminée.'); }
$('f-ecouter').onclick = jouer; $('f-suite').onclick = suite;
$('fiche').onsubmit = e => { e.preventDefault(); if (!ouverte) return; const m = mot(ouverte), avant = m.t, t = $('f-mot').value.trim().replace(/\s+/g, ' '), partout = !$('f-partout').hidden && $('f-tous').checked;
  P.forEach((p, i) => { let n = 0; for (const x of p.mots) if (x == m) { x.t = t; x.ok = 1; n = 1; } else if (partout && x.t && nu(x.t) == nu(avant)) { x.t = x.t.replace(nu(avant), () => nu(t)); x.ok = 1; n = 1; } if (n) ecrire(document.querySelector(`.ph[data-i="${i}"]`), i); });
  if (t != avant) { retouche(); document.querySelectorAll('.prop p').forEach((x, k) => x.textContent = props[k].phrases.map(i => P[i].texte).join(' ')); } suite(); };

// ---------- sorties ----------
function telecharger(b, nom) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nom.replace(/[<>:"/\\|?*]/g, ''); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
$('b-garder').onclick = essai(async () => { const m = mont, n = S.nom; if (!m) return; $('b-garder').disabled = true; try { telecharger(await son_({ type: 'mp3', x: m.pcm }), n + ' - montage.mp3'); msg('Ton MP3 est dans tes téléchargements.'); } finally { $('b-garder').disabled = !mont; } });
$('b-wav').onclick = () => { if (mont) { telecharger(new Blob([mont.apres], { type: 'audio/wav' }), S.nom + ' - montage.wav'); msg('Ton WAV est dans tes téléchargements.'); } };
const entier = () => P.map((p, i) => (p.para || !i ? (i ? '\n\n' : '') + '[' + mmss(p.debut) + '] ' : ' ') + p.texte).join('');
$('b-copier').onclick = essai(async () => { const t = entier(); try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) throw Error('La copie a échoué. Utilise « Enregistrer le texte ».'); } msg("Toute l'interview est copiée. Colle-la où tu veux."); });
$('b-txt').onclick = () => telecharger(new Blob(['\ufeff' + entier()], { type: 'text/plain' }), S.nom + ' - transcription.txt');
