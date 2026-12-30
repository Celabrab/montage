import { LIEUX } from './lieux.js?v=22';
import { EXPRESSIONS } from './expressions.js?v=22';
import { ELUS } from './elus.js?v=22';
// Dictionnaire français tenu dans 460 Ko (filtre de Bloom : il peut croire connaître un mot sur cent qui n'existe pas, jamais l'inverse).
let B = null; export const dico = fetch(new URL('dico.bin', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => { B = new Uint8Array(b); }).catch(() => {});
const h = (w, x) => { for (let i = 0; i < w.length; i++) x = Math.imul(x ^ w.charCodeAt(i), 16777619) >>> 0; return (x ^ x >>> 15) >>> 0; };
function dedans(w) { const M = B.length * 8, a = h(w, 2166136261), b = (h(w, 84696351) | 1) >>> 0; for (let i = 0; i < 7; i++) { const q = (a + i * b) % M; if (!(B[Math.floor(q / 8)] >> (q % 8) & 1)) return false; } return true; }
const VUS = new Map();
/** Vrai si une partie du mot n'est pas dans le dictionnaire. Les noms propres, les sigles et les nombres sont laissés de côté. */
export function inconnu(t) {
  if (!B) return false; if (VUS.has(t)) return VUS.get(t); const w = t.replace(/’/g, "'").replace(/^[«"(]+|[.,;:!?…»")]+$/g, '').replace(/^(?:[ldjmtsnc]|qu|jusqu|lorsqu|puisqu|quoiqu)'(?=.)/i, '');
  let r = false; for (const m of w.split(/\s+/)) { if (m.length < 3 || /\d/.test(m) || /\p{Lu}/u.test(m)) continue; const n = m.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae'); if (!dedans(n) && !n.split(/['-]/).every(p => p.length < 3 || dedans(p))) r = true; }
  VUS.set(t, r); return r;
}

// ---------- lieux mal entendus ----------
const REGLES = [[/œu|oeu/g, 'E'], [/eau|au/g, 'o'], [/ph/g, 'f'], [/qu/g, 'k'], [/ch/g, 'S'], [/gn/g, 'N'], [/ill(?=[aeiou])/g, 'Y'], [/c(?=[eéèêiîy])/g, 's'], [/ç/g, 's'], [/c/g, 'k'], [/g(?=[eéèêiîy])/g, 'j'], [/gu(?=[eéèêi])/g, 'g'], [/ain|ein|in(?![aeiouy])/g, 'I'], [/an|am(?=[bp])|en(?![aeiouyn])/g, 'A'], [/on(?![aeiouyn])/g, 'O'], [/ou/g, 'U'], [/ai|ei|ey(?![aeiou])|[èêëé]/g, 'è'], [/[àâ]/g, 'a'], [/[îïy]/g, 'i'], [/ô/g, 'o'], [/[ûùü]/g, 'u'], [/h/g, ''], [/z/g, 's'], [/(.)\1/g, '$1'], [/(?<=.{2})e?s?$/, ''], [/(?<=.{2})[tdpx]$/, '']];
export const son = t => REGLES.reduce((w, [a, b]) => w.replace(a, b), t.toLowerCase().replace(/^saint(e?)[\s-]/, 'st$1').replace(/[\s'’-]/g, ''));
const CARTE = LIEUX.map(l => [l, son(l)]), NOMS = new Set(LIEUX.flatMap(l => [l.toLowerCase(), ...l.toLowerCase().split('-')]));
// Deux sons voisins comptent pour une demi-faute.
const PROCHES = ['aèeéEI', 'oOuUA', 'bpv', 'dt', 'gk', 'fv', 'szSj', 'mnN', 'lr']; const cout = (x, y) => x == y ? 0 : PROCHES.some(p => p.includes(x) && p.includes(y)) ? .6 : 1;
export function ecartDoux(a, b) { let d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const e = [i]; for (let j = 1; j <= b.length; j++) e[j] = Math.min(d[j] + 1, e[j - 1] + 1, d[j - 1] + cout(a[i - 1], b[j - 1])); d = e; } return d[b.length]; }
function ecart(a, b) { let d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const e = [i]; for (let j = 1; j <= b.length; j++) e[j] = Math.min(d[j] + 1, e[j - 1] + 1, d[j - 1] + (a[i - 1] != b[j - 1])); d = e; } return d[b.length]; }
/** Lieux qui sonnent comme ce mot, s'il n'existe pas en français. sûr : le son est exactement le même. */
export function lieux(t) {
  const m = t.replace(/’/g, "'").match(/^([«"(]*(?:(?:[ldjmtsn]|qu)')?)(.*?)([.,;:!?…»")]*)$/i); if (!B || !m || m[2].length < 4 || /[\d\s]/.test(m[2])) return [];
  const w = m[2], bas = w.toLowerCase(); if (NOMS.has(bas) || !(/\p{Lu}/u.test(w) ? !dedans(bas.replace(/œ/g, 'oe')) && !/\p{Lu}{2}/u.test(w) : inconnu(w))) return [];
  const k = son(w), o = []; if (k.length < 3) return o; for (const [l, q] of CARTE) { if (q[0] != k[0]) continue; const d = ecart(k, q) / Math.max(k.length, q.length); if (d <= .34) o.push([d, l]); }
  o.sort((a, b) => a[0] - b[0]); return o.slice(0, 2).map(([d, l]) => ({ t: m[1] + l + m[3], sûr: d == 0 && k.length > 3 && (!o[1] || o[1][0] > 0) }));
}

