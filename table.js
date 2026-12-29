// Table de montage : dessin du son, zoom, sélection, coupes, morceaux dans l'ordre voulu. Le son d'origine n'est jamais modifié.
const SR = 48000, PAS = 240, GROS = 16, $ = i => document.getElementById(i), REGLE = 22;
const borne = (x, a, b) => Math.max(a, Math.min(b, x));
export const heure = s => Math.floor(Math.max(0, s) / 60) + ':' + (Math.max(0, s) % 60).toFixed(1).padStart(4, '0').replace('.', ',').replace(/^60,0$/, '59,9');
const long = s => s < 59.95 ? s.toFixed(1).replace('.', ',') + ' s' : Math.floor(Math.round(s) / 60) + ' min ' + String(Math.round(s) % 60).padStart(2, '0');

export function creerTable({ audio, changer, caler, ecouter, couper, msg }) {
  let X = null, D = 0, mots = [], fins = null, gros = null, gain = 1, G = [], tete = 0, sel = null, v = [0, 1], passe = [], futur = [], rang = -1, actif = false, enLecture = false;
  const toile = $('onde'), carte = $('carte'), large = () => toile.clientWidth || 1, px = t => (t - v[0]) / (v[1] - v[0]) * large(), tps = x => v[0] + x / large() * (v[1] - v[0]);

  // ---------- dessin ----------
  function cretes() {
    const n = Math.ceil(X.length / PAS), m = Math.ceil(n / GROS); fins = new Float32Array(2 * n); gros = new Float32Array(2 * m); let h = .01;
    for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let k = i * PAS, z = Math.min(X.length, k + PAS); k < z; k += 2) { const y = X[k]; if (y < a) a = y; else if (y > b) b = y; } fins[2 * i] = a; fins[2 * i + 1] = b; const j = i / GROS | 0; if (a < gros[2 * j]) gros[2 * j] = a; if (b > gros[2 * j + 1]) gros[2 * j + 1] = b; }
    const q = Array.from({ length: m }, (_, j) => Math.max(-gros[2 * j], gros[2 * j + 1])).sort((a, b) => a - b); h = Math.max(h, q[Math.floor(.98 * (m - 1))]); gain = 1 / h;
  }
  function extremes(a, b) { // plus bas et plus haut entre deux temps
    let i = a * SR, j = b * SR, T = null, p = 1; if (j - i >= PAS * GROS) { T = gros; p = PAS * GROS; } else if (j - i >= PAS) { T = fins; p = PAS; }
    let lo = 0, hi = 0; i = Math.max(0, Math.floor(i / p)); j = Math.max(i + 1, Math.ceil(j / p)); if (T) for (; i < j && 2 * i < T.length; i++) { if (T[2 * i] < lo) lo = T[2 * i]; if (T[2 * i + 1] > hi) hi = T[2 * i + 1]; } else for (; i < j && i < X.length; i++) { if (X[i] < lo) lo = X[i]; if (X[i] > hi) hi = X[i]; } return [lo, hi];
  }
  const forme = y => Math.sign(y) * Math.min(1, Math.pow(Math.abs(y) * gain, .7));
  function preparerToile(c) { const r = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W) return null; if (c.width != Math.round(W * r) || c.height != Math.round(H * r)) { c.width = Math.round(W * r); c.height = Math.round(H * r); } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); return [g, W, H]; }
  function onde(g, W, haut, H, a, b, clair) { const mi = haut + H / 2, w = (b - a) / W, garde = new Uint8Array(W); for (const p of G) garde.fill(1, borne(Math.floor((p.a - a) / w), 0, W), borne(Math.ceil((p.b - a) / w), 0, W)); for (let x = 0; x < W; x++) { const [lo, hi] = extremes(a + x * w, a + (x + 1) * w), y0 = mi - forme(hi) * H / 2, y1 = mi - forme(lo) * H / 2; g.fillStyle = garde[x] ? '#175a96' : clair; g.fillRect(x, y0, 1, Math.max(1, y1 - y0)); } }
  function dessiner() {
    if (!actif || !X) return; const t = preparerToile(toile); if (!t) return; const [g, W, H] = t, bas = mots.length ? 24 : 6, h = H - REGLE - bas; g.font = '12px Roboto, "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
    g.fillStyle = '#fbe3a6'; for (const p of G) if (p.b > v[0] && p.a < v[1]) g.fillRect(px(p.a), REGLE, px(p.b) - px(p.a), H - REGLE);
    onde(g, W, REGLE + 4, h - 8, v[0], v[1], '#b4c6d6');
    // règle
    const L = v[1] - v[0], pas = [.05, .1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(s => s / L * W > 62) || 1200; g.fillStyle = '#5b6b7a'; for (let s = Math.ceil(v[0] / pas) * pas; s < v[1]; s += pas) { const x = px(s); g.fillRect(x, REGLE - 6, 1, 6); g.fillText(pas < 1 ? Math.floor(s / 60 + 1e-6) + ':' + (s % 60).toFixed(pas < .1 ? 2 : 1).padStart(pas < .1 ? 5 : 4, '0').replace('.', ',') : Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0'), x + 4, 9); }
    // morceaux : bords et numéros
    G.forEach((p, i) => { for (const [q, s] of [[p.a, 1], [p.b, -1]]) { const x = px(q); if (x < -9 || x > W + 9) continue; g.fillStyle = '#0f4678'; g.fillRect(x - 1, REGLE, 2, H - REGLE); g.fillRect(s > 0 ? x : x - 7, REGLE + h / 2 - 13, 7, 26); } if (G.length > 1) { const x = Math.max(2, px(p.a) + 3), z = px(p.b); if (z - x > 22 && x < W) { g.fillStyle = '#175a96'; g.fillRect(x, REGLE + 2, 20, 18); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(i + 1, x + 10, REGLE + 11.5); g.textAlign = 'left'; } } });
    // mots, dès qu'ils ont la place de s'écrire
    if (mots.length) { let i = 0, j = mots.length; while (i < j) { const m = i + j >> 1; mots[m].b < v[0] ? i = m + 1 : j = m; } let libre = -9; g.fillStyle = '#2d3a46'; for (; i < mots.length && mots[i].a < v[1]; i++) { const x = Math.max(2, px(mots[i].a) + 2), l = g.measureText(mots[i].t).width; if (x < libre || L > 40) continue; g.fillText(mots[i].t, x, H - 11); libre = x + l + 7; } }
    if (sel) { const a = px(sel[0]), b = px(sel[1]); g.fillStyle = 'rgba(23,90,150,.22)'; g.fillRect(a, REGLE, b - a, H - REGLE); g.fillStyle = '#175a96'; for (const x of [a, b]) { g.fillRect(x - 1, 0, 2, H); g.beginPath(); g.arc(x, H - 9, 8, 0, 7); g.fill(); } }
    const x = px(tete); if (x >= -2 && x <= W + 2) { g.fillStyle = '#c2452d'; g.fillRect(x - 1, 0, 2, H); g.beginPath(); g.moveTo(x - 7, 0); g.lineTo(x + 7, 0); g.lineTo(x, 10); g.fill(); }
    // vue d'ensemble
    const c = preparerToile(carte); if (c) { const [g, W, H] = c, k = s => s / D * W; g.fillStyle = '#fbe3a6'; for (const p of G) g.fillRect(k(p.a), 0, k(p.b) - k(p.a), H); onde(g, W, 2, H - 4, 0, D, '#b4c6d6'); if (sel) { g.fillStyle = 'rgba(23,90,150,.3)'; g.fillRect(k(sel[0]), 0, Math.max(2, k(sel[1]) - k(sel[0])), H); } g.fillStyle = 'rgba(255,255,255,.62)'; g.fillRect(0, 0, k(v[0]), H); g.fillRect(k(v[1]), 0, W, H); g.strokeStyle = '#175a96'; g.lineWidth = 2; g.strokeRect(k(v[0]) + 1, 1, Math.max(5, k(v[1]) - k(v[0]) - 2), H - 2); g.fillStyle = '#c2452d'; g.fillRect(k(tete) - 1, 0, 2, H); }
  }
  let prevu = 0; const redessiner = () => { if (!prevu) prevu = requestAnimationFrame(() => { prevu = 0; dessiner(); }); };
  function infos() {
    $('t-tete').textContent = heure(tete); $('t-sel').textContent = sel ? `Sélection : de ${heure(sel[0])} à ${heure(sel[1])}, ${long(sel[1] - sel[0])}` : 'Aucune sélection : glisse sur le dessin pour en faire une.';
    const garde = sel && G.some(p => Math.min(p.b, sel[1]) - Math.max(p.a, sel[0]) > .01), plein = sel && couvert(sel) ; $('t-oter').disabled = !garde; $('t-seul').disabled = $('t-ecsel').disabled = $('t-vsel').disabled = !sel; $('t-remettre').disabled = !sel || plein; $('t-fins').hidden = !sel; $('t-annuler').disabled = !passe.length; $('t-retablir').disabled = !futur.length; $('t-lire').textContent = enLecture && !audio.paused ? 'Pause' : 'Écouter le montage'; $('t-couper').disabled = !G.some(p => tete > p.a + .02 && tete < p.b - .02);
  }
  const couvert = ([a, b]) => { let t = a; for (const p of [...G].sort((x, y) => x.a - y.a)) if (p.a <= t + .01 && p.b > t) t = p.b; return t >= b - .01; };
  function morceaux() {
    const l = $('t-liste'); l.textContent = ''; $('t-nb').textContent = !G.length ? 'Ton montage est vide' : G.length == 1 ? 'Ton montage : un seul morceau' : `Ton montage : ${G.length} morceaux, joués dans cet ordre`;
    const e = (t, x, f, c) => { const n = document.createElement(t); n.textContent = x; if (f) n.onclick = ev => { ev.stopPropagation(); f(n); n.blur(); }; if (c) n.className = c; return n; };
    G.slice(0, 200).forEach((p, i) => { const r = e('div', '', () => { sel = [p.a, p.b]; tete = p.a; cadrer(p.a, p.b); tout(); }, 'mc'), s = e('span', ''), M = mots.filter(m => (m.a + m.b) / 2 > p.a && (m.a + m.b) / 2 < p.b); s.append(e('b', `${i + 1}. `), `de ${heure(p.a)} à ${heure(p.b)}, ${long(p.b - p.a)}`); if (M.length) s.append(e('small', M.slice(0, 9).map(m => m.t).join(' ') + (M.length > 9 ? '…' : '')));
      const h = e('button', '↑', () => deplacer(i, -1)), d = e('button', '↓', () => deplacer(i, 1)); h.title = 'Jouer ce morceau plus tôt'; d.title = 'Jouer ce morceau plus tard'; h.setAttribute('aria-label', h.title); d.setAttribute('aria-label', d.title); h.disabled = !i; d.disabled = i == G.length - 1; r.append(s, e('button', 'Écouter', b => { arreter(); ecouter(p.a, p.b, b); }), h, d, e('button', 'Enlever', () => faire(() => { G.splice(i, 1); }))); l.append(r); });
  }
  function tout() { infos(); redessiner(); }

  // ---------- actions ----------
  const photo = () => JSON.stringify(G);
  function faire(f) { const a = photo(); f(); if (photo() == a) return; passe.push(a); if (passe.length > 200) passe.shift(); futur = []; fini(); }
  function fini() { arreter(); morceaux(); tout(); changer(); }
  function revenir(de, vers) { if (!de.length) return; vers.push(photo()); G = JSON.parse(de.pop()); fini(); }
  function deplacer(i, s) { faire(() => { const [p] = G.splice(i, 1); G.splice(i + s, 0, p); }); }
  function retirer(a, b) { G = G.flatMap(p => p.b <= a || p.a >= b ? [p] : [{ a: p.a, b: a }, { a: b, b: p.b }].filter(q => q.b - q.a > .02)); }
  const A = {
    lire() { if (enLecture && !audio.paused) return arreter(); couper(); if (tete >= D - .05) tete = 0; let i = G.findIndex(p => tete >= p.a - .001 && tete < p.b - .03); if (i < 0 && G.length) { const s = G.map((p, k) => [p.a, k]).filter(q => q[0] >= tete).sort((x, y) => x[0] - y[0])[0]; i = s ? s[1] : 0; tete = G[i].a; } rang = i; enLecture = true; audio.currentTime = tete; audio.play().catch(() => {}); tout(); },
    ecsel() { if (!sel) return; const joue = !audio.paused; arreter(); if (!joue) ecouter(sel[0], sel[1], $('t-ecsel')); },
    couper() { const i = G.findIndex(p => tete > p.a + .02 && tete < p.b - .02); if (i < 0) return msg('Place d\'abord le trait rouge dans une partie jaune.'); const t = tete; faire(() => G.splice(i, 1, { a: G[i].a, b: t }, { a: t, b: G[i].b })); },
    oter() { if (!sel) return msg('Glisse sur le dessin pour choisir ce que tu veux enlever.'); const s = sel; faire(() => retirer(...s)); sel = null; tout(); },
    seul() { if (!sel) return msg('Glisse sur le dessin pour choisir ce que tu veux garder.'); const [a, b] = sel; faire(() => { const g = G.map(p => ({ a: Math.max(a, p.a), b: Math.min(b, p.b) })).filter(p => p.b - p.a > .02); G = g.length && couvert(sel) ? g : [{ a, b }]; }); sel = null; tout(); },
    remettre() { if (!sel || couvert(sel)) return; let [a, b] = sel; faire(() => { retirer(a, b); let i = -1, m = -1; G.forEach((p, k) => { if (p.b <= a + .03 && p.b > m) { m = p.b; i = k; } }); const n = { a, b }; if (i >= 0 && a - G[i].b < .03) { n.a = G[i].a; G.splice(i, 1); i--; } if (G[i + 1] && Math.abs(G[i + 1].a - b) < .03) { n.b = G[i + 1].b; G.splice(i + 1, 1); } G.splice(i + 1, 0, n); }); sel = null; tout(); },
    annuler: () => revenir(passe, futur), retablir: () => revenir(futur, passe),
    plus: () => zoomer(.5), moins: () => zoomer(2), tout: () => { v = [0, D]; tout(); }, vsel: () => { if (sel) { cadrer(...sel); tout(); } },
    debut: () => { sel = [tete, sel && sel[1] > tete + .05 ? sel[1] : Math.min(D, tete + 1)]; tout(); }, fin: () => { sel = [sel && sel[0] < tete - .05 ? sel[0] : Math.max(0, tete - 1), tete]; tout(); },
    aide: () => { $('t-aide').open = !$('t-aide').open; if ($('t-aide').open) $('t-aide').scrollIntoView({ block: 'nearest' }); }, rien: () => { sel = null; tout(); }, integral: () => { sel = [0, D]; tout(); },
  };
  function arreter() { if (enLecture) { enLecture = false; rang = -1; } couper(); infos(); }
  function vueDe(a, L) { L = borne(L, Math.min(.3, D), D); a = borne(a, 0, D - L); v = [a, a + L]; }
  function zoomer(k, x) { const c = x ?? (tete >= v[0] && tete <= v[1] ? tete : (v[0] + v[1]) / 2), r = (c - v[0]) / (v[1] - v[0]), L = borne((v[1] - v[0]) * k, Math.min(.3, D), D); vueDe(c - r * L, L); tout(); }
  function cadrer(a, b) { const m = Math.max(.15, (b - a) * .12); vueDe(a - m, b - a + 2 * m); }
  function voir(t) { if (t < v[0] || t > v[1]) vueDe(t - (v[1] - v[0]) * .1, v[1] - v[0]); }
  function aller(t) { arreter(); tete = borne(t, 0, D); voir(tete); tout(); }
  function tic(t) { // pendant l'écoute
    tete = t; if (enLecture && rang >= 0) { const p = G[rang]; if (!p || t >= p.b - .008) { const n = G[++rang]; if (!n) { tete = p ? p.b : t; arreter(); return tout(); } if (!p || Math.abs(n.a - p.b) > .005) { audio.currentTime = n.a; tete = n.a; } } }
    if (doigts.size == 0 && (tete > v[1] || tete < v[0])) vueDe(tete - (v[1] - v[0]) * .05, v[1] - v[0]); $('t-tete').textContent = heure(tete); dessiner();
  }

  // ---------- souris et doigts ----------
  const doigts = new Map(); let geste = null, dernier = 0;
  const ou = e => borne(e.clientX - toile.getBoundingClientRect().left, -60, large() + 60);
  function bord(x, y, tol) { if (sel) for (const k of [0, 1]) if (Math.abs(px(sel[k]) - x) < tol + 3) return { t: 'sel', k }; if (y > REGLE) { let o = null, m = tol; G.forEach((p, i) => { for (const c of ['a', 'b']) { const d = Math.abs(px(p[c]) - x); if (d < m) { m = d; o = { t: 'piece', i, c }; } } }); return o; } return null; }
  toile.onpointerdown = e => { if (e.button > 0) return; toile.setPointerCapture(e.pointerId); const x = ou(e); doigts.set(e.pointerId, x); if (doigts.size == 2) { const [a, b] = [...doigts.values()]; geste = { t: 'pince', d: Math.max(20, Math.abs(a - b)), v: v.slice(), c: tps((a + b) / 2) }; return; }
    const b = bord(x, e.clientY - toile.getBoundingClientRect().top, e.pointerType == 'mouse' ? 6 : 15); geste = b ? { ...b, avant: photo(), x } : { t: 'clic', x, h: tps(x) }; e.preventDefault(); };
  toile.onpointermove = e => { const x = ou(e);
    if (!doigts.has(e.pointerId)) { toile.style.cursor = bord(x, e.clientY - toile.getBoundingClientRect().top, 6) ? 'ew-resize' : 'text'; return; } doigts.set(e.pointerId, x); if (!geste) return;
    if (geste.t == 'pince') { const [a, b] = [...doigts.values()], L = borne((geste.v[1] - geste.v[0]) * geste.d / Math.max(20, Math.abs(a - b)), Math.min(.3, D), D); vueDe(geste.c - (a + b) / 2 / large() * L, L); return tout(); }
    if (x < 0 || x > large()) vueDe(v[0] + (x < 0 ? x : x - large()) / large() * (v[1] - v[0]) * .25, v[1] - v[0]); const t = borne(tps(x), 0, D);
    if (geste.t == 'clic' && Math.abs(x - geste.x) > 4) { geste.t = 'neuf'; arreter(); }
    if (geste.t == 'neuf') sel = [Math.min(geste.h, t), Math.max(geste.h, t)];
    if (geste.t == 'sel') { sel[geste.k] = t; if (sel[0] > sel[1]) { sel.reverse(); geste.k ^= 1; } geste.bouge = true; }
    if (geste.t == 'piece' && (geste.bouge || Math.abs(x - geste.x) > 3)) { geste.bouge = true; const p = G[geste.i]; let a = 0, b = D; for (const q of G) if (q != p) { if (q.b <= p.a + .001) a = Math.max(a, q.b); if (q.a >= p.b - .001) b = Math.min(b, q.a); } p[geste.c] = geste.c == 'a' ? borne(t, a, p.b - .05) : borne(t, p.a + .05, b); }
    tout(); };
  toile.onpointerup = toile.onpointercancel = async e => { const g = geste, x = ou(e); doigts.delete(e.pointerId); if (g?.t == 'pince') { if (!doigts.size) geste = null; return; } geste = null; if (!g || e.type == 'pointercancel') return tout();
    // un bord lâché près d'un silence s'y colle, sauf avec la touche Alt ou en zoom serré
    const colle = async t => { if (e.altKey || v[1] - v[0] < 6) return t; const c = await caler(t); return Math.abs(px(c) - px(t)) < 14 ? c : t; };
    if ((g.t == 'piece' || g.t == 'sel') && !g.bouge) g.t = 'clic'; // simple clic près d'un bord
    if (g.t == 'clic') { const n = performance.now(); if (n - dernier < 380) { dernier = 0; const t = tps(x), B = [0, D, ...G.flatMap(p => [p.a, p.b])]; sel = [Math.max(...B.filter(b => b <= t)), Math.min(...B.filter(b => b > t), D)]; return tout(); } dernier = n; const joue = enLecture && !audio.paused; sel = null; aller(tps(x)); if (joue) A.lire(); return; }
    if (g.t == 'neuf' || (g.t == 'sel' && g.bouge)) { const s = sel; if (!s) return; const a = await colle(s[0]), b = await colle(s[1]); if (sel == s && b - a > .03) { sel = [a, b]; tete = a; } else if (b - a <= .03) sel = null; return tout(); }
    if (g.t == 'piece' && g.bouge) { const p = G[g.i], c = await colle(p[g.c]), autre = G.some(q => q != p && c > q.a - .001 && c < q.b + .001); if (!autre && (g.c == 'a' ? c < p.b - .05 : c > p.a + .05)) p[g.c] = c; if (photo() != g.avant) { passe.push(g.avant); futur = []; fini(); } } };
  toile.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) { vueDe(v[0] + (e.deltaX || e.deltaY) / large() * (v[1] - v[0]), v[1] - v[0]); tout(); } else zoomer(Math.exp(borne(e.deltaY, -120, 120) * .0028), tps(ou(e))); }, { passive: false });
  const glisse = e => { const r = carte.getBoundingClientRect(), t = (e.clientX - r.left) / r.width * D, L = v[1] - v[0]; if (L > D * .98) tete = borne(t, 0, D); else vueDe(t - L / 2, L); tout(); };
  carte.onpointerdown = e => { carte.setPointerCapture(e.pointerId); if (v[1] - v[0] > D * .98) arreter(); glisse(e); }; carte.onpointermove = e => { if (carte.hasPointerCapture(e.pointerId)) glisse(e); };
  addEventListener('resize', () => redessiner());

  // ---------- boutons et clavier ----------
  for (const [id, f] of Object.entries({ lire: A.lire, ecsel: A.ecsel, couper: A.couper, oter: A.oter, seul: A.seul, remettre: A.remettre, annuler: A.annuler, retablir: A.retablir, plus: A.plus, moins: A.moins, tout: A.tout, vsel: A.vsel })) $('t-' + id).onclick = e => { f(); e.currentTarget?.blur?.(); };
  document.querySelectorAll('[data-fin]').forEach(b => b.onclick = () => { if (!sel) return; const [k, d] = b.dataset.fin.split(',').map(Number), s = sel.slice(); s[k] = borne(s[k] + d, 0, D); if (s[1] - s[0] > .03) sel = s; tout(); b.blur(); });
  addEventListener('keydown', e => {
    if (!actif || !toile.offsetParent) return; const c = document.activeElement; if (c && (c.tagName == 'TEXTAREA' || c.tagName == 'SELECT' || c.tagName == 'AUDIO' || (c.tagName == 'INPUT' && !(c.type == 'checkbox' && e.key != ' ')))) return;
    const k = e.key.length == 1 ? e.key.toLowerCase() : e.key, ctrl = e.ctrlKey || e.metaKey, L = v[1] - v[0]; let f = null;
    if (ctrl) f = k == 'z' ? (e.shiftKey ? A.retablir : A.annuler) : k == 'y' ? A.retablir : k == 'a' ? A.integral : null;
    else if (!e.altKey) f = { ' ': A.lire, l: A.ecsel, s: A.couper, Delete: A.oter, Backspace: A.oter, g: A.seul, r: A.remettre, '+': A.plus, '=': A.plus, '-': A.moins, f: A.tout, e: A.vsel, i: A.debut, o: A.fin, Escape: A.rien, '?': A.aide, Home: () => aller(0), End: () => aller(D), ArrowLeft: () => aller(tete - (e.shiftKey ? .1 : 1)), ArrowRight: () => aller(tete + (e.shiftKey ? .1 : 1)), ArrowUp: () => { vueDe(v[0] - L * .5, L); tout(); }, ArrowDown: () => { vueDe(v[0] + L * .5, L); tout(); } }[k];
    if (f) { e.preventDefault(); if (e.repeat && /^[ lsgr]$/.test(k)) return; f(); } });

  return {
    ouvrir(x, G0, M) { if (X != x) { X = x; D = x.length / SR; cretes(); v = [0, D]; tete = 0; } mots = M; G = G0.map(([a, b]) => ({ a, b: Math.min(b, D) })); passe = []; futur = []; sel = null; actif = true; if (G.length && tete == 0) tete = G[0].a; morceaux(); tout(); requestAnimationFrame(dessiner); },
    fermer() { if (actif) { arreter(); actif = false; } }, oublier() { this.fermer(); X = fins = gros = null; },
    tic, dessiner: redessiner, infos: () => actif && infos(), get lecture() { return enLecture; }, stop() { enLecture = false; rang = -1; },
    // morceaux à monter ; deux morceaux qui se suivent dans le son d'origine n'en font qu'un
    extraits() { const o = []; for (const p of G) { const d = o[o.length - 1]; if (d && Math.abs(d[1] - p.a) < .001) d[1] = p.b; else o.push([p.a, p.b]); } return o; },
    get change() { return passe.length > 0; }, get nombre() { return G.length; }, get ordre() { return G.every((p, i) => !i || p.a >= G[i - 1].b - .001); },
  };
}
