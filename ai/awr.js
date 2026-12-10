// Régression pondérée par l'avantage (AWR, Peng et al. 2019) sur les sessions enregistrées (EXPÉRIMENTAL). Pur, sans DOM.
// Retour G_t = somme actualisée de la récompense (ai/reward.js) ; avantage A = G − moyenne de G dans des états comparables (6 cases : contact / près / loin × lent / rapide) ;
// poids = exp(A/(écart-type × temp)) borné. Le POIDS regarde le futur ; les entrées X du réseau jamais (comme weighting.js).
import { createReward } from './reward.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const AWR_DEFAULTS = { gamma: 0.98, temp: 2, minW: 0.2, maxW: 5, jumpR: 3.5, contactR: 1.3, modelMinAdv: 0.5, modelWeight: 0.5, modelMinCmd: 0.15 };

// frames : [{ seg, puck, self }] consécutives. Retourne G[] et bin[] (0..5). Récompense relancée à chaque changement de segment ou téléportation.
export function awrReturns(frames, { team = 0, arena, hz = 30, ...o }) {
  const P = { ...AWR_DEFAULTS, ...o }, U = arena.unit || 1, n = frames.length, r = new Array(n), G = new Array(n), bin = new Array(n);
  let R = null, same = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const f = frames[i], p = frames[i - 1], brk = !p || p.seg !== f.seg || Math.hypot(f.puck.x - p.puck.x, f.puck.z - p.puck.z) > P.jumpR * U || Math.hypot(f.self.x - p.self.x, f.self.z - p.self.z) > P.jumpR * U;
    if (brk) R = createReward({ team, arena, hz }); else same[i - 1] = true;
    r[i] = R.step({ puck: f.puck, self: f.self }).r;
    const d = Math.hypot(f.puck.x - f.self.x, f.puck.z - f.self.z), spd = Math.hypot(f.self.vx || 0, f.self.vz || 0);
    bin[i] = (d < P.contactR * U ? 0 : d < 4 * P.contactR * U ? 1 : 2) * 2 + (spd < 1.5 * U ? 0 : 1);
  }
  for (let i = n - 1; i >= 0; i--) G[i] = r[i] + (same[i] ? P.gamma * G[i + 1] : 0);
  return { G, bin };
}

// entries : [{ G, bin }] de TOUTES les lignes (humaines et modèle). Retourne { mean[6], std } pour l'avantage A = G − mean[bin].
export function awrBaseline(entries) {
  const s = Array(6).fill(0), c = Array(6).fill(0); for (const e of entries) { s[e.bin] += e.G; c[e.bin]++; }
  const mean = s.map((v, k) => (c[k] ? v / c[k] : 0)); let q = 0; for (const e of entries) q += (e.G - mean[e.bin]) ** 2;
  return { mean, std: Math.sqrt(q / Math.max(1, entries.length)) || 1 };
}
export const awrAdvantage = (e, base) => e.G - base.mean[e.bin];
export const awrWeight = (A, base, o = {}) => { const P = { ...AWR_DEFAULTS, ...o }; return clamp(Math.exp(A / (base.std * P.temp)), P.minW, P.maxW); };
