// Exercices de placement : situations difficiles (collé au mur, dos au palet...) pour fabriquer des corrections DAgger ciblées. Pur.
export const SCENARIOS = { wall: 'Collé au mur', corner: 'Coincé dans un coin', away: 'Dos au palet', far: 'Loin du palet', puckwall: 'Palet contre le mur' };

// Toutes les marges sont proportionnelles aux vraies dimensions : robotR = rayon du cercle qui entoure le robot (crochets compris), puckR = rayon du palet,
// goalWidth = ouverture des buts. Les valeurs par défaut reproduisent l'ancien grand terrain ; le jeu passe celles du ring Micro (aiPlace dans main.js).
export function makeScenario(kind, { width, length, team = 0, robotR = 0.6, puckR = 0.45, goalWidth = 0 }, rnd = Math.random) {
  const hw = width / 2, hl = length / 2, own = team === 0 ? 1 : -1, pick = (a) => a[Math.floor(rnd() * a.length)], u = (a, b) => a + (b - a) * rnd();
  const g = 1.15 * robotR;   // centre du robot -> mur : robot (nez compris) à ~15 % de son rayon du mur, sans le toucher
  const apart = (r, mk) => { let p; for (let i = 0; i < 30; i++) { p = mk(); if (Math.hypot(p.x - r.x, p.z - r.z) >= 2 * robotR + puckR) return p; } return p; };   // palet jamais sous le robot
  const mid = () => ({ x: u(-hw * 0.5, hw * 0.5), z: u(-hl * 0.4, hl * 0.4) });
  if (kind === 'wall') {
    const side = pick(['x+', 'x-', 'z+', 'z-']), s = side[1] === '+' ? 1 : -1;
    const robot = side[0] === 'x' ? { x: s * (hw - g), z: u(-hl * 0.5, hl * 0.5), fx: s, fz: 0 }
      : { x: goalWidth > 0 ? pick([-1, 1]) * u(Math.min(goalWidth / 2 + robotR, hw - g), hw - g) : u(-hw * 0.5, hw * 0.5), z: s * (hl - g), fx: 0, fz: s };   // mur du fond : jamais face à l'ouverture du but
    return { robot, puck: apart(robot, mid) };
  }
  if (kind === 'corner') {
    const sx = pick([-1, 1]), sz = pick([-1, 1]), robot = { x: sx * (hw - g), z: sz * (hl - g), fx: sx * Math.SQRT1_2, fz: sz * Math.SQRT1_2 };
    return { robot, puck: apart(robot, mid) };
  }
  if (kind === 'away') {
    const r = mid(), p = { x: u(-hw * 0.5, hw * 0.5), z: u(-hl * 0.5, hl * 0.5) }, d = 5 * robotR;
    if (Math.hypot(r.x - p.x, r.z - p.z) < 3.3 * robotR) { p.x = r.x; p.z = Math.abs(r.z - own * d) <= hl - 2 * puckR ? r.z - own * d : r.z + own * d; }   // trop près : palet à d, toujours dans le ring
    const dx = r.x - p.x, dz = r.z - p.z, n = Math.hypot(dx, dz) || 1;
    return { robot: { ...r, fx: dx / n, fz: dz / n }, puck: p };    // le robot regarde à l'opposé du palet
  }
  if (kind === 'far') {
    const sx = pick([-1, 1]), fx = -sx * 0.3, fz = -own * 0.95, n = Math.hypot(fx, fz);
    return { robot: { x: sx * (hw - 1.5 * robotR), z: own * (hl - 1.5 * robotR), fx: fx / n, fz: fz / n }, puck: { x: -sx * (hw - 1.7 * robotR), z: -own * (hl - 2 * robotR) } };
  }
  if (kind === 'puckwall') {
    const s = pick([-1, 1]), z = u(-hl * 0.4, hl * 0.4);
    return { robot: { x: 0, z: z + u(-1.7 * robotR, 1.7 * robotR), fx: s, fz: 0 }, puck: { x: s * (hw - 1.1 * puckR), z } };   // palet à 10 % de son rayon du mur
  }
  throw new Error('exercice inconnu : ' + kind);
}

// q' = Rot_Y(theta) * q  (quaternions {x,y,z,w}) ; theta = atan2(cur.z,cur.x) - atan2(tgt.z,tgt.x) amène le cap courant sur le cap voulu.
export function yawQuat(q, theta) {
  const s = Math.sin(theta / 2), c = Math.cos(theta / 2), a = { x: 0, y: s, z: 0, w: c };
  return { w: a.w * q.w - a.x * q.x - a.y * q.y - a.z * q.z, x: a.w * q.x + a.x * q.w + a.y * q.z - a.z * q.y, y: a.w * q.y - a.x * q.z + a.y * q.w + a.z * q.x, z: a.w * q.z + a.x * q.y - a.y * q.x + a.z * q.w };
}
export const yawToward = (cur, tgt) => Math.atan2(cur.fz, cur.fx) - Math.atan2(tgt.fz, tgt.fx);
