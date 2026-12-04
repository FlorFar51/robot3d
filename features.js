// Schéma des données et features pour l'apprentissage par imitation (logique pure, testable sous Node).
// Un « bloc » = l'état d'un robot. 1v1 : [self, opp]. 2v2 (futur) : [self, ally, opp1, opp2], même format.
// Convention de commande du jeu (inchangée) : f < 0 = crochets en avant ; t > 0 = tourner à droite ; f,t dans [-1, 1].
export const BLOCK_COLS = ['x', 'z', 'fx', 'fz', 'vx', 'vz', 'w', 'f', 't', 'ctl']; // ctl : 0 = humain, 1 = IA de base
export const BLOCKS_1V1 = ['self', 'opp'];
export const BLOCKS_2V2 = ['self', 'ally', 'opp1', 'opp2'];   // self = robot humain enregistré ; ally = son équipier ; opp1/opp2 = adversaires (ordre de slot)
export const EXTRA_2V2 = ['score_self', 'score_opp', 'time_left'];   // contexte tactique : score et chrono restant (0 en mort subite)
export const PUCK_COLS = ['px', 'pz', 'pvx', 'pvz'];

export const columns = (blocks, extra = []) => ['t', 'seg', ...PUCK_COLS, ...blocks.flatMap((b) => BLOCK_COLS.map((c) => `${b}_${c}`)), ...extra];

const r4 = (v) => Math.round(v * 1e4) / 1e4;
export const blockToArray = (b) => BLOCK_COLS.map((c) => r4(b[c] ?? 0));

// frame = { puck:{x,z,vx,vz}, blocks:[{x,z,fx,fz,vx,vz,w,f,t,ctl}, ...] } -> ligne à plat
export function frameToRow(t, seg, frame) {
  const p = frame.puck;
  return [r4(t), seg, r4(p.x), r4(p.z), r4(p.vx), r4(p.vz), ...frame.blocks.flatMap(blockToArray), ...(frame.extra || []).map(r4)];
}

export function rowToFrame(row, nBlocks, nExtra = 0) {
  const n = BLOCK_COLS.length, blocks = [];
  for (let i = 0; i < nBlocks; i++) {
    const o = 6 + i * n, b = {};
    BLOCK_COLS.forEach((c, k) => { b[c] = row[o + k]; });
    blocks.push(b);
  }
  return { t: row[0], seg: row[1], puck: { x: row[2], z: row[3], vx: row[4], vz: row[5] }, blocks, extra: row.slice(6 + nBlocks * n, 6 + nBlocks * n + nExtra) };
}

// Features « égocentriques » du robot self (entrée du futur contrôleur). Repère d'équipe : l'équipe 1 est tournée de 180°
// pour que le but adverse soit toujours en -z (comme hockey.aiCommand : équipe 0 attaque -z). Distances divisées par arena.unit.
// Angle puck : atan2(lateral, along) avec along = f·d, lateral = fz*dx - fx*dz (même signe que hockey.aiCommand).
export const FEATURE_NAMES = ['puck_a', 'puck_l', 'puck_d', 'puck_sin', 'puck_cos', 'puck_va', 'puck_vl', 'self_va', 'self_vl', 'self_w',
  'opp_a', 'opp_l', 'opp_va', 'opp_vl', 'goalAtk_a', 'goalAtk_l', 'goalOwn_a', 'goalOwn_l', 'wall_xp', 'wall_xm', 'wall_zp', 'wall_zm', 'prev_f', 'prev_t'];
export const FEATURE_DIM = FEATURE_NAMES.length;

export function egoFeatures({ self, opp, puck, arena, team }) {
  const u = arena.unit || 1, s = team === 0 ? 1 : -1;
  const X = (o) => ({ x: s * o.x, z: s * o.z, fx: s * (o.fx ?? 0), fz: s * (o.fz ?? 0), vx: s * (o.vx ?? 0), vz: s * (o.vz ?? 0), w: o.w ?? 0, f: o.f ?? 0, t: o.t ?? 0 });
  const me = X(self), o = X(opp), p = X({ x: puck.x, z: puck.z, vx: puck.vx, vz: puck.vz });
  const al = (dx, dz) => [(me.fx * dx + me.fz * dz) / u, (me.fz * dx - me.fx * dz) / u];   // [along, lateral]
  const [pa, pl] = al(p.x - me.x, p.z - me.z), d = Math.hypot(pa, pl) || 1e-9;
  const [pva, pvl] = al(p.vx - me.vx, p.vz - me.vz), [sva, svl] = al(me.vx, me.vz);
  const [oa, ol] = al(o.x - me.x, o.z - me.z), [ova, ovl] = al(o.vx - me.vx, o.vz - me.vz);
  const [ga, gl] = al(0 - me.x, -arena.length / 2 - me.z), [na, nl] = al(0 - me.x, arena.length / 2 - me.z);
  return [pa, pl, d, pl / d, pa / d, pva, pvl, sva, svl, me.w, oa, ol, ova, ovl, ga, gl, na, nl,
    (arena.width / 2 - me.x) / u, (arena.width / 2 + me.x) / u, (arena.length / 2 - me.z) / u, (arena.length / 2 + me.z) / u, me.f, me.t];
}
