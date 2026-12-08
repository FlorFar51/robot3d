// Récompense par pas de temps (EXPÉRIMENTAL) : mesure « le robot joue-t-il bien ? » à partir de l'état seulement (palet + robot), donc utilisable
// sur les sessions enregistrées, en évaluation ou comme objectif d'un futur entraînement par récompense. Pur, sans DOM. Unités : mètres, secondes (× unit pour les seuils).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const REWARD_DEFAULTS = {
  contactR: 1.3, idleSpeed: 0.2, farR: 4,          // × unit (comme metrics.js) ; farR : « loin du palet »
  posPerS: 1, posGrowS: 2, posCap: 3,              // possession : +1/s, qui GRANDIT avec la durée (×(1 + durée/2 s), plafonné ×3)
  touch: 0.5, touchGap: 0.5,                       // bonus de touche, au plus une par 0,5 s (pas de gain en tapotant)
  prog: 5, credit: 0.6,                            // +5 par mètre de palet poussé vers le but adverse (négatif vers son but), si contact dans les 0,6 s
  approach: 1,                                     // +1 par mètre gagné vers le palet quand on en est loin
  idle: -1, osc: -0.5, oscThr: 0.5,                // -1/s d'inactivité (immobile, hors contact) ; oscillation de la commande de rotation
  goal: 10, goalPoss: 10, goalPossS: 2,            // but marqué ; + jusqu'à +10 si but APRÈS une possession d'au moins 2 s
  conceded: -5, own: -10,                          // but encaissé ; but contre son camp après un contact récent
};

export function createReward({ team = 0, arena, hz = 30, ...o } = {}) {
  const P = { ...REWARD_DEFAULTS, ...o }, U = arena.unit || 1, dt = 1 / hz, az = team === 0 ? -1 : 1, L = arena.length / 2;
  let prev = null, hold = 0, lastHold = 0, sinceContact = 1e9, sinceTouch = 1e9, inContact = false, latch = false;
  const tot = { pos: 0, touch: 0, prog: 0, approach: 0, idle: 0, osc: 0, goal: 0 };
  return {
    totals: () => ({ ...tot, sum: Object.values(tot).reduce((a, b) => a + b, 0) }),
    step({ puck: p, self: me }) {
      const d = Math.hypot(p.x - me.x, p.z - me.z), spd = Math.hypot(me.vx || 0, me.vz || 0), contact = d < P.contactR * U * (inContact ? 1.15 : 1);
      const r = { pos: 0, touch: 0, prog: 0, approach: 0, idle: 0, osc: 0, goal: 0 };
      sinceTouch += dt;
      if (contact) { hold += dt; sinceContact = 0; r.pos = P.posPerS * dt * Math.min(P.posCap, 1 + hold / P.posGrowS); if (!inContact && sinceTouch >= P.touchGap) { r.touch = P.touch; sinceTouch = 0; } }
      else { if (inContact) lastHold = hold; hold = 0; sinceContact += dt; }
      inContact = contact;
      if (prev) {
        if (sinceContact < P.credit) r.prog = P.prog * az * (p.z - prev.puck.z);
        const closing = prev.d - d;
        if (d > P.farR * U) r.approach = P.approach * clamp(closing, -0.05, 0.05);
        if (spd < P.idleSpeed * U && !contact && closing < 0.3 * U * dt) r.idle = P.idle * dt;
        r.osc = P.osc * Math.max(0, Math.abs((me.t || 0) - (prev.t || 0)) - P.oscThr);
      }
      const inOpp = az * p.z > L, inOwn = -az * p.z > L;
      if ((inOpp || inOwn) && !latch) {   // but : le palet franchit la ligne de fond
        latch = true;
        const poss = hold + (sinceContact < 1.5 ? lastHold : 0);
        if (inOpp) r.goal = P.goal + P.goalPoss * clamp(poss / P.goalPossS, 0, 1);
        else r.goal = sinceContact < 2 ? P.own : P.conceded;
      } else if (!inOpp && !inOwn && Math.abs(p.z) < L - 0.5 * U) latch = false;
      prev = { puck: p, d, t: me.t || 0 };
      let sum = 0; for (const k in r) { tot[k] += r[k]; sum += r[k]; }
      return { r: sum, parts: r };
    },
  };
}
