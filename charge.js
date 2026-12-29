// Télécharge les fichiers d'un modèle et les garde dans le navigateur. Une coupure reprend au fichier en cours.
export async function chargeur(total, suivi) {
  let cache = null; try { cache = await caches.open('rem-modele-1'); } catch {}
  let fait = 0;
  return async (nom, cible) => {
    const u = new URL('modele/' + nom, import.meta.url).href;
    for (let essai = 0; ; essai++) try {
      let r = cache && await cache.match(u), neuf = !r;
      if (neuf) { r = await fetch(u); if (!r.ok) throw Error(r.status); }
      const n = +r.headers.get('content-length') || 0, morceaux = [], lecteur = r.body.getReader(); let recu = 0;
      for (;;) { const { done, value } = await lecteur.read(); if (done) break; morceaux.push(value); recu += value.length; suivi((fait + recu) / total, neuf); }
      if (n && !r.headers.get('content-encoding') && n !== recu) throw Error('coupure');
      if (cible && recu !== cible.length) { if (cache) await cache.delete(u); throw Error('taille'); }
      const b = cible || new Uint8Array(recu); let o = 0; for (const m of morceaux) { b.set(m, o); o += m.length; }
      if (neuf && cache) try { await cache.put(u, new Response(b.slice(), { headers: { 'content-length': String(recu) } })); } catch { cache = null; }
      fait += recu; return b;
    } catch (e) { if (essai > 3) throw Error('Le téléchargement s\'est arrêté. Vérifie ta connexion, puis réessaie : il reprendra où il en était.'); await new Promise(r => setTimeout(r, 1500)); }
  };
}
// Confiance du moteur dans son choix, entre 0 et 1.
export function confiance(y, k, a, b) { let s = 0; for (let i = a; i < b; i++) s += Math.exp(y[i] - y[k]); return 1 / s; }
