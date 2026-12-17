// Anti-hésitation « maintien » (EXPÉRIMENTAL, désactivable) : si le réseau sort une commande quasi nulle alors que le robot venait de recevoir une vraie commande
// (|f| ou |t| ≥ useful) il y a moins de hold secondes, et que le palet est loin, on RÉPÈTE cette dernière commande utile au lieu de s'arrêter net.
// Au-delà de hold secondes, ou au contact / près du palet, ou hors jeu : commande du réseau inchangée. Pur, testable sous Node.
export const HOLD_DEFAULTS = { hold: 0.3, useful: 0.3, neutral: 0.15, farR: 4, contactR: 1.3 };

export function createHold(opts = {}) {
  const P = { ...HOLD_DEFAULTS, ...opts }, st = new Map(), tot = { holds: 0 };
  return {
    params: P, stats: () => ({ ...tot }),
    reset(key) { key === undefined ? st.clear() : st.delete(key); },
    // retourne { cmd, active }
    step(key, dt, inp, net, playing = true) {
      const s = st.get(key) || (st.set(key, { cmd: null, age: 1e9 }), st.get(key));
      if (!playing || !inp) { s.cmd = null; s.age = 1e9; return { cmd: net, active: false }; }
      const mag = Math.max(Math.abs(net.f), Math.abs(net.t));
      if (mag >= P.useful) { s.cmd = { f: net.f, t: net.t }; s.age = 0; return { cmd: net, active: false }; }
      s.age += dt;
      const U = inp.arena.unit || 1, far = Math.hypot(inp.puck.x - inp.self.x, inp.puck.z - inp.self.z) > P.farR * P.contactR * U;
      if (mag < P.neutral && s.cmd && s.age <= P.hold && far) { tot.holds++; return { cmd: s.cmd, active: true }; }
      return { cmd: net, active: false };
    },
  };
}

// Enveloppe un contrôleur (même interface que wrapWithRescue).
export function wrapWithHold(ctl, hold, { playing = () => true } = {}) {
  return {
    hold,
    get errors() { return ctl.errors; }, set errors(v) { ctl.errors = v; },
    get lastError() { return ctl.lastError; },
    cmd(key, dt, getInputs) { const net = ctl.cmd(key, dt, getInputs), inp = getInputs(); return inp ? hold.step(key, dt, inp, net, playing()).cmd : net; },
    observe(key, c) { ctl.observe(key, c); hold.reset(key); },
    reset(key) { ctl.reset(key); hold.reset(key); },
    settle: () => ctl.settle(),
  };
}