// ---------- élus mal entendus ----------
// Un nom ne change tout seul que s'il sonne exactement pareil ET suit le prénom de cette personne, ou un titre (« monsieur », « la maire »…) si le nom est rare.
// Dans tous les autres cas, il est au mieux proposé dans la fiche du mot, que la personne ouvre elle-même.
const TITRE = /^(monsieur|madame|messieurs|mesdames|maire|mairesse|député|députée|sénateur|sénatrice|président|présidente|élu|élue)$/i;
const COURANTS = new Set('alonso amiens armand bernadet bernard blanc blanchard bonnet bouchet brun bureau castets charles charrier claverie clavier david didier dupuy durand gaillard garcia gauthier gil gomez guerin joubert laborde lafon lambert lapeyre laporte lasserre laurent lauret lebon lopez martin marty melon mercier moutier muller normand paris perez peron pujol pujols renaud rodriguez rousset sarrazin tessier thierry'.split(' '));
const GENS = ELUS.split('|').map(e => { const i = e.indexOf(' '), nom = e.slice(i + 1), bout = nom.match(/\S+$/)[0]; return { prenom: son(e.slice(0, i)), nom: bout, bas: bout.toLowerCase(), k: son(bout) }; }), FAMILLES = new Set(GENS.map(g => g.bas));
/** Noms d'élus qui sonnent comme ce mot, d'après les deux mots d'avant. */
export function elus(t, avant, avant2) {
  const m = t.replace(/’/g, "'").match(/^([«"(]*(?:(?:[ld]|qu)')?)(.*?)([.,;:!?…»")]*)$/i); if (!B || !m || m[2].length < 3 || /[\d\s]/.test(m[2]) || /\p{Lu}{2}/u.test(m[2])) return [];
  const w = m[2], bas = w.toLowerCase(), maj = /^\p{Lu}/u.test(w); if (maj && FAMILLES.has(bas)) return [];
  const net = x => (x || '').replace(/^[«"(]+/, ''), v = net(avant), v2 = net(avant2); if (/[.?!…:;,]$/.test(v)) return [];
  const existe = dedans(bas.replace(/œ/g, 'oe')), titre = TITRE.test(v), k = son(w), prenoms = /^\p{Lu}/u.test(v) ? [son(v), son(v2 + v)] : [], o = []; if (k.length < 2) return [];
  for (const g of GENS) { if (g.k[0] != k[0]) continue; const pr = prenoms.includes(g.prenom); if (!pr && !titre && (existe || k.length < 4)) continue; if (!pr && existe && !maj) continue;
    const d = ecart(k, g.k) / Math.max(k.length, g.k.length); if (d > (pr ? .34 : titre ? .25 : .17)) continue;
    o.push({ d: d - (pr ? 1 : 0), t: g.nom, sûr: d == 0 && (maj || !existe) && (pr || (titre && k.length > 3 && !existe && !COURANTS.has(g.bas))) }); }
  o.sort((a, b) => a.d - b.d); const r = o.filter((x, i) => o.findIndex(y => y.t == x.t) == i).slice(0, 2); if (r[1] && r[1].d == r[0].d) r.forEach(x => { x.sûr = false; }); return r.map(x => ({ t: m[1] + x.t + m[3], sûr: x.sûr }));
}

// ---------- corrections apprises ----------
// Gardées dans le navigateur de la personne : rien n'est envoyé. mot entendu → [mot corrigé, nombre de sons où elle l'a corrigé].
const CLE = 'rem-appris'; let APPRIS = {}; try { APPRIS = JSON.parse(localStorage.getItem(CLE)) || {}; } catch {}
export const francais = t => !B || dedans(t.toLowerCase().replace(/œ/g, 'oe'));
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(APPRIS)); } catch {} };
export const net = t => t.replace(/’/g, "'").replace(/^[«"(]+|[.,;:!?…»")]+$/g, ''), a = k => Object.prototype.hasOwnProperty.call(APPRIS, k);
export const nbAppris = () => Object.keys(APPRIS).length, oublier = () => { APPRIS = {}; garder(); };
/** Retient une correction. Revenir au mot entendu l'efface. */
export function apprendre(entendu, corrige, nouveauSon) {
  const e = net(entendu), k = e.toLowerCase(), t = net(corrige); if (e.length < 3 || /[\d\s]/.test(e) || !t || t.length > 60) return;
  if (t == e) delete APPRIS[k]; else if (a(k) && APPRIS[k][0] == t) APPRIS[k][1] += nouveauSon ? 1 : 0; else { delete APPRIS[k]; APPRIS[k] = [t, 1]; }
  const K = Object.keys(APPRIS); if (K.length > 3000) delete APPRIS[K[0]]; garder();
}
/** sûr : le mot entendu n'existe pas en français. Un nom propre inconnu doit avoir été corrigé dans deux sons. Un vrai mot est seulement proposé. */
export function appris(t) {
  const e = net(t), k = e.toLowerCase(), v = a(k) ? APPRIS[k] : Object.prototype.hasOwnProperty.call(COMMUN, k) ? COMMUN[k] : null; if (!B || !v) return []; const [c, n] = v;
  return [{ t: t.replace(/’/g, "'").replace(e, () => c), sûr: inconnu(e) || (/^\p{Lu}/u.test(e) && n > 1 && !dedans(k.replace(/œ/g, 'oe')) && !NOMS.has(k) && !FAMILLES.has(k)) }];
}
const EXPR = new Set(); export const expressions = () => [...EXPR].join('\n'); // celles de plusieurs mots, écrites à la main dans la liste commune
/** Lignes « mot entendu => mot corrigé », lues dans une copie de secours ou dans la liste commune. Rend le nombre de lignes reprises. */
function lire(texte, ou) { let n = 0; for (const l of texte.split(/\r?\n/)) { const m = l.match(/^\s*(.{3,60}?)\s*=>\s*(.{1,60}?)\s*$/); if (!m) continue; if (/\S\s+\S/.test(m[1])) { EXPR.add(m[1] + ' => ' + m[2]); continue; } if (/\d/.test(m[1])) continue; const k = net(m[1]).toLowerCase(), t = net(m[2]); if (k.length > 2 && t) { ou[k] = [t, 2]; n++; } } return n; }
export const reprendre = texte => { const n = lire(texte, APPRIS); garder(); return n; };
export const copie = () => Object.entries(APPRIS).map(([k, [t]]) => k + ' => ' + t).join('\n') + '\n';
/** Ce qui peut aller dans la liste commune, qui est publique : ni ce qui y est déjà, ni un nom propre que l'outil ne connaît pas (ce peut être un particulier). */
export function aPartager() {
  const connu = w => !/\p{Lu}/u.test(w) || /^\p{Lu}{2,6}$/u.test(w) || NOMS.has(w.toLowerCase()) || FAMILLES.has(w.toLowerCase()), L = [], prives = []; let taille = 0;
  for (const [k, [t]] of Object.entries(APPRIS)) { if (COMMUN[k]?.[0] == t) continue; if (!t.replace(/(^|\s)(?:[ldjmtsnc]|qu)'/gi, '$1').split(/\s+/).every(connu)) { prives.push(k); continue; } const l = k + ' => ' + t; if ((taille += encodeURIComponent(l).length + 3) > 6000) break; L.push(l); }
  return { lignes: L, prives: prives.length };
}
// Liste commune : les fichiers du dossier « corrections » du dépôt, gardés en mémoire pour marcher sans Internet.
export const DEPOT = 'Celabrab/montage'; const CLE2 = 'rem-commun'; let COMMUN = {}, F = {}; try { F = JSON.parse(localStorage.getItem(CLE2)) || {}; } catch {}
const assembler = () => { COMMUN = {}; Object.keys(F).sort().forEach(n => lire(F[n][1], COMMUN)); }; assembler();
export const commun = (async () => {
  const r = await fetch(`https://api.github.com/repos/${DEPOT}/contents/corrections`); if (!r.ok) return; const N = {};
  await Promise.all((await r.json()).filter(f => f.name.endsWith('.txt')).map(async f => { if (F[f.name]?.[0] == f.sha) { N[f.name] = F[f.name]; return; } const q = await fetch(f.download_url); if (q.ok) N[f.name] = [f.sha, await q.text()]; else if (F[f.name]) N[f.name] = F[f.name]; }));
  F = N; assembler(); try { localStorage.setItem(CLE2, JSON.stringify(F)); } catch {}
})().catch(() => {});

// ---------- expressions mal entendues ----------
export const colle = s => s.toLowerCase().split(/[\s-]+/).filter(Boolean).join(''), DITS = EXPRESSIONS.split('|').map(e => ({ e, k: son(colle(e)), n: e.split(/\s+/).length })).filter(x => x.k.length > 6), JUSTES = new Set(DITS.map(d => d.k));
/** L : [{t, s : confiance, fixe}]. Rend les groupes de mots qui sonnent presque comme une expression connue, si l'un d'eux est douteux : [{i, n, t}]. */
export function tournures(L) {
  const O = []; if (!B) return O;
  for (let i = 0; i < L.length; i++) { let mieux = null; for (let n = 2; n <= 7 && i + n <= L.length; n++) { const G = L.slice(i, i + n); if (G.at(-1).fixe || !G.at(-1).t) break;
      if (n > 1 && /[.,;:!?…]["»]?$/.test(G[n - 2].t)) break; if (L[i].fixe || !G.some(g => g.s < FLOU || inconnu(g.t))) continue;
      const k = son(colle(G.map(g => net(g.t)).join(' '))); if (JUSTES.has(k)) { mieux = G.some(g => inconnu(g.t)) ? { x: 0, i, n, e: DITS.find(d => d.k == k).e } : null; break; }
      for (const d of DITS) { if (d.k[0] != k[0] || Math.abs(d.k.length - k.length) > 2 || Math.abs(d.n - n) > 2) continue; const x = ecartDoux(k, d.k) / Math.max(k.length, d.k.length); if (x > 0 && x <= .2 && (!mieux || x < mieux.x)) mieux = { x, i, n, e: d.e }; } }
    if (mieux) { const a = L[i].t, z = L[i + mieux.n - 1].t; O.push({ i, n: mieux.n, t: (/^\p{Lu}/u.test(a) ? mieux.e[0].toUpperCase() + mieux.e.slice(1) : mieux.e) + (z.match(/[.,;:!?…»")]+$/)?.[0] || '') }); i += mieux.n - 1; } }
  return O;
}
const FLOU = .9;
