// Transcription dans le navigateur, dans un fil à part : la page reste fluide.
import * as ort from './ort.wasm.min.mjs';
import { JsPreprocessor } from './mel.js';
let enc, dec, joi, mots, mel;
const VIDE = 8192;
async function ouvrir(m, fils) {
  ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href;
  ort.env.wasm.numThreads = fils;
  const o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false };
  enc = await ort.InferenceSession.create(m.encoder, { ...o, externalData: [{ path: 'encoder.int8.weights', data: m.poids }] });
  m.poids = null;
  dec = await ort.InferenceSession.create(m.decoder, o);
  joi = await ort.InferenceSession.create(m.joiner, o);
  mots = []; for (const l of m.tokens.split('\n')) { const i = l.lastIndexOf(' '); if (i > 0) mots[+l.slice(i + 1)] = l.slice(0, i); }
  mel = new JsPreprocessor({ nMels: 128 });
}
const max = (d, a, b) => { let k = a; for (let i = a + 1; i < b; i++) if (d[i] > d[k]) k = i; return k - a; };
async function transcrire(pcm) {
  const t0 = performance.now(), f = await mel.process(pcm), T = f.features.length / 128;
  const r = await enc.run({ audio_signal: new ort.Tensor('float32', f.features, [1, 128, T]), length: new ort.Tensor('int64', BigInt64Array.of(BigInt(f.length)), [1]) });
  const t1 = performance.now(), E = r.outputs.data, N = Number(r.encoded_lengths.data[0]), L = r.outputs.dims[2];
  let s1 = new ort.Tensor('float32', new Float32Array(1280), [2, 1, 640]), s2 = new ort.Tensor('float32', new Float32Array(1280), [2, 1, 640]), prec = VIDE, d = null;
  const tokens = [], temps = [], un = new ort.Tensor('int32', Int32Array.of(1), [1]);
  for (let t = 0, n = 0; t < N;) {
    if (!d) d = await dec.run({ targets: new ort.Tensor('int32', Int32Array.of(prec), [1, 1]), target_length: un, 'states.1': s1, 'onnx::Slice_3': s2 });
    const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) c[i] = E[i * L + t];
    const y = (await joi.run({ encoder_outputs: new ort.Tensor('float32', c, [1, 1024, 1]), decoder_outputs: d.outputs })).outputs.data;
    const k = max(y, 0, VIDE + 1), saut = max(y, VIDE + 1, y.length);
    if (k !== VIDE) { tokens.push(mots[k]); temps.push(t * 0.08); prec = k; s1 = d.states; s2 = d['162']; d = null; n++; }
    if (saut || k === VIDE || n >= 10) { t += saut || 1; n = 0; }
  }
  return { tokens, temps, ms: [t1 - t0, performance.now() - t1] };
}
// Modèle : gardé par le navigateur après le premier téléchargement, morceau par morceau.
const POIDS = 610897920, PART = 47000000, TOTAL = 671648101;
async function charger(suivi) {
  let cache = null; try { cache = await caches.open('rem-modele-1'); } catch {}
  let fait = 0;
  const lire = async (nom, cible) => {
    const u = new URL('modele/' + nom, import.meta.url).href;
    for (let essai = 0; ; essai++) try {
      let r = cache && await cache.match(u), neuf = !r;
      if (neuf) { r = await fetch(u); if (!r.ok) throw Error(r.status); }
      const n = +r.headers.get('content-length') || 0, morceaux = [], lecteur = r.body.getReader(); let recu = 0;
      for (;;) { const { done, value } = await lecteur.read(); if (done) break; morceaux.push(value); recu += value.length; suivi((fait + recu) / TOTAL, neuf); }
      if (n && !r.headers.get('content-encoding') && n !== recu) throw Error('coupure');
      const b = cible || new Uint8Array(recu); let o = 0; for (const m of morceaux) { b.set(m, o); o += m.length; }
      if (cible && recu !== cible.length) { if (cache) await cache.delete(u); throw Error('taille'); }
      if (neuf && cache) try { await cache.put(u, new Response(b.slice(), { headers: { 'content-length': String(recu) } })); } catch { cache = null; }
      fait += recu; return b;
    } catch (e) { if (essai > 3) throw Error('Le téléchargement s\'est arrêté. Vérifie ta connexion, puis réessaie : il reprendra où il en était.'); await new Promise(r => setTimeout(r, 1500)); }
  };
  const m = { encoder: await lire('encoder.int8.onnx'), decoder: await lire('decoder.int8.onnx'), joiner: await lire('joiner.int8.onnx'), tokens: new TextDecoder().decode(await lire('tokens.txt')), poids: new Uint8Array(POIDS) };
  for (let i = 0; i * PART < POIDS; i++) await lire('poids.' + String(i).padStart(2, '0'), m.poids.subarray(i * PART, Math.min(POIDS, (i + 1) * PART)));
  return m;
}
onmessage = async e => { const m = e.data; try {
  if (m.type === 'ouvrir') { let der = 0; const mod = await charger((p, neuf) => { if (performance.now() - der > 200) { der = performance.now(); postMessage({ suivi: p, neuf }); } }); postMessage({ suivi: 1, pret: true }); await ouvrir(mod, m.fils); postMessage({ id: m.id, ok: true }); }
  else postMessage({ id: m.id, ...(await transcrire(m.pcm)) });
} catch (x) { postMessage({ id: m.id, erreur: String(x && x.message || x) }); } };
