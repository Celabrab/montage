// Vote entre trois lectures du même passage : le texte affiché, et deux relectures. Deux voix sur trois l'emportent.
import { norme } from './accord.js?v=20';
const HESITE = /^(e+u+h*|heu+h*|h)$/, RUN = 3, SUPPR = .7, SURE = .95; // au-dessus de cette confiance, le premier moteur garde son mot
// Coupe un texte en petites unités : « l'étoile, » donne « l' » et « étoile, ».
export const unites = t => (t.match(/[^\s\u00a0'’-]+['’-]?/g) || []).map(b => ({ b: b.replace('’', "'"), n: norme(b) })).filter(u => u.n && !HESITE.test(u.n));
const nu = b => b.replace(/^[«"(]+|[.,;:!?…»")]+$/g, '');
function face(k, o) { // pour chaque unité de k, celle de o en face, et les ajouts placés avant
  const n = k.length, m = o.length, L = m + 1, D = new Float32Array((n + 1) * L), dif = (i, j) => k[i - 1].n == o[j - 1].n ? 0 : 1.1;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) D[i * L + j] = !i || !j ? i + j : Math.min(D[(i - 1) * L + j] + 1, D[i * L + j - 1] + 1, D[(i - 1) * L + j - 1] + dif(i, j));
  const f = Array(n).fill(null), aj = Array.from({ length: n + 1 }, () => []); let i = n, j = m; const eg = (a, b) => Math.abs(a - b) < 1e-3;
  while (i || j) { if (i && j && eg(D[i * L + j], D[(i - 1) * L + j - 1] + dif(i, j))) { f[i - 1] = o[j - 1]; i--; j--; } else if (i && eg(D[i * L + j], D[(i - 1) * L + j] + 1)) i--; else aj[i].unshift(o[--j]); }
  return [f, aj];
}
// Une majuscule de début de phrase ne compte pas : seule celle d'un nom propre est reprise.
const mots = t => { const U = unites(t); U.forEach((u, i) => { const v = U[i - 1]; u.c = nu(u.b); if (!i || /[.?!…]$/.test(v.b)) u.c = u.c[0].toLowerCase() + u.c.slice(1); }); return U; };
const coller = L => L.reduce((t, b) => t + (t && !/['-]$/.test(t) ? ' ' : '') + b, '');
/** W : mots affichés [{t, s : confiance, fixe}]. Rend, pour chaque mot, {t, sur, autres} ou null s'il n'y a rien à dire. */
export function voter(W, A, B) {
  const K = W.flatMap((w, i) => unites(w.t).map(u => ({ ...u, i }))), a = mots(A), b = mots(B), R = W.map(() => null); if (!K.length || !a.length || !b.length) return R;
  const [fa, ja] = face(K, a), [fb, jb] = face(K, b), n = K.length, perdu = K.map((_, i) => !fa[i] && !fb[i]), libre = Array(n).fill(false);
  for (let i = 0; i < n; i++) if (perdu[i]) { let j = i; while (j < n && perdu[j]) j++; for (let z = i; z < j; z++) libre[z] = j - i < RUN && W[K[z].i].s < SUPPR; i = j - 1; } // plusieurs mots de suite absents des relectures : on les garde
  const meme = (x, y) => x.length && x.length == y.length && x.every((u, i) => u.n == y[i].n), par = W.map(() => ({ L: [], A: [], B: [], change: false, sur: true, n: 0 }));
  K.forEach((u, i) => { const p = par[u.i]; p.n++; const x = fa[i], y = fb[i]; p.A.push(...ja[i].map(q => q.c), ...(x ? [x.c] : [])); p.B.push(...jb[i].map(q => q.c), ...(y ? [y.c] : []));
    const flou = W[u.i].s < SURE;
    if (flou && meme(ja[i], jb[i]) && !(i && K[i - 1].i != u.i && W[u.i].fixe)) { p.L.push(...jb[i].map(q => q.c)); p.change = true; }
    if (perdu[i]) { if (libre[i]) p.change = true; else { p.L.push(u.b); p.sur = false; } }
    else if (x && y && x.n == y.n) { if (x.n == u.n || !flou) p.L.push(u.b); else { p.L.push(y.c.length ? y.c : x.c); p.change = true; } }
    else { p.L.push(u.b); if (x?.n != u.n && y?.n != u.n) p.sur = false; } });
  W.forEach((w, i) => { const p = par[i]; if (!p.n || w.fixe) return; let t = w.t; if (p.change) { const fin = w.t.match(/[.,;:!?…»")]+$/)?.[0] || '', deb = w.t.match(/^[«"(]+/)?.[0] || ''; t = coller(p.L.map(nu)); if (t) { if (w.debut && /^\p{Lu}/u.test(nu(w.t))) t = t[0].toUpperCase() + t.slice(1); t = deb + t + fin; } } if (/(^|[\s«"(])[ldsmntcj]'[bcdfgjklmnpqrstvwxz]/i.test(t)) { t = w.t; p.sur = false; } // « l'métropole » : on ne tranche pas
    R[i] = { t, sur: p.sur, change: t !== w.t, autres: [...new Set([p.A, p.B].map(coller).filter(q => q && q.length < 40 && norme(q) != norme(t)))] }; });
  return R;
}
