// Dégagement renforcé (optionnel) : remplace l'anti-blocage « reculer 0,6 s au hasard » qui retombe dans le mur.
// Séquence : reculer droit (durée croissante si le blocage se répète) -> pivoter en place vers le centre de l'arène -> 0,5 s de répit avant toute nouvelle détection.
// Pur, par robot. Convention du jeu : f > 0 = reculer ; t = -sign(angle) pour pivoter vers une cible (cf. hockey.aiCommand).
export function createRecovery({ detect = 0.6, cool = 0.5, backBase = 0.6, backStep = 0.5, backMax = 2, repeatWindow = 5 } = {}) {
  const st = new Map();
  const get = (k) => st.get(k) || (st.set(k, { mode: 'run', t: 0, stuckT: 0, n: 0, clock: 0, tEnd: -1e9 }), st.get(k));
  return {
    // r = { x, z, fx, fz, speed, w, cmd:{f,t}, unit } ; retourne une commande {f,t} imposée, ou null (laisser la main au contrôleur)
    step(key, dt, r) {
      const s = get(key); s.clock += dt;
      if (s.mode === 'back') { s.t -= dt; if (s.t > 0) return { f: 1, t: 0 }; s.mode = 'turn'; s.t = 1; }
      if (s.mode === 'turn') {
        const dx = -r.x, dz = -r.z, ang = Math.atan2(r.fz * dx - r.fx * dz, r.fx * dx + r.fz * dz);
        s.t -= dt;
        if (Math.abs(ang) > 0.6 && s.t > 0) return { f: 0, t: ang > 0 ? -1 : 1 };
        s.mode = 'cool'; s.t = cool; s.tEnd = s.clock; s.stuckT = 0;
      }
      if (s.mode === 'cool') { s.t -= dt; if (s.t > 0) return null; s.mode = 'run'; }
      const wants = Math.abs(r.cmd.f) > 0.2 || (Math.abs(r.cmd.t) > 0.5 && Math.abs(r.w) < 0.3);
      s.stuckT = wants && r.speed < 0.5 * (r.unit || 1) ? s.stuckT + dt : 0;
      if (s.stuckT > detect) {
        s.stuckT = 0; s.n = s.clock - s.tEnd < repeatWindow ? s.n + 1 : 1;
        s.mode = 'back'; s.t = Math.min(backBase + backStep * (s.n - 1), backMax);
        return { f: 1, t: 0 };
      }
      return null;
    },
    reset(key) { key === undefined ? st.clear() : st.delete(key); },
  };
}
