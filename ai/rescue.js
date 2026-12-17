// Règle de secours (EXPÉRIMENTALE, désactivable) : si le réseau laisse le robot réellement inactif > 1 s alors que le palet est atteignable,
// on pilote vers le palet (pivoter puis avancer, en se plaçant derrière le palet côté but adverse), puis on rend la main au réseau. Pur, testable sous Node.
// Convention du jeu : f < 0 = crochets en avant ; t > 0 = tourner à droite ; angle e = atan2(fz·dx − fx·dz, fx·dx + fz·dz) -> t = −signe(e) (cf. recovery.js).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Variantes « + secours » d'un modèle : même fichier de modèle, la règle est ajoutée à l'exécution (aucun fichier de modèle n'est modifié).
export const RESCUE_SUFFIX = '+secours';
export const HOLD_SUFFIX = '+maintien';   // variante « maintien » (ai/hold.js) ; les deux suffixes se combinent
export const hasRescue = (id) => typeof id === 'string' && id.includes(RESCUE_SUFFIX);
export const hasHold = (id) => typeof id === 'string' && id.includes(HOLD_SUFFIX);
export const baseId = (id) => (typeof id === 'string' ? id.split(RESCUE_SUFFIX).join('').split(HOLD_SUFFIX).join('') : id);
export const withHold = (id) => (id && !hasHold(id) ? id + HOLD_SUFFIX : id);
export const withRescue = (id) => (id && !hasRescue(id) ? id + RESCUE_SUFFIX : id);

export const RESCUE_DEFAULTS = {
  idleAfter: 1,       // s d'inactivité réelle avant d'intervenir
  idleSpeed: 0.2, spinMax: 0.8,   // × unit ; rad/s : un robot qui pivote vite n'est pas « inactif » (réorientation préservée)
  contactR: 1.3,      // × unit (comme metrics.js) : au contact, le réseau reprend pour pousser
  minHold: 0.5, maxHold: 3, cool: 1.5,   // s
  moveSpeed: 1.5, alignOk: 0.6,          // × unit ; rad : en mouvement et aligné -> retour au réseau
  blockSpeed: 0.3, blockAfter: 0.6, backFor: 0.5,   // robot aligné mais bloqué : reculer brièvement
  corridor: 2.5,      // × unit : demi-largeur du couloir robot->palet ; un adversaire dedans = chemin non libre
  pushMax: 1.2, pushCos: 0.5,   // s ; cos : au contact, si le cap est dans ±60° de la direction palet->but adverse, on POUSSE (sinon retour immédiat au réseau). 0 = désactivé
  behind: 1.6, lead: 0.3,   // × unit : on vise un point derrière le palet (côté opposé au but adverse) ; s : anticipation du palet mobile
};

// Le robot peut-il rejoindre le palet ? Palet dans le ring (pas dans le fond d'un but) et chemin droit non barré par l'adversaire.
export function reachable(inp, P = RESCUE_DEFAULTS) {
  const U = inp.arena.unit || 1, p = inp.puck, me = inp.self, opp = inp.opp, W = inp.arena.width / 2, L = inp.arena.length / 2;
  if (![p.x, p.z, me.x, me.z].every(Number.isFinite)) return { ok: false, reason: 'état inconnu' };
  if (Math.abs(p.x) > W || Math.abs(p.z) > L - 0.2 * U) return { ok: false, reason: 'palet hors du ring ou dans un but' };
  if (opp) {
    const sx = p.x - me.x, sz = p.z - me.z, sl = Math.hypot(sx, sz);
    if (sl > 1e-6) { const ox = opp.x - me.x, oz = opp.z - me.z, along = (ox * sx + oz * sz) / sl, lat = Math.abs(ox * sz - oz * sx) / sl; if (along > 0 && along < sl && lat < P.corridor * U) return { ok: false, reason: 'adversaire sur le chemin' }; }
  }
  return { ok: true };
}

