// Montage : volume, silences et MP3, dans un fil à part.
import './wasm_exec.js';
import { createMp3Encoder } from './mp3.mjs';
const pret = new Promise(async (ok, non) => { try {
  self.moteurPret = ok; const go = new Go();
  const r = await fetch(new URL('moteur.wasm' + self.location.search, import.meta.url));
  const { instance } = await WebAssembly.instantiate(await r.arrayBuffer(), go.importObject); go.run(instance);
} catch (e) { non(e); } });
const wav = x => { const b = new ArrayBuffer(44 + 4 * x.length), v = new DataView(b), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); v.setUint32(4, 36 + 4 * x.length, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, 48000, true); v.setUint32(28, 192000, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, 4 * x.length, true);
  const p = new Int16Array(b, 44); for (let i = 0; i < x.length; i++) p[2 * i] = p[2 * i + 1] = Math.round(Math.max(-1, Math.min(1, x[i])) * 32767); return b; };
async function mp3(x) {
  const e = await createMp3Encoder(); e.configure({ sampleRate: 48000, channels: 2, bitrate: 320 });
  const o = []; for (let i = 0; i < x.length; i += 48000) { const p = x.subarray(i, i + 48000); o.push(e.encode([p, p]).slice()); } o.push(e.finalize().slice());
  return new Blob(o, { type: 'audio/mpeg' });
}
onmessage = async ({ data: m }) => { try {
  await pret; const M = self.moteurREM; let r;
  if (m.type === 'ecouter') r = JSON.parse(M.ecouter(m.pcm, !!m.texte));
  else if (m.type === 'caler') r = M.caler(m.t);
  else if (m.type === 'phrases') r = JSON.parse(M.phrases(JSON.stringify(m.morceaux), m.fin !== false));
  else if (m.type === 'lexique') r = m.mots.map(t => M.lexique(t));
  else if (m.type === 'bornes') r = m.L.map(([a, b]) => [...M.bornes(a, b)]);
  else if (m.type === 'apprendre') M.apprendre(m.lignes);
  else if (m.type === 'lexiques') r = m.phrases.map(p => JSON.parse(M.lexiques(JSON.stringify(p))));
  else if (m.type === 'proposer') r = JSON.parse(M.proposer(m.duree, m.angle, m.nb || 3)) || [];
  else if (m.type === 'autour') r = JSON.parse(M.autour(m.duree, m.a, m.b)) || [];
  else if (m.type === 'monter') { const o = M.monter(m.bruts, m.nets, JSON.stringify(m.reglages)); r = { avant: wav(o.avant), apres: wav(o.apres), pcm: o.apres, lufs: o.lufs, duree: o.apres.length / 48000 }; }
  else if (m.type === 'joindre') { const t = 19200, L = m.L.filter(Boolean), x = new Float32Array(L.reduce((n, y) => n + y.length, 0) + t * (L.length - 1)); let o = 0; for (const y of L) { x.set(y, o); o += y.length + t; } r = { apres: wav(x), pcm: x, duree: x.length / 48000 }; } // 0,4 s de silence entre deux voix
  else if (m.type === 'mp3') r = await mp3(m.x);
  postMessage({ id: m.id, r });
} catch (e) { postMessage({ id: m.id, erreur: String(e && e.message || e) }); } };
