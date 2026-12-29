// Filtre de bruit. Plusieurs fils comme celui-ci travaillent en même temps, chacun sur un morceau du son.
import { DeepFilter } from './bruit.js';
const RETARD = 1440; // avance dont le filtre a besoin, retirée ensuite
let f; // réutilisé : les deux secondes d'avance de chaque tranche suffisent à le remettre dans le bain
async function nettoyer(module, x) {
  f ??= await DeepFilter.create({ wasmUrl: module }); const L = f.frameLength, y = new Float32Array(x.length + RETARD + L), t = new Float32Array(L);
  for (let i = 0; i < y.length - L; i += L) { t.fill(0); if (i < x.length) t.set(x.subarray(i, Math.min(x.length, i + L))); y.set(f.process(t), i); }
  return y.slice(RETARD, RETARD + x.length);
}
let module;
onmessage = async ({ data: m }) => { try { if (m.module) module = m.module; const r = await nettoyer(module, m.x); postMessage({ id: m.id, r }, [r.buffer]); } catch (e) { postMessage({ id: m.id, erreur: String(e && e.message || e) }); } };
