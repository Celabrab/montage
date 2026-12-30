// Seconde lecture du texte, en arrière-plan : un moteur français par fil (LinTO ou NVIDIA). Il rend le texte d'un court passage.
import * as ort from './ort.wasm.min.mjs';
import { JsPreprocessor } from './mel.js';
import { chargeur } from './charge.js';
const PART = 44000000, MODELES = { linto: { gros: 131652604, autres: [], total: 131663547 }, nvidia: { gros: 131320887, autres: ['decodeur', 'liaison'], total: 136695875 } }, VIDE = 1024;
let nom, gros, dec, joi, mots; const mel = new JsPreprocessor({ nMels: 80 });
async function ouvrir(n) {
  nom = n; const m = MODELES[n], lire = await chargeur(m.total, p => postMessage({ suivi: p })), e = new Uint8Array(m.gros);
  for (let i = 0; i * PART < m.gros; i++) await lire(`relecture/${n}.${i}`, e.subarray(i * PART, Math.min(m.gros, (i + 1) * PART)));
  const A = []; for (const a of m.autres) A.push(await lire(`relecture/${n}-${a}.onnx`));
  const t = new TextDecoder().decode(await lire('relecture/tokens.txt')); mots = []; for (const l of t.split('\n')) { const i = l.lastIndexOf(' '); if (i > 0) mots[+l.slice(i + 1)] = l.slice(0, i); }
  ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href; ort.env.wasm.numThreads = 1; // un seul cœur : la page reste fluide
  const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false };
  gros = await ort.InferenceSession.create(e, o); if (A.length) { dec = await ort.InferenceSession.create(A[0], o); joi = await ort.InferenceSession.create(A[1], o); }
}
const meilleur = (d, a, n) => { let k = 0; for (let i = 1; i < n; i++) if (d[a + i] > d[a + k]) k = i; return k; };
let euhs = [];
async function lire(pcm) {
  const f = await mel.process(pcm), T = f.features.length / 80, r = await gros.run({ audio_signal: new ort.Tensor('float32', f.features, [1, 80, T]), length: new ort.Tensor('int64', BigInt64Array.of(BigInt(f.length)), [1]) }), o = [];
  if (nom == 'linto') { const d = r.logprobs.data, v = r.logprobs.dims[2]; let av = VIDE; const q = []; for (let t = 0; t < r.logprobs.dims[1]; t++) { const k = meilleur(d, t * v, v); if (k != av && k != VIDE) { o.push(mots[k]); if (mots[k][0] == '▁' || !q.length) q.push({ m: mots[k], a: t * .08 }); else q.at(-1).m += mots[k]; } av = k; }
    euhs = q.map((w, i) => /^▁?(e+u+h+|h?e+u+h+)[.,…]?$/i.test(w.m) ? [w.a + .1, (q[i + 1] ? Math.min(q[i + 1].a, w.a + 1.5) : w.a + .5) + .1] : null).filter(Boolean); } // LinTO écrit les « euh », avec leur place
  else {
    const E = r.outputs.data, L = r.outputs.dims[2], N = Number(r.encoded_lengths.data[0]), un = new ort.Tensor('int32', Int32Array.of(1), [1]), zero = () => new ort.Tensor('float32', new Float32Array(640), [1, 1, 640]); let a = zero(), b = zero(), prec = VIDE, d = null;
    for (let t = 0; t < N; t++) { const c = new Float32Array(512); for (let i = 0; i < 512; i++) c[i] = E[i * L + t]; const enc = new ort.Tensor('float32', c, [1, 512, 1]);
      for (let n = 0; n < 10; n++) { d ??= await dec.run({ targets: new ort.Tensor('int32', Int32Array.of(prec), [1, 1]), target_length: un, 'states.1': a, 'onnx::LSTM_3': b });
        const y = (await joi.run({ encoder_outputs: enc, decoder_outputs: d.outputs })).outputs.data, k = meilleur(y, 0, y.length); if (k == VIDE) break; o.push(mots[k]); prec = k; a = d.states; b = d['74']; d = null; } }
  }
  return o.join('').replace(/▁/g, ' ').trim();
}
onmessage = async ({ data: m }) => { try { if (m.type == 'ouvrir') { await ouvrir(m.moteur); postMessage({ id: m.id, ok: true }); } else { const t = await lire(m.pcm); postMessage({ id: m.id, t, euhs }); } } catch (x) { postMessage({ id: m.id, erreur: String(x && x.message || x) }); } };
