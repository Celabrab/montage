// Qui parle : une empreinte par bout de parole, puis les empreintes proches sont réunies. Le son reste sur l'appareil.
import * as ort from './ort.wasm.min.mjs';
import { chargeur } from './charge.js';
import { trame } from './fbank.js';
const TAILLE = 29596979; let net = null;
async function ouvrir() { if (net) return; const lire = await chargeur(TAILLE, p => postMessage({ suivi: p })), e = await lire('voix/voix.onnx'); ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href; ort.env.wasm.numThreads = 1; net = await ort.InferenceSession.create(e, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false }); }
const unite = v => { let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1; return v.map(x => x / s); }, produit = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
export async function empreinte(x) {
  const T = Math.floor((x.length + 80) / 160), f = new Float32Array(T * 80); for (let i = 0; i < T; i++) trame(x, i, x.length, f, i * 80);
  for (let b = 0; b < 80; b++) { let m = 0; for (let i = 0; i < T; i++) m += f[i * 80 + b]; m /= T; for (let i = 0; i < T; i++) f[i * 80 + b] -= m; }
  return unite((await net.run({ [net.inputNames[0]]: new ort.Tensor('float32', f, [1, T, 80]) }))[net.outputNames[0]].data);
}
// Bouts de parole entre deux pauses, de 3,5 s au plus environ. E : niveau toutes les 20 ms.
function bouts(E) {
  const t = [...E].sort((a, b) => a - b), seuil = (t[t.length * .15 | 0] + t[t.length * .85 | 0]) / 2, S = [];
  for (let i = 0; i < E.length;) { if (E[i] <= seuil) { i++; continue; } let j = i, q = i; for (; j < E.length && j - q < 13; j++) if (E[j] > seuil) q = j;
    if (q - i >= 12) { const n = Math.max(1, Math.round((q - i) * .02 / 3.5)); for (let k = 0; k < n; k++) S.push({ a: (i + (q + 1 - i) * k / n) * .02, b: (i + (q + 1 - i) * (k + 1) / n) * .02 }); } i = j; }
  return S;
}
export function reunir(S, nb) {
  const centre = L => { const c = new Float32Array(S[0].e.length); for (const s of L) for (let i = 0; i < c.length; i++) c[i] += s.e[i] * (s.b - s.a); return unite(c); };
  // nb = 0 : on réunit tant que les voix se ressemblent assez, puis on garde celles qui parlent assez longtemps.
  const seul = !nb; nb ||= 1; const longs = S.filter(s => s.b - s.a > (seul ? .8 : 1.2)), base = longs.length >= nb ? longs : S, n = base.length, K = base.map(a => Float32Array.from(base, b => produit(a.e, b.e))), G = base.map((s, i) => [i]), vifs = new Set(G.keys()), voisin = new Int32Array(n);
  const chercher = i => { let m = -9, q = -1; for (const j of vifs) if (j != i && K[i][j] > m) { m = K[i][j]; q = j; } voisin[i] = q; }; if (n > nb) for (const i of vifs) chercher(i);
  while (vifs.size > nb) { let m = -9, a = 0; for (const i of vifs) if (K[i][voisin[i]] > m) { m = K[i][voisin[i]]; a = i; } if (seul && m < .45) break; const b = voisin[a];
    const p = G[a].length, q = G[b].length; for (const k of vifs) if (k != a && k != b) K[a][k] = K[k][a] = (K[a][k] * p + K[b][k] * q) / (p + q); G[a].push(...G[b]); vifs.delete(b);
    if (vifs.size > 1) { chercher(a); for (const k of vifs) if (k != a) { if (voisin[k] == a || voisin[k] == b) chercher(k); else if (K[k][a] > K[k][voisin[k]]) voisin[k] = a; } } }
  let C = [...vifs].map(i => centre(G[i].map(k => base[k])));
  if (seul) { const long = [...vifs].map(i => G[i].reduce((t, k) => t + base[k].b - base[k].a, 0)), min = Math.min(8, 3 + S.at(-1).b / 240), O = []; C.map((c, k) => k).sort((a, b) => long[b] - long[a]).forEach(k => { if (O.length && (long[k] < min || O.length > 14 || O.some(o => produit(o, C[k]) > .58))) return; O.push(C[k]); }); C = O; }
  for (let t = 0; t < 4; t++) { for (const s of S) s.v = C.reduce((m, c, k) => produit(c, s.e) > produit(C[m], s.e) ? k : m, 0); C = C.map((c, k) => { const L = S.filter(s => s.v == k); return L.length ? centre(L) : c; }); }
  const ordre = [...new Set(S.map(s => s.v))]; return S.map(s => { const N = C.map(c => produit(c, s.e)), m = N[s.v], autre = Math.max(-1, ...N.filter((x, k) => k != s.v)); return { a: s.a, b: s.b, v: ordre.indexOf(s.v), d: m < .3 || m - autre < .12, m, e: m - autre }; });
}
onmessage = async ({ data: m }) => { try { if (m.type == 'ouvrir') { await ouvrir(); return postMessage({ id: m.id, ok: true }); }
    if (m.type == 'bouts') { const S = bouts(m.E); if (!S.length) throw Error("Je n'entends pas de parole dans ce son."); return postMessage({ id: m.id, S }); }
    if (m.type == 'empreinte') return postMessage({ id: m.id, e: await empreinte(m.pcm) });
    postMessage({ id: m.id, tours: reunir(m.S, m.nb) }); } catch (x) { postMessage({ id: m.id, erreur: String(x && x.message || x) }); } };
