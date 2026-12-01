// Métriques de jeu par équipe, calculées pas à pas (pur). Les seuils (contactR, etc.) sont des heuristiques, exposées dans le rapport.
// Équipe 0 attaque -z, équipe 1 attaque +z (comme hockey.js). Les compteurs sont des SOMMES : on les additionne entre matchs puis on dérive les taux.
const mk = () => ({ play: 0, contactT: 0, touches: 0, pushN: 0, pushOk: 0, gainSum: 0, inter: 0, alignSum: 0, headSum: 0, rec: 0, recN: 0, noTouchRel: 0, stuck: 0, idle: 0, dist: 0 });
export const DEFAULTS = { contactR: 1.3, moveThr: 1.5, pushWin: 0.3, pushMin: 0.5, idleSpeed: 0.2 };   // distances/vitesses × unit ; pushWin en s

export function createTracker({ dt, unit = 1, arenaL, ...o }) {
  const P = { ...DEFAULTS, ...o }, U = unit, T = [mk(), mk()], cs = [0, 1].map(() => ({ c: false, pend: [], stuck: false, got: false }));
  let prev = 'countdown', since = 0;
  return {
    params: P,
    update(s) {
      const play = s.phase === 'play';
      if (play && prev !== 'play') { since = 0; cs.forEach((c) => { c.got = false; }); }
      if (!play && prev === 'play') cs.forEach((c, k) => { if (!c.got) T[k].noTouchRel++; c.pend.length = 0; c.c = false; });
      prev = s.phase; if (!play) return;
      since += dt;
      const p = s.puck, pspd = Math.hypot(p.vx, p.vz);
      for (const R of s.robots) {
        const k = R.team, m = T[k], c = cs[k], az = k === 0 ? -1 : 1, spd = Math.hypot(R.vx, R.vz), d = Math.hypot(p.x - R.x, p.z - R.z);
        m.play += dt; m.dist += spd * dt;
        if (spd < P.idleSpeed * U && d > P.contactR * U) m.idle += dt;
        if (R.stuck && !c.stuck) m.stuck++; c.stuck = !!R.stuck;
        c.pend = c.pend.filter((q) => { q.t -= dt; if (q.t > 0) return true; const g = (p.vz - q.vz) * az; m.pushN++; m.gainSum += g; if (g > P.pushMin * U) m.pushOk++; return false; });
        const inC = c.c ? d < P.contactR * U * 1.3 : d < P.contactR * U;   // hystérésis : un contact = une touche
        if (inC) m.contactT += dt;
        if (inC && !c.c) {
          m.touches++;
          if (!c.got) { c.got = true; m.rec += since; m.recN++; }
          if (pspd > P.moveThr * U) m.inter++;
          const rx = p.x - R.x, rz = p.z - R.z, rl = Math.hypot(rx, rz) || 1, gx = -p.x, gz = az * arenaL / 2 - p.z, gl = Math.hypot(gx, gz) || 1;
          m.alignSum += (rx * gx + rz * gz) / (rl * gl);                                                   // 1 = robot aligné derrière le palet face au but
          m.headSum += Math.acos(Math.max(-1, Math.min(1, (R.fx * rx + R.fz * rz) / rl)));                  // écart cap / palet (rad)
          c.pend.push({ t: P.pushWin, vz: p.vz });
        }
        c.c = inC;
      }
    },
    result: () => T.map((m) => ({ ...m })),
  };
}

export const addSums = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + b[k]]));
export const emptySums = mk;
const div = (a, b) => (b > 0 ? a / b : null);
export function derive(m) {
  return { playSec: m.play, touchesPerMin: div(60 * m.touches, m.play), pushSuccess: div(m.pushOk, m.pushN), pushGain: div(m.gainSum, m.pushN),
    interceptRate: div(m.inter, m.touches), approachAlign: div(m.alignSum, m.touches), headingErrDeg: div(m.headSum * 180 / Math.PI, m.touches),
    recoverySec: div(m.rec, m.recN), noTouchReleases: m.noTouchRel, stuckPerMin: div(60 * m.stuck, m.play), idleFrac: div(m.idle, m.play),
    possessionFrac: div(m.contactT, m.play), distPerTouch: div(m.dist, m.touches), speedMean: div(m.dist, m.play) };
}
