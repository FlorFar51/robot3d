// Exercices de placement : situations difficiles (collé au mur, dos au palet...) pour fabriquer des corrections DAgger ciblées. Pur.
export const SCENARIOS = { wall: 'Collé au mur', corner: 'Coincé dans un coin', away: 'Dos au palet', far: 'Loin du palet', puckwall: 'Palet contre le mur' };

export function makeScenario(kind, { width, length, team = 0 }, rnd = Math.random) {
  const hw = width / 2, hl = length / 2, own = team === 0 ? 1 : -1, pick = (a) => a[Math.floor(rnd() * a.length)], u = (a, b) => a + (b - a) * rnd();
  const mid = () => ({ x: u(-hw * 0.5, hw * 0.5), z: u(-hl * 0.4, hl * 0.4) });
  if (kind === 'wall') {
    const side = pick(['x+', 'x-', 'z+', 'z-']), m = 0.65, s = side[1] === '+' ? 1 : -1;
    const robot = side[0] === 'x' ? { x: s * (hw - m), z: u(-hl * 0.5, hl * 0.5), fx: s, fz: 0 } : { x: u(-hw * 0.5, hw * 0.5), z: s * (hl - m), fx: 0, fz: s };
    return { robot, puck: mid() };
  }
  if (kind === 'corner') {
    const sx = pick([-1, 1]), sz = pick([-1, 1]), m = 0.7;
    return { robot: { x: sx * (hw - m), z: sz * (hl - m), fx: sx * Math.SQRT1_2, fz: sz * Math.SQRT1_2 }, puck: mid() };
  }
  if (kind === 'away') {
    const r = mid(), p = { x: u(-hw * 0.5, hw * 0.5), z: u(-hl * 0.5, hl * 0.5) };
    let dx = r.x - p.x, dz = r.z - p.z; const l = Math.hypot(dx, dz) || 1;
    if (l < 2) { p.z = r.z - own * 3; dx = 0; dz = own * 3; }
    const n = Math.hypot(dx, dz) || 1;
    return { robot: { ...r, fx: dx / n, fz: dz / n }, puck: p };    // le robot regarde à l'opposé du palet
  }
  if (kind === 'far') {
    const sx = pick([-1, 1]);
    return { robot: { x: sx * (hw - 0.9), z: own * (hl - 0.9), fx: -sx * 0.3, fz: -own * 0.95 }, puck: { x: -sx * (hw - 1), z: -own * (hl - 1.2) } };
  }
  if (kind === 'puckwall') {
    const s = pick([-1, 1]), z = u(-hl * 0.4, hl * 0.4);
    return { robot: { x: 0, z: z + u(-1, 1), fx: s, fz: 0 }, puck: { x: s * (hw - 0.45), z } };
  }
  throw new Error('exercice inconnu : ' + kind);
}

// q' = Rot_Y(theta) * q  (quaternions {x,y,z,w}) ; theta = atan2(cur.z,cur.x) - atan2(tgt.z,tgt.x) amène le cap courant sur le cap voulu.
export function yawQuat(q, theta) {
  const s = Math.sin(theta / 2), c = Math.cos(theta / 2), a = { x: 0, y: s, z: 0, w: c };
  return { w: a.w * q.w - a.x * q.x - a.y * q.y - a.z * q.z, x: a.w * q.x + a.x * q.w + a.y * q.z - a.z * q.y, y: a.w * q.y - a.x * q.z + a.y * q.w + a.z * q.x, z: a.w * q.z + a.x * q.y - a.y * q.x + a.z * q.w };
}
export const yawToward = (cur, tgt) => Math.atan2(cur.fz, cur.fx) - Math.atan2(tgt.fz, tgt.fx);
