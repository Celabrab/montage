// Transcription en français seulement (70 Mo). Le son est lu par morceaux de 1,3 s : la mémoire n'augmente pas avec la durée.
import * as ort from './ort.wasm.min.mjs';
import { chargeur, confiance } from './charge.js';
const N = 512, NB = 80, T = 141, PAS = 128;
const TAILLES = [36000000, 34092599], TOTAL = 71052319;
let enc, dec, joi, mots;
const LX = [2, 2, 3, 4, 3, 2], DIM = [192, 256, 384, 512, 384, 256], TETE = [4, 4, 4, 8, 4, 4], GAUCHE = [256, 128, 64, 32, 64, 128], NOYAU = [31, 31, 15, 15, 15, 31];
async function ouvrir(fils, suivi, reserve) {
  const lire = await chargeur(TOTAL, suivi), e = new Uint8Array(TAILLES[0] + TAILLES[1]);
  await lire('leger/encodeur.0', e.subarray(0, TAILLES[0])); await lire('leger/encodeur.1', e.subarray(TAILLES[0]));
  const d = await lire('leger/decodeur.onnx'), j = await lire('leger/liaison.onnx'), t = new TextDecoder().decode(await lire('leger/tokens.txt'));
  postMessage({ suivi: 1, pret: true });
  ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href; ort.env.wasm.numThreads = fils;
  const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: !!reserve };
  enc = await ort.InferenceSession.create(e, o); dec = await ort.InferenceSession.create(d, o); joi = await ort.InferenceSession.create(j, o);
  mots = []; for (const l of t.split('\n')) { const i = l.lastIndexOf(' '); if (i >= 0) mots[+l.slice(i + 1)] = l.slice(0, i); }
}
// Spectre « fbank » de Kaldi : fenêtres de 25 ms toutes les 10 ms, 80 bandes.
const fen = Float32Array.from({ length: 400 }, (_, i) => Math.pow(.5 - .5 * Math.cos(2 * Math.PI * i / 399), .85));
const mel = f => 1127 * Math.log(1 + f / 700), filtres = [];
for (let b = 0, a = mel(20), d = (mel(7600) - a) / (NB + 1); b < NB; b++) { const g = a + b * d, c = g + d, h = c + d, p = []; for (let i = 0; i < N / 2; i++) { const m = mel(i * 16000 / N); if (m > g && m < h) p.push([i, m <= c ? (m - g) / d : (h - m) / d]); } filtres.push(p); }
const cs = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), sn = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N)), rev = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 0; b < 9; b++) r |= (i >> b & 1) << 8 - b; return r; });
const re = new Float64Array(N), im = new Float64Array(N), w = new Float64Array(400);
function trame(x, i, n, s, o) {
  let m = 0; for (let k = 0; k < 400; k++) { let p = i * 160 - 120 + k; if (p < 0) p = -p - 1; m += w[k] = p < n ? x[p] : 0; } m /= 400;
  for (let k = 0; k < 400; k++) w[k] -= m; for (let k = 399; k > 0; k--) w[k] -= .97 * w[k - 1]; w[0] -= .97 * w[0];
  re.fill(0); im.fill(0); for (let k = 0; k < 400; k++) re[rev[k]] = w[k] * fen[k];
  for (let L = 2; L <= N; L <<= 1) for (let a = 0, q = N / L; a < N; a += L) for (let k = 0; k < L / 2; k++) { const u = a + k, v = u + L / 2, c = cs[k * q], z = sn[k * q], r = re[v] * c - im[v] * z, y = re[v] * z + im[v] * c; re[v] = re[u] - r; im[v] = im[u] - y; re[u] += r; im[u] += y; }
  for (let b = 0; b < NB; b++) { let e = 0; for (const [k, g] of filtres[b]) e += g * (re[k] * re[k] + im[k] * im[k]); s[o + b] = Math.log(Math.max(e, 1.1920929e-7)); }
}
const vide = d => new ort.Tensor('float32', new Float32Array(d.reduce((a, b) => a * b, 1)), d);
function etats() {
  const e = {}; let k = 0;
  LX.forEach((n, i) => { for (let j = 0; j < n; j++, k++) { const g = GAUCHE[i], h = TETE[i], c = NOYAU[i] >> 1; e['cached_key_' + k] = vide([g, 1, 32 * h]); e['cached_nonlin_attn_' + k] = vide([1, 1, g, DIM[i] * 3 / 4]); e['cached_val1_' + k] = vide([g, 1, 12 * h]); e['cached_val2_' + k] = vide([g, 1, 12 * h]); e['cached_conv1_' + k] = vide([1, DIM[i], c]); e['cached_conv2_' + k] = vide([1, DIM[i], c]); } });
  e.embed_states = vide([1, 128, 3, 19]); e.processed_lens = new ort.Tensor('int64', BigInt64Array.of(0n), [1]); return e;
}
async function transcrire(x) {
  let E = etats(), prec = [0, 0], D = null; const tokens = [], temps = [], surs = [], total = Math.ceil(x.length / 160) + 60;
  for (let f0 = 0; f0 < total; f0 += PAS) {
    const X = new Float32Array(T * NB); for (let i = 0; i < T; i++) trame(x, f0 + i, x.length, X, i * NB);
    const r = await enc.run({ x: new ort.Tensor('float32', X, [1, T, NB]), ...E });
    for (const k in E) E[k] = r['new_' + k];
    const S = r.encoder_out, n = S.dims[1];
    for (let t = 0; t < n;) { // tous les instants d'un coup, puis on reprend après chaque morceau de mot trouvé
      D ??= (await dec.run({ y: new ort.Tensor('int64', BigInt64Array.from(prec.map(BigInt)), [1, 2]) })).decoder_out.data;
      const m = Math.min(LOT, n - t), d = new Float32Array(m * 512); for (let i = 0; i < m; i++) d.set(D, i * 512);
      const Y = (await joi.run({ encoder_out: new ort.Tensor('float32', S.data.slice(t * 512, (t + m) * 512), [m, 512]), decoder_out: new ort.Tensor('float32', d, [m, 512]) })).logit.data, v = Y.length / m;
      let i = 0; for (; i < m; i++) { const y = Y.subarray(i * v, i * v + v); let k = 0; for (let j = 1; j < v; j++) if (y[j] > y[k]) k = j;
        if (!k || k == 4) continue; // blanc
        tokens.push(mots[k]); temps.push(Math.max(0, f0 * .01 + (t + i) * .04 - RETARD)); surs.push(confiance(y, k, 1, v)); prec = [prec[1], k]; D = null; i++; break; }
      t += i;
    }
    postMessage({ suivi: Math.min(1, (f0 + PAS) / total), lecture: true });
  }
  return { tokens, temps, surs };
}
const LOT = 8, RETARD = .2; // ce moteur date les sons un peu tard
onmessage = async ({ data: m }) => { try {
  if (m.type === 'ouvrir') { let der = 0; await ouvrir(m.fils, (p, neuf) => { if (performance.now() - der > 200) { der = performance.now(); postMessage({ suivi: p, neuf }); } }, m.reserve); postMessage({ id: m.id, ok: true }); }
  else postMessage({ id: m.id, ...(await transcrire(m.pcm)) });
} catch (x) { postMessage({ id: m.id, erreur: String(x && x.message || x) }); } };