export function createRescue(opts = {}) {
  const P = { ...RESCUE_DEFAULTS, ...opts }, st = new Map(), tot = { triggers: 0, handbacks: 0, time: 0 };
  const get = (k) => st.get(k) || (st.set(k, { mode: 'net', idle: 0, t: 0, cool: 0, block: 0, back: 0, push: 0 }), st.get(k));
  return {
    params: P, stats: () => ({ ...tot }),
    reset(key) { key === undefined ? st.clear() : st.delete(key); },
    // inp = getInputs() du jeu ; net = commande du réseau ; playing = false pendant compte à rebours / fin. Retourne { cmd, active, reason }.
    step(key, dt, inp, net, playing = true) {
      const s = get(key);
      if (!playing || !inp) { s.mode = 'net'; s.idle = 0; s.t = 0; s.block = 0; s.back = 0; return { cmd: net, active: false, reason: 'hors jeu' }; }
      const U = inp.arena.unit || 1, me = inp.self, p = inp.puck, d = Math.hypot(p.x - me.x, p.z - me.z), spd = Math.hypot(me.vx || 0, me.vz || 0), near = d < P.contactR * U;
      s.cool = Math.max(0, s.cool - dt);
      if (s.mode === 'net') {
        s.idle = spd < P.idleSpeed * U && !near && Math.abs(me.w || 0) < P.spinMax ? s.idle + dt : 0;   // inactivité réelle : immobile, hors contact, sans pivoter
        if (s.idle < P.idleAfter || s.cool > 0) return { cmd: net, active: false, reason: 'réseau' };
        const r = reachable(inp, P); if (!r.ok) return { cmd: net, active: false, reason: r.reason };
        s.mode = 'rescue'; s.t = 0; s.block = 0; s.back = 0; s.push = 0; tot.triggers++;
      }
      s.t += dt; tot.time += dt;
      // cible : palet (avec anticipation), décalé derrière lui côté opposé au but adverse quand on en est loin
      const U4 = 4 * U, W = inp.arena.width / 2 - 1.2 * U, L = inp.arena.length / 2 - 1.2 * U, gz = (inp.team === 0 ? -1 : 1) * inp.arena.length / 2;
      let tx = p.x + (p.vx || 0) * P.lead, tz = p.z + (p.vz || 0) * P.lead;
      if (d > U4) { const gx = -tx, gv = gz - tz, gl = Math.hypot(gx, gv) || 1; tx -= gx / gl * P.behind * U; tz -= gv / gl * P.behind * U; }
      tx = clamp(tx, -W, W); tz = clamp(tz, -L, L);
      const ax = tx - me.x, az = tz - me.z, e = Math.atan2(me.fz * ax - me.fx * az, me.fx * ax + me.fz * az), ae = Math.abs(e), r = reachable(inp, P);
      let why = null;
      if (near && P.pushMax > 0 && s.push < P.pushMax) {   // contact : pousser le palet vers le but adverse tant que le robot est bien orienté
        const gx = -p.x, gv = gz - p.z, gl = Math.hypot(gx, gv) || 1, ux = gx / gl, uv = gv / gl;
        if (me.fx * ux + me.fz * uv > P.pushCos) {
          s.push += dt;
          const bx = p.x + ux * 2 * U - me.x, bz = p.z + uv * 2 * U - me.z, e2 = Math.atan2(me.fz * bx - me.fx * bz, me.fx * bx + me.fz * bz);
          return { cmd: { f: -1, t: clamp(-e2 * 1.6, -1, 1) }, active: true, reason: 'poussée vers le but' };
        }
      }
      if (near) why = 'contact'; else if (!r.ok) why = r.reason;
      else if (s.t >= P.maxHold) { why = 'délai max'; s.cool = P.cool; }
      else if (s.t >= P.minHold && spd >= P.moveSpeed * U && ae < P.alignOk) why = 'robot en mouvement et aligné';
      if (why) { s.mode = 'net'; s.idle = 0; s.push = 0; tot.handbacks++; return { cmd: net, active: false, reason: 'retour au réseau : ' + why }; }
      if (s.back > 0) { s.back -= dt; return { cmd: { f: 1, t: e === 0 ? 1 : -Math.sign(e) }, active: true, reason: 'dégagement' }; }
      s.block = spd < P.blockSpeed * U && ae < P.alignOk ? s.block + dt : 0;   // aligné mais immobile : poussé contre un mur / un robot
      if (s.block >= P.blockAfter) { s.block = 0; s.back = P.backFor; }
      if (ae > 0.9) return { cmd: { f: 0, t: e === 0 ? 1 : -Math.sign(e) }, active: true, reason: 'recherche : pivoter vers le palet' };
      const f = -(0.45 + 0.55 * (1 - ae / 0.9)) * clamp(0.5 + d / (8 * U), 0.5, 1);
      return { cmd: { f, t: clamp(-e * 1.6, -1, 1) }, active: true, reason: 'déplacement vers le palet' };
    },
  };
}

// Enveloppe un contrôleur (createController) : même interface (cmd/observe/reset/settle/errors).
export function wrapWithRescue(ctl, rescue, { playing = () => true } = {}) {
  return {
    rescue,
    get errors() { return ctl.errors; }, set errors(v) { ctl.errors = v; },
    cmd(key, dt, getInputs) { const net = ctl.cmd(key, dt, getInputs), inp = getInputs(); return inp ? rescue.step(key, dt, inp, net, playing()).cmd : net; },
    observe(key, c) { ctl.observe(key, c); rescue.reset(key); },   // l'humain reprend la main : la règle repart de zéro
    reset(key) { ctl.reset(key); rescue.reset(key); },
    settle: () => ctl.settle(),
  };
}
