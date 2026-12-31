import { enMots, jetons, norme } from './accord.js?v=55';
import { voter } from './vote.js?v=55';
import { decouper, Son } from './tranches.js?v=55';
import { nommerVoix, annonces } from './qui.js?v=55';
import { donner, contexte, nomsDonnes, personnes, estPrenom, avecNoms, sujets, choisir } from './contexte.js?v=55';
import { dico, inconnu, lieux, elus, appris, apprendre, nbAppris, oublier, reprendre, copie, aPartager, DEPOT, commun, expressions, tournures } from './dico.js?v=55';
import { ELUS } from './elus.js?v=55';
import { pics, nbBarres, dessiner } from './bande.js?v=55';
import { garder, garderFichier, garde, effacer } from './garde.js?v=55';
import { creerPrises, titre } from './prise.js?v=55';
import { glisser, poignee } from './pile.js?v=55';
import { creerTable } from './table.js?v=55';
// REM Montage, version navigateur. Tout se passe sur l'appareil : aucun son n'est envoyé.
const $ = i => document.getElementById(i), SR = 48000;
const TEL = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
const memo = { lire: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, ecrire: (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch {} } };

// L'ancien moteur (670 Mo) ne sert plus : on rend la place.
try { caches.open('rem-modele-1').then(async c => { for (const r of await c.keys()) if (!/\/(leger|relecture|voix|sens)\//.test(r.url)) c.delete(r); }).catch(() => {}); } catch {}

// Service de fond : page utilisable sans Internet, et transcription plus rapide.
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').then(async () => {
  const r = await navigator.serviceWorker.ready; r.active.postMessage('garder');
  if (!crossOriginIsolated && !memo.lire('recharge') && !S && !demarre) { memo.ecrire('recharge', '1'); location.reload(); }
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
const son = fil('son.js?v=55'), CPU = navigator.hardwareConcurrency || 1, FORT = !TEL && (navigator.deviceMemory || 8) >= 4;
// Transcription : un seul moteur, qui ne connaît que le français. Sur ordinateur, plusieurs exemplaires se partagent le son.
let oreilles = [], chaud = null; const lacher = () => { oreilles.forEach(o => o.fermer()); oreilles = []; chaud = null; };
const AVANT = 10; // secondes relues avant chaque part, pour que le moteur soit déjà lancé
const NB = !FORT ? 1 : Math.max(1, CPU > 4 ? Math.min((navigator.deviceMemory || 8) >= 8 ? 8 : 4, (CPU >> 1) + 1) : CPU - 1);
// Le moteur démarre pendant que la page lit le son : une attente de moins.
function chauffer(ouverture) {
  lacher(); const fils = NB == 1 && crossOriginIsolated ? Math.max(1, Math.min(4, CPU > 4 ? CPU >> 1 : CPU)) : 1, m = { type: 'ouvrir', fils, reserve: !TEL };
  oreilles = Array.from({ length: NB }, () => fil('leger.js?v=55')); oreilles[0].suivi = ouverture;
  const un = oreilles[0].demander(m), prets = oreilles.map((o, k) => k ? un.then(() => o.demander(m)) : un); prets.forEach(p => p.catch(() => {})); return chaud = { eq: oreilles, prets };
}
// Des parts courtes au début, pour montrer du texte vite, puis des parts plus longues.
function partager(coupes16, duree) {
  if (!FORT) return [{ a: coupes16[0]?.[0] || 0, b: coupes16.at(-1)?.[1] || duree }]; const parts = []; let p = null, but = 0;
  for (const [a, b] of coupes16) { if (!p || p.b - p.a >= but) { const k = parts.length; but = duree < 150 ? Math.max(20, duree / NB) : k < NB ? 40 * (k + 1) : Math.max(60, (duree - a) / NB / 2); parts.push(p = { a, b }); } else p.b = b; }
  return parts;
}
// arrive(mots, jusqu'où, fini) reçoit le texte dans l'ordre, part après part.
async function transcrire({ eq, prets }, x, parts, duree, lecture, arrive) {
  const file = parts.slice(), M = parts.map(() => null); let panne = null, rendu = 0;
  const suivi = () => lecture(parts.reduce((n, q) => n + (q.fait || 0) * (q.b - q.a), 0) / duree);
  const lire = async (o, q) => { const d = Math.max(0, q.a - AVANT), y = x.slice(Math.round(d * 16000), Math.round((q.b + 2) * 16000)); o.suivi = e => { if (e.lecture) { q.fait = e.suivi; suivi(); } };
    M[parts.indexOf(q)] = enMots(await o.demander({ type: 'lire', pcm: y }, [y.buffer]), d).filter(m => (m.a >= q.a || q == parts[0]) && (m.a < q.b || q == parts[parts.length - 1]));
    while (rendu < M.length && M[rendu]) { arrive(M[rendu], parts[rendu].b, rendu == M.length - 1); rendu++; } };
  await prets[0]; lecture(0, true);
  await Promise.all(eq.map(async (o, k) => { let q;
    try { await prets[k]; while (q = file.shift()) await lire(o, q); } catch (e) { panne = e; if (q) { q.fait = 0; file.unshift(q); } } o.fermer(); }));
  if (M.includes(null)) { // un exemplaire a manqué de mémoire : on finit avec un seul
    if (panne?.message == 'annulé' || eq.length == 1) throw panne; const o = fil('leger.js?v=55'); oreilles = [o]; await o.demander({ type: 'ouvrir', fils: 1 });
    for (const q of parts) if (!M[parts.indexOf(q)]) await lire(o, q);
  }
  lacher();
}
const son_ = async (m, t) => (await son.demander(m, t)).r, atelier = fil('son.js?v=55'); // un second fil pour les longs calculs : la recherche ne les attend pas

let S = null, P = [], props = [], sel = new Set(), coupes = new Set(), mont = null, mode = 'apres', tour = 0, charge, travail = 0, urls = {};
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
// Avec plusieurs fichiers, les heures repartent de zéro à chaque fichier.
const fichierDe = t => { const B = S?.bords; if (!B) return 0; let k = 0; while (k + 1 < B.length && t >= B[k + 1].a - .6) k++; return k; }, multi = () => (S?.bords?.length || 0) > 1, heureDe = t => mmss(t - (S?.bords ? S.bords[fichierDe(t)].a : 0)), ici = i => !multi() || fichierDe((P[i].debut + P[i].fin) / 2) == S.ici, pf = i => fichierDe((P[i].debut + P[i].fin) / 2);
const dit = s => { s = Math.round(s); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0'); };
let mt; const msg = (t, d = 4500) => { $('msg').textContent = t; $('msg').style.display = 'block'; clearTimeout(mt); mt = setTimeout(() => $('msg').style.display = 'none', d); };
const essai = f => async (...a) => { try { await f(...a); } catch (e) { msg(e.message, 8000); } };
const vue = v => { document.body.classList.toggle('at', v == 'atelier'); vue_(v); }, vue_ = v => document.querySelectorAll('.vue').forEach(x => x.classList.toggle('on', x.id == v));
const avance = (t, p, note) => { $('t-titre').textContent = t; $('t-barre').style.width = Math.max(2, p) + '%'; $('t-note').textContent = note ?? (p > 0 ? Math.round(p) + ' %' : ''); };
const voie = () => document.querySelector('[name=voie]:checked').value;

// ---------- accueil ----------
$('n-texte').textContent = `La première fois, la page télécharge 70 Mo. Ensuite, elle s'en souvient et marche même sans Internet.${FORT ? ' Pour relire le texte pendant que tu travailles, elle télécharge aussi 270 Mo, une seule fois.' : ''}`;
document.querySelector('[name=voie][value=texte]').checked = true;
if (memo.lire('transcription')) { memo.ecrire('transcription', null); document.querySelector('[name=voie][value=main]').checked = true; msg("La page s'est fermée pendant la transcription, sans doute faute de mémoire. Choisis ton passage à la main.", 12000); }
// Dès que la personne commence, la page ne se recharge plus toute seule : son fichier et son contexte seraient perdus.
let demarre = false; for (const [i, t] of [['depot', 'click'], ['depot', 'keydown'], ['fichier', 'change'], ['ctx', 'input']]) $(i).addEventListener(t, () => { demarre = true; }, true); addEventListener('drop', () => { demarre = true; }, true);
$('depot').onclick = () => $('fichier').click();
$('depot').onkeydown = e => { if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); $('fichier').click(); } };
$('fichier').onchange = e => { recevoirFichiers([...e.target.files]); e.target.value = ''; };
// Le format décide de ce que la page montre : une interview reste simple, les deux autres acceptent plusieurs fichiers.
const FORMATS = { interview: { nom: 'Interview', q: 'Quel passage veux-tu garder ?', pc: 'Glisse ton fichier ici', tel: 'Touche ici pour choisir ton son' }, micro: { nom: 'Micro-trottoir', q: 'Que garder de chaque réponse ?', pc: 'Glisse tous tes fichiers ici', tel: 'Touche ici pour choisir tes sons' }, reportage: { nom: 'Reportage', q: 'Quels passages veux-tu garder ?', pc: 'Glisse un ou plusieurs fichiers ici', tel: 'Touche ici pour choisir tes sons' } };
const format = () => document.querySelector('[name=format]:checked').value, choisirFormat = v => { document.querySelector(`[name=format][value=${v}]`).checked = true; const F = FORMATS[v]; $('fichier').multiple = v != 'interview'; $('d-pc').textContent = F.pc; $('d-tel').textContent = F.tel; };
document.querySelectorAll('[name=format]').forEach(b => b.onchange = () => choisirFormat(b.value)); choisirFormat('interview');
let F_ = [], essaiSon = new Audio(), essaiDe = null; const taireEssai = () => { essaiSon.pause(); essaiDe = null; document.querySelectorAll('#f-liste .rond').forEach(b => { b.classList.remove('joue'); b.textContent = 'Écouter'; }); }; essaiSon.onended = taireEssai;
const dureeDe = f => new Promise(ok => { const a = new Audio(), u = URL.createObjectURL(f), fin = d => { URL.revokeObjectURL(u); ok(d); }; a.preload = 'metadata'; a.onloadedmetadata = () => fin(isFinite(a.duration) ? a.duration : 0); a.onerror = () => fin(0); setTimeout(() => fin(0), 8000); a.src = u; });
function recevoirFichiers(L) {
  L = L.filter(Boolean); if (!L.length) return; if (L.length > 1 && format() == 'interview') choisirFormat('reportage'); if (L.length == 1 && !F_.length && format() != 'micro') return importer(L[0], null, { format: format() });
  L.sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })); for (const f of L) { const x = { f, id: 'f' + Math.random().toString(36).slice(2), d: null }; F_.push(x); dureeDe(f).then(d => { x.d = d; if (F_.includes(x)) montrerFichiers(); }); }
  if (!$('f-nom').value) $('f-nom').value = FORMATS[format()].nom; vue('v-fichiers'); montrerFichiers();
}
function montrerFichiers() {
  const l = $('f-liste'); if (l.classList.contains('tri')) return; taireEssai(); l.textContent = ''; for (const x of F_) { const e = faire('div', '', 'mo'), b = faire('button', 'Écouter', 'rond'), t = faire('div', '', 'mt'), o = faire('button', '×', 'xx'); e.dataset.cle = x.id; t.append(faire('b', x.f.name), faire('small', x.d == null ? 'Lecture…' : x.d ? dit(x.d) : '')); o.title = 'Retirer'; o.setAttribute('aria-label', 'Retirer ' + x.f.name);
    b.onclick = () => { const la = essaiDe == x; taireEssai(); if (la) return; essaiSon.src = URL.createObjectURL(x.f); essaiSon.play().catch(() => {}); essaiDe = x; b.classList.add('joue'); b.textContent = 'Pause'; }; o.onclick = () => { F_ = F_.filter(y => y != x); F_.length ? montrerFichiers() : accueil(); }; e.append(poignee(x.f.name), b, t, o); l.append(e); }
  const d = F_.reduce((n, x) => n + (x.d || 0), 0); $('f-total').textContent = `${F_.length} ${F_.length > 1 ? 'fichiers' : 'fichier'}${d ? ', ' + dit(d) : ''}`;
}
glisser($('f-liste'), C => { F_ = C.map(c => F_.find(x => x.id == c)); montrerFichiers(); }); $('f-plus').onclick = () => { $('fichier').multiple = true; $('fichier').click(); }; $('f-retour').onclick = () => accueil();
$('f-go').onclick = () => { taireEssai(); const L = F_.map(x => x.f), nom = $('f-nom').value.trim() || FORMATS[format()].nom; if (L.length == 1) return importer(L[0], null, { format: format(), nom }); fusionner(L, nom); };
// Plusieurs fichiers deviennent un seul son, avec un silence entre eux. Tout le reste de la page travaille alors comme avec un seul fichier.
const ENTRE = 1.2;
async function fusionner(L, nom) {
  const moi = ++travail, X = [], bords = []; let t = 0; const max = TEL ? 20 : 180;
  try { vue('v-travail'); for (const [k, f] of L.entries()) { avance('Lecture des sons', k / L.length * 100, f.name); const T = await decouper(f), D = new OfflineAudioContext(1, 1, SR); let y;
      if (T && t + T.duree > max * 60) throw Error(`Tes fichiers dépassent ${max} minutes en tout. Retires-en un.`);
      try { if (T && T.duree > (TEL ? 480 : 900)) { y = new Son(Math.floor(T.duree * SR)); for (let i = 0; i < T.nb; i++) { const q = await T.lire(i), z = await convertir(await D.decodeAudioData(q.fichier), SR); if (moi != travail) return; y.mettre(z.subarray(Math.round(q.a * SR), Math.round(q.b * SR)), Math.round(q.debut * SR)); } } else { const z = await convertir(await D.decodeAudioData(await f.arrayBuffer()), SR); y = new Son(z.length).mettre(z, 0); } } catch { throw Error(`« ${f.name} » n'est pas lisible ici. Retire-le, ou exporte-le en MP3.`); }
      if (moi != travail) return; const d = y.length / SR; if (t + d > max * 60) throw Error(`Tes fichiers dépassent ${max} minutes en tout. Retires-en un.`); bords.push({ nom: f.name.replace(/\.[^.]+$/, ''), a: t, b: t + d }); X.push([Math.round(t * SR), y]); t += d + ENTRE; }
    const tout = new Son(Math.round((t - ENTRE) * SR)); for (const [o, y] of X) tout.i.set(y.i.subarray(0, Math.max(0, tout.length - o)), o); X.length = 0;
    await importer(new File([wavMono(tout)], nom + '.wav', { type: 'audio/wav' }), null, { format: format(), bords, nom });
  } catch (e) { if (moi == travail) echec(e); } }
addEventListener('dragover', e => { e.preventDefault(); $('depot').classList.add('sur'); }); addEventListener('dragleave', () => $('depot').classList.remove('sur'));
addEventListener('drop', e => { e.preventDefault(); $('depot').classList.remove('sur'); if ($('v-accueil').classList.contains('on')) recevoirFichiers([...e.dataTransfer.files]); else if ($('v-fichiers').classList.contains('on')) recevoirFichiers([...e.dataTransfer.files]); });
function accueil() { sauver(true); taireEssai(); F_ = []; $('f-nom').value = ''; $('fichier').multiple = format() != 'interview'; travail++; lacher(); cesser(); table.oublier(); couper(); $('lecteur').pause(); memo.ecrire('transcription', null); S = null; faits = mont = null; voix.fermer(); $('ecrit').hidden = true; for (const k in urls) URL.revokeObjectURL(urls[k]); urls = {}; $('nom').textContent = $('garde').textContent = ''; $('pages').hidden = $('pas').hidden = true; $('nom-d').textContent = ''; vue('v-accueil'); proposerReprise(); }
document.querySelectorAll('.autre').forEach(b => b.onclick = () => { accueil(); situer(''); }); $('b-reprendre').onclick = accueil; $('b-annuler').onclick = accueil;
// Le logo ramène à l'accueil. Il demande d'abord si quelque chose n'est pas encore gardé.
$('logo').onclick = e => { e.preventDefault(); if ($('v-accueil').classList.contains('on')) return;
  const q = voix.enregistre() ? "Un enregistrement est en cours. L'arrêter et revenir à l'accueil ?" : $('v-travail').classList.contains('on') || (S && !(S.fini || S.arret)) ? "La transcription n'est pas finie : elle reprendra au début. Revenir à l'accueil ?" : S && !/gardé sur/.test($('garde').textContent) ? "Ce montage n'est pas gardé sur cet appareil. Le quitter ?" : F_.length ? 'Tes fichiers seront à choisir de nouveau. Revenir à l\'accueil ?' : '';
  if (!q || confirm(q)) { accueil(); situer(''); $('msg').style.display = 'none'; } };
function echec(e) { if (e.message == 'annulé') return; vue('v-erreur'); $('e-txt').textContent = e.message; }

const wavMono = x => { const b = new ArrayBuffer(44), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); v.setUint32(4, 36 + 2 * x.length, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, 2 * SR, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, 2 * x.length, true);
  return new Blob([b, x.i], { type: 'audio/wav' }); };
