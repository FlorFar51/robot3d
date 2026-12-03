// Sessions 2v2 -> dataset tactique. Entrée : situation d'équipe vue par UN robot (self) et son équipier, repère d'équipe (but à défendre en +z, but à attaquer en -z).
// Sorties (déduites a posteriori de TES déplacements, fenêtre de 1 s) : rôle {attaque, défense, soutien} + position visée (position du robot 1 s plus tard).
// Seuls les robots pilotés par un humain (ctl 0) fournissent des exemples ; avec 2 manettes, chaque humain donne un exemple (perspective échangée).
// Les rôles sont des heuristiques (seuils ci-dessous, enregistrés dans le dataset) : à relire avec le comptage des rôles affiché à l'export.
import { rowToFrame, BLOCKS_2V2, EXTRA_2V2 } from './features.js';
import { parseJSONL } from './recorder.js';

export const ROLES = ['attack', 'defend', 'support'];
export const DEFAULT_LABEL = { win: 30, stride: 3, attackR: 3, defendFrac: 0.1 };   // win en lignes (30 = 1 s à 30 Hz) ; attackR en m ; defendFrac × demi-longueur
const VS = 5, r5 = (v) => Math.round(v * 1e5) / 1e5, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const RB = ['self', 'ally', 'opp1', 'opp2'], RC = ['x', 'z', 'vx', 'vz', 'fx', 'fz', 'dpuck'];
export const TACTIC_NAMES = ['puck_x', 'puck_z', 'puck_vx', 'puck_vz', ...RB.flatMap((b) => RC.map((c) => `${b}_${c}`)), 'ally_dist', 'score_diff', 'time_left'];

// blocks = [self, ally, opp1, opp2] en coordonnées monde ; score = [mien, adverse] ; les adversaires sont triés du plus proche au plus éloigné du palet (ordre canonique).
export function tacticFeatures({ blocks, puck, arena, team, score, timeLeft, period = 300 }) {
  const s = team === 0 ? 1 : -1, hw = arena.width / 2, hl = arena.length / 2, L = arena.length, d = (o) => Math.hypot(o.x - puck.x, o.z - puck.z);
  const [me, ally, ...opps] = blocks, [o1, o2] = [...opps].sort((a, b) => d(a) - d(b));
  const T = (o) => [s * o.x / hw, s * o.z / hl, s * o.vx / VS, s * o.vz / VS, s * o.fx, s * o.fz, d(o) / L];
  return [s * puck.x / hw, s * puck.z / hl, s * puck.vx / VS, s * puck.vz / VS, ...T(me), ...T(ally), ...T(o1), ...T(o2),
    Math.hypot(me.x - ally.x, me.z - ally.z) / L, clamp(score[0] - score[1], -5, 5) / 5, clamp(timeLeft / period, 0, 1)].map(r5);
}

// win = images consécutives (rowToFrame) du même segment ; k = robot observé (0/1) ; le robot j = 1-k est son équipier.
export function labelWindow(win, k, { arena, team }, P = DEFAULT_LABEL) {
  const s = team === 0 ? 1 : -1, hl = arena.length / 2, hw = arena.width / 2, j = 1 - k;
  const dmin = (i) => Math.min(...win.map((f) => Math.hypot(f.blocks[i].x - f.puck.x, f.blocks[i].z - f.puck.z)));
  const di = dmin(k), dj = dmin(j), zMean = win.reduce((a, f) => a + s * f.blocks[k].z, 0) / win.length;
  const role = di < P.attackR && di <= dj ? 0 : zMean > P.defendFrac * hl ? 1 : 2;     // attaque : le plus proche du palet et à portée ; défense : reste dans sa moitié ; sinon soutien
  const e = win[win.length - 1].blocks[k];
  return { role, target: [r5(clamp(s * e.x / hw, -1, 1)), r5(clamp(s * e.z / hl, -1, 1))] };
}

export function buildTactics(texts, names = [], opts = {}) {
  const P = { ...DEFAULT_LABEL, ...opts }, d = { schema: 1, kind: 'tactic2v2', feature_names: TACTIC_NAMES, roles: ROLES, label: P, hz: null, arena: null, X: [], role: [], target: [], sid: [], sessions: [], skipped: [], roleCounts: [0, 0, 0] };
  texts.forEach((txt, k) => {
    const name = names[k] ?? `session${k}`, { header, rows } = parseJSONL(txt), a = header.arena;
    if (header.mode !== '2v2' || header.schema !== 1 || (header.extra || []).join() !== EXTRA_2V2.join()) return d.skipped.push({ name, reason: 'mode/schema' });
    if (!d.arena) { d.arena = { width: a.width, length: a.length, unit: a.unit || 1 }; d.hz = header.hz; }
    if (a.width !== d.arena.width || a.length !== d.arena.length) return d.skipped.push({ name, reason: 'arène différente' });
    const fr = rows.map((r) => rowToFrame(r, 4, 3)), sid = d.sessions.length, period = header.settings?.periodDuration || 300; let n = 0;
    for (let i = 0; i + P.win < fr.length; i += P.stride) {
      const w = fr.slice(i, i + P.win + 1), f = w[0];
      if (w[w.length - 1].seg !== f.seg) continue;                                       // fenêtre à cheval sur un but / une remise en jeu : ignorée
      for (const kk of [0, 1]) {
        if (f.blocks[kk].ctl !== 0) continue;
        const o = [kk, 1 - kk, 2, 3], blocks = o.map((x) => f.blocks[x]), win = w.map((g) => ({ puck: g.puck, blocks: [g.blocks[kk], g.blocks[1 - kk]] })), lab = labelWindow(win, 0, { arena: d.arena, team: header.team }, P);
        d.X.push(tacticFeatures({ blocks, puck: f.puck, arena: d.arena, team: header.team, score: [f.extra[0], f.extra[1]], timeLeft: f.extra[2], period }));
        d.role.push(lab.role); d.target.push(lab.target); d.sid.push(sid); d.roleCounts[lab.role]++; n++;
      }
    }
    d.sessions.push({ name, rows: n, team: header.team, humans: [0, 1].filter((x) => rows[0] && fr[0].blocks[x].ctl === 0).length });
  });
  return d;
}
