// Deux moteurs écoutent le même son. Le précis (A) connaît 25 langues et part parfois en anglais, ou saute une phrase.
// Le léger (B) ne connaît que le français : il remplace ces passages, et ses désaccords signalent les mots douteux.
const EN = new Set('the of and to we is are this that for with you they at what who but by have has it be was were or from as our their there not will can do how when where which know month week years time thank thanks my your his her these those been about an so if hello yes'.split(' '));
export const norme = w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/’/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'|'$/g, '');
export function enMots(r, base) { // jetons du moteur → mots datés
  const o = []; r.tokens.forEach((t, i) => { const h = base + r.temps[i], neuf = t[0] == '▁' || t[0] == ' '; if (neuf || !o.length) o.push({ j: [], h: [], s: [], a: h, x: '' }); const m = o[o.length - 1]; m.j.push(t); m.h.push(h); m.s.push(r.surs[i]); m.x += t.replace(/^[▁ ]/, ''); });
  const k = []; for (const m of o) { m.n = norme(m.x); if (!m.n && k.length) { const d = k[k.length - 1]; d.j.push(...m.j); d.h.push(...m.h); d.s.push(...m.s); d.x += m.x; } else if (m.n) k.push(m); } return k;
}
// Alignement des deux textes, par fenêtre de temps : rend pour chaque mot de A son jumeau dans B, ou -1.
function aligner(A, B) {
  const L = 3, W = 60, n = A.length, m = B.length, deb = new Int32Array(n + 1); let q = 0; for (let i = 0; i < n; i++) { while (q < m && B[q].a < A[i].a - L) q++; deb[i] = q; } deb[n] = m;
  const T = Array.from({ length: n + 1 }, () => new Uint16Array(W + 1)), lire = (i, k) => { if (i >= n || k >= m) return 0; const d = k - deb[i]; return d < 0 ? T[i][0] : d > W ? 0 : T[i][d]; };
  const pareil = (i, k) => A[i].n == B[k].n && Math.abs(A[i].a - B[k].a) < L;
  for (let i = n - 1; i >= 0; i--) for (let k = Math.min(m - 1, deb[i] + W); k >= deb[i]; k--) T[i][k - deb[i]] = pareil(i, k) ? lire(i + 1, k + 1) + 1 : Math.max(lire(i + 1, k), lire(i, k + 1));
  const J = new Int32Array(n).fill(-1); for (let i = 0, k = 0; i < n && k < m;) { if (k < deb[i]) { k = deb[i]; continue; } if (k > deb[i] + W) { i++; continue; } if (pareil(i, k)) J[i++] = k++; else if (lire(i + 1, k) >= lire(i, k + 1)) i++; else k++; } return J;
}
export function accorder(A, B) {
  const J = aligner(A, B), mauvais = new Uint8Array(A.length); let anglais = 0, trous = 0;
  const juger = (a, b) => { const n = b - a, en = A.slice(a, b).filter(m => EN.has(m.n)).length; let ok = 0; for (let i = a; i < b; i++) if (J[i] >= 0) ok++; if (ok / n < .4 && (en >= 3 || en / n >= .2)) { mauvais.fill(1, a, b); anglais++; } };
  for (let i = 0, a = 0; i < A.length; i++) if (/[.?!…]$/.test(A[i].x) || i == A.length - 1 || i - a > 24 || A[i + 1].a - A[i].a > 2.5) { juger(a, i + 1); a = i + 1; }
  for (let i = 1; i + 1 < A.length; i++) if (!mauvais[i] && mauvais[i - 1]) { let j = i; while (j < A.length && !mauvais[j]) j++; if (j < A.length && j - i <= 5 && !A.slice(i, j).some((m, q) => J[i + q] >= 0 && m.n.length > 3)) mauvais.fill(1, i, j); } // un petit bout entre deux passages anglais
  const pris = new Set(); J.forEach((k, i) => { if (k >= 0 && Math.abs(A[i].a - B[k].a) < .8) pris.add(k); }); const o = [], prendre = (h0, h1) => { for (const m of B) if (m.a >= h0 && m.a < h1) o.push({ ...m, s: m.s.map(x => Math.min(x, .97)) }); };
  for (let i = 0; i < A.length;) {
    if (mauvais[i]) { let j = i; while (j < A.length && mauvais[j]) j++; prendre(i ? A[i - 1].a + .15 : -1, j < A.length ? A[j].a - .1 : 1e9); i = j; continue; }
    const m = A[i]; if (J[i] < 0 && !/\d/.test(m.n)) m.s = m.s.map(x => Math.min(x, .9)); else if (J[i] >= 0) m.s = m.s.map(x => Math.max(x, .96)); // d'accord : pas de doute
    o.push(m); i++;
    // phrase sautée par A : B a plusieurs mots là où A n'a rien
    const h0 = m.a, h1 = i < A.length ? A[i].a : 1e9, seuls = i < A.length && mauvais[i] ? [] : B.filter((x, k) => x.a > h0 + .3 && x.a < h1 - .15 && !pris.has(k));
    if (seuls.length >= 4 && h1 - h0 > 1.8) { o.push(...seuls); trous++; }
  }
  if (!A.length) o.push(...B);
  return { mots: o, anglais, trous };
}
export const jetons = (M, duree) => ({ debut: 0, fin: duree, avance: 0, tokens: M.flatMap(m => m.j.map((t, i) => (i ? t : '▁' + t.replace(/^[▁ ]/, '')).replace(/’/g, "'"))), temps: M.flatMap(m => m.h), surs: M.flatMap(m => m.s) });