async function convertir(buf, hz) {
  const c = new OfflineAudioContext(1, Math.max(1, Math.floor(buf.duration * hz)), hz), s = c.createBufferSource(), f = c.createBiquadFilter();
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = 70; s.connect(f).connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0);
}
async function importer(f, E, plus) {
  if (!f) return; const moi = ++travail, texte = E ? E.texte : voie() == 'texte', stop = () => { if (moi != travail) throw Error('annulé'); };
  let s = null, lu = false, dernier = null;
  try {
    vue('v-travail'); avance('Lecture du son', 0, '');
    if (f.size > 4e9) throw Error('Ce fichier est trop gros pour la page. Exporte le son seul, en MP3.');
    const ouverture = d => { if (moi != travail) return; dernier = d; if (!lu) return; if (d.pret) avance('Démarrage de la transcription', 100, 'Cela prend quelques secondes.'); else if (d.suivi != null && !d.lecture) avance(d.neuf ? 'Téléchargement de la transcription, une seule fois' : 'Ouverture de la transcription', d.suivi * 100); };
    if (texte && !TEL && !E) chauffer(ouverture);
    const lecteurSon = new OfflineAudioContext(1, 1, SR), decoder = d => lecteurSon.decodeAudioData(d), T = await decouper(f), max = TEL ? 20 : 180, trop = d => { if (d > max * 60) throw Error(`Ce son dure ${Math.round(d / 60)} minutes. La limite est de ${max} minutes ${TEL ? 'sur un téléphone' : 'sur un ordinateur'}. Coupe-le d'abord en deux.`); };
    if (T) trop(T.duree); let buf = null, long = T && T.duree > (TEL ? 480 : 900); if (!long) try { buf = await decoder(await f.arrayBuffer()); } catch { if (T && T.duree > 60) long = true; else throw Error('Ce fichier ne contient pas de son lisible ici. Essaie avec un MP3, un WAV ou le fichier du téléphone (M4A).'); }
    stop(); if (buf && buf.duration < 1) throw Error("Ce son est vide ou dure moins d'une seconde.");
    if (buf) trop(buf.duration);
    cesser(); s = { nom: f.name.replace(/\.[^.]+$/, ''), duree: buf ? buf.duration : T.duree, texte, nets: new Map(), phrases: [], fini: !texte, corr: [], vus: new Set(), jets: [], sens: new Map(), format: 'interview', bords: null, bris: new Set(), pile: [], ici: 0, ...plus, ...E?.s };
    if (!E) garderFichier(f, s.nom, $('ctx').value, plus).then(ok => { if (ok && moi == travail) $('garde').textContent = 'Travail gardé sur cet appareil'; }); else $('garde').textContent = 'Travail gardé sur cet appareil';
    let x16, travailSon = Promise.resolve();
    if (long) { // tranche par tranche, pour ne jamais garder tout le son décodé en mémoire
      s.brut = new Son(Math.floor(s.duree * SR)); x16 = new Float32Array(Math.floor(s.duree * 16000));
      for (let i = 0; i < T.nb; i++) { avance('Lecture du son', i / T.nb * 100, `Il dure ${Math.round(s.duree / 60)} minutes : je l'ouvre morceau par morceau.`); const t = await T.lire(i); let d; try { d = await decoder(t.fichier); } catch { throw Error(`Ce fichier est abîmé vers ${mmss(t.debut)}. Essaie de l'exporter à nouveau en MP3.`); } stop();
        const poser = async (hz, mettre) => { const y = await convertir(d, hz); mettre(y.subarray(Math.round(t.a * hz), Math.round(t.b * hz)), Math.round(t.debut * hz)); }; await poser(SR, (y, o) => s.brut.mettre(y, o)); await poser(16000, (y, o) => x16.set(y.subarray(0, Math.max(0, x16.length - o)), o)); stop(); }
    } else { x16 = await convertir(buf, 16000); stop();
      // Sur ordinateur, le son de travail se prépare pendant que la transcription commence.
      travailSon = convertir(buf, SR).then(x => { s.brut = new Son(x.length).mettre(x, 0); s.duree = x.length / SR; }); travailSon.catch(() => {}); buf = null; if (TEL || !texte) await travailSon; stop(); }
    const morceaux = await son_({ type: 'ecouter', pcm: new Son(x16.length).mettre(x16, 0).i, texte, bords: (s.bords || []).slice(1).map(b => b.a - ENTRE / 2) }); stop();
    const montrer = async () => { await travailSon; stop(); urls.brut = URL.createObjectURL(wavMono(s.brut)); S = s; ouvrir(E); };
    if (texte && FORT && !s.relu && !s.arret) s.x16 = x16;
    if (!texte) return await montrer(); await dico;
    if (E) { for (const [j, fin] of s.jets) await son_({ type: 'phrases', morceaux: [j], fin }); stop(); return await montrer(); }
    memo.ecrire('transcription', '1'); try { navigator.storage?.persist?.(); } catch {}
    let t0 = 0, suite = Promise.resolve(); const reste = p => { const r = (performance.now() - t0) / 1000 / p * (1 - p); return r > 75 ? `encore ${Math.ceil(r / 60)} minutes environ` : 'encore une minute au plus'; };
    lu = true; if (TEL) chauffer(ouverture); else if (dernier) ouverture(dernier);
    await transcrire(chaud, x16, partager(morceaux, s.duree), s.duree, (p, debut) => { if (debut) t0 = performance.now(); if (moi != travail) return; const r = p > .03 ? reste(p) : 'écoute du début'; if (S == s) ecrit(p, r); else avance('Transcription', p * 100, r[0].toUpperCase() + r.slice(1)); },
      (M, b, fin) => { suite = suite.then(async () => { if (moi != travail) return; const j = jetons(M, b), r = await son_({ type: 'phrases', morceaux: [j], fin }) || []; s.jets.push([j, fin]); const n = s.phrases.length; if (moi != travail) return; s.phrases.push(...r); if (fin) s.fini = true;
        if (S == s) return arriver(n); if (fin && !s.phrases.length) { s.texte = false; msg("Je n'ai entendu aucune parole. Choisis ton passage à la main.", 9000); } if (fin || (r.length && !TEL)) await montrer(); }); suite.catch(() => {}); });
    if (moi == travail && S != s) avance('Dernières vérifications', 100, 'Je cherche les « euh ».'); await suite; memo.ecrire('transcription', null);
  } catch (e) { if (moi != travail) return; memo.ecrire('transcription', null); lacher();
    if (s && S == s && s.phrases.length) { s.fini = true; s.arret = true; arriver(s.phrases.length); } else echec(e); }
}
// La page de travail est déjà ouverte : le texte s'allonge pendant que la personne travaille.
function ecrit(p, r) { if (S.fini) return; $('ecrit').hidden = false; $('ecrit-t').textContent = `J'écris la suite : ${Math.round(p * 100)} %, ${r}. Tu peux déjà lire, écouter et couper.`; $('ecrit').classList.remove('fin'); $('ecrit-b').style.width = Math.max(2, p * 100) + '%'; }
// Lieux et élus d'ici : corrigés seulement quand le doute n'est pas permis, sinon proposés dans la fiche du mot.
function propre(L, k, t = L[k].t) { const V = []; for (let j = k - 1; j >= 0 && V.length < 2; j--) if (L[j].t && !L[j].h) V.push(L[j].t); return [...appris(t), ...elus(t, V[0], V[1]), ...lieux(t)]; }
function nommer(n) { for (let i = n; i < P.length; i++) {
  const M = P[i].mots; for (const g of tournures(M.map(m => ({ t: m.t, s: m.s, fixe: !!(m.h || m.ok || m.x) }))).reverse()) { const G = M.splice(g.i, g.n), m = G[0]; m.av = G.map(q => q.t).join(' '); m.t = g.t; m.b = G.at(-1).b; m.x = 1; M.splice(g.i, 0, m); }
  M.forEach((m, k, L) => { if (!m.t || m.h || m.ok || m.x) return; const l = propre(L, k).find(q => q.sûr); if (l) { m.av = m.t; m.t = l.t; m.x = 1; } }); } }
// Le contexte et le sujet tranchent entre des mots qui sonnent pareil : « mers » et « maires ». Le sujet se précise au fil du texte.
function eclairer(n) {
  if (!P.length) return 0; const S = sujets(P.flatMap(p => p.mots.filter(m => m.t && !(m.h > 1)).map(m => m.t))); let nb = 0;
  for (let i = n; i < P.length; i++) { const K = P[i].mots.map((m, k) => k).filter(k => P[i].mots[k].t && !P[i].mots[k].h), M = P[i].mots; let touche = false;
    for (const g of choisir(K.map(k => ({ t: M[k].t, s: M[k].s, fixe: !!M[k].ok, autres: M[k].autres })), S)) { const qs = K.slice(g.i, g.i + g.n); if (qs.some(k => i + ':' + k == ouverte) || new Set(qs.map(k => coupes.has(i + ':' + k))).size > 1 || (g.n > 1 && qs.at(-1) - qs[0] >= g.n)) continue; const m = M[qs[0]], z = M[qs.at(-1)]; if (m.t == g.t) continue;
      m.av ||= qs.map(k => M[k].t).join(' '); m.t = g.t; m.b = z.b; m.x = 1; qs.slice(1).forEach(k => { M[k].t = ''; M[k].a = m.b; }); touche = true; nb++; }
    const e = touche && document.querySelector(`.ph[data-i="${i}"]`); if (e) ecrire(e, i); }
  if (nb && S_affiche()) retouche(); return nb;
}
const S_affiche = () => !!document.querySelector('.ph[data-i="0"]');
function arriver(n) {
  nommer(n); eclairer(n);
  for (let i = n; i < P.length; i++) for (const m of P[i].mots) for (const [avant, t] of S.corr) if (m.t && nu(m.t) == nu(avant)) { m.t = m.t.replace(nu(avant), () => nu(t)); m.ok = 1; }
  afficher(n); if (S.garde) garderSelon(S.garde, n); if (S.tab) table.ecrire(motsTable()); compter(); if (S.garde && !S.tab && P.length > n) maj();
  if (S.fini) finir();
}
function finir() {
  eclairer(0); setTimeout(proposerSeul);
  $('atelier').classList.add('fini'); barre(S.arret ? `La transcription s'est arrêtée à ${mmss(P.at(-1).fin)}, sans doute faute de mémoire. Le texte déjà écrit est gardé.` : "Tout le texte est écrit.");
  $('b-claude').disabled = $('b-copier').disabled = $('b-txt').disabled = $('b-toutgarder').disabled = false; sauver();
  const s = S, repos = () => { if (S != s) return; setTimeout(() => { if (S == s && !s.arret) $('ecrit').hidden = true; }, 9000); preindexer(s); };
  if (FORT && !S.arret && S.x16) relecture(s).then(() => { if (S == s) { s.relu = true; sauver(); } }).catch(() => { if (S == s) barre("Tout le texte est écrit."); }).finally(() => { if (S == s) { cesser(); $('atelier').classList.add('relu'); repos(); } }); else repos();
}
function barre(t) { $('ecrit').hidden = false; $('ecrit').classList.add('fin'); $('ecrit-t').textContent = t; $('ecrit-b').style.width = '100%'; }

// ---------- seconde lecture, discrète ----------
// Deux autres moteurs relisent l'interview pendant que la personne travaille. Un mot change si les deux sont d'accord contre le premier.
let lecteurs = []; const cesser = () => { lecteurs.forEach(l => l.fermer()); lecteurs = []; };
async function relecture(s) {
  const la = () => S == s, x = s.x16; s.x16 = null; if (navigator.connection?.saveData) return;
  const G = []; let g = null; P.forEach((p, i) => { if (!g || p.fin - P[g[0]].debut > 24) G.push(g = []); g.push(i); });
  const doute = L => L.reduce((n, i) => n + P[i].mots.filter(m => !m.h && !m.ok && (m.s < .95 || inconnu(m.t))).length, 0); G.sort((a, b) => doute(b) - doute(a)); // les passages les plus douteux d'abord
  lecteurs = [fil('relire.js?v=55'), fil('relire.js?v=55')]; const [A, B] = lecteurs, dire = p => { if (la()) { barre(`Tout le texte est écrit. Je relis les mots douteux sans te gêner : ${Math.round(p * 100)} %.`); $('ecrit-b').style.width = Math.max(1, p * 100) + '%'; } }; dire(0);
  await Promise.all([A.demander({ type: 'ouvrir', moteur: 'linto' }), B.demander({ type: 'ouvrir', moteur: 'nvidia' })]); let n = 0, corriges = 0;
  for (const L of G) { while (enCours && la()) await enCours.catch(() => {}); if (!la()) return;
    const a = Math.max(0, P[L[0]].debut - .3), b = P[L.at(-1)].fin + .4, y = x.slice(Math.round(a * 16000), Math.round(b * 16000)), z = y.slice();
    const [ta, tb] = await Promise.all([A.demander({ type: 'lire', pcm: y }, [y.buffer]), B.demander({ type: 'lire', pcm: z }, [z.buffer])]); if (!la()) return;
    const C = L.flatMap(i => P[i].mots.map((m, k) => ({ m, i, k, avant: m.t })).filter(c => c.m.t && !c.m.h)), W = C.map((c, q) => ({ t: c.m.t, s: c.m.s, fixe: !!(c.m.ok || c.m.x), debut: !q || /[.?!…]$/.test(C[q - 1].m.t) })), R = voter(W, ta.t, tb.t);
    const N = R.map((r, q) => r?.change && r.t ? q : -1).filter(q => q >= 0); if (N.length) (await son_({ type: 'lexique', mots: N.map(q => R[q].t) })).forEach((t, k) => { R[N[k]].t = t; });
    while (la() && !getSelection().isCollapsed && $('texte').contains(getSelection().anchorNode)) await new Promise(r => setTimeout(r, 400)); if (!la()) return; // on ne touche pas au texte pendant une sélection
    R.forEach((r, q) => { if (r?.change && r.t) { const l = propre(P[C[q].i].mots, C[q].k, r.t).find(o => o.sûr); if (l) r.t = l.t; } }); 
    // Les expressions de plusieurs mots se jugent une fois la phrase relue : « val de l'air » devient « Val de l'Eyre ».
    const H = L.map(i => C.map((c, q) => c.i == i ? q : -1).filter(q => q >= 0)), dit = q => R[q]?.change ? R[q].t : C[q].avant, V = H.map(h => h.filter(q => dit(q))), X = await son_({ type: 'lexiques', phrases: V.map(v => v.map(dit)) }); if (!la()) return;
    V.forEach((v, z) => tournures(v.map(q => ({ t: dit(q), s: R[q]?.change ? .5 : C[q].m.s, fixe: !!(C[q].m.ok || C[q].m.x) }))).forEach(g => { if (!X[z].some(e => g.i < e.i + e.n && e.i < g.i + g.n)) X[z].push(g); }));
    X.forEach((g, z) => g.forEach(e => { const qs = V[z].slice(e.i, e.i + e.n); if (qs.some(q => C[q].m.ok || C[q].m.t !== C[q].avant || C[q].i + ':' + C[q].k == ouverte) || new Set(qs.map(q => coupes.has(C[q].i + ':' + C[q].k))).size > 1) return; qs.forEach((q, j) => { R[q] = { t: j ? '' : e.t, sur: true, change: true, autres: [] }; if (!j) C[q].m.x = 1; }); }));
    corriges += reporter(C, R); if (ta.euhs?.length) placer(await son_({ type: 'bornes', L: ta.euhs.map(e => e.map(t => a + t)) }), L); if (!la()) return; dire(++n / G.length); }
  corriges += eclairer(0); if (S.tab) table.ecrire(motsTable()); if (!S.tab && !relit) lister(); barre(corriges ? `Tout le texte est écrit et relu : ${corriges} ${corriges > 1 ? 'mots corrigés' : 'mot corrigé'}. ${liste('doute').length} à vérifier.` : "Tout le texte est écrit et relu.");
}
// Les « euh » entendus par la relecture : on recale ceux déjà trouvés, on ajoute ceux qui manquaient.
function placer(B, L) {
  let neuf = false; for (const [x, y] of B) { if (y - x < .12) continue; const mi = (x + y) / 2, i = L.find(i => mi >= P[i].coupeA && mi < P[i].coupeB); if (i == null) continue;
    const M = P[i].mots; let k = M.findIndex(m => m.h && m.a < y + .1 && m.b > x - .1), m = M[k];
    if (m) { if (m.h == 1) continue; const croise = Math.min(m.b, y) - Math.max(m.a, x) > .08; m.a = croise ? Math.min(m.a, x) : x; m.b = croise ? Math.max(m.b, y) : y; }
    else { if (ouverte?.startsWith(i + ':')) continue; k = M.findIndex(m => m.a >= x - .08); if (k < 0) k = M.length; m = { t: 'euh', a: x, b: y, s: 1 }; M.splice(k, 0, m);
      const D = c => { const [p, q] = c.split(':').map(Number); return p == i && q >= k ? p + ':' + (q + 1) : c; }, H = h => { const [s, c] = JSON.parse(h); return JSON.stringify([s, c.map(D)]); }; coupes = new Set([...coupes].map(D)); histo = histo.map(H); suivants = suivants.map(H); document.querySelectorAll(`.trouve`).forEach(w => { w.dataset.w = D(w.dataset.w); }); }
    m.h = 2; neuf = true; if (M[k - 1] && M[k - 1].a < m.a - .04) M[k - 1].b = m.a; if (M[k + 1] && M[k + 1].b > m.b + .04) M[k + 1].a = m.b;
    ecrire(document.querySelector(`.ph[data-i="${i}"]`), i); }
  if (neuf) { [...coupes].length ? maj() : retouche(); }
}
function reporter(C, R) {
  const phrases = new Set(); let n = 0;
  C.forEach(({ m, i, k, avant }, q) => { const r = R[q], c = i + ':' + k; if (!r || m.ok || m.t !== avant || ouverte == c) return; const d = douteux(m), s = m.s; m.autres = r.autres; m.s = r.sur || s >= .95 ? 1 : s; if (d != douteux(m)) phrases.add(i); // aucun autre moteur n'est d'accord : mot à vérifier
    if (!r.change) return; phrases.add(i); n++; m.t = r.t; if (r.t) { m.av = avant; return; }
    const M = P[i].mots; let v = k - 1; while (v >= 0 && !M[v].t) v--; if (v >= 0 && coupes.has(i + ':' + v) == coupes.has(c)) { M[v].b = Math.max(M[v].b, m.b); m.a = m.b; } }); // le son d'un mot retiré du texte revient au mot d'avant
  for (const i of phrases) { const e = document.querySelector(`.ph[data-i="${i}"]`), T = new Set([...e.querySelectorAll('.trouve')].map(w => w.dataset.w)); ecrire(e, i); for (const w of e.children) { if (T.has(w.dataset.w)) w.classList.add('trouve'); if (w.dataset.w == ouverte) w.classList.add('la'); } }
  if (phrases.size) compter(); return n;
}

