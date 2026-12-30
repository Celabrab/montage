// Garde le dernier montage dans le navigateur : le fichier son, le texte et les choix. Rien ne sort de l'appareil.
const ouvrir = () => new Promise((ok, non) => { const r = indexedDB.open('rem-montage', 1); r.onupgradeneeded = () => r.result.createObjectStore('t'); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
let base = null; const agir = async (mode, f) => { const b = await (base ||= ouvrir()); return new Promise((ok, non) => { const t = b.transaction('t', mode), r = f(t.objectStore('t')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => non(t.error); }); };
let pret = Promise.resolve(false);
export function garderFichier(f, nom, ctx, m) { return pret = (async () => { try { await agir('readwrite', s => { s.delete('etat'); s.delete('prise'); s.delete(IDBKeyRange.bound('voix-', 'voix-\uffff')); s.put({ f, nom, ctx, m, nomFichier: f.name }, 'fichier'); }); return true; } catch { try { await effacer(); } catch {} return false; } })(); }
export async function garder(etat) { try { if (await pret || (await agir('readonly', s => s.count('fichier')))) await agir('readwrite', s => s.put(etat, 'etat')); } catch {} }
export async function garde() { try { const g = await agir('readonly', s => s.get('fichier')); return g ? { ...g, etat: await agir('readonly', s => s.get('etat')) } : null; } catch { return null; } }
export const effacer = async () => { pret = Promise.resolve(false); await agir('readwrite', s => s.clear()); };
// Le lancement et la conclusion enregistrés dans la page. Sans mémoire disponible, ils restent utilisables jusqu'à la fermeture.
export async function garderVoix(nom, v) { try { await agir('readwrite', s => v ? s.put(v, nom) : s.delete(nom)); } catch {} }
export async function lireVoix(nom) { try { return await agir('readonly', s => s.get(nom)); } catch { return null; } }
