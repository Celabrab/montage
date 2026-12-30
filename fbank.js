const N = 512, NB = 80;
// Spectre « fbank » de Kaldi : fenêtres de 25 ms toutes les 10 ms, 80 bandes.
const fen = Float32Array.from({ length: 400 }, (_, i) => Math.pow(.5 - .5 * Math.cos(2 * Math.PI * i / 399), .85));
const mel = f => 1127 * Math.log(1 + f / 700), filtres = [];
for (let b = 0, a = mel(20), d = (mel(7600) - a) / (NB + 1); b < NB; b++) { const g = a + b * d, c = g + d, h = c + d, p = []; for (let i = 0; i < N / 2; i++) { const m = mel(i * 16000 / N); if (m > g && m < h) p.push([i, m <= c ? (m - g) / d : (h - m) / d]); } filtres.push(p); }
const cs = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), sn = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N)), rev = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 0; b < 9; b++) r |= (i >> b & 1) << 8 - b; return r; });
const re = new Float64Array(N), im = new Float64Array(N), w = new Float64Array(400);
export function trame(x, i, n, s, o) {
  let m = 0; for (let k = 0; k < 400; k++) { let p = i * 160 - 120 + k; if (p < 0) p = -p - 1; m += w[k] = p < n ? x[p] : 0; } m /= 400;
  for (let k = 0; k < 400; k++) w[k] -= m; for (let k = 399; k > 0; k--) w[k] -= .97 * w[k - 1]; w[0] -= .97 * w[0];
  re.fill(0); im.fill(0); for (let k = 0; k < 400; k++) re[rev[k]] = w[k] * fen[k];
  for (let L = 2; L <= N; L <<= 1) for (let a = 0, q = N / L; a < N; a += L) for (let k = 0; k < L / 2; k++) { const u = a + k, v = u + L / 2, c = cs[k * q], z = sn[k * q], r = re[v] * c - im[v] * z, y = re[v] * z + im[v] * c; re[v] = re[u] - r; im[v] = im[u] - y; re[u] += r; im[u] += y; }
  for (let b = 0; b < NB; b++) { let e = 0; for (const [k, g] of filtres[b]) e += g * (re[k] * re[k] + im[k] * im[k]); s[o + b] = Math.log(Math.max(e, 1.1920929e-7)); }
}
