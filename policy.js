// Inférence du contrôleur appris (ONNX Runtime Web injecté) + cadence/état par robot. Pas de dépendance DOM : testable sous Node.
import { egoFeatures, FEATURE_NAMES } from './features.js';

let ortQueue = Promise.resolve();   // voir loadPolicy
export async function loadPolicy(bytes, meta, ort) {
  if (meta.kind !== 'ctrl1v1') throw new Error('Modèle incompatible (kind)');
  if (meta.feature_names.join() !== FEATURE_NAMES.join()) throw new Error('Features du modèle ≠ features du jeu : réexporter le dataset et réentraîner');
  const sess = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  // Les appels sont SÉRIALISÉS par session : deux robots qui jouent le même modèle (ex. s0 contre s0 + secours) ne lancent plus deux sess.run en même temps sur la même session ONNX
  // (ORT Web WASM ne garantit pas les appels concurrents ; l'échec était avalé en silence et le robot restait immobile).
  return { meta, run(feat) {
    const job = ortQueue.then(() => sess.run({ features: new ort.Tensor('float32', Float32Array.from(feat), [1, feat.length]) })).then((o) => Array.from(o.cmd.data));
    ortQueue = job.catch(() => {}); return job;   // file UNIQUE pour toutes les sessions : un seul sess.run à la fois dans le moteur WASM (candidat et adversaire partagent le même moteur)
  } };
}

const clamp = (v) => Math.max(-1, Math.min(1, v));

// Une inférence ORT Web est asynchrone : on garde la dernière commande reçue (retard max ≈ 1 période + temps d'inférence), jamais d'inférences empilées.
export function createController(policy, { hz = 30 } = {}) {
  const st = new Map(), period = 1 / hz;
  return {
    errors: 0, lastError: null,
    cmd(key, dt, getInputs) {
      let s = st.get(key); if (!s) st.set(key, s = { t: period, busy: false, f: 0, tt: 0 });
      s.t += dt;
      if (s.t >= period && !s.busy) {
        s.t = 0;
        const i = getInputs();
        if (i) {
          s.busy = true;
          const feat = egoFeatures({ self: { ...i.self, f: s.f, t: s.tt }, opp: i.opp, puck: i.puck, arena: i.arena, team: i.team });
          s.p = Promise.resolve().then(() => policy.run(feat)).then((o) => { if (o && Number.isFinite(o[0]) && Number.isFinite(o[1])) { s.f = clamp(o[0]); s.tt = clamp(o[1]); } })
            .catch((e) => { this.errors++; this.lastError = String((e && e.message) || e); }).finally(() => { s.busy = false; });
        }
      }
      return { f: s.f, t: s.tt };
    },
    observe(key, c) { let s = st.get(key); if (!s) st.set(key, s = { t: period, busy: false, f: 0, tt: 0 }); s.f = clamp(c.f); s.tt = clamp(c.t); },
    reset(key) { key === undefined ? st.clear() : st.delete(key); },
    settle() { return Promise.all([...st.values()].map((s) => s.p)); },   // attend les inférences en vol (évaluation déterministe)
  };
}
