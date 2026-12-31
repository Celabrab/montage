// Le dessin du son en bas de l'écran : des barres, les passages gardés en jaune, et la tête de lecture.
export function pics(x, n) {
  const o = new Float32Array(n), pas = x.length / n; let max = 0;
  for (let k = 0; k < n; k++) { const a = Math.floor(k * pas), b = Math.floor((k + 1) * pas), s = Math.max(1, Math.floor((b - a) / 1500)); let q = 0, m = 0; for (let i = a; i < b; i += s) { q += x[i] * x[i]; m++; } o[k] = Math.sqrt(q / Math.max(1, m)); }
  const t = [...o].sort((a, b) => a - b); max = t[Math.floor(n * .96)] || 1; for (let k = 0; k < n; k++) o[k] = Math.min(1, Math.pow(o[k] / max, .8)); return o;
}
export const nbBarres = c => Math.max(20, Math.floor(c.clientWidth / 3));
// Les couleurs viennent de rem.css : le même dessin sert sur fond clair et sur fond sombre.
const teintes = c => { const s = getComputedStyle(c), v = n => s.getPropertyValue('--b-' + n).trim(); return { fond: v('fond'), garde: v('garde'), reste: v('reste'), tete: v('tete') }; };
export function dessiner(c, B, Z, tete, plein, traits = []) {
  const W = c.clientWidth, H = c.clientHeight, r = devicePixelRatio || 1; if (!W || !B) return; if (c.width != Math.round(W * r) || c.height != Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
  const T = c.teintes ||= teintes(c), g = c.getContext('2d'), n = B.length, p = W / n; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
  g.fillStyle = T.fond; for (const [a, b] of Z) g.fillRect(a * W, 0, Math.max(5, (b - a) * W), H);
  for (let k = 0; k < n; k++) { const m = (k + .5) / n, h = Math.max(3, B[k] * H * .84); g.fillStyle = plein || Z.some(([a, b]) => m >= a - .5 / n && m < b + .5 / n) ? T.garde : T.reste; if (plein && tete != null && m > tete) g.fillStyle = T.reste; g.fillRect(k * p, (H - h) / 2, p * .7, h); }
  g.fillStyle = T.garde; for (const t of traits) g.fillRect(t * W - 1, 0, 2, H);
  if (tete != null && !plein) { g.fillStyle = T.tete; g.fillRect(Math.min(W - 2, tete * W), 0, 2, H); }
}
