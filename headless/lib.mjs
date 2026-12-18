// Fonctions pures du banc headless (testées dans lib.test.mjs).
export const parseSpec = (s) => (!s || s === 'base' ? null : { path: s.replace('+secours', '').replace('+maintien', ''), hold: s.includes('+maintien'), rescue: s.includes('+secours') });
// Répartit les matchs 0..n-1 entre `workers` processus (tourniquet : côtés et graines équilibrés). Chaque match ne dépend que de son indice (graine + i, côté i % 2).
export function splitIndices(n, workers) { const w = Math.max(1, Math.min(workers, n)), out = Array.from({ length: w }, () => []); for (let i = 0; i < n; i++) out[i % w].push(i); return out; }
export function parseArgs(argv) {
  const o = { level: 7, n: 40, seed: 1234, duration: 0, recovery: true, query: '', b: 'base' };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => argv[++i];
    if (k === '--a') o.a = v(); else if (k === '--b') o.b = v(); else if (k === '--level') o.level = +v(); else if (k === '--n') o.n = +v(); else if (k === '--seed') o.seed = +v();
    else if (k === '--workers') o.workers = +v(); else if (k === '--duration') o.duration = +v(); else if (k === '--query') o.query = v(); else if (k === '--no-recovery') o.recovery = false; else if (k === '--out') o.out = v();
    else throw new Error('option inconnue : ' + k);
  }
  return o;
}
