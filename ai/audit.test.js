import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDataset } from './dataset.js';
import { createRecorder } from './recorder.js';
import { auditSession } from '../training/audit_sessions.mjs';

const arena = { width: 1.65, length: 3.3, unit: 0.1 }, blk = (o = {}) => ({ x: 0, z: 1, fx: 0, fz: -1, vx: 0, vz: 0, w: 0, f: 0, t: 0, ctl: 0, ...o });
// 20 lignes où le pilote pousse à fond alors que le robot est à l'arrêt, puis 20 lignes normales (robot en mouvement)
const session = (blocked, moving = 20, back = false) => {
  const r = createRecorder({ hz: 30 }); r.start({ team: 0, arena, hz: 30 });
  for (let i = 0; i < blocked + moving; i++) { const stuck = i < blocked; r.tick(1 / 30, () => ({ team: 0, puck: { x: 0.2, z: -1, vx: 0, vz: 0 }, blocks: [blk({ f: back ? 1 : -1, vz: stuck ? 0 : -0.5 }), blk({ x: 0.5, z: -1, ctl: 1 })] })); }
  return r.toJSONL();
};

test('dropBlocked retire les longues poussées à l’arrêt, garde les courtes et les lignes en mouvement', () => {
  assert.equal(buildDataset([session(20)]).X.length, 40);
  assert.equal(buildDataset([session(20)], [], { dropBlocked: true }).X.length, 20);
  assert.equal(buildDataset([session(8)], [], { dropBlocked: true }).X.length, 28, 'moins de 0,5 s : conservé');
});

test('audit : signale les poussées à l’arrêt, le recul excessif et les sessions trop courtes', () => {
  const a = auditSession(session(20, 400), 'a'); assert.ok(a.flags.length === 0 || a.blocked < 0.05, JSON.stringify(a.flags));
  const b = auditSession(session(200, 100), 'b'); assert.ok(b.flags.some((f) => /arrêt/.test(f)), JSON.stringify(b.flags));
  const c = auditSession(session(0, 400, true), 'c'); assert.ok(c.flags.some((f) => /recul/.test(f)));
  assert.ok(auditSession(session(0, 40), 'd').flags.includes('trop courte'));
});
