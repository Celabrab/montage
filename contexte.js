// Le contexte donné par la personne (« Untel, président du pôle territorial… ») et le sujet reconnu dans le texte aident à choisir entre des mots qui sonnent pareil.
import { son, colle, ecartDoux, inconnu, net, francais } from './dico.js?v=21';
const VIDES = new Set('avec dans pour sans sous entre chez vers mais donc puis cette leur leurs notre votre nous vous elle elles sont être avoir fait faire plus moins très tout tous toute toutes aussi comme quand dont cela celui celle parle parler interview interlocuteur interlocuteurs interlocutrice contexte sujet son madame monsieur sur les des une qui que est'.split(' '));
const mots = t => t.replace(/’/g, "'").split(/[^\p{L}'-]+/u).map(w => w.replace(/^(?:[ldjmtsnc]|qu)'/i, '').replace(/^['-]+|['-]+$/g, '')).filter(Boolean);
let C = { mots: [], phrases: [], texte: '' };
/** Prépare le contexte écrit par la personne. */
export function donner(texte) {
  const M = [], F = []; for (const bout of texte.split(/[.,;:!?()\n«»"]+/)) { const W = mots(bout); W.forEach((w, i) => { if (w.length > 3 && !VIDES.has(w.toLowerCase())) M.push({ t: w, k: son(w), avant: W[i - 1] || '' });
      for (let n = 2; n <= 4 && i + n <= W.length; n++) { const G = W.slice(i, i + n); if ([G[0], G.at(-1)].some(w => w.length < 4 || VIDES.has(w.toLowerCase()))) continue; F.push({ e: G.join(' '), k: son(colle(G.join(' '))), n, L: G.map(w => w.toLowerCase()) }); } }); }
  C = { mots: M.filter((m, i) => M.findIndex(x => x.t == m.t) == i), phrases: F, texte: texte.trim() };
}
export const contexte = () => C.texte;
// Sujets reconnus seuls, quand assez de mots différents du même sujet sont dans le texte ou dans le contexte.
const SUJETS = { elus: /^(communes?|communautés?|intercommunalités?|mairies?|maires?|élue?s|adjointe?s?|conseill[eè]re?s|municipal(?:e|es)?|municipaux|mandat|territorial(?:e|es)?|collectivités?|département|région|préfet|préfète|député(?:e|s|es)?|sénat(?:eur|rice)s?)$/i, transports: /^(trains?|gares?|ferroviaires?|ter|sncf|usagers?|rames?|quais?|lignes?|cars?|bus|covoiturage|péages?|voyageurs?|haltes?)$/i };
export function sujets(textes) { const V = { elus: new Set(), transports: new Set() }; for (const t of [...mots(C.texte), ...textes.map(net)]) for (const s in SUJETS) { const w = t.toLowerCase().replace(/^(?:[ldjmtsnc]|qu)'/, ''); if (SUJETS[s].test(w)) V[s].add(w.replace(/(e?s|aux|al)$/, '')); } const cite = s => mots(C.texte).some(w => SUJETS[s].test(w)); return { elus: V.elus.size > 3 || cite('elus'), transports: V.transports.size > 3 || cite('transports') }; }
const casse = (de, vers) => /^\p{Lu}/u.test(de) ? vers[0].toUpperCase() + vers.slice(1) : vers;
/** Mots qui sonnent pareil : le sujet et les voisins tranchent. */
function homophone(w, av, ap, ap2, S) {
  const b = w.toLowerCase(), a = av.toLowerCase(), p = ap.toLowerCase(), q = ap2.toLowerCase();
  if (/^(mer|mère)$/.test(b) && (/^(le|un|du|au|monsieur|ancien|nouveau|premier|futur|notre)$/.test(a) && !/^(du|au|notre)$/.test(a) || (S.elus && /^(du|au)$/.test(a)) || (a == 'madame' && b == 'mère'))) return 'maire';
  if (S.elus && /^(mers|mères)$/.test(b) && /^(les|des|aux|nos|vos|ces|ses|leurs|de|certains|différents|d'autres|autres|tous|plusieurs|anciens|nouveaux|jeunes|petits)$/.test(a) && !/^(du|chaudes?|froides?|célibataires?|isolées?|porteuses?)$/.test(p) && !(p == 'de' && q == 'famille') && !(p == 'et' && /^(océans|pères|enfants)$/.test(q))) return 'maires';
  if (S.transports && /^quarts?$/.test(b) && /^(le|les|des|un|en|son|mon|leur|leurs|ce|ces|aux|au|nouveaux|de|lignes?)$/.test(a) && !/^(d|de|des|du|en|et|avant)$/.test(p) && !/^d'/.test(p)) return b == 'quart' ? 'car' : 'cars';
  if (S.transports && /^grains?$/.test(b) && /^(le|les|des|un|mon|ce|ces|en|aux)$/.test(a) && !/^(de|d|du|à)$/.test(p) && !/^d'/.test(p)) return b == 'grain' ? 'train' : 'trains';
  if (S.transports && b == 'guerres' && a == 'les') return 'gares';
  return '';
}
/** L : [{t, s, fixe, autres}]. Rend les remplacements [{i, n, t}]. */
export function choisir(L, S) {
  const O = [], bout = t => t.match(/[.,;:!?…»")]+$/)?.[0] || '', tete = t => t.match(/^[«"(]*(?:(?:[ldjmtsnc]|qu)')?/i)[0];
  for (let i = 0; i < L.length; i++) { const x = L[i]; if (x.fixe || !x.t) continue; let r = null;
    // Une suite de mots du contexte : un mot au moins est déjà juste, les autres sont douteux et sonnent presque pareil.
    for (const f of C.phrases) { const G = L.slice(i, i + f.n); if (G.length < f.n || G.some(g => g.fixe || !g.t) || G.slice(0, -1).some(g => bout(g.t))) continue; const W = G.map(g => net(g.t).replace(/^(?:[ldjmtsnc]|qu)'/i, '').toLowerCase()); if (W.join(' ') == f.L.join(' ') || !W.some((w, j) => w == f.L[j] && w.length > 4)) continue;
      const faux = G.filter((g, j) => W[j] != f.L[j]), k = son(colle(W.join(' '))), e = ecartDoux(k, f.k) / Math.max(k.length, f.k.length); if (e <= .26 && faux.every(g => g.s < .95 || inconnu(g.t)) || (e <= .4 && faux.every((g, j) => (g.autres || []).some(a => f.L.includes(net(a).toLowerCase()))))) { r = { i, n: f.n, t: tete(x.t) + f.e + bout(G.at(-1).t) }; break; } }
    const w = net(x.t).slice(tete(net(x.t)).length), deb = x.t.slice(0, x.t.indexOf(w)), fin = x.t.slice(x.t.indexOf(w) + w.length), v = j => L[j]?.t || '', precede = i && !/[.?!…:;,]$/.test(v(i - 1)) ? net(v(i - 1)) : '';
    if (!r && w) { const h = homophone(w, (tete(net(x.t)).toLowerCase() == "d'" ? 'de' : precede), fin ? '' : net(v(i + 1)), net(v(i + 2)), S); if (h) r = { i, n: 1, t: deb + casse(w, h) + fin }; }
    if (!r && w.length > 2 && !/\d/.test(w) && !C.mots.some(c => c.t.toLowerCase() == w.toLowerCase())) { const k = son(w), nom = /^\p{Lu}/u.test(w), rare = inconnu(w) || (nom && !/^\p{Lu}{2}/u.test(w) && !francais(w)); let mieux = null;
      for (const c of C.mots) { const e = ecartDoux(k, c.k) / Math.max(k.length, c.k.length), propre = /^\p{Lu}/u.test(c.t), lu = (x.autres || []).some(a => net(a).toLowerCase() == c.t.toLowerCase()), prenom = propre && c.avant && precede.toLowerCase() == c.avant.toLowerCase();
        if (e <= .55 && (lu || (rare && k.length > 2 && e <= .34) || (prenom && nom && e <= .4) || (x.s < .9 && c.k.length > 4 && !propre && e <= .2 && c.t.toLowerCase().replace(/e?s$/, '') != w.toLowerCase().replace(/e?s$/, ''))) && (!mieux || e < mieux.e)) mieux = { e, t: c.t }; }
      if (mieux) r = { i, n: 1, t: deb + (/^\p{Lu}/u.test(mieux.t) ? mieux.t : casse(w, mieux.t)) + fin }; }
    if (r) { O.push(r); i += r.n - 1; } }
  return O;
}
