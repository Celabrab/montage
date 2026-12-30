// Cherche un passage par le sens : chaque bout de texte devient une suite de nombres, et les textes proches ont des nombres proches. Tout reste sur l'appareil.
import * as ort from './ort.wasm.min.mjs';
import { chargeur } from './charge.js';
const E5 = 118308185, MOTS = 3831358; let net = null, table = null, scores = null, plusLong = 0, inconnu = 0;
async function ouvrir(fils) {
  if (net) return; const lire = await chargeur(E5 + MOTS, (p, neuf) => postMessage({ suivi: p, neuf })), v = await lire('sens/mots.bin'), n = new DataView(v.buffer, v.byteOffset).getUint32(0, true);
  scores = new Float32Array(v.slice(4, 4 + 4 * n).buffer); table = new Map(); new TextDecoder().decode(v.subarray(4 + 4 * n)).split('\n').forEach((m, i) => { if (i > 3) { table.set(m, i); if (m.length > plusLong) plusLong = m.length; } });
  inconnu = scores.reduce((a, b) => Math.min(a, b), 0) - 10; const b = new Uint8Array(E5), m = Math.floor(E5 / 2); await lire('sens/e5.0', b.subarray(0, m)); await lire('sens/e5.1', b.subarray(m));
  ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href; ort.env.wasm.numThreads = fils || 1; net = await ort.InferenceSession.create(b, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false });
}
// Découpe un texte en morceaux connus du modèle, en prenant la suite la plus probable.
export function couper(t) {
  const s = '▁' + t.normalize('NFKC').replace(/\s+/g, ' ').trim().replace(/ /g, '▁'), N = s.length, S = new Float64Array(N + 1).fill(-Infinity), D = new Int32Array(N + 1), I = new Int32Array(N + 1); S[0] = 0;
  for (let i = 0; i < N; i++) { if (S[i] == -Infinity) continue; for (let l = 1; l <= plusLong && i + l <= N; l++) { const k = table.get(s.slice(i, i + l)); if (k == null) continue; const v = S[i] + scores[k]; if (v > S[i + l]) { S[i + l] = v; D[i + l] = i; I[i + l] = k; } }
    if (S[i] + inconnu > S[i + 1]) { S[i + 1] = S[i] + inconnu; D[i + 1] = i; I[i + 1] = 3; } }
  const o = []; for (let i = N; i > 0; i = D[i]) if (I[i] != 3 || o.at(-1) != 3) o.push(I[i]); return [0, ...o.reverse().slice(0, 510), 2];
}
async function empreinte(t) {
  const q = couper(t), n = q.length, T = f => new ort.Tensor('int64', BigInt64Array.from(q, f), [1, n]), tout = { input_ids: T(BigInt), attention_mask: T(() => 1n), token_type_ids: T(() => 0n) }, d = {}; for (const k of net.inputNames) d[k] = tout[k];
  const h = (await net.run(d))[net.outputNames[0]].data, c = h.length / n, e = new Float32Array(c); for (let i = 0; i < h.length; i++) e[i % c] += h[i]; let s = 0; for (const x of e) s += x * x; s = Math.sqrt(s) || 1; return e.map(x => x / s);
}
onmessage = async ({ data: m }) => { try {
  if (m.type == 'ouvrir') { await ouvrir(m.fils); return postMessage({ id: m.id, ok: true }); }
  if (m.type == 'couper') return postMessage({ id: m.id, r: m.textes.map(couper) });
  postMessage({ id: m.id, e: await empreinte(m.texte) });
} catch (e) { postMessage({ id: m.id, erreur: e.message || String(e) }); } };
