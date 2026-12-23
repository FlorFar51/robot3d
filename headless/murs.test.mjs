// Jeu réel sous Node : blocage contre les murs, coincement rare, soulèvement par le nez.  node --test headless/murs.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { register } from 'node:module';
register('./loader.mjs', import.meta.url);
const { boot } = await import('./boot.mjs');
const { env } = await boot({ root: new URL('../', import.meta.url), query: 'humanPlayers=2&teamSize=1', recovery: false });
const d = globalThis.__rpl.game, [R, O] = d.robots, b = R.robot, dt = d.world.timestep;
d.start(false);
let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const run = (keys, sec) => { for (const k of 'zsqd') d.keys[k] = keys.includes(k); for (let i = 0; i < sec / dt; i++) env.step(); };
function put(body, x, z, yaw) { body.setTranslation({ x, y: .06, z }, true); body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); R.prevSpd = 0; R.jamT = 0; }
const park = () => put(O.robot, -.5, 0, 0);
run('', 3.5);

test('aucun mur ne pince le robot contre le sol', () => {
  let wedged = 0;
  for (let n = 0; n < 75; n++) {
    park();
    const side = rnd() < .5 ? 1 : -1, end = n % 2 === 0;
    const tx = end ? (rnd() - .5) * d.goalWidth * 1.3 : side * d.width / 2, tz = end ? side * (d.length / 2 + .03) : (rnd() - .5) * 2.7;
    const x = (rnd() - .5) * 1.1, z = tz - Math.sign(tz || 1) * (.35 + rnd() * .6);
    const rev = rnd() < .25, gas = rev ? 's' : 'z';
    put(b, x, z, Math.atan2(tx - x, tz - z) + (rev ? 0 : Math.PI) + (rnd() - .5) * .3);
    run('', .2); run(gas, 1 + rnd() * 2); run(gas + (rnd() < .5 ? 'q' : 'd'), rnd() * 1.5);
    let pinned = false;
    for (let i = 0; i < b.numColliders(); i++) d.world.contactPairsWith(b.collider(i), (o) => { if (o.handle !== d.world.hockeyFloorHandle && o.parent().isFixed()) d.world.contactPair(b.collider(i), o, (m) => { if (m.numContacts() && Math.abs(m.normal().y) > .5) pinned = true; }); });
    if (pinned) wedged++;
  }
  console.log('robots pincés', wedged, '/ 75');
  assert.equal(wedged, 0);
});

test('coincement rare : se dégage après environ 1,2 s de gaz', () => {
  const escape = (chance) => {
    d.jam.chance = chance; park(); put(b, .3, .9, 0); run('', .3);
    put(b, .3, .9, Math.PI); run('z', 1);           // « z » roule vers -z local, donc vers le mur +z
    const from = b.translation().z; let t = 0;
    while (t < 4 && from - b.translation().z < .08) { run('s', dt); t += dt; }
    return t;
  };
  assert.ok(escape(0) < .6);
  const jammed = escape(1);
  assert.ok(jammed > 1 && jammed < 2.5, `sortie en ${jammed} s`);
});

test('le nez soulève l’adversaire sans le retourner', () => {
  d.jam.chance = 0;
  put(O.robot, 0, 0, Math.PI / 2); put(b, 0, .3, 0); run('', .3);
  let max = 0, up = 1; const y0 = O.robot.translation().y;
  d.keys.z = false; d.keys.s = true;                // nez en avant, dans le flanc adverse
  put(b, 0, -.3, 0);
  for (let i = 0; i < 1.5 / dt; i++) { env.step(); max = Math.max(max, O.robot.translation().y - y0); const q = O.robot.rotation(); up = Math.min(up, 1 - 2 * (q.x * q.x + q.z * q.z)); }
  d.keys.s = false;
  console.log('soulèvement max', (max * 1000).toFixed(1), 'mm, inclinaison min', up.toFixed(3));
  assert.ok(max > .008 && up > .9);   // sans soulèvement actif : environ 4 mm
});
test.after(() => setTimeout(() => process.exit(), 100));
