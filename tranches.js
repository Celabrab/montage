// Un long son ne tient pas en mémoire d'un seul bloc. Ce fichier le découpe en tranches que le navigateur sait ouvrir l'une après l'autre : MP3, WAV et M4A (AAC).
const DUREE = 120, MARGE = 12; // 2 minutes par tranche, et quelques trames en plus au début, que l'on jette ensuite
const lire = async (f, a, b) => new DataView(await f.slice(a, b).arrayBuffer()), lettres = (v, o, n = 4) => String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset + o, n));
/** Rend { duree, nb, lire(i) → { fichier, a, b, debut } } ou null si le format n'est pas connu. a, b : début et fin utiles de la tranche, en secondes. */
export async function decouper(f) { try { const t = await lire(f, 0, 16); if (lettres(t, 0) == 'RIFF' && lettres(t, 8) == 'WAVE') return await wav(f); if (lettres(t, 4) == 'ftyp') return await mp4(f); return await mp3(f); } catch { return null; } }
function plan(n, dt, ouvrir) { // n unités de dt secondes
  const pas = Math.ceil(DUREE / dt), nb = Math.max(1, Math.ceil(n / pas)); return { duree: n * dt, nb, async lire(i) { const d = i * pas, a = Math.max(0, d - MARGE), e = Math.min(n, d + pas), z = Math.min(n, e + MARGE); return { fichier: await ouvrir(a, z), a: (d - a) * dt, b: (e - a) * dt, debut: d * dt }; } };
}
async function wav(f) {
  let o = 12, fmt = null; for (;;) { const h = await lire(f, o, o + 8); if (h.byteLength < 8) return null; const id = lettres(h, 0), n = h.getUint32(4, true);
    if (id == 'fmt ') fmt = new Uint8Array((await lire(f, o + 8, o + 8 + n)).buffer);
    if (id == 'data') { if (!fmt) return null; const v = new DataView(fmt.buffer), hz = v.getUint32(4, true), bloc = v.getUint16(12, true), U = 1024, N = Math.floor(Math.min(n || Infinity, f.size - o - 8) / bloc / U), base = o + 8;
      return plan(N, U / hz, async (a, z) => { const t = (z - a) * U * bloc, e = new DataView(new ArrayBuffer(28 + fmt.length)), w = (p, s) => [...s].forEach((c, i) => e.setUint8(p + i, c.charCodeAt(0))); w(0, 'RIFF'); e.setUint32(4, 20 + fmt.length + t, true); w(8, 'WAVEfmt '); e.setUint32(16, fmt.length, true); new Uint8Array(e.buffer).set(fmt, 20); w(20 + fmt.length, 'data'); e.setUint32(24 + fmt.length, t, true);
        return new Blob([e.buffer, f.slice(base + a * U * bloc, base + z * U * bloc)]).arrayBuffer(); }); }
    o += 8 + n + (n & 1); }
}
const DEBITS = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
async function mp3(f) {
  const x = new Uint8Array(await f.arrayBuffer()), T = []; let o = 0, hz = 0, ech = 0, perdu = 0;
  if (x[0] == 73 && x[1] == 68 && x[2] == 51) o = 10 + ((x[6] & 127) << 21 | (x[7] & 127) << 14 | (x[8] & 127) << 7 | x[9] & 127);
  const trame = o => { if (o + 4 > x.length || x[o] != 255 || (x[o + 1] & 0xE6) != 0xE2) return null; const v = x[o + 1] >> 3 & 3, d = x[o + 2] >> 4, s = x[o + 2] >> 2 & 3; if (v == 1 || !d || d == 15 || s == 3) return null; const h = [44100, 48000, 32000][s] / (v == 3 ? 1 : v == 2 ? 2 : 4), n = Math.floor((v == 3 ? 144 : 72) * DEBITS[v == 3 ? 0 : 1][d] * 1000 / h) + (x[o + 2] >> 1 & 1); return { n, h, e: v == 3 ? 1152 : 576 }; };
  while (o < x.length - 4) { const t = trame(o); if (!t || (hz && t.h != hz) || (!hz && !trame(o + t.n))) { o++; if (++perdu > 2e6 && T.length < 100) return null; continue; }
    if (!hz) { hz = t.h; ech = t.e; const s = String.fromCharCode(...x.subarray(o, o + 60)); if (/Xing|Info|VBRI/.test(s)) { o += t.n; continue; } } T.push(o); o += t.n; }
  if (T.length < 50) return null; T.push(Math.min(o, x.length)); return plan(T.length - 1, ech / hz, async (a, z) => x.slice(T[a], T[z]).buffer);
}
async function mp4(f) {
  let o = 0, m = null; while (o < f.size) { const h = await lire(f, o, o + 16); let n = h.getUint32(0); if (n == 1) n = Number(h.getBigUint64(8)); if (!n) n = f.size - o; if (n < 8) return null; if (lettres(h, 4) == 'moov') { m = await lire(f, o, o + n); break; } o += n; } if (!m) return null;
  const fils = (a, b) => { const L = []; for (let p = a; p + 8 <= b;) { const n = m.getUint32(p); if (n < 8) break; L.push({ t: lettres(m, p + 4), a: p + 8, b: p + n }); p += n; } return L; }, voir = (q, ...c) => { for (const t of c) { q = q && fils(q.a, q.b).find(x => x.t == t); } return q; };
  for (const piste of fils(8, m.byteLength).filter(x => x.t == 'trak')) { const M = voir(piste, 'mdia'), h = voir(M, 'hdlr'); if (!h || lettres(m, h.a + 8) != 'soun') continue; const S = voir(M, 'minf', 'stbl'), d = voir(S, 'stsd'); if (!d || lettres(m, d.a + 12) != 'mp4a') return null;
    let c = -1; for (let p = d.a + 16; p < d.b - 4; p++) if (lettres(m, p) == 'esds') { c = p + 8; break; } if (c < 0) return null; const pas = () => { let n = 0, b; do { b = m.getUint8(c++); n = n << 7 | b & 127; } while (b & 128); return n; };
    if (m.getUint8(c++) != 3) return null; pas(); c += 2; const fl = m.getUint8(c++); if (fl & 128) c += 2; if (fl & 64) c += m.getUint8(c) + 1; if (fl & 32) c += 2; if (m.getUint8(c++) != 4) return null; pas(); c += 13; if (m.getUint8(c++) != 5) return null; pas();
    const q = m.getUint16(c), type = q >> 11, fr = q >> 7 & 15, voies = q >> 3 & 15, HZ = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000][fr]; if (type != 2 || !HZ || !voies || voies > 2) return null;
    const z = voir(S, 'stsz'), k = voir(S, 'stsc'), co = voir(S, 'stco'), c8 = voir(S, 'co64'), fixe = m.getUint32(z.a + 4), N = m.getUint32(z.a + 8), O = new Float64Array(N), L = new Uint32Array(N), nk = m.getUint32(k.a + 4), nc = m.getUint32((co || c8).a + 4); let i = 0, e = 0;
    for (let g = 0; g < nc && i < N; g++) { while (e + 1 < nk && m.getUint32(k.a + 8 + 12 * (e + 1)) <= g + 1) e++; let p = co ? m.getUint32(co.a + 8 + 4 * g) : Number(m.getBigUint64(c8.a + 8 + 8 * g)); for (let r = m.getUint32(k.a + 12 + 12 * e); r-- && i < N; i++) { L[i] = fixe || m.getUint32(z.a + 12 + 4 * i); O[i] = p; p += L[i]; } } if (i < N) return null;
    return plan(N, 1024 / HZ, async (a, b) => { let t = 0; for (let j = a; j < b; j++) t += L[j] + 7; const s = new Uint8Array(t); let w = 0; // chaque trame reçoit un en-tête ADTS : le navigateur lit alors la tranche seule
      for (let j = a; j < b;) { let u = j + 1; while (u < b && O[u] == O[u - 1] + L[u - 1]) u++; const v = new Uint8Array(await f.slice(O[j], O[u - 1] + L[u - 1]).arrayBuffer()); let r = 0; for (; j < u; j++) { const n = L[j] + 7; s.set([255, 241, 64 | fr << 2 | voies >> 2, (voies & 3) << 6 | n >> 11, n >> 3 & 255, (n & 7) << 5 | 31, 252], w); s.set(v.subarray(r, r + L[j]), w + 7); r += L[j]; w += n; } } return s.buffer; }); }
  return null;
}
/** Le son gardé en 16 bits : deux fois moins de mémoire. slice() rend des valeurs entre -1 et 1. */
export class Son {
  constructor(n) { this.i = new Int16Array(n); this.length = n; }
  mettre(x, o) { const t = this.i, n = Math.min(x.length, t.length - o); for (let k = 0; k < n; k++) { const v = x[k] * 32768; t[o + k] = v > 32767 ? 32767 : v < -32768 ? -32768 : Math.round(v); } return this; }
  slice(a = 0, b = this.length) { const s = this.i.subarray(a, b), o = new Float32Array(s.length); for (let k = 0; k < o.length; k++) o[k] = s[k] / 32768; return o; }
}
