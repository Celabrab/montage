// Jetons du moteur de transcription → mots datés, puis format attendu par le moteur de montage.
export const norme = w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/’/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'|'$/g, '');
export function enMots(r, base) {
  const o = []; r.tokens.forEach((t, i) => { const h = base + r.temps[i], neuf = t[0] == '▁' || t[0] == ' '; if (neuf || !o.length) o.push({ j: [], h: [], s: [], a: h, x: '' }); const m = o[o.length - 1]; m.j.push(t); m.h.push(h); m.s.push(r.surs[i]); m.x += t.replace(/^[▁ ]/, ''); });
  const k = []; for (const m of o) { m.n = norme(m.x); if (!m.n && k.length) { const d = k[k.length - 1]; d.j.push(...m.j); d.h.push(...m.h); d.s.push(...m.s); d.x += m.x; } else if (m.n) k.push(m); } return k;
}
export const jetons = (M, duree) => ({ debut: 0, fin: duree, avance: 0, tokens: M.flatMap(m => m.j.map((t, i) => (i ? t : '▁' + t.replace(/^[▁ ]/, '')).replace(/’/g, "'"))), temps: M.flatMap(m => m.h), surs: M.flatMap(m => m.s) });