// ---------- écoute ----------
const brut = new Audio(); let arret = null, lu = -1, bouton = null, libelle = '';
function couper() { brut.pause(); arret = null; if (bouton) { bouton.textContent = libelle; bouton.classList.remove('joue'); bouton = null; } marque(-1); }
function marque(i) { if (i == lu) return; document.querySelector('.ph.lu')?.classList.remove('lu'); lu = i; if (i >= 0) document.querySelector(`.ph[data-i="${i}"]`)?.classList.add('lu'); }
let saut = null;
function ecouter(a, b, bt, sans) { const meme = bt && bt == bouton; couper(); if (meme) return; $('lecteur').pause(); brut.currentTime = a; arret = b; saut = sans || null; brut.play().catch(() => {}); if (bt) { bouton = bt; libelle = bt.textContent; bt.textContent = 'Arrêter'; bt.classList.add('joue'); } }
(function suivre() { if (!brut.paused) { let t = brut.currentTime; if (saut && t >= saut[0]) { t = brut.currentTime = Math.max(t, saut[1]); saut = null; } if (arret != null && t >= arret) couper(); else if (S?.tab) table.tic(t); else marque(P.findIndex(p => t >= p.coupeA && t < p.coupeB)); } battre(); requestAnimationFrame(suivre); })();
brut.onended = couper; $('lecteur').onplay = () => { couper(); };
const table = creerTable({ audio: brut, changer: () => maj(), caler: t => son_({ type: 'caler', t }), ecouter, couper, msg }); brut.onpause = brut.onplaying = () => table.infos();

