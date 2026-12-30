// Donne un nom aux voix d'après ce qui est dit (« je donne la parole à… », « je m'appelle… ») et d'après le contexte (« … débute la conférence »).
const NOM = "\\p{Lu}[\\p{L}'-]+(?:[ -](?:de |du |des |d'|le |la )?\\p{Lu}[\\p{L}'-]+){0,2}", TITRE = "(?:(?:à |notre |le |la |l'|mon |ma |ami |amie |collègue |invitée? |monsieur |madame |M\\. |Mme )*)";
const bas = t => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''), clair = t => t.replace(/’/g, "'").replace(/\s+/g, ' ');
const ROLE = "présidente?|maire|adjointe?|directeur|directrice|députée?|sénateur|sénatrice|préfète?|conseill(?:er|ère)|secrétaire|trésori(?:er|ère)|animateur|animatrice|coordinateur|coordinatrice|responsable|élue?|vice-présidente?|journaliste|bibliothécaire|médecin|enseignante?|professeure?|agricultrice|agriculteur|vigneronne?|bénévole";
/** Fonctions écrites à côté des noms du contexte : « Untel, président de… » ou « le président Untel ». */
function fonctions(ctx, noms) { const R = new Map(); for (const n of noms) { const i = ctx.indexOf(n); if (i < 0) continue; const m = ctx.slice(i + n.length).match(new RegExp(`^,? (?:est |qui est )?(?:le |la |l'|un |une )?(${ROLE})(?![\\p{L}-])`, 'iu')) || ctx.slice(0, i).match(new RegExp(`(?<![\\p{L}-])(${ROLE}) (?:monsieur |madame )?$`, 'iu')); if (m) { const f = bas(m[1]); R.set(f, R.has(f) ? null : n); } } return R; }
// Un nom entendu est rattaché à celui du contexte s'il en est une partie, sans hésitation possible.
const rattacher = noms => n => { const L = noms.filter(x => bas(x) == bas(n) || bas(x).split(' ').some(p => p.length > 2 && bas(n).split(' ').at(-1) == p) && !(bas(n).includes(' ') && bas(x).split(' ')[0] != bas(n).split(' ')[0])); return L.length == 1 ? L[0] : L.length ? null : n; };
/** Personnes annoncées dans le texte, en plus de celles du contexte. Sert à compter les voix. */
export function annonces(texte, ctx, noms, estPrenom) {
  const x = clair(texte), complet = rattacher(noms), R = fonctions(clair(ctx), noms), V = new Map(noms.map(n => [bas(n), n]));
  for (const m of x.matchAll(new RegExp(`(?<![\\p{L}'-])(?:[Jj]e m'appelle|[Mm]oi c'est|la parole(?: tout de suite| maintenant| donc)?(?: à)?|le micro à|[Jj]e vous présente|[Jj]'accueille|[Nn]ous accueillons|[Nn]ous recevons|[Oo]n accueille|[Oo]n reçoit|avec nous) ${TITRE}(?:(${NOM})|(${ROLE})(?![\\p{L}-])(?: (${NOM}))?)`, 'gu'))) {
    const brut = m[1] || m[3], n = brut ? complet(brut) : R.get(bas(m[2])); if (!n && brut) continue; const nom = n || m[2]; if (brut && !noms.includes(nom) && !/appelle/.test(m[0]) && !estPrenom(nom.split(' ')[0])) continue;
    const k = bas(nom), seul = !k.includes(' '); if ([...V.keys()].some(q => q == k || q.split(' ')[0] == k || q.split(' ').at(-1) == k)) continue; if (!seul) for (const q of V.keys()) if (k.split(' ').includes(q)) V.delete(q); V.set(k, nom); }
  return [...V.values()];
}
/** T : prises de parole [{v, a, texte}] ; ctx : contexte avec ses majuscules ; noms : noms du contexte. Rend Map(voix → {nom, dit, a}). */
export function nommerVoix(T, ctx, noms, estPrenom) {
  ctx = clair(ctx); const R = fonctions(ctx, noms), V = new Map(), ordre = [...new Set(T.map(t => t.v))];
  const complet = rattacher(noms);
  const voter = (v, nom, p, dit, a) => { if (v == null || !nom) return; const c = v + '|' + bas(nom), o = V.get(c) || V.set(c, { v, nom, p: 0, m: 0 }).get(c); o.p += p; if (p > o.m) Object.assign(o, { m: p, dit, a }); };
  const seq = []; { // Le contexte : qui ouvre, et dans quel ordre on parle.
    const ouvre = new RegExp(`(${NOM})(?:,[^.;\\n]{0,80}?,)? (?:qui )?(?:débute|commence|ouvre|anime|introduit|présente|lance|démarre|accueille|interroge|interviewe|pose les questions|parle en premier|prend la parole en premier)(?![\\p{L}])`, 'u').exec(ctx), par = /[Ii]nterview (?:de |d')[^.;\n]* par /.test(ctx) ? new RegExp(`[Ii]nterview (?:de |d')[^.;\\n]*? par ${TITRE}(${NOM})`, 'u').exec(ctx) : new RegExp(`(?:interrogée?|interviewée?|animée?|présentée?|ouverte?|réalisée?|questions|micro) (?:par|de|:) ${TITRE}(${NOM})`, 'u').exec(ctx), m = ouvre || par;
    if (m) { seq.push(m[1]); voter(ordre[0], complet(m[1]), 3, 'contexte'); }
    const suite = new RegExp(`(?:la parole à|puis|ensuite|enfin|présente|accueille|interroge|interviewe) ${TITRE}(${NOM})`, 'gu'); for (const x of ctx.matchAll(suite)) if (!seq.includes(x[1])) seq.push(x[1]);
    if (m) seq.slice(1).forEach((n, k) => voter(ordre[k + 1], complet(n), seq.length == ordre.length ? 2 : 1.6, 'contexte')); }
  const suivante = i => T.slice(i + 1).find(t => t.v != T[i].v)?.v, avant = i => T.slice(0, i).findLast(t => t.v != T[i].v)?.v;
  T.forEach((t, i) => { const x = clair(t.texte), chercher = (motif, dire) => { for (const m of x.matchAll(new RegExp(`(?<![\\p{L}'-])${motif} ${TITRE}(?:(${NOM})|(${ROLE})(?![\\p{L}-])(?: (${NOM}))?)`, 'gu'))) { const brut = m[1] || m[3], fin = x.length - m.index - m[0].length; let nom = brut ? complet(brut) : R.get(bas(m[2])); if (nom && !noms.includes(nom) && !/appelle/.test(m[0]) && !estPrenom(nom.split(' ')[0])) nom = null; dire(nom, m[0], fin, m.index); } };
    chercher("(?:[Jj]e m'appelle|[Mm]oi c'est|[Jj]e me présente,?)", (n, d) => voter(t.v, n, 6, d, t.a)); chercher('(?:[Jj]e suis|[Ii]ci)', (n, d) => { if (n && (noms.includes(n) || n.includes(' '))) voter(t.v, n, 4, d, t.a); });
    chercher("(?:la parole|le micro|[Jj]e (?:me )?tourne vers|[Pp]lace)(?: tout de suite| maintenant| donc)?(?: à)?", (n, d, f) => voter(suivante(i), n, f < 260 ? 4 : 2, d, t.a)); chercher("(?:[Jj]e vous présente|[Jj]'accueille|[Nn]ous accueillons|[Nn]ous recevons|[Oo]n accueille|[Oo]n reçoit|[Jj]e reçois|avec nous|[Àà] vous|[Oo]n écoute|[Bb]ienvenue)", (n, d, f) => voter(suivante(i), n, f < 260 ? 3 : 1.5, d, t.a));
    chercher('(?:[Bb]onjour|[Bb]onsoir),?', (n, d, f) => voter(suivante(i), n, f < 260 ? 2 : 1, d, t.a)); chercher('[Mm]erci(?: beaucoup| bien| infiniment| à vous)?,?(?: à)?', (n, d, f, p) => voter(p < 80 ? avant(i) : suivante(i), n, p < 80 ? 1.5 : .5, d, t.a)); });
  { // deux personnes, deux voix, un seul nom trouvé : l'autre nom va à l'autre voix
    const M = [...V.values()].filter(o => o.p >= 1.5); if (noms.length == 2 && ordre.length == 2) for (const o of M) { const n = noms.find(n => n != o.nom), v = ordre.find(v => v != o.v); if (noms.includes(o.nom)) voter(v, n, 1.5, 'contexte'); } }
  const O = new Map(), pris = new Set(), L = [...V.values()].filter(o => o.p >= 1.5).sort((a, b) => b.p - a.p);
  for (const o of L) { if (O.has(o.v) || pris.has(bas(o.nom))) continue; if (L.some(q => q != o && q.p == o.p && (q.v == o.v) != (bas(q.nom) == bas(o.nom)) && !O.has(q.v) && !pris.has(bas(q.nom)))) continue; O.set(o.v, o); pris.add(bas(o.nom)); }
  return O;
}
