// Permet d'ouvrir la page sans Internet, et d'utiliser tous les cœurs de l'ordinateur pour transcrire.
const CACHE = 'rem-page-60';
const PAGE = ['./', 'app.js', 'son.js', 'filtre.js', 'table.js', 'leger.js', 'charge.js', 'garde.js', 'bande.js', 'prise.js', 'pile.js', 'roboto.woff2', 'rem.css', 'oswald.woff2', 'sens.js', 'accord.js', 'vote.js', 'dico.js', 'lieux.js', 'elus.js', 'contexte.js', 'voix.js', 'qui.js', 'tranches.js', 'fbank.js', 'expressions.js', 'dico.bin', 'relire.js', 'mel.js', 'bruit.js', 'mp3.mjs', 'wasm_exec.js', 'logo.png', 'moteur.wasm', 'df_bg.wasm', 'ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];
const iso = r => { if (!r || r.type === 'opaque' || r.status === 0) return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); };
oninstall = e => { skipWaiting(); };
onactivate = e => e.waitUntil(Promise.all([clients.claim(), caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('rem-page-') && n !== CACHE).map(n => caches.delete(n))))]));
onfetch = e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/modele/')) return;
  e.respondWith((async () => { const c = await caches.open(CACHE);
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok && r.status === 200) c.put(e.request, r.clone()); return iso(r); }
    catch (x) { const r = await c.match(e.request, { ignoreSearch: true }); if (r) return iso(r); throw x; } })());
};
onmessage = e => { if (e.data === 'garder') e.waitUntil(caches.open(CACHE).then(c => Promise.all(PAGE.map(p => c.match(p, { ignoreSearch: true }).then(r => r || c.add(p)))))); };