// ---------- atelier ----------
// L'écran : trois étapes pour le son, un onglet pour l'article.
let etape = 1, page = 'son', texteVu = false;
const court = t => t.length > 22 ? t.slice(0, 20) + '…' : t, suivant = () => etape == 1 && multi() && !S.tab ? S.bords[S.ici + 1] : null;
function onglets() {
  const l = $('onglets'), oui = multi() && etape == 1 && !S.tab && page == 'son'; l.hidden = !oui; $('e1-titre').textContent = FORMATS[S.format].q; $('angle').placeholder = multi() ? 'Chercher dans ' + S.bords[S.ici].nom : 'Décris-le, ou cherche une personne'; $('b-toutgarder').textContent = 'Tout garder'; if (!oui) return;
  const N = S.bords.map(() => 0); for (const s of suites()) N[pf(s[0])]++; l.textContent = ''; S.bords.forEach((b, k) => { const o = faire('button', b.nom); o.type = 'button'; o.setAttribute('role', 'tab'); o.setAttribute('aria-selected', k == S.ici); if (N[k]) { const u = faire('u', N[k]); u.title = N[k] > 1 ? N[k] + ' passages choisis' : '1 passage choisi'; o.append(' ', u); } o.onclick = () => ouvrirFichier(k); l.append(o); }); l.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.querySelectorAll('#texte [data-f]').forEach(e => e.classList.toggle('ailleurs', +e.dataset.f != S.ici));
}
function ouvrirFichier(k) { couper(); S.ici = k; props = []; reserve = []; tourSens++; $('angle').value = ''; $('n-props').hidden = $('s-barre').hidden = true; lister(); peindre(); $('gauche').scrollTop = 0; proposerSeul(); sauver(); }
// Micro-trottoir : une réponse est proposée d'office dans chaque fichier.
function proposerSeul() { if (S?.format == 'micro' && S.fini && S.texte && !S.tab && etape == 1 && !props.length && !$('angle').value && P.some((p, i) => ici(i))) chercher().catch(() => {}); }
function peindre() { (page == 'article' ? $('n-corriger') : $('s-barre')).before($('f-ctx'), $('n-voix')); if (page != 'article') $('qui-ou').after($('n-voix')); rangerQui();
  if (!S) return; const T = S.texte, tab = S.tab, art = T && page == 'article', mettre = (i, oui) => { $(i).hidden = !oui; };
  $('pages').hidden = false; $('o-article').hidden = !T; $('o-son').classList.toggle('on', !art); $('o-article').classList.toggle('on', art);
  $('atelier').classList.toggle('e2', !art && etape == 2); document.querySelectorAll('#pas button').forEach(b => { const n = +b.dataset.e; b.classList.toggle('la', n == etape); b.classList.toggle('fait', n < etape); b.firstChild.textContent = n < etape ? '✓' : n; b.setAttribute('aria-current', n == etape ? 'step' : 'false'); });
  mettre('pas', !art); mettre('e1', !art && etape == 1 && !tab); $('panier').classList.toggle('loin', art || etape != 1 || tab); $('atelier').classList.toggle('mf', multi() && !art && etape == 1 && !tab); $('atelier').dataset.format = S.format; onglets(); mettre('e2', !art && etape == 2); mettre('e3', !art && etape == 3); mettre('sortie', !art && etape > 1); mettre('cartes', !art && etape == 2); mettre('fin', !art && etape == 3); $('b-versarticle').parentElement.hidden = !T;
  const main = !art && tab && etape < 3, etaitCache = $('p-main').hidden; mettre('p-main', main); if (main && etaitCache) dispatchEvent(new Event('resize')); mettre('o-texte', T); mettre('o-table', T && !tab && !art && etape < 3);
  mettre('p-texte', T && (art || (!tab && (etape == 2 || (etape == 1 && texteVu))))); mettre('art', art); mettre('n-c1', etape == 1); mettre('n-c2', etape == 2); for (const b of ['b-toutgarder', 'b-vider']) mettre(b, etape == 1);
  $('b-letexte').textContent = texteVu ? 'Cacher le texte' : "Lire tout le texte"; mettre('pied', !art && etape < 3); mettre('pied-art', art); if (art) $('outils').hidden = true; mettre('ab', etape == 2); $('b-suite').textContent = etape == 1 ? suivant() ? 'Fichier suivant : ' + court(suivant().nom) : 'Nettoyer le son' : 'Continuer'; $('b-voir').hidden = tab || etape != 1 || !sel.size; $('atelier').classList.toggle('tx', T && !tab && !art && etape == 2); setTimeout(tracer);
  if (T && relit != art) relire(art); if (T) alerter(); if (tab) for (const c of ['euhs', 'c-red', 'c-bou', 'c-loin']) $(c).hidden = true;
}
function aller(e, p = 'son') { if (!S) return; if (e != etape || p != page) { $('f-ctx').hidden = $('n-voix').hidden = true; for (const b of ['b-qui', 'b-versqui']) $(b).setAttribute('aria-expanded', false); } if (p == 'son' && e > 1 && !extraits().length) return msg("Choisis d'abord un passage."); couper(); $('lecteur').pause(); voix.arreter(); const avant = etape; etape = e; page = p; peindre(); if ((avant == 3) != (e == 3)) assembler(); if (e == 3) empiler(); $('gauche').scrollTop = 0; if (p == 'son' && e == 3 && !mont && !enCours) { voulu = true; preparer(); } sauver(); }
document.querySelectorAll('#pas button').forEach(b => b.onclick = () => aller(+b.dataset.e)); $('b-suite').onclick = () => suivant() ? ouvrirFichier(S.ici + 1) : aller(etape + 1); 
$('o-son').onclick = () => aller(etape); $('o-article').onclick = $('b-versarticle').onclick = () => aller(etape, 'article');
$('b-letexte').onclick = () => { texteVu = !texteVu; peindre(); if (texteVu) $('n-choisir').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
$('b-outils').onclick = () => { const o = $('outils').hidden; $('outils').hidden = !o; $('b-outils').textContent = o ? 'Masquer les outils' : "Plus d'outils"; $('b-outils').setAttribute('aria-expanded', o); };
// La bande du bas : toute l'interview quand on choisit, le son monté ensuite.
let bandeMont = null; const enMontage = () => etape > 1 && mont;
$('b-jouer').onclick = $('b-hero').onclick = () => { const l = $('lecteur'); if (!brut.paused) return couper(); if (mont) return l.paused ? l.play().catch(() => {}) : l.pause(); if (!extraits().length) return multi() && etape == 1 ? ecouter(S.bords[S.ici].a, S.bords[S.ici].b) : ecouter(0, null); if (!$('b-prep').hidden) { voulu = true; preparer(); } msg('Le son se prépare. Réessaie dans un instant.'); };
function zones() { return enMontage() ? mont.parts.map(p => [p.a / mont.duree, p.b / mont.duree]) : extraits().map(([a, b]) => [a / S.duree, b / S.duree]); }
let zonesVues = []; function tracer() {
  if (!S?.brut || (S.texte && page == 'article')) return; const m = enMontage();
  if (etape == 3) { if (!mont) return; const t = $('lecteur').currentTime, la = partDe(t); $('b-debut3').hidden = !t; for (const c of document.querySelectorAll('#pile canvas')) { const p = mont.parts.find(p => p.cle == c.dataset.p); if (!p || !c.clientWidth) continue; const n = nbBarres(c); if (p.B?.length != n) p.B = pics(mont.pcm.subarray(Math.round(p.a * SR), Math.round(p.b * SR)), n); dessiner(c, p.B, [], p == la && t > 0 ? (t - p.a) / (p.b - p.a) : 0, true); } return; }
  const c = $('bande'); if (!c.clientWidth) return; const n = nbBarres(c); let B;
  if (m) { if (bandeMont?.de != mont || bandeMont.B.length != n) bandeMont = { de: mont, B: pics(mont.pcm, n) }; B = bandeMont.B; } else { if (S.bande?.length != n) S.bande = pics(S.brut.i, n); B = S.bande; }
  zonesVues = zones(); dessiner(c, B, zonesVues, tete(), false, !m && multi() ? S.bords.slice(1).map(b => (b.a - ENTRE / 2) / S.duree) : []); $('t-fin').textContent = mmss(m ? mont.duree : S.duree); $('t-la').textContent = mmss((tete() || 0) * (m ? mont.duree : S.duree)); $('b-debut').classList.toggle('zero', !tete());
}
function tete() { const l = $('lecteur'); if (enMontage()) return l.currentTime ? l.currentTime / mont.duree : etape == 3 ? 0 : null; if (!brut.paused) return brut.currentTime / S.duree; if (!mont || l.paused) return null; const p = partDe(l.currentTime), g = p && groupes().find(g => g.cle == p.cle); if (!g) return null; let t = l.currentTime - p.a; for (const [a, b] of g.E) { if (t < b - a) return (a + t) / S.duree; t -= b - a; } return g.b / S.duree; }
let battait = false; function battre() { if (!S) return; const l = $('lecteur'); if (finPart != null && !l.paused && l.currentTime >= finPart) l.pause(); if (l.paused && finPart != null && !l.seeking) finPart = null; if (etape == 3) { const p = !l.paused && finPart != null ? partDe(l.currentTime) : null; for (const b of document.querySelectorAll('#pile .rond')) { const j = !!p && b.dataset.p == p.cle; if (b.classList.contains('joue') != j) { b.classList.toggle('joue', j); b.textContent = j ? 'Pause' : 'Écouter'; } } } const vif = !brut.paused || !l.paused, j = !l.paused || (!brut.paused && !bouton); for (const b of ['b-jouer', 'b-hero']) if ($(b).classList.contains('joue') != j) { $(b).classList.toggle('joue', j); $(b).textContent = j ? 'Pause' : 'Écouter'; } if (vif || battait) tracer(); battait = vif; }
// Le doigt pose et fait glisser la lecture. Tout près du bord gauche, on revient à zéro.
{ const c = $('bande'); let tire = false; const ou = e => { const b = c.getBoundingClientRect(), x = e.clientX - b.left; return x < 18 ? 0 : Math.min(.999, x / b.width); };
  const vers = e => { $('lecteur').currentTime = ou(e) * mont.duree; tracer(); };
  c.onpointerdown = e => { if (!S) return; if (enMontage()) { couper(); finPart = null; tire = true; try { c.setPointerCapture(e.pointerId); } catch { } vers(e); $('lecteur').play().catch(() => {}); } else { const t = ou(e) * S.duree; if (multi() && etape == 1 && fichierDe(t) != S.ici) ouvrirFichier(fichierDe(t)); ecouter(t, null); } };
  c.onpointermove = e => { if (tire && mont) vers(e); }; c.onpointerup = c.onpointercancel = () => { tire = false; }; }
$('b-debut').onclick = $('b-debut3').onclick = () => { const l = $('lecteur'); if (enMontage()) { finPart = null; l.currentTime = 0; tracer(); } else if (!brut.paused) { couper(); ecouter(0, null); } setTimeout(tracer, 60); };
addEventListener('resize', () => setTimeout(tracer));
$('b-versctx').onclick = () => { $('f-ctx').hidden = !$('f-ctx').hidden; if (!$('f-ctx').hidden) $('ctx2').focus(); };
$('b-versqui').onclick = () => $('b-qui').click();
$('v-fini').onclick = () => { $('n-voix').hidden = true; for (const b of ['b-qui', 'b-versqui']) $(b).setAttribute('aria-expanded', false); if (S?.noms) msg('Noms gardés.', 2500); if (page != 'article') $('gauche').scrollTop = 0; };
// Sous la recherche : les personnes reconnues. Un clic limite la recherche à ce que dit l'une d'elles, avec ou sans sujet.
function rangerQui() {
  if (!S?.texte) return; const nommer = !!S.noms; if ($('v-mode').hidden == nommer) { $('v-mode').hidden = $('v-refaire').hidden = !nommer; $('v-choix').open = !nommer; $('n-voix').classList.toggle('noms', nommer); $('v-titre').textContent = nommer ? 'Qui est qui ?' : 'Savoir qui parle'; $('v-fini').textContent = nommer ? 'Terminé' : 'Fermer'; $('v-fini').classList.toggle('p', nommer); }
  const N = [...new Set((S.noms || []).filter(Boolean))], c = $('angle').value.trim() && N.length ? quiCherche($('angle').value) : null;
  $('qui-t').textContent = N.length ? 'Ce que dit :' : S.noms ? 'Donne un nom aux voix pour chercher ce que dit une personne.' : 'Pour chercher ce que dit une personne précise :'; $('b-versqui').textContent = N.length ? 'Corriger les noms' : S.noms ? 'Nommer les voix' : 'Trouver qui parle'; $('b-versqui').className = N.length ? 'lien' : ''; $('qui-l').textContent = '';
  for (const n of N) { const b = document.createElement('button'), la = !!c && memeNom(c.nom, n); b.type = 'button'; b.textContent = n; b.setAttribute('aria-pressed', la); b.onclick = essai(() => { if ($('b-prop').disabled) return; const t = c ? c.sujet : $('angle').value.trim(); $('angle').value = la ? t : (n + ' ' + t).trim(); rangerQui(); if ($('angle').value) return chercher(); props = reserve = []; $('n-props').hidden = true; lister(); }); $('qui-l').append(b); }
}
$('angle').addEventListener('input', rangerQui);
for (const [b, i] of [['b-ctx', 'f-ctx'], ['b-qui', 'n-voix']]) $(b).onclick = () => { const o = $(i).hidden; $(i).hidden = !o; $(b).setAttribute('aria-expanded', o); if (i == 'n-voix') { $('b-versqui').setAttribute('aria-expanded', o); if (o) { compterVoix(); $(i).scrollIntoView({ block: 'nearest' }); } } };
function ouvrir(E) {
  vue('atelier'); $('atelier').classList.toggle('fini', S.fini); couper(); brut.src = urls.brut; $('nom').textContent = S.nom; $('nom-d').textContent = (multi() ? S.bords.length + ' fichiers, ' : '') + dit(S.duree).replace(/ min.*/, m => S.duree < 3600 ? m : ''); if (S.duree >= 3600) $('nom-d').textContent = Math.floor(S.duree / 3600) + ' h ' + String(Math.floor(S.duree / 60) % 60).padStart(2, '0'); place = 0; $('v-liste').textContent = $('v-etat').textContent = ''; $('n-voix').hidden = $('f-ctx').hidden = true; $('v-nb').value = 0; $('angle').value = ''; $('props').textContent = ''; $('n-props').hidden = $('b-autres').hidden = $('s-barre').hidden = true; $('texte').textContent = ''; props = []; reserve = []; P = S.phrases || []; sel = new Set(E?.sel); coupes = new Set(E?.coupes); faits = mont = null; memoire.clear(); voix.fermer(); if (E) voix.charger(S.pile.filter(c => /^[azr]/.test(c)));
  etape = E?.etape || 1; page = E?.page || 'son'; texteVu = E ? !!E.texteVu : multi() ? S.format != 'micro' : !S.fini; if (!E) $('duree').value = S.format == 'micro' ? '15' : '30'; if (E?.reg) { $('bruit').value = E.reg.bruit; $('niveau').checked = E.reg.niveau; $('silence').checked = E.reg.silence; force(); } else $('silence').checked = false;
  S.tab = false; $('ecrit').hidden = true; histo = []; suivants = []; table.oublier(); $('gauche').scrollTop = 0; scrollTo(0, 0);
  if (!S.texte) { S.tab = true; peindre(); table.ouvrir(S.brut, E?.tabE || [[0, S.duree]], []); maj(); return; }
  dernierPara = null; $('b-claude').disabled = $('b-copier').disabled = $('b-txt').disabled = $('b-toutgarder').disabled = !S.fini; $('ecrit').hidden = false; $('atelier').classList.remove('relu'); nommer(0); eclairer(0); afficher(0); relire(false); if (E?.tabE) S.tab = true; peindre(); if (E?.tabE) table.ouvrir(S.brut, E.tabE, motsTable()); maj(); if (S.noms) montrerVoix(); if (S.fini) finir();
}
// ---------- travail gardé sur l'appareil ----------
let quand; function sauver(vite) { clearTimeout(quand); if (!S || !(S.fini || S.arret)) return; const f = () => { if (!S) return; const { texte, fini, arret, corr, vus, noms, ecrits, trouve, relu, jets, duree, format, bords, bris, pile, ici } = S;
  garder({ texte, s: { fini, arret, corr, vus, noms, ecrits, trouve, relu, jets, phrases: P, format, bords, bris, pile, ici }, duree, sel: [...sel], coupes: [...coupes], tabE: S.tab ? table.extraits() : null, etape, page, texteVu, ctx: $('ctx2').value, reg: { bruit: +$('bruit').value, niveau: $('niveau').checked, silence: $('silence').checked } }); }; vite ? f() : quand = setTimeout(f, 900); }
addEventListener('pagehide', () => sauver(true)); document.addEventListener('visibilitychange', () => { if (document.hidden) sauver(true); });
async function proposerReprise() {
  const g = await garde(); if (S) return; $('reprise').hidden = !g; if (!g) return; const E = g.etat;
  $('r-nom').textContent = `Ton dernier montage : ${g.nom}`; $('r-note').textContent = (E ? '' : "La transcription n'était pas finie : elle reprendra au début. ") + 'Un nouveau son prendra sa place.';
  $('b-reprise').onclick = async () => { const n = await garde(); if (!n) return; situer(n.etat?.ctx ?? n.ctx ?? ''); importer(new File([n.f], n.nomFichier), n.etat, n.m); }; $('b-efface').onclick = async () => { if (confirm('Effacer ce montage de cet appareil ? Ton fichier son reste sur ton appareil.')) { await effacer(); $('reprise').hidden = true; } };
}
let dernierPara = null;
function afficher(n) {
  let d = dernierPara; P.slice(n).forEach((p, q) => { const i = n + q; if (multi() && (!i || pf(i) != pf(i - 1))) { const t = faire('div', '', 'fich'), k = pf(i); t.dataset.f = k; t.append(faire('b', S.bords[k].nom), faire('small', dit(S.bords[k].b - S.bords[k].a))); $('texte').append(t); d = null; } if (p.para || !d) { const l = document.createElement('div'); l.className = 'para'; if (multi()) l.dataset.f = pf(i); const h = document.createElement('button'); h.className = 'heure'; h.textContent = heureDe(p.debut); h.title = "Écouter à partir d'ici"; h.onclick = () => ecouter(p.coupeA, null); d = document.createElement('div'); l.append(h, d); $('texte').append(l); }
    const s = document.createElement('span'); s.className = 'ph'; s.dataset.i = i; ecrire(s, i); d.append(s, ' '); }); dernierPara = d;
}
// Un clic sur un mot gardé l'enlève du son. Un clic sur un mot barré le remet. Un clic hors du passage ajoute la phrase.
$('texte').onclick = e => {
  const w = e.target.closest?.('.w'), c = w?.dataset.w; if (!c || !getSelection().isCollapsed) return; if (relit) return mot(c).h > 1 || fiche(c);
  const i = +c.split(':')[0]; if (!sel.has(i)) { sel.add(i); P[i].mots.forEach((m, k) => coupes.delete(i + ':' + k)); } else coupes.has(c) ? coupes.delete(c) : coupes.add(c); ranger(); maj(); };
const cles = i => P[i].mots.map((m, k) => i + ':' + k), entiere = i => cles(i).every(c => coupes.has(c));
function ranger() { if (etape == 2) return; for (const i of [...sel]) if (entiere(i)) { sel.delete(i); cles(i).forEach(c => coupes.delete(c)); } } // au choix, une phrase vidée sort du passage ; au nettoyage, elle reste barrée
// Texte surligné : le garder, l'ajouter ou l'enlever.
const choisis = () => { const g = getSelection(); if (!g.rangeCount || g.isCollapsed) return []; const r = g.getRangeAt(0), a = r.startContainer.parentElement?.closest('#texte') || r.endContainer.parentElement?.closest('#texte'); if (!a) return []; return [...document.querySelectorAll('#texte .w')].filter(s => { if (!r.intersectsNode(s) || !s.offsetParent) return false; const q = document.createRange(); q.selectNodeContents(s); return r.compareBoundaryPoints(Range.START_TO_END, q) > 0 && r.compareBoundaryPoints(Range.END_TO_START, q) < 0; }).map(s => s.dataset.w); };
// Sur téléphone, toucher un bouton peut effacer la sélection avant le clic : on la garde en mémoire.
let surligne = [], tenu = 0; const pris = () => { const L = choisis(); return L.length ? L : Date.now() < tenu ? surligne : []; };
$('barre-choix').addEventListener('pointerdown', () => { tenu = Date.now() + 1500; });
let attend; document.addEventListener('selectionchange', () => { clearTimeout(attend); attend = setTimeout(() => { const L = S?.texte && !relit ? choisis() : []; if (!L.length && Date.now() < tenu) return; surligne = L; $('barre-choix').hidden = !L.length; $('barre-choix').classList.toggle('net', etape == 2); if (L.length) { const garde = L.filter(c => sel.has(+c.split(':')[0]) && !coupes.has(c)).length; $('c-oter').hidden = !garde; $('c-seul').hidden = !garde || etape == 2; $('c-ajouter').hidden = garde == L.length; const r = $('c-ajouter'), re = etape == 2; r.className = re ? 'ico pi pi-annuler' : 'p'; r.textContent = r.title = re ? 'Remettre' : sel.size ? 'Ajouter' : 'Choisir'; r.setAttribute('aria-label', r.title); } }, 120); });
function surSelection(f) { const L = pris(); tenu = 0; if (!L.length) return; const m = new Set(L), ph = [...new Set(L.map(c => +c.split(':')[0]))]; f(L, m, ph); surligne = []; getSelection().removeAllRanges(); $('barre-choix').hidden = true; ranger(); maj(); }
const ajouter = (L, m, ph) => { briser(ph); ph.forEach(i => { const neuf = !sel.has(i), C = cles(i), d = C.findIndex(c => m.has(c)), f = C.findLastIndex(c => m.has(c)); sel.add(i); C.forEach((c, k) => { if (m.has(c)) coupes.delete(c); else if (neuf && (k < d || k > f)) coupes.add(c); }); }); };
const oter = () => surSelection(L => L.forEach(c => sel.has(+c.split(':')[0]) && coupes.add(c)));
for (const b of ['c-seul', 'c-ajouter', 'c-oter', 'c-ecouter']) $(b).onpointerdown = e => e.preventDefault();
$('c-seul').onclick = () => surSelection((L, m, ph) => { sel.clear(); coupes.clear(); ajouter(L, m, ph); }); $('c-ajouter').onclick = () => { surSelection(ajouter); if (etape < 2) msg(suites().length > 1 ? 'Passage ajouté. Tu peux en choisir encore un autre.' : 'Passage choisi. Surligne un autre passage pour l\'ajouter à la suite.'); }; $('c-oter').onclick = oter;
$('c-ecouter').onclick = () => { const L = pris(); if (L.length) ecouter(mot(L[0]).a, mot(L[L.length - 1]).b, $('c-ecouter')); };
addEventListener('keydown', e => { if ((e.key == 'Delete' || e.key == 'Backspace') && !relit && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName) && choisis().length) { e.preventDefault(); oter(); } });
$('b-toutgarder').onclick = () => { sel = new Set([...sel, ...[...P.keys()].filter(ici)]); coupes.clear(); maj(); }; $('b-vider').onclick = () => { S.garde = null; sel.clear(); coupes.clear(); maj(); }; $('b-remettre').onclick = () => { coupes.clear(); maj(); };
let reserve = [];
const decoupe = t => norme(t.replace(/[\s\u00a0'’-]+/g, ' ')) && t.split(/[\s\u00a0'’-]+/).map(norme).filter(Boolean);
// Retrouve une suite de mots exacte dans le texte, même à cheval sur deux phrases.
function occurrences(q) {
  const Q = decoupe(q) || [], T = [], o = []; if (!Q.length) return o; P.forEach((p, i) => ici(i) && p.mots.forEach((m, k) => { if (m.t && !(m.h > 1)) for (const w of decoupe(m.t) || []) T.push([w, i, k]); }));
  for (let a = 0; a + Q.length <= T.length; a++) if (Q.every((w, j) => T[a + j][0] == w)) { o.push([T[a], T[a + Q.length - 1]]); a += Q.length - 1; } return o;
}
// Les trois meilleurs d'abord, puis des passages pris au début, au milieu et à la fin.
function etaler(L) { const o = L.slice(0, 3), r = L.slice(3), Z = [[], [], []]; for (const q of r) Z[Math.min(2, Math.floor(q.debut / S.duree * 3))].push(q); while (Z.some(z => z.length)) o.push(...Z.map(z => z.shift()).filter(Boolean)); return o; }
// Cherche par le sens : des bouts de quelques phrases sont comparés à la description.
let filSens = null, tourSens = 0; const SENS = { lire: () => { try { return localStorage.getItem('sens'); } catch { return null; } }, ecrire: v => { try { localStorage.setItem('sens', v); } catch {} } };
if (memo.lire('sens')) { memo.ecrire('sens', null); SENS.ecrire('non'); }
function bouts() { const W = []; for (let i = 0; i < P.length; i++) { let n = 0, j = i; for (; j < P.length; j++) { n += P[j].texte.split(/\s+/).length; if (n >= 35 || (j + 1 < P.length && pf(j + 1) != pf(i))) break; } j = Math.min(j, P.length - 1); W.push({ i, j, c: i + '-' + j }); if (j == P.length - 1 && n < 35 && i) break; } return W; }
async function indexer(s, dire) {
  s.dire = dire || s.dire; if (s.index) { await s.index; if (S == s) return indexer(s); return; }
  const W = bouts().filter(w => !s.sens.has(w.c)); if (!W.length) { s.dire = null; return; }
  return s.index = (async () => { filSens ||= fil('sens.js?v=55'); filSens.suivi = d => s.dire?.(d.neuf ? `Téléchargement de la recherche, une seule fois : ${Math.round(d.suivi * 100)} %` : 'Ouverture de la recherche', d.suivi); if (TEL) memo.ecrire('sens', '1');
    try { await filSens.demander({ type: 'ouvrir', fils: crossOriginIsolated ? Math.max(1, Math.min(4, CPU >> 1)) : 1 }); SENS.ecrire('oui'); let n = 0;
      for (const w of W) { if (S != s) return; const { e } = await filSens.demander({ type: 'lire', texte: 'passage: ' + P.slice(w.i, w.j + 1).map(p => p.texte).join(' ') }); s.sens.set(w.c, e); s.dire?.(`Je lis toute l'interview : ${Math.round(++n / W.length * 100)} %`, n / W.length); }
    } catch (e) { filSens?.fermer(); filSens = null; throw e; } finally { memo.ecrire('sens', null); s.index = null; } })();
}
const preindexer = s => { if (S == s && FORT && SENS.lire() == 'oui' && s.fini && !s.arret) indexer(s).catch(() => {}); };
async function parSens(q, duree, dire) {
  const s = S; await indexer(s, dire); if (S != s) return []; const { e } = await filSens.demander({ type: 'lire', texte: 'query: ' + q }), L = [];
  const N = bouts().filter(w => ici(w.i) && s.sens.has(w.c)).map(w => ({ ...w, n: s.sens.get(w.c).reduce((t, x, k) => t + x * e[k], 0) })).sort((a, b) => b.n - a.n), pris = [];
  for (const w of N) { if (L.length >= 9) break; if (pris.some(i => Math.abs(i - w.i) < 3)) continue; pris.push(w.i); const [x] = await son_({ type: 'autour', duree, a: w.i, b: w.j }); if (!x || L.some(y => y.phrases.filter(i => x.phrases.includes(i)).length > .5 * Math.min(x.phrases.length, y.phrases.length))) continue; L.push({ ...x, raisons: '', des: w.i }); }
  return L;
}
// « Les passages de Christine Bost », « ce que dit Paul Morel sur les bus » : une personne, et parfois un sujet.
const cle = t => (decoupe(t) || []).join(' '), VIDES = new Set('je j on veux voudrais aimerais ecouter entendre voir trouver retrouver cherche chercher les des un une passage passages extrait extraits de d du la le l ou quand que ce qu qui dit disait explique raconte repond parle parlait intervention interventions prise prises parole paroles par sur a au propos sujet madame monsieur mme m moment moments tout tous toute toutes reponse reponses est seulement'.split(' '));
function quiCherche(q) {
  const brut = q.split(/[\s\u00a0'’-]+/).filter(m => norme(m)), Q = brut.map(norme), voix = (S.noms || []).filter(Boolean), dits = annonces(P.map(p => p.texte).join(' '), avecNoms(), personnes(), estPrenom), proches = [...voix, ...personnes(), ...dits];
  for (const [L, entier] of [[proches, true], [ELUS.split('|'), true], [proches, false], [proches, 'prenom']]) for (const nom of L) { const N = decoupe(nom) || [], C = entier == 'prenom' ? estPrenom(nom.split(/[ -]/)[0]) ? N.slice(0, 1) : [] : entier ? N : N.slice(1); if (!C.length || C.join('').length < 4) continue; const a = Q.findIndex((x, i) => C.every((c, k) => Q[i + k] == c)); if (a < 0) continue;
    let b = a; while (b && /^(madame|monsieur|mme|m)$/.test(Q[b - 1])) b--; if (!entier && b && estPrenom(brut[b - 1]) && Q[b - 1] != N[0]) continue; if (!entier && b && Q[b - 1] == N[0]) b--;
    if (Q[b - 1] == 'sur' || (/^(de|d)$/.test(Q[b - 1]) && /^(parl|propos|sujet|question)/.test(Q[b - 2] || ''))) return null; // on parle d'elle, ce n'est pas elle qui parle
    return { nom, sujet: brut.filter((m, i) => (i < b || i >= a + C.length) && !VIDES.has(Q[i])).join(' '), demande: Q.some(m => /^(passages?|extraits?|dit|disait|explique|raconte|repond|parle|interventions?|paroles?|ecouter|entendre|reponses?)$/.test(m)) }; }
  return null;
}
const memeNom = (a, b) => { const [x, y] = [cle(a), cle(b)]; return !!x && !!y && (x == y || (!x.includes(' ') || !y.includes(' ')) && (` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `))); };
const voixDe = nom => (S.noms || []).map((n, v) => n && memeNom(n, nom) ? v : -1).filter(v => v >= 0);
// Les prises de parole d'une personne, découpées à la durée demandée.
function prises(V, duree) {
  const o = [], C = P.map(p => { const T = new Map(); for (const m of p.mots) if (m.t && m.v != null) T.set(m.v, (T.get(m.v) || 0) + m.b - m.a); return [...T].sort((a, b) => b[1] - a[1])[0]?.[0]; }), sien = i => V.includes(C[i]) && ici(i); let L = null, tours = 0, t = 0;
  for (let i = 0; i < P.length; i++) { if (!sien(i)) { if (!(L && sien(i + 1) && P[i].fin - P[i].debut < 1.5)) { L = null; continue; } } else if (!L) tours++; if (sien(i)) t += P[i].fin - P[i].debut; if (!L || P[i].coupeB - P[L[0]].coupeA > duree * 1.25) o.push(L = []); L.push(i); }
  return { tours, t, L: o.map(L => ({ phrases: L, debut: P[L[0]].coupeA, fin: P[L.at(-1)].coupeB, duree: P[L.at(-1)].coupeB - P[L[0]].coupeA, raisons: '' })).filter(x => x.duree >= 4) };
}
async function parPersonne(q, duree, dire) {
  const s = S; if (!s.noms) { dire(`Pour trouver ${q.nom}, je reconnais d'abord les voix.`, 0); s.direVoix = t => dire(`Pour trouver ${q.nom}, je reconnais d'abord les voix. ${t}`, (+(t.match(/(\d+) %/)?.[1]) || 0) / 100); await $('b-voix').onclick(); s.direVoix = null; if (S != s) return null; if (!s.noms) return { L: [], note: "Je n'ai pas pu reconnaître les voix. " + $('v-etat').textContent }; }
  const V = voixDe(q.nom); if (!V.length) return { L: [], note: `Je n'ai pas trouvé quelle voix est celle de ${q.nom}. Clique sur « ${s.noms.some(Boolean) ? 'Corriger les noms' : 'Nommer les voix'} », écoute les voix et écris son nom, puis relance la recherche.` };
  const R = prises(V, duree); if (!R.L.length) return { L: [], note: `${q.nom} ne parle que quelques secondes.` }; const total = `${q.nom} parle ${R.tours} fois, ${dit(R.t)} en tout.`; if (!q.sujet) return { L: R.L, note: `${total} Voici ses passages, dans l'ordre.` };
  if (SENS.lire() != 'non') try { await indexer(s, dire); if (S != s) return null; const { e } = await filSens.demander({ type: 'lire', texte: 'query: ' + q.sujet }), W = bouts().filter(w => s.sens.has(w.c)); for (const x of R.L) { x.n = -1; for (const w of W) if (w.i >= x.phrases[0] && w.i <= x.phrases.at(-1)) { const n = s.sens.get(w.c).reduce((t, y, k) => t + y * e[k], 0); if (n > x.n) { x.n = n; x.des = w.i; } } } return { L: R.L.sort((a, b) => b.n - a.n), note: `${total} Voici ce qui ressemble le plus à « ${q.sujet} ».` }; } catch (e) { if (e.message == 'annulé') return null; }
  const M = decoupe(q.sujet) || []; for (const x of R.L) { const T = new Set(decoupe(x.phrases.map(i => P[i].texte).join(' '))); x.n = M.filter(m => T.has(m)).length; } return { L: R.L.sort((a, b) => b.n - a.n), note: `${total} Les passages qui contiennent tes mots sont en premier.` };
}
const proposer = async (duree, angle) => (await son_({ type: 'proposer', duree, angle, nb: multi() ? 400 : 60 })).filter(q => ici(q.phrases[0]));
async function chercher() {
  const q = $('angle').value.trim(), duree = +$('duree').value, moi = ++tourSens; let L = [], note = ''; const O = q ? occurrences(q) : [];
  document.querySelectorAll('.w.trouve').forEach(w => w.classList.remove('trouve'));
  for (const [[, i, k], [, j, l]] of O) for (let a = i; a <= j; a++) for (let b = a == i ? k : 0; b <= (a == j ? l : P[a].mots.length - 1); b++) document.querySelector(`.w[data-w="${a}:${b}"]`)?.classList.add('trouve');
  if (!S.fini && !q) { props = reserve = []; $('n-props').textContent = "L'outil proposera des passages quand toute l'interview sera écrite."; $('n-props').hidden = false; return lister(); }
  const pers = q && S.fini && quiCherche(q);
  if (pers && (pers.demande || voixDe(pers.nom).length)) { const s = S, dire = (t, p) => { if (moi != tourSens) return; $('n-props').hidden = $('s-barre').hidden = false; $('n-props').textContent = t; $('s-barre').firstElementChild.style.width = Math.max(2, p * 100) + '%'; }; let R; $('b-prop').disabled = true; try { R = await parPersonne(pers, duree, dire); } finally { $('b-prop').disabled = false; $('s-barre').hidden = true; } if (!R || moi != tourSens || S != s) return; $('n-props').textContent = R.note; $('n-props').hidden = false; props = R.L.slice(0, 3); reserve = R.L.slice(3); return lister(); }
  if (O.length > 8) L = (await proposer(duree, q)).filter(x => /ton sujet/.test(x.raisons || ''));
  if (L.length) note = `« ${q} » est dit ${O.length} fois. Voici les meilleurs passages.`;
  else if (O.length) { for (const o of O.slice(0, 60)) { const [[, i, k], [, j]] = o, d = L.find(x => x.phrases.includes(i) && x.phrases.includes(j)), h = heureDe(P[i].mots[k].a); if (d) { if (!d.heures.includes(h)) d.heures.push(h); } else { const [x] = await son_({ type: 'autour', duree, a: i, b: j }); if (x) L.push({ ...x, ou: o, heures: [h] }); } }
    note = `« ${q} » est dit ${O.length > 1 ? O.length + ' fois' : 'une fois'}. ${L.length > 1 ? 'Chaque passage est' : 'Le passage est'} pris autour.`; for (const x of L) x.raisons = `« ${q} » à ${x.heures.join(', ')}`; }
  else if (!q) { L = etaler(await proposer(duree, '')); note = "Écoute avant de choisir : l'outil ne juge pas le fond."; }
  else {
    const dire = (t, p) => { if (moi != tourSens) return; $('n-props').hidden = $('s-barre').hidden = false; $('n-props').textContent = t; $('s-barre').firstElementChild.style.width = Math.max(2, p * 100) + '%'; };
    if (SENS.lire() != 'non') try { $('b-prop').disabled = true; dire('Je cherche…', 0); L = await parSens(q, duree, dire); note = L.length ? 'Voici ce qui ressemble le plus. Écoute avant de choisir.' : ''; } catch (e) { if (e.message == 'annulé') return; note = "La recherche par description n'a pas pu s'ouvrir. "; } finally { $('b-prop').disabled = false; $('s-barre').hidden = true; }
    if (moi != tourSens || !S) return;
    if (!L.length) { const T = (await proposer(duree, q)), M = T.filter(x => /ton sujet/.test(x.raisons || '')); L = M.length ? M : etaler(T); note += M.length ? 'Voici des passages qui contiennent tes mots.' : 'Je ne trouve pas ces mots. Voici des passages au choix.'; }
  }
  if (moi != tourSens || !S) return; if (!S.fini) note += " L'interview n'est pas encore écrite en entier.";
  $('n-props').textContent = note; $('n-props').hidden = !note; props = L.slice(0, 3); reserve = L.slice(3); lister();
}
// Hors interview, deux passages voisins restent deux morceaux : on peut parler entre les deux.
function briser(L) { if (S.format == 'interview' || L.some(i => sel.has(i))) return; const a = Math.min(...L), b = Math.max(...L); S.bris.delete(a); S.bris.delete(b + 1); if (sel.has(a - 1)) S.bris.add(a); if (sel.has(b + 1)) S.bris.add(b + 1); }
const dedans = q => q.phrases.every(i => sel.has(i));
// Chaque passage choisi s'ajoute aux autres. Un second clic le retire.
function prendre(q) {
  if (dedans(q)) { q.phrases.forEach(i => { sel.delete(i); cles(i).forEach(c => coupes.delete(c)); }); maj(); return msg('Passage retiré.'); }
  const colle = S.format == 'interview' && !q.phrases.some(i => sel.has(i)) && (sel.has(q.phrases[0] - 1) || sel.has(q.phrases.at(-1) + 1)), n = suites().length; briser(q.phrases); q.phrases.forEach(i => { sel.add(i); cles(i).forEach(c => coupes.delete(c)); }); maj();
  msg(!n ? 'Passage choisi. Tu peux en choisir d\'autres, ils se mettront à la suite.' : colle ? 'Passage ajouté. Il suit un passage déjà choisi : les deux n\'en font plus qu\'un.' : 'Passage ajouté.');
}
// Les passages choisis, dans l'ordre de l'interview, pour les écouter ou les retirer.
function panier() {
  const L = S.texte && !S.tab ? suites() : [], E = L.length ? extraits() : []; $('panier').hidden = !L.length; const l = $('pan-liste'); l.textContent = ''; $('pan-titre').textContent = L.length > 1 ? `Ton son : ${L.length} passages, mis bout à bout` : 'Ton son : 1 passage';
  L.forEach((s, k) => { const d = document.createElement('div'), t = document.createElement('span'), e = document.createElement('button'), x = document.createElement('button'), M = E.filter(m => m[2][0] == P[s[0]].coupeA), a = M[0]?.[0] ?? P[s[0]].coupeA, b = M.at(-1)?.[1] ?? P[s.at(-1)].coupeB, mots = s.slice(0, 6).flatMap(i => P[i].mots.filter((m, q) => m.t && !(m.h > 1) && !coupes.has(i + ':' + q)).map(m => m.t)).join(' '); d.className = 'choisi'; t.textContent = `${k + 1}. ${multi() ? S.bords[pf(s[0])].nom + ', à' : 'À'} ${heureDe(a)}, ${dit(M.reduce((n, m) => n + m[1] - m[0], 0))} : « ${mots.length > 70 ? mots.slice(0, 70).replace(/\s\S*$/, '') + '…' : mots} »`; e.textContent = 'Écouter'; e.className = 'rond'; e.onclick = () => ecouter(a, b, e); x.className = 'xx'; x.textContent = '×'; x.title = 'Retirer'; x.setAttribute('aria-label', 'Retirer'); x.onclick = () => { s.forEach(i => { sel.delete(i); cles(i).forEach(c => coupes.delete(c)); }); maj(); }; d.append(e, t, x); l.append(d); });
}
// Le nom de la personne qui parle le plus dans un passage, si les voix sont reconnues.
const couleur = v => ['#497cbf', '#6abd44', '#e0a92e', '#9a6fb0', '#d0764c', '#3b9c9c'][(S.noms.findIndex(n => n && n == S.noms[v]) + 1 || v + 1) % 6];
function voixDuPassage(q) { const T = new Map(); for (const i of q.phrases) for (const m of P[i].mots) if (m.t && m.v != null) T.set(m.v, (T.get(m.v) || 0) + m.b - m.a); return [...T].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; }
function quiParle(q) { if (!S.noms) return ''; const T = new Map(); for (const i of q.phrases) for (const m of P[i].mots) if (m.t && m.v != null) T.set(nomVoix(m.v), (T.get(nomVoix(m.v)) || 0) + m.b - m.a); const n = [...T].sort((a, b) => b[1] - a[1])[0]; return n ? n[0] + ', à ' : ''; }
function lister() {
  $('props').textContent = ''; const e = (t, x, c) => { const n = document.createElement(t); n.textContent = x; if (c) n.className = c; return n; };
  for (const q of props) { const l = e('div', '', 'prop'), b = e('div', ''), ec = e('button', 'Écouter', 'rond'), ch = e('button', 'Choisir', 'ch'), p = e('p', '');
    ec.onclick = () => ecouter(q.debut, q.fin, ec); ch.onclick = () => prendre(q);
    if (q.ou) { const [[, i, k], [, j, m]] = q.ou, W = q.phrases.flatMap(x => P[x].mots.map((v, y) => ({ v, x, y })).filter(z => z.v.t && !(z.v.h > 1))), a = W.findIndex(z => z.x == i && z.y == k), f = W.findIndex(z => z.x == j && z.y == m), T = L => L.map(z => espace(z.v.t)).join(' '); p.append((a > 8 ? '… ' : '') + T(W.slice(Math.max(0, a - 8), a)) + ' ', e('b', T(W.slice(a, f + 1))), ' ' + T(W.slice(f + 1))); }
    else p.textContent = '« ' + (q.des > q.phrases[0] ? '… ' : '') + q.phrases.filter(i => !(i < q.des)).map(i => P[i].texte).join(' ') + ' »';
    const sm = e('small', quiParle(q) + heureDe(q.debut) + ', dure ' + dit(q.duree) + (q.raisons ? ' : ' + q.raisons : '')); const v = S.noms && voixDuPassage(q); if (v != null && v !== false) { const pt = e('i', ''); pt.style.background = couleur(v); sm.prepend(pt); } b.append(sm, p); l.append(ec, b, ch); $('props').append(l); }
  $('b-autres').hidden = !reserve.length; $('b-autres').textContent = reserve.length > 1 ? "Voir d'autres passages" : 'Voir un autre passage'; etats();
}
function etats() { document.querySelectorAll('.prop').forEach((x, k) => { const q = props[k]; if (!q) return; const la = dedans(q); x.classList.toggle('on', la); x.querySelector('.ch').textContent = la ? 'Ajouté' : 'Ajouter'; x.querySelector('.ch').title = la ? 'Clique pour le retirer' : ''; }); }
$('b-autres').onclick = () => { const n = props.length; props.push(...reserve.splice(0, 3)); lister(); document.querySelectorAll('.prop')[n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
$('b-voir').onclick = () => { texteVu = true; peindre(); voirChoix(); }; const voirChoix = () => document.querySelector('#texte .ph.on')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
$('b-prop').onclick = essai(() => $('angle').value.trim() ? chercher() : msg('Écris d\'abord ce que tu cherches.')); $('b-propose').onclick = essai(() => { $('angle').value = ''; return chercher(); }); $('duree').onchange = essai(() => { if (props.length) return chercher(); }); $('angle').onkeydown = e => { if (e.key == 'Enter' && $('angle').value.trim() && !$('b-prop').disabled) essai(chercher)(); };
const suites = () => { const o = []; [...sel].sort((a, b) => a - b).forEach((i, k, L) => { if (k && L[k - 1] == i - 1 && !S.bris.has(i) && pf(i) == pf(i - 1)) o[o.length - 1].push(i); else o.push([i]); }); return o.filter(s => !s.every(entiere)); };
// Chaque extrait : [début, fin, suite de phrases d'où il vient]. Les mots enlevés sont retirés de la suite.
function extraits() {
  if (S.tab) return table.extraits(); const o = [];
  for (const L of suites()) { const r = [P[L[0]].coupeA, P[L[L.length - 1]].coupeB, L[0]]; let t = r[0];
    L.forEach((i, n) => { if (entiere(i)) { const a = n ? P[L[n - 1]].coupeB : r[0]; if (a - t > .06) o.push([t, a, r]); t = Math.max(t, n + 1 < L.length ? P[L[n + 1]].coupeA : r[1]); return; } P[i].mots.forEach((m, k) => { if (!coupes.has(i + ':' + k)) return; const a = Math.max(r[0], m.a), b = Math.min(r[1], m.b); if (a - t > .06) o.push([t, a, r]); t = Math.max(t, b); }); });
    if (r[1] - t > .06) o.push([t, r[1], r]); }
  return o;
}
const inter = (id, oui, C, nom) => { const b = $(id); b.setAttribute('aria-checked', !!oui); b.setAttribute('aria-label', nom); const g = C ? C.reduce((n, c) => n + mot(c).b - mot(c).a, 0) : 0; b.previousElementSibling.textContent = g >= .5 ? '− ' + Math.round(g) + ' s' : g ? '− ' + g.toFixed(1).replace('.', ',') + ' s' : ''; };
function retouche() {
  document.querySelectorAll('#texte .ph').forEach(s => { const i = +s.dataset.i; if (sel.has(i) || s.dataset.vu) { s.dataset.vu = sel.has(i) ? 1 : ''; for (const w of s.children) w.classList.toggle('x', coupes.has(w.dataset.w)); } });
  const E = [...sel].sort((a, b) => a - b).flatMap(i => P[i].mots.map((m, k) => ({ m, i, k, c: i + ':' + k })).filter(x => x.m.h)), l = $('e-liste'); l.textContent = ''; $('euhs').hidden = !E.length || S.tab;
  const F = E.filter(x => x.m.h < 3 || x.m.b - x.m.a > .35), tous = F.length && F.every(x => coupes.has(x.c)); $('e-titre').textContent = E.length > 1 ? E.length + ' trouvés' : 'Un seul trouvé'; $('b-euhs').hidden = !F.length; inter('b-euhs', tous, F.map(x => x.c), 'Couper les « euh »'); $('b-euhs').onclick = () => { F.forEach(x => tous ? coupes.delete(x.c) : coupes.add(x.c)); maj(); };
  for (const { m, i, k, c } of E) { const r = document.createElement('div'), t = document.createElement('span'), e = document.createElement('button'), x = document.createElement('button'), o = coupes.has(c); r.className = 'euh' + (o ? ' x' : '');
    const av = [...(P[i - 1]?.mots || []), ...P[i].mots.slice(0, k)].slice(-3).map(q => q.t).join(' '), ap = [...P[i].mots.slice(k + 1), ...(P[i + 1]?.mots || [])].slice(0, 3).map(q => q.t).join(' ');
    t.append(heureDe(m.a) + ' : ' + av + ' ', Object.assign(document.createElement('b'), { textContent: 'euh' }), ' ' + ap + (m.h == 3 ? ' (à vérifier)' : '')); e.textContent = o ? 'Écouter la coupe' : 'Écouter'; e.onclick = () => ecouter(Math.max(0, m.a - 1), m.b + 1, e, o && [m.a, m.b]); x.textContent = o ? 'Remettre' : 'Couper'; x.onclick = () => { o ? coupes.delete(c) : coupes.add(c); maj(); }; r.append(t, e, x); l.append(r); }
  const D = redites(), nd = D.filter(g => g.every(c => coupes.has(c))).length, tout = D.length && nd == D.length; $('c-red').hidden = !D.length || S.tab; $('d-ex').textContent = D.length ? `« ${D[0].map(c => mot(c).t).join(' ')} » dit deux fois` + (D.length > 1 ? `, et ${D.length - 1} autre${D.length > 2 ? 's' : ''}` : '') : ''; inter('b-red', tout, D.flat(), 'Couper les répétitions'); $('b-red').onclick = () => { D.flat().forEach(c => tout ? coupes.delete(c) : coupes.add(c)); maj(); };
  remplir(); alerter(); lointains();
  $('b-remettre').hidden = !coupes.size || etape != 2; $('b-vider').disabled = !sel.size;
}
// Mots dits deux fois de suite (« on a on a récupéré ») : on garde la dernière fois. Idée venue de « Montage auto », de Mathieu.
const PERMIS = new Set(['tres', 'non', 'oui', 'si', 'nous', 'vous', 'vite', 'tout', 'beaucoup']);
function redites() {
  const o = []; for (const i of [...sel].sort((a, b) => a - b)) { const W = P[i].mots.map((m, k) => ({ c: i + ':' + k, h: m.h, t: m.t, n: norme(nu(m.t || '')) })).filter(w => w.t && !(w.h > 1));
    for (let a = 0; a < W.length;) { let pris = 0; for (const n of [3, 2, 1]) { let z = a; while (z + 2 * n <= W.length && W.slice(z, z + n).every((w, k) => w.n && w.n == W[z + n + k].n && !w.h && !/[.?!…]$/.test(w.t) && !/^\d+$/.test(w.n))) z += n; if (z > a && !(n == 1 && z == a + 1 && PERMIS.has(W[a].n))) { pris = z - a; break; } }
      if (pris) { o.push(W.slice(a, a + pris).map(w => w.c)); a += pris; } else a++; } } return o;
}
// Mots de remplissage : toujours proposés, ou seulement quand une pause ou une virgule les isole. D'après la liste de « Montage auto ».
const TOUJOURS = new Set(['ben', 'bah', 'heu', 'hum', 'hmm', 'mmh']), ISOLES = [['du', 'coup'], ['en', 'fait'], ['tu', 'vois'], ['vous', 'voyez'], ['bon'], ['voila'], ['hein'], ['genre'], ['enfin'], ['bref'], ['quoi'], ['disons']];
const gardes = () => [...sel].sort((a, b) => a - b).map(i => P[i].mots.map((m, k) => ({ c: i + ':' + k, m, t: m.t, n: norme(nu(m.t || '')) })).filter(w => w.t && !(w.m.h > 1)));
function bouchons() {
  const o = [], bord = t => /[,.;:?!…]$/.test(t);
  for (const W of gardes()) { let av = -1; for (let a = 0; a < W.length;) { let n = !W[a].m.h && TOUJOURS.has(W[a].n) ? 1 : 0;
    if (!n) for (const F of ISOLES) { const z = a + F.length; if (z > W.length || !F.every((f, k) => W[a + k].n == f && (k == F.length - 1 || !bord(W[a + k].t)))) continue; const g = !a || av == a || bord(W[a - 1].t) || W[a].m.a - W[a - 1].m.b >= .35, d = z == W.length || bord(W[z - 1].t) || W[z].m.a - W[z - 1].m.b >= .35; if (g && d) { n = F.length; break; } }
    if (n) { o.push(W.slice(a, a + n).map(w => w.c)); a += n; av = a; } else a++; } } return o;
}
const faire = (t, x, c) => { const n = document.createElement(t); if (x) n.textContent = x; if (c) n.className = c; return n; };
function remplir() {
  const D = S.tab ? [] : bouchons(), tout = D.length && D.every(g => g.every(c => coupes.has(c))), V = [...new Set(D.map(g => nu(g.map(c => mot(c).t).join(' ')).toLowerCase()))].slice(0, 3); $('c-bou').hidden = !D.length; $('o-ex').textContent = D.length + ' : ' + V.map(v => `« ${v} »`).join(', '); inter('b-bou', tout, D.flat(), 'Couper les mots de remplissage'); $('b-bou').onclick = () => { D.flat().forEach(c => tout ? coupes.delete(c) : coupes.add(c)); maj(); };
}
// Un « ne » ou un « pas » coupé juste à côté de mots gardés peut inverser le sens.
const NON = n => /^(ne|pas|jamais|rien|aucune?|n'.+)$/.test(n) && !/^n'importe/.test(n);
function negations() {
  const R = new Set(redites().flat()), o = []; for (const W of gardes()) W.forEach((w, k) => { if (!coupes.has(w.c) || R.has(w.c) || !NON(w.n)) return; let pres = false;
    for (const s of [-1, 1]) for (let j = k; ;) { if (s > 0 ? /[,.;:?!…]$/.test(W[j].t) : j && /[,.;:?!…]$/.test(W[j - 1].t)) break; j += s; if (!W[j]) break; if (!coupes.has(W[j].c)) { pres = true; break; } } if (pres) o.push({ ...w, W, k }); }); return o;
}
function alerter() {
  const L = S.tab ? [] : negations(); $('alerte').hidden = !L.length || etape < 2 || (S.texte && page == 'article'); const l = $('al-liste'); l.textContent = '';
  for (const { c, m, t, W, k } of L.slice(0, 6)) { const d = faire('div', '', 'choisi'), s = faire('span', heureDe(m.a) + ' : « ' + W.slice(Math.max(0, k - 4), k).map(w => w.t).join(' ') + ' '), e = faire('button', 'Écouter'), x = faire('button', 'Remettre'); s.append(faire('b', t), ' ' + W.slice(k + 1, k + 5).map(w => w.t).join(' ') + ' »'); e.onclick = () => ecouter(Math.max(0, m.a - 2), m.b + 2, e); x.onclick = () => { coupes.delete(c); maj(); }; d.append(s, e, x); l.append(d); }
}
// Passages dits bien plus bas que la voix habituelle (12 décibels ou plus), sans doute loin du micro.
const force_ = new WeakMap(); function niveau(m) { let v = force_.get(m); if (v == null) { const x = S.brut.i, a = Math.floor(m.a * SR), b = Math.min(x.length, Math.ceil(m.b * SR)); let q = 0, n = 0; for (let i = a; i < b; i += 7) { q += x[i] * x[i]; n++; } v = 10 * Math.log10(q / Math.max(1, n) + 1); force_.set(m, v); } return v; }
function lointains() {
  const l = $('l-liste'); l.textContent = ''; const o = [];
  if (!S.tab && S.brut && P.length) { if (S.voixDe != P.length) { const N = P.flatMap(p => p.mots.filter(m => m.t && !m.h).map(niveau)).sort((a, b) => a - b); S.voixN = N[N.length >> 1]; S.voixDe = P.length; }
    for (const W of gardes()) for (let a = 0; a < W.length;) { let b = a; while (b < W.length && niveau(W[b].m) <= S.voixN - 7) b++; if (b - a >= 3 && W[b - 1].m.b - W[a].m.a > .8 && W.slice(a, b).map(w => niveau(w.m)).sort((x, y) => x - y)[(b - a) >> 1] <= S.voixN - 12) o.push(W.slice(a, b)); a = Math.max(b, a + 1); } }
  $('c-loin').hidden = !o.length; $('l-titre').textContent = o.length > 1 ? o.length + ' passages loin du micro' : 'Un passage loin du micro';
  for (const G of o.slice(0, 20)) { const x = G.every(w => coupes.has(w.c)), d = faire('div', '', 'euh' + (x ? ' x' : '')), t = G.map(w => w.t).join(' '), e = faire('button', 'Écouter'), c = faire('button', x ? 'Remettre' : 'Couper'), s = faire('span', heureDe(G[0].m.a) + ' : '); s.append(faire('b', t.length > 60 ? t.slice(0, 60).replace(/\s\S*$/, '') + '…' : t)); e.onclick = () => ecouter(Math.max(0, G[0].m.a - .2), G.at(-1).m.b + .2, e); c.onclick = () => { G.forEach(w => x ? coupes.delete(w.c) : coupes.add(w.c)); maj(); }; d.append(s, e, c); l.append(d); }
}
// Annuler et rétablir, dans le texte.
let histo = [], suivants = [];
const cliche = () => JSON.stringify([[...sel], [...coupes]]);
function noter() { const c = cliche(); if (histo[histo.length - 1] != c) { histo.push(c); if (histo.length > 200) histo.shift(); suivants = []; } $('b-annule').disabled = histo.length < 2; $('b-retablit').disabled = !suivants.length; }
function remonter(sens) { if (sens < 0 ? histo.length < 2 : !suivants.length) return; const garde = suivants; if (sens < 0) garde.push(histo.pop()); else histo.push(garde.pop()); const [a, b] = JSON.parse(histo[histo.length - 1]); sel = new Set(a); coupes = new Set(b); suivants = garde; maj(); }
$('b-annule').onclick = () => remonter(-1); $('b-retablit').onclick = () => remonter(1);
addEventListener('keydown', e => { if (!S || S.tab || relit || !(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return; const k = e.key.toLowerCase(), f = k == 'y' || (k == 'z' && e.shiftKey) ? 1 : k == 'z' ? -1 : 0; if (f) { e.preventDefault(); remonter(f); } });
const motsTable = () => P.flatMap(p => p.mots.filter(m => m.t).map(m => ({ t: m.h > 1 ? 'euh' : m.t, a: m.a, b: m.b })));
// Reporte sur le texte ce qui est gardé dans la table de montage.
function garderSelon(E, n) { P.forEach((p, i) => { if (i < n) return; const C = cles(i), g = p.mots.map(m => { const t = (m.a + m.b) / 2; return E.some(([a, b]) => t > a && t < b); }); if (g.some(Boolean)) { sel.add(i); g.forEach((x, k) => { if (!x) coupes.add(C[k]); }); } }); }
// Passer du texte au dessin du son, et retour.
function basculer(tab) {
  if (!S?.texte || S.tab == tab) return; if (tab) noter(); couper(); if (relit) relire(false);
  if (tab) { const E = cliche() == S.auto ? [] : extraits().map(([a, b]) => [a, b]); S.tab = true; peindre(); table.ouvrir(S.brut, E.length ? E : [[0, S.duree]], motsTable()); }
  else { const E = table.extraits(), bouge = table.change, desordre = !table.ordre; table.fermer(); S.tab = false; texteVu = true;
    if (bouge) { sel.clear(); coupes.clear(); garderSelon(E, 0); S.garde = S.fini ? null : E; msg(desordre ? "Dans le texte, les morceaux se suivent dans l'ordre de l'interview, coupés au mot près." : 'Dans le texte, les coupes se calent sur les mots.', 7000); } }
  peindre(); $('gauche').scrollTop = 0; maj();
}
$('o-texte').onclick = () => basculer(false); $('o-table').onclick = () => basculer(true);
// Safari ne retient pas la page quand ce qui est au-dessus change de hauteur : on remet le mot regardé à sa place.
function surPlace(f) {
  const g = $('gauche'), h = g.getBoundingClientRect().top, w = g.scrollTop > 0 && [...document.querySelectorAll('#texte .w')].find(x => x.offsetParent && x.getBoundingClientRect().top >= h), c = w && w.dataset.w, y = w && w.getBoundingClientRect().top;
  f(); const n = c && (w.isConnected ? w : document.querySelector(`#texte .w[data-w="${c}"]`)); if (n?.offsetParent) { const d = n.getBoundingClientRect().top - y; if (Math.abs(d) > 1) g.scrollTop += d; }
}
const maj = () => surPlace(maj_);
function maj_() {
  document.querySelectorAll('.ph').forEach(s => s.classList.toggle('on', sel.has(+s.dataset.i)));
  etats(); onglets(); $('b-voir').hidden = S.tab || etape != 1 || !sel.size;
  const E = extraits(), t = E.reduce((n, [a, b]) => n + b - a, 0); $('resume').textContent = !E.length ? 'Rien n\'est choisi pour l\'instant.' : (n => n + (S.tab ? n > 1 ? ' morceaux, ' : ' morceau, ' : n > 1 ? ' passages, ' : ' passage, '))(S.tab ? table.nombre : suites().length) + dit(t); $('b-suite').disabled = !E.length && !suivant();
  panier(); setTimeout(tracer); if (!S.tab) { retouche(); noter(); } else for (const c of ['euhs', 'c-red', 'c-bou', 'c-loin', 'alerte']) $(c).hidden = true;
  preparer(); sauver();
}
// Le filtre travaille par tranches fixes de 12 s, gardées en mémoire : changer un mot ne refait pas tout.
const TR = 12 * SR, JOINT = 960; let filtres = null, module = null;
async function tranches(besoin, continuer, fait, s = S) {
  const file = besoin.filter(k => !s.nets.has(k)); for (const k of besoin) if (s.nets.has(k)) { const v = s.nets.get(k); s.nets.delete(k); s.nets.set(k, v); }
  if (file.length) {
    module ??= fetch(new URL('df_bg.wasm', import.meta.url)).then(r => { if (!r.ok) throw Error('Le filtre de bruit ne se charge pas.'); return r.arrayBuffer(); }).then(b => WebAssembly.compile(b)); let m; try { m = await module; } catch (e) { module = null; throw e; }
    filtres ??= Array.from({ length: TEL ? 2 : Math.max(1, Math.min(6, CPU - 1)) }, () => fil('filtre.js?v=55')); const total = file.length; let n = 0; fait(0);
    await Promise.all(filtres.map(async f => { while (file.length && continuer()) { const k = file.shift(), i = k * TR, d = Math.max(0, i - 2 * SR), x = s.brut.slice(d, Math.min(s.brut.length, i + TR + JOINT)); const { r } = await f.demander({ x, module: f.pret ? undefined : m }, [x.buffer]); f.pret = true; s.nets.set(k, r.slice(i - d)); fait(++n / total); } }));
  }
  const max = besoin.length + (TEL ? 6 : 40); for (const k of s.nets.keys()) { if (s.nets.size <= max) break; if (!besoin.includes(k)) s.nets.delete(k); }
}
function net(i, j, s = S) { // assemble le son filtré entre deux points, avec un fondu de 20 ms à chaque jointure
  const o = new Float32Array(j - i); for (let k = Math.floor(i / TR); k * TR < j; k++) { const t = s.nets.get(k), b = k * TR, a = Math.max(i, b), z = Math.min(j, b + TR); o.set(t.subarray(a - b, z - b), a - i); const v = b > i && s.nets.get(k - 1); if (v) for (let q = 0; q < JOINT && b + q < z && TR + q < v.length; q++) { const g = q / JOINT; o[b + q - i] = v[TR + q] * (1 - g) + t[q] * g; } } return o;
}
let enCours = null, place = 0;
const etat = (t, p) => { $('etat-son').classList.remove('pret'); $('etat-son').textContent = t; $('b-son').hidden = p == null; if (p != null) $('i-son').style.width = Math.max(3, p * 100) + '%'; };
// Le montage : une pile de morceaux (extraits et voix), chacun nettoyé à part, puis collés dans l'ordre choisi.
let faits = null, tourPile = 0; const memoire = new Map(), voix = creerPrises({ fil, convertir, atelier, msg: (t, d) => msg(t, d), texte: () => !!S?.texte, pret: () => !S || S.fini || S.arret, fin: () => FORT && !!S?.relu, taire: () => { couper(); $('lecteur').pause(); }, debut: () => sauver(true), reglages: () => ({ bruit: +$('bruit').value, niveau: $('niveau').checked }), changer: fini => { if (!S) return; if (etape == 3) empiler(); if (fini) { assembler(); sauver(); } },
  filtrer: async (v, I, la) => { const K = new Set(); if (!+$('bruit').value && !$('niveau').checked && !v.sil) return null; for (const [i, j] of I) for (let k = Math.floor(i / TR); k * TR < j; k++) K.add(k); await tranches([...K], la, () => {}, v); return la() ? I.map(([i, j]) => net(i, j, v)) : null; } });
// Les extraits gardés. Dans la table de montage, les coupes proches font un seul morceau.
function groupes() {
  const o = []; let r = null; for (const [a, b, q] of extraits()) { const g = o.at(-1); if (g && (S.tab ? a >= g.b - .01 && a - g.b < 3 && fichierDe(a) == fichierDe(g.a) : q == r)) { g.E.push([a, b]); g.b = b; } else o.push({ cle: S.tab ? 't' + Math.round(a * 10) : 'e' + q[2], a, b, E: [[a, b]] }); r = q; }
  o.forEach((g, k) => { g.k = k; g.titre = multi() ? S.bords[fichierDe(g.a)].nom : o.length > 1 ? 'Extrait ' + (k + 1) : 'Ton extrait'; }); return o;
}
const paroles = g => { const t = P.flatMap((p, i) => p.fin < g.a || p.debut > g.b ? [] : p.mots.filter((m, k) => m.t && !m.h && !coupes.has(i + ':' + k) && g.E.some(([a, b]) => (m.a + m.b) / 2 > a && (m.a + m.b) / 2 < b)).map(m => m.t)).join(' '); return t && '« ' + t + ' »'; };
// L'ordre voulu, complété par les extraits nouveaux, à leur place dans l'interview.
function ordre(G = groupes()) {
  const K = new Set(G.map(g => g.cle)), L = (S.pile || []).filter(c => K.has(c) || voix.a(c)); G.forEach((g, k) => { if (L.includes(g.cle)) return; let p = -1; for (let q = k - 1; q >= 0 && p < 0; q--) p = L.indexOf(G[q].cle); L.splice(p >= 0 ? p + 1 : L[0] == 'a' ? 1 : 0, 0, g.cle); }); return S.pile = L;
}
function coller(L, blancs) { const x = new Float32Array(L.reduce((n, y, k) => n + y.length + blancs[k], 0)); let o = 0; const T = L.map((y, k) => { x.set(y, o); const p = [o / SR, (o + y.length) / SR]; o += y.length + blancs[k]; return p; }); return [x, T]; }
const enBlob = x => wavMono(new Son(x.length).mettre(x, 0)), signes = L => L.join('|');
function assembler() {
  if (!S || !faits) return; const n = ++tourPile, V = etape == 3 ? voix.sons() : {}, L = ordre().filter(c => faits.has(c) || V[c]); if (!L.length) return; const X = L.map(c => faits.get(c)?.pcm || V[c]), B = L.map((c, k) => k == L.length - 1 ? 0 : Math.round(SR * (V[c] || V[L[k + 1]] ? .35 : .15))), [pcm, T] = X.length > 1 ? coller(X, B) : [X[0], [[0, X[0].length / SR]]];
  const meme = mont && mont.X.length == X.length && mont.X.every((x, k) => x == X[k]); if (!meme) { const l = $('lecteur'); l.pause(); l.removeAttribute('src'); if (etape == 3 && mode == 'avant') $('b-apres').click();
    mont = { X, pcm, duree: pcm.length / SR, parts: L.map((cle, k) => ({ cle, a: T[k][0], b: T[k][1] })) }; const av = etape == 3 ? null : X.length > 1 ? coller(L.map(c => faits.get(c).avant), B)[0] : faits.get(L[0]).avant; for (const [m, x] of [['avant', av], ['apres', pcm]]) { if (urls[m]) URL.revokeObjectURL(urls[m]); urls[m] = x ? URL.createObjectURL(enBlob(x)) : null; } poser(); }
  $('e3-titre').textContent = `Ton son est prêt : ${dit(mont.duree)}`; $('b-garder').disabled = voix.occupe(); $('b-wav').disabled = false; if (etape == 3) empiler(); tracer();
}
// L'écran de la pile : lancement, extraits, relances, conclusion.
let finPart = null; function empiler() {
  const l = $('pile'); if (l.classList.contains('tri')) return; const G = groupes(), par = new Map(G.map(g => [g.cle, g])), L = ordre(G); l.textContent = ''; const occ = voix.enregistre();
  const enreg = (c, k) => () => { if (k != null) S.pile.splice(k, 0, c); voix.enregistrer(c); }, neuf = () => 'r' + Date.now().toString(36), vide = (t, n, f) => { const e = faire('div', '', 'mo vi'), x = faire('div', '', 'mt'), b = faire('button', 'Enregistrer', 'micro'); b.disabled = occ; b.setAttribute('aria-label', 'Enregistrer : ' + t); b.onclick = f; x.append(faire('b', t), faire('small', n)); e.append(x, b); l.append(e); };
  if (!L.includes('a')) vide('Lancement', 'Facultatif. Présente le sujet et la personne qu\'on va entendre.', enreg('a', 0));
  L.forEach((c, k) => { const g = par.get(c), e = faire('div', '', 'mo' + (g ? '' : ' vx')); e.dataset.cle = c; const haut = (t, n) => { const b = faire('button', 'Écouter', 'rond'), x = faire('div', '', 'mt'), o = faire('canvas'), p = mont?.parts.find(p => p.cle == c); b.dataset.p = c; b.disabled = !p; b.onclick = () => jouerPart(c); x.append(faire('b', t), faire('small', n)); o.dataset.p = c; o.onpointerdown = q => { const r = o.getBoundingClientRect(); jouerPart(c, Math.max(0, Math.min(.98, (q.clientX - r.left) / r.width))); }; e.append(poignee(t), b, x, o, faire('em', p ? Math.max(1, Math.round(p.b - p.a)) + ' s' : '')); };
    g ? haut(g.titre, paroles(g)) : voix.ligne(e, c, haut); l.append(e); if (!g || !par.has(L[k + 1])) return;
    if (S.format == 'reportage') vide('Ta voix', 'Facultatif. Une phrase courte pour amener l\'extrait suivant.', enreg(neuf(), k + 1)); else { const b = faire('button', 'Ajouter une relance', 'lien micro'), d = faire('div', '', 'pl'); b.disabled = occ; b.onclick = enreg(neuf(), k + 1); d.append(b); l.append(d); } });
  if (!L.includes('z')) vide('Conclusion', 'Facultatif. Par exemple : « Camille Durand, pour REM, à Langon. »', enreg('z', L.length)); tracer();
}
glisser($('pile'), C => { S.pile = C; assembler(); empiler(); sauver(); });
const partDe = t => mont?.parts.find(p => t >= p.a - .02 && t < p.b);
function jouerPart(c, x) { const p = mont?.parts.find(p => p.cle == c), l = $('lecteur'); if (!p) return; if (x == null && !l.paused && finPart == p.b) return l.pause(); couper(); l.currentTime = p.a + (x || 0) * (p.b - p.a); finPart = p.b; l.play().catch(() => {}); }
let voulu = false; $('b-prep').onclick = () => { voulu = true; preparer(); };
function preparer() {
  clearTimeout(charge); const n = ++tour, l = $('lecteur'); if (mont) place = l.currentTime; faits = mont = null; $('b-garder').disabled = $('b-wav').disabled = true; $('e3-titre').textContent = 'Ton son se prépare'; silences(); const E = extraits();
  l.pause(); if (l.getAttribute('src')) { l.removeAttribute('src'); l.load(); } $('ecoute').hidden = $('b-prep').hidden = true; // l'ancien son ne doit pas rester à l'écran
  if (!E.length) return etat(S.texte ? 'Choisis un passage pour entendre le résultat ici.' : '');
  if (E.reduce((t, [a, b]) => t + b - a, 0) > (TEL ? 600 : 1800)) return etat(`Ton passage dépasse ${TEL ? 10 : 30} minutes : raccourcis-le.`);
  // au-delà de 4 minutes, on attend que le montage soit fini : la préparation prend du temps
  if (!voulu && E.reduce((t, [a, b]) => t + b - a, 0) > 240) { etat('Quand ton montage est prêt, prépare le son pour l\'entendre et l\'enregistrer.'); $('b-prep').hidden = false; return; } voulu = false;
  etat('Préparation du nouveau son…', 0); const bon = () => n == tour && S;
  charge = setTimeout(async () => { while (enCours) await enCours.catch(() => {}); if (!bon()) return;
    enCours = (async () => { const G = groupes(), R = { bruit: +$('bruit').value, niveau: $('niveau').checked, silence: $('silence').checked }, F = new Map(), reg = signes([R.bruit, R.niveau, R.silence]), rate = G.filter(g => !memoire.has(g.sig = reg + '#' + g.E.join(';')));
      const en = g => g.E.map(([a, b]) => [Math.round(a * SR), Math.min(S.brut.length, Math.round(b * SR))]), K = new Set(); for (const g of rate) for (const [i, j] of en(g)) for (let k = Math.floor(i / TR); k * TR < j; k++) K.add(k); const filtre = R.bruit || R.niveau || R.silence;
      if (K.size && filtre) await tranches([...K].sort((a, b) => a - b), bon, p => { if (bon()) etat(`Préparation du nouveau son : ${Math.round(p * 90)} %`, p * .9); }); if (!bon()) return; if (rate.length) etat('Préparation du nouveau son : 90 %', .9);
      for (const g of rate) { const B = en(g), bruts = B.map(([i, j]) => S.brut.slice(i, j)), nets = filtre ? B.map(([i, j]) => net(i, j)) : bruts, { r } = await atelier.demander({ type: 'monter', bruts, nets, reglages: R }); if (!bon()) return; memoire.set(g.sig, { pcm: r.pcm, avant: r.avant, nb: R.silence ? 0 : longs(r.pcm) }); }
      const V = new Set(G.map(g => g.sig)); for (const s of memoire.keys()) if (!V.has(s)) memoire.delete(s); for (const g of G) F.set(g.cle, memoire.get(g.sig)); faits = F; if (!R.silence) S.nbSil = [...F.values()].reduce((n, x) => n + x.nb, 0); assembler();
      etat('Prêt. Durée : ' + dit(mont.duree) + '.'); silences(); $('ecoute').hidden = false; $('etat-son').classList.add('pret'); setTimeout(tracer); })();
    try { await enCours; } catch (e) { if (n == tour) etat(e.message); } finally { enCours = null; } }, S.texte ? 350 : 700);
}
// Longs silences : plus d'une seconde sans parole, entre deux prises de parole.
function longs(x) { const F = 960, E = []; for (let i = 0; i + F <= x.length; i += F) { let q = 0; for (let k = i; k < i + F; k += 3) q += x[k] * x[k]; E.push(10 * Math.log10(q / 320 + 1e-9)); } const t = [...E].sort((a, b) => a - b), haut = t[t.length * .85 | 0], seuil = Math.max((t[t.length * .1 | 0] + haut) / 2, haut - 28); let n = 0, vide = -1e9; for (const e of E) { if (e > seuil) { if (vide > 50) n++; vide = 0; } else vide++; } return n; }
function silences() { const c = $('silence').checked, n = S?.nbSil || 0; $('c-sil').hidden = !c && !n; $('s-titre').textContent = c && !n ? 'Les pauses sont resserrées' : n > 1 ? n + ' silences de plus d\'une seconde' : 'Un silence de plus d\'une seconde'; inter('b-sil', c, null, 'Raccourcir les silences'); if (c && mont) { const g = extraits().reduce((t, [a, b]) => t + b - a, 0) - mont.duree; if (g > .5) $('b-sil').previousElementSibling.textContent = '− ' + Math.round(g) + ' s'; } }
$('b-sil').onclick = () => { $('silence').checked = !$('silence').checked; preparer(); sauver(); };

function poser() { if (!urls[mode]) return; const l = $('lecteur'), t = l.getAttribute('src') ? l.currentTime : place, j = !l.paused; l.src = urls[mode]; l.onloadedmetadata = () => { if (t < l.duration) l.currentTime = t; if (j) l.play().catch(() => {}); }; }
for (const m of ['avant', 'apres']) $('b-' + m).onclick = () => { if (mode == m) return; mode = m; $('b-avant').classList.toggle('on', m == 'avant'); $('b-apres').classList.toggle('on', m == 'apres'); if (mont) poser(); };
const force = () => { const v = +$('bruit').value; $('bruit-mot').textContent = v == 0 ? 'aucun' : v <= 35 ? 'léger' : v <= 60 ? 'moyen' : v <= 85 ? 'fort' : 'total'; inter('b-bru', v > 0, null, 'Calmer le bruit de fond'); $('bru-ex').textContent = v == 0 ? 'Le bruit reste comme il est' : v <= 35 ? 'Léger, on garde l\'ambiance' : 'Réglage ' + $('bruit-mot').textContent; };
$('bruit').oninput = force; force(); $('bruit').onchange = () => { voix.refaire(); preparer(); sauver(); }; $('b-bru').onclick = () => { $('bruit').value = +$('bruit').value ? 0 : 25; force(); voix.refaire(); preparer(); sauver(); }; $('niveau').onchange = () => { voix.refaire(); preparer(); sauver(); };

// ---------- correction du texte (le son ne change pas) ----------
// Un petit mot douteux (« à », « est-ce ») ne vaut pas une relecture : on marque les mots pleins, et ceux qui n'existent pas.
const OUTILS = new Set('avec avoir avait avaient etait etaient aussi alors apres autre autres avant bien cela cette ceci celui celle ceux comme dans depuis dire donc elle elles encore entre etre faire fait font leur leurs mais meme memes nous notre nos vous votre parce pendant peut peuvent plus pour pourquoi puis quand quel quelle quelque quelques sans sera sont sous tout tous toute toutes tres vers voila voir juste chose choses'.split(' '));
const plein = t => { const n = norme(t).replace(/^[a-z]{1,6}'/, ''); return n.length > 3 && !OUTILS.has(n); };
const DOUTE = .7, douteux = m => !m.h && !m.ok && !m.x && !!m.t && ((m.s < DOUTE && plein(m.t)) || inconnu(m.t)), espace = t => t.replace(/([^\s])([?!])/g, '$1\u00a0$2'), nu = t => t.replace(/^[«"(]+|[.,;:!?…»")]+$/g, '');
const NOMBRE = /\d|^(onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cents?|mille|millions?)$/i;
let relit = false, file = [], ouverte = null;
const mot = c => { const [i, k] = c.split(':'); return P[i].mots[k]; };
function nature(i, k) { const m = P[i].mots[k], t = nu(m.t); if (m.h || m.ok) return ''; if (douteux(m)) return 'doute'; if (NOMBRE.test(t)) return 'nom'; const v = P[i].mots[k - 1]; return k && v && !/[.?!…]$/.test(v.t) && /^([ldnmsjc]'|qu')?\p{Lu}/u.test(t) && t.length > 1 ? 'nom' : ''; }
// Qui parle : un fil à part compare les voix. La personne dit combien elles sont, puis leur donne un nom.
const nomVoix = v => S.noms?.[v] || 'Voix ' + (v + 1);
const voixAvant = i => { for (let q = i - 1; q >= 0; q--) for (let k = P[q].mots.length; k--;) { const m = P[q].mots[k]; if (m.t && m.v != null) return m.v; } return null; };
const reecrire = () => document.querySelectorAll('.ph').forEach(e => ecrire(e, +e.dataset.i));
let filsVoix = null; const NV = FORT ? Math.max(1, Math.min(4, CPU - 1)) : 1;
$('b-voix').onclick = async () => {
  if (!S?.fini) return $('v-etat').textContent = "Attends que toute l'interview soit écrite."; const s = S, dit = t => { if (S == s) { $('v-etat').textContent = t; s.direVoix?.(t); } }; $('b-voix').disabled = true;
  try { dit('Préparation…'); filsVoix ||= Array.from({ length: NV }, () => fil('voix.js?v=55', d => dit(`Téléchargement, une seule fois : ${Math.round(d.suivi * 100)} %`))); const F = filsVoix; await F[0].demander({ type: 'ouvrir' }); await Promise.all(F.slice(1).map(f => f.demander({ type: 'ouvrir' }))); if (S != s) return;
    const x = s.brut.i, E = new Float32Array(Math.floor(x.length / 960)); for (let i = 0; i < E.length; i++) { let q = 0; for (let k = i * 960, z = k + 960; k < z; k += 3) { const v = (x[k] + x[k + 1] + x[k + 2]) / 98304; q += v * v; } E[i] = 10 * Math.log10(q / 320 + 1e-9); }
    const B = (await F[0].demander({ type: 'bouts', E })).S; let n = 0, fait = 0;
    await Promise.all(F.map(async f => { while (n < B.length && S == s) { const b = B[n++], i = Math.floor(b.a * SR), y = new Float32Array(Math.floor((b.b - b.a) * 16000)); for (let k = 0; k < y.length; k++) y[k] = (x[i + 3 * k] + x[i + 3 * k + 1] + x[i + 3 * k + 2]) / 98304 || 0; b.e = (await f.demander({ type: 'empreinte', pcm: y }, [y.buffer])).e; fait++; dit(`Comparaison des voix : ${Math.round(fait / B.length * 100)} %`); } })); if (S != s) return;
    const { tours } = await F[0].demander({ type: 'reunir', S: B, nb: +$('v-nb').value }); if (S != s) return;
    attribuer(tours); s.noms = []; s.ecrits = new Set(); s.trouve = null; baptiser(); reecrire(); retouche(); montrerVoix(); lister(); sauver(); const nb = new Set(tours.map(t => t.v)).size; const cites = annonces(P.map(p => p.texte).join(' '), avecNoms(), personnes(), estPrenom).length;
    dit(nb < 2 ? "Je n'entends qu'une seule voix. Si c'est faux, choisis toi-même le nombre de personnes." : `${nb} voix trouvées.${cites > nb && !+$('v-nb').value ? ` Le contexte et le texte citent ${cites} personnes : si toutes parlent, choisis ${cites} et relance.` : ''} Écoute chaque voix pour vérifier son nom. Si une personne apparaît deux fois, écris le même nom aux deux endroits.`);
  } catch (e) { filsVoix = null; dit(e.message || "Je n'ai pas pu comparer les voix."); } finally { $('b-voix').disabled = false; }
};
// Donne une voix à chaque mot. Un changement qui tombe à deux mots d'une fin de phrase est ramené à cette fin.
function attribuer(T) {
  const W = P.flatMap(p => p.mots.map((m, k) => ({ m, fin: k == p.mots.length - 1 || /[.?!…]$/.test(m.t) }))).filter(w => w.m.t); let q = 0;
  for (const w of W) { const t = (w.m.a + w.m.b) / 2; while (q < T.length - 1 && t > (T[q].b + T[q + 1].a) / 2) q++; w.v = T[q].v; w.d = T[q].d; }
  for (let i = 1; i < W.length; i++) if (W[i].v != W[i - 1].v && !W[i - 1].fin) { const d = [1, 2, -1, -2].find(d => W[i - 1 + d]?.fin && i + d < W.length); if (d > 0) { for (let j = i; j < i + d; j++) W[j].v = W[i - 1].v; i += d; } else if (d < 0) for (let j = i + d; j < i; j++) W[j].v = W[i].v; }
  // Un ou deux mots au milieu d'une phrase, entre deux prises de parole de la même personne, sont à elle.
  for (let i = 1; i < W.length;) { let j = i; while (j < W.length && W[j].v == W[i].v) j++; if (j < W.length && W[i].v != W[i - 1].v && W[j].v == W[i - 1].v && j - i < 3 && !W[i - 1].fin) { for (let k = i; k < j; k++) { W[k].v = W[j].v; W[k].d = false; } } i = j; }
  for (const w of W) w.m.v = w.v;
  for (let i = 0; i < W.length;) { let j = i, n = 0; for (; j < W.length && W[j].v == W[i].v; j++) n += W[j].d ? 1 : 0; const d = n * 2 > j - i; for (; i < j; i++) W[i].m.vd = d; }
}
// Propose un nom pour chaque voix, sans toucher à ceux que la personne a écrits.
function baptiser() {
  if (!S?.noms) return 0; const T = []; P.forEach(p => p.mots.forEach(m => { if (!m.t || m.v == null || m.h > 1) return; const l = T.at(-1); if (l?.v == m.v) l.texte += ' ' + m.t; else T.push({ v: m.v, a: m.a, texte: m.t }); }));
  S.trouve = nommerVoix(T, avecNoms(), personnes(), estPrenom, inconnu); const pris = new Set([...S.ecrits].map(v => S.noms[v])); let n = 0;
  for (const v of new Set(T.map(t => t.v))) { if (S.ecrits.has(v)) continue; const o = S.trouve.get(v), nom = o && !pris.has(o.nom) ? o.nom : ''; if (nom != (S.noms[v] || '')) n++; S.noms[v] = nom; } return n;
}
const compterVoix = () => { const L = annonces(P.map(p => p.texte).join(' '), avecNoms(), personnes(), estPrenom), n = L.length; $('v-qui').textContent = n ? `Personnes repérées dans le contexte et le texte : ${L.join(', ')}.` : ''; };
// Clic sur un nom dans le texte : choisir qui parle vraiment, jusqu'au prochain changement de voix.
$('texte').addEventListener('click', e => { const q = e.target.closest?.('.qui'); if (!q || q.tagName != 'BUTTON') return; e.stopImmediatePropagation(); const [i, k] = q.dataset.q.split(':').map(Number), v = P[i].mots[k].v, L = document.createElement('select'), V = [...new Set(P.flatMap(p => p.mots.map(m => m.v)))].filter(x => x != null).sort((a, b) => a - b), neuf = Math.max(...V) + 1;
  L.className = 'qui'; for (const x of [...V, neuf]) { const o = document.createElement('option'); o.value = x; o.textContent = x == neuf ? 'Une autre personne' : nomVoix(x); o.selected = x == v; L.append(o); } q.replaceWith(L); L.focus(); try { L.showPicker(); } catch {}
  let fini = false; const poser = () => { if (fini) return; fini = true; const n = +L.value; boucle: for (let a = i; a < P.length; a++) for (let b = a == i ? k : 0; b < P[a].mots.length; b++) { const m = P[a].mots[b]; if (m.v == null) continue; if (m.v != v) break boucle; m.v = n; m.vd = false; } S.trouve?.delete(n); reecrire(); retouche(); montrerVoix(); sauver(); }; L.onchange = poser; L.onblur = poser; }, true);
function montrerVoix() {
  rangerQui();
  const noms = nomsDonnes(); $('v-noms').textContent = ''; noms.forEach(n => { const o = document.createElement('option'); o.value = n; $('v-noms').append(o); });
  const V = new Map(); P.forEach(p => p.mots.forEach(m => { if (!m.t || m.v == null) return; const o = V.get(m.v) || V.set(m.v, { d: 0, L: [] }).get(m.v), l = o.L.at(-1); o.d += m.b - m.a; if (l && m.a - l[1] < .6 && l[1] - l[0] < 8) l[1] = m.b; else o.L.push([m.a, m.b]); }));
  $('v-liste').textContent = ''; [...V].sort((a, b) => a[0] - b[0]).forEach(([v, o]) => { const l = document.createElement('div'), t = document.createElement('span'), b = document.createElement('button'), c = document.createElement('input'), e = o.L.reduce((a, x) => x[1] - x[0] > a[1] - a[0] ? x : a); l.className = 'v'; t.className = 'note'; t.textContent = `Voix ${v + 1}, ${mmss(o.d)} de parole`; b.type = 'button'; b.textContent = 'Écouter'; b.onclick = () => ecouter(e[0], e[1], b); c.type = 'text'; c.onkeydown = e => { if (e.key == 'Enter') { e.preventDefault(); c.blur(); } }; c.placeholder = 'Son nom'; c.setAttribute('list', 'v-noms'); c.setAttribute('aria-label', `Nom de la voix ${v + 1}`); c.value = S.noms[v] || ''; c.onchange = () => { S.noms[v] = c.value.trim(); S.ecrits.add(v); rangerQui(); reecrire(); retouche(); lister(); sauver(); }; l.append(t, b, c); const tr = S.trouve?.get(v); if (tr && !S.ecrits.has(v) && S.noms[v]) { const q = document.createElement('span'); q.className = 'note'; q.textContent = tr.dit == 'contexte' ? "D'après ton contexte" : `Entendu à ${mmss(tr.a)} : « ${tr.dit} »`; l.append(q); } $('v-liste').append(l); });
}
function ecrire(s, i) { s.textContent = ''; let v = voixAvant(i); P[i].mots.forEach((m, k) => { if (!m.t) return; if (m.v != null && m.v != v && (v == null || nomVoix(m.v) != nomVoix(v))) { v = m.v; const q = document.createElement('button'); q.type = 'button'; q.className = 'qui'; q.dataset.q = i + ':' + k; q.textContent = nomVoix(v) + (m.vd ? ' ?' : ''); q.title = m.vd ? "L'outil hésite sur cette voix. Clique pour choisir la bonne personne." : 'Clique pour changer la personne'; s.append(q); } const w = document.createElement('span'), n = nature(i, k); w.className = 'w' + (n ? ' ' + n : '') + (m.h ? ' e' : '') + (m.h > 1 ? ' e2' : '') + (coupes.has(i + ':' + k) ? ' x' : ''); w.dataset.w = i + ':' + k; w.textContent = m.h > 1 ? 'euh' : espace(m.t); if (m.av) w.title = `Corrigé par l'outil. Avant : ${m.av}`; if (s.lastChild && s.lastChild.className != 'qui') s.append(' '); s.append(w); }); P[i].texte = P[i].mots.filter(m => m.h != 2 && m.h != 3 && m.t).map(m => m.t.replace(/([^\s])([?!])/g, '$1 $2')).join(' '); }
const liste = n => { const vus = new Set(), o = []; P.forEach((p, i) => p.mots.forEach((m, k) => { if (nature(i, k) != n) return; const c = nu(m.t).toLowerCase(); if (n == 'nom' && vus.has(c)) return; vus.add(c); o.push(i + ':' + k); })); return o; };
function relire(oui) {
  relit = oui; $('texte').classList.toggle('relit', oui); $('n-choisir').hidden = oui; if (!oui && S?.texte) retouche(); getSelection().removeAllRanges(); $('texte').classList.toggle('monte', !oui); $('n-corriger').hidden = !oui; if (!oui) fermerFiche(); compter();
}
function compter() {
  const d = liste('doute').length, n = liste('nom').length; $('b-doutes').textContent = d ? `Vérifier ${d > 1 ? d + ' mots douteux' : 'un mot douteux'}` : 'Aucun mot douteux'; $('b-doutes').disabled = !d; $('b-noms').textContent = n ? `Relire ${n > 1 ? 'les ' + n + ' noms et nombres' : 'le nom ou le nombre'}` : 'Aucun nom à relire'; $('b-noms').disabled = !n;
}
$('b-doutes').onclick = () => { file = liste('doute'); fiche(file[0]); }; $('b-noms').onclick = () => { file = liste('nom'); fiche(file[0]); };
function fermerFiche() { ouverte = null; file = []; $('fiche').hidden = true; document.querySelector('.w.la')?.classList.remove('la'); }
const autour = c => { const [i, k] = c.split(':').map(Number), av = [...(P[i - 1]?.mots || []), ...P[i].mots.slice(0, k)].filter(m => !(m.h > 1)).slice(-6), ap = [...P[i].mots.slice(k + 1), ...(P[i + 1]?.mots || [])].filter(m => !(m.h > 1)).slice(0, 6); return [av, ap]; };
function jouer() { if (!ouverte) return; const m = mot(ouverte), [av, ap] = autour(ouverte); ecouter(Math.max(m.a - 1.6, (av.at(-3) || m).a), Math.min(m.b + 1.4, (ap[2] || m).b), $('f-ecouter')); }
function fiche(c) {
  if (!file.includes(c)) file = []; ouverte = c; const m = mot(c), [av, ap] = autour(c), T = a => a.map(x => espace(x.t)).join(' ');
  document.querySelector('.w.la')?.classList.remove('la'); const w = document.querySelector(`.w[data-w="${c}"]`); w?.classList.add('la'); $('fiche').hidden = false; w?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  $('f-rang').textContent = file.length ? `${file.indexOf(c) + 1} sur ${file.length}` : 'Corriger ce mot'; $('f-phrase').replaceChildren(T(av) + ' ', Object.assign(document.createElement('b'), { textContent: espace(m.t) }), ' ' + T(ap)); $('f-mot').value = m.t;
  const n = P.reduce((s, p) => s + p.mots.filter(x => x != m && x.t && nu(x.t) == nu(m.t)).length, 0), nom = /\p{Lu}/u.test(nu(m.t)); $('f-partout').hidden = !n || nu(m.t).length < 3; $('f-tous').checked = nom && n > 0; $('f-n').textContent = n > 1 ? `Corriger aussi les ${n} autres « ${nu(m.t)} »` : `Corriger aussi l'autre « ${nu(m.t)} »`;
  $('f-autres').textContent = ''; const A = [...new Set([...propre(P[+c.split(':')[0]].mots, +c.split(':')[1]).map(l => l.t), ...(m.autres || []).filter(t => !inconnu(t))])]; for (const t of A) { const b = document.createElement('button'); b.type = 'button'; b.textContent = espace(t); b.onclick = () => { $('f-mot').value = t.replace(/[.,;:!?…]+$/, '') + (m.t.match(/[.,;:!?…]+$/)?.[0] || ''); $('fiche').requestSubmit(); }; $('f-autres').append(b); } if (A.length) $('f-autres').prepend('Plutôt : ');
  $('f-suite').textContent = file.length ? 'Passer' : 'Fermer'; if (!TEL) { $('f-mot').focus({ preventScroll: true }); $('f-mot').select(); } jouer();
}
function suite() { const i = file.indexOf(ouverte); if (i >= 0 && i + 1 < file.length) return fiche(file[i + 1]); const f = file.length; couper(); fermerFiche(); relire(true); if (f) msg('Relecture terminée.'); }
$('f-ecouter').onclick = jouer; $('f-suite').onclick = suite;
$('fiche').onsubmit = e => { e.preventDefault(); if (!ouverte) return; const m = mot(ouverte), avant = m.t, t = $('f-mot').value.trim().replace(/\s+/g, ' '), partout = !$('f-partout').hidden && $('f-tous').checked;
  P.forEach((p, i) => { let n = 0; for (const x of p.mots) if (x == m) { x.t = t; x.ok = 1; n = 1; } else if (partout && x.t && nu(x.t) == nu(avant)) { x.t = x.t.replace(nu(avant), () => nu(t)); x.ok = 1; n = 1; } if (n) ecrire(document.querySelector(`.ph[data-i="${i}"]`), i); });
  if (t && t != avant) { const e = m.av || avant, k = nu(e).toLowerCase(); apprendre(e, t, !S.vus.has(k)); S.vus.add(k); retenu(); }
  if (partout && t != avant) S.corr.push([avant, t]);
  if (t != avant) { retouche(); lister(); } sauver(); suite(); };

// L'outil retient les corrections d'un son à l'autre, sur cet appareil seulement.
function retenu() { const n = nbAppris(); $('t-appris').textContent = n ? `Corrections retenues sur cet appareil : ${n}` : 'Corrections retenues'; $('b-partager').disabled = $('b-copie').disabled = $('b-oublier').disabled = !n; }
$('b-oublier').onclick = () => { if (confirm('Oublier toutes les corrections retenues sur cet appareil ? Le texte affiché ne change pas.')) { oublier(); retenu(); } };
$('b-copie').onclick = () => { telecharger(new Blob([copie()], { type: 'text/plain' }), 'corrections REM.txt'); msg('La copie est dans tes téléchargements. Garde-la : elle sert si le navigateur est vidé.', 7000); };
$('f-copie').onchange = essai(async () => { const f = $('f-copie').files[0]; if (!f) return; const n = reprendre(await f.text()); $('f-copie').value = ''; retenu(); msg(n ? `${n} ${n > 1 ? 'corrections reprises' : 'correction reprise'}. Elles serviront au prochain son.` : 'Je ne trouve aucune correction dans ce fichier.', 7000); });
$('b-partager').onclick = () => { const { lignes: L, prives: n } = aPartager(), nom = n ? ` ${n} ${n > 1 ? 'noms propres inconnus restent' : 'nom propre inconnu reste'} sur cet appareil.` : ''; if (!L.length) return msg('Rien de nouveau à partager.' + nom, 8000);
  open(`https://github.com/${DEPOT}/new/main?filename=${encodeURIComponent('corrections/' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.txt')}&value=${encodeURIComponent(L.join('\n') + '\n')}`, '_blank', 'noopener'); msg('GitHub s\'ouvre. Relis la liste, puis clique sur « Commit changes ».' + nom, 12000); };
retenu(); const enseigner = () => { const l = expressions(); if (l) son_({ type: 'apprendre', lignes: l }).catch(() => {}); }; enseigner(); commun.then(enseigner);

// ---------- sorties ----------
function telecharger(b, nom) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nom.replace(/[<>:"/\\|?*]/g, ''); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
$('b-garder').onclick = essai(async () => { const m = mont, n = S.nom; if (!m) return; $('b-garder').disabled = true; try { telecharger((await atelier.demander({ type: 'mp3', x: m.pcm })).r, n + ' - montage.mp3'); msg('Ton MP3 est dans tes téléchargements.'); } finally { $('b-garder').disabled = !mont || voix.occupe(); } });
$('b-wav').onclick = async () => { if (mont) { telecharger((await atelier.demander({ type: 'wav', x: mont.pcm })).r, S.nom + ' - montage.wav'); msg('Ton WAV est dans tes téléchargements.'); } };
// Le texte à copier, avec les heures et, si les voix sont reconnues, le nom de qui parle.
const rediger = (garder, dire) => { let v = null; return P.map((p, i) => { let o = p.para || !i ? (i ? '\n\n' : '') + (multi() && (!i || pf(i) != pf(i - 1)) ? `Fichier : ${S.bords[pf(i)].nom}\n` : '') + '[' + mmss(p.debut) + '] ' : ''; const tete = !!o; let nb = 0; for (const m of p.mots) { if (!m.t || !garder(m)) continue; if (m.v != null && (v == null || nomVoix(m.v) != nomVoix(v) || (tete && !nb))) { o += (nb || !tete ? '\n' : '') + nomVoix(m.v) + ' : '; v = m.v; } else if (nb || !tete) o += ' '; o += dire(m); nb++; } return o; }).join(''); };
const entier = () => rediger(m => m.h != 2 && m.h != 3, m => m.t.replace(/([^\s])([?!])/g, '$1 $2'));
async function copier(t, m) { try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); if (!ok) throw Error('La copie a échoué. Utilise « Télécharger le texte ».'); } msg(m, 7000); }
$('b-copier').onclick = essai(() => copier(entier(), "Tout le texte est copié. Colle-le où tu veux."));
const CONSIGNE = `Voici la transcription automatique d'un son enregistré en Gironde. Elle contient des erreurs : des mots ont été mal entendus. Les mots suivis de [?] sont les plus douteux, mais d'autres peuvent être faux.

Avant tout autre travail, rends-moi le texte corrigé :
- Corrige les mots mal entendus quand le contexte ne laisse aucun doute, surtout les noms de lieux, les sigles et les expressions.
- Garde les phrases telles qu'elles ont été dites. Ne résume pas et n'ajoute rien.
- Si un passage reste incertain, n'invente pas : écris [à réécouter] et garde l'heure.
- À la fin, donne la liste des noms, des chiffres et des citations à vérifier dans le son, avec leur heure.

Transcription :

`;
// Contexte : la même case à l'accueil et au-dessus du texte.
const situer = t => { donner(t); for (const c of ['ctx', 'ctx2', 'ctx3']) if ($(c).value != t) $(c).value = t; };
for (const c of ['ctx', 'ctx3']) $(c).oninput = () => situer($(c).value);
$('f-ctx').onsubmit = e => { e.preventDefault(); situer($('ctx2').value); if (page != 'article') $('f-ctx').hidden = true; sauver(); compterVoix(); const n = S?.fini ? eclairer(0) : 0; if (n) lister(); const nv = S?.noms ? baptiser() : 0; if (S?.noms) { reecrire(); retouche(); montrerVoix(); } msg(!S?.fini ? "Noté. Je m'en sers pour la suite." : n ? `${n} ${n > 1 ? 'mots corrigés' : 'mot corrigé'} grâce au contexte.` : nv ? 'Noté. Les noms des voix sont à jour.' : 'Noté. Rien à corriger de plus dans ce texte.', 6000); };
$('b-claude').onclick = essai(() => copier((contexte() ? CONSIGNE.replace('\n\nTranscription :', () => '\n\nContexte donné par la personne qui a enregistré : ' + contexte() + '\n\nTranscription :') : CONSIGNE) + rediger(m => m.h != 2 && m.h != 3, m => m.t + (douteux(m) ? ' [?]' : '')), 'Copié avec la consigne de correction. Colle le tout dans ton IA, par exemple Claude.'));
$('b-txt').onclick = () => telecharger(new Blob(['\ufeff' + entier()], { type: 'text/plain' }), S.nom + ' - transcription.txt');
// Écran tactile : on parle du doigt, pas de la souris.
if (matchMedia('(pointer:coarse)').matches) { const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (t.nextNode()) if (/clique/i.test(t.currentNode.data)) t.currentNode.data = t.currentNode.data.replace(/Clique sur/g, 'Touche').replace(/clique sur/g, 'touche').replace(/Clique/g, 'Touche').replace(/clique/g, 'touche'); }
// L'aide : quelques lignes sur l'écran où l'on se trouve, rien d'autre.
const AIDES = {
  accueil: ['Par où commencer', ['Choisis ton format. Si tu hésites, prends « Interview ».', '<b>Interview</b> : une personne répond, tu gardes les meilleurs passages.', '<b>Micro-trottoir</b> : plusieurs personnes, une réponse courte chacune.', '<b>Reportage</b> : ta voix raconte entre les extraits. Un seul fichier suffit.', 'Enregistre d\'abord avec le dictaphone de ton téléphone, puis dépose le fichier ici. Il ne quitte pas ton appareil.']],
  fichiers: ['Tes fichiers', ['Écoute un fichier avec le triangle. Retire-le avec la croix.', 'Fais-le glisser par les trois traits pour changer l\'ordre. Tu pourras encore le changer à la fin.', 'Quand la liste est bonne, clique sur « Commencer ».']],
  un: ['Choisir', ['Pars de ton angle : écris ce que tu cherches, puis clique sur « Chercher ».', 'Plusieurs personnes parlent ? Clique sur « Trouver qui parle ». Tu pourras ensuite chercher ce que dit l\'une d\'elles.', 'Ou clique sur « Lire tout le texte », surligne un passage, puis clique sur « Ajouter ».', 'Tu peux ajouter autant de passages que tu veux. Ils se rangent dans « Ton son ».', 'En bas, le jaune montre ce que tu gardes. Clique sur la bande pour écouter un endroit.']],
  deux: ['Nettoyer', ['Un bouton vert veut dire : c\'est coupé. Clique dessus pour remettre.', 'Dans le texte, clique sur un mot pour l\'enlever. Clique encore pour le remettre.', 'Pour en enlever plusieurs, surligne-les, puis clique sur les ciseaux.', '« Original » et « Nettoyé » te font entendre la différence.', 'Vérifie que la personne dit toujours ce qu\'elle voulait dire.']],
  trois: ['Terminer', ['Les cases « Lancement » et « Conclusion » sont facultatives. Si tu les laisses vides, elles ne comptent pas.', 'Clique sur « Enregistrer » dans une case, parle, puis clique sur « Arrêter ».', '« Modifier » montre ce que tu as dit. Touche un mot pour l\'enlever.', 'Fais glisser un morceau par les trois traits pour changer l\'ordre.', 'Écoute tout une dernière fois, puis clique sur « Télécharger le MP3 ».']],
  article: ['L\'article', ['« Copier pour une IA » copie le texte avec une consigne de correction.', 'Touche un mot pour l\'écouter et le corriger. Le son ne change pas.', 'Relis toujours les noms et les chiffres avant de publier.']] };
$('b-aide').onclick = () => { const v = document.querySelector('.vue.on')?.id, k = v == 'v-fichiers' ? 'fichiers' : v != 'atelier' ? 'accueil' : page == 'article' ? 'article' : ['', 'un', 'deux', 'trois'][etape], [t, L] = AIDES[k], l = $('aide-l'); $('aide-t').textContent = t; l.textContent = ''; const M = k == 'un' && multi() ? ['Il y a un onglet par fichier. Passe de l\'un à l\'autre quand tu veux : tes choix restent.', ...L] : L; for (const x of M) { const li = document.createElement('li'); li.innerHTML = TEL ? x.replace(/Clique/g, 'Touche').replace(/clique/g, 'touche') : x; l.append(li); } $('aide').showModal(); };
$('aide').onclick = e => { if (e.target == $('aide')) $('aide').close(); }; $('aide-x').onclick = () => $('aide').close();
proposerReprise();
if ($('fichier').files.length) $('fichier').dispatchEvent(new Event('change')); // fichier choisi avant la fin du démarrage
