// Enregistreur de démonstrations (pur, sans DOM). Format : JSONL versionné.
// Ligne 1 = en-tête JSON ; lignes suivantes = tableaux de nombres selon header.cols (np.array([json.loads(l) ...]) suffit).
// Alignement : chaque ligne = état AVANT le pas physique + commandes appliquées PENDANT ce pas (paire directe état -> action).
// seg : numéro de segment continu (incrémenté après toute interruption : but, remise en jeu...) ; ne pas empiler d'historique à travers deux seg.
import { columns, frameToRow, BLOCKS_1V1 } from './features.js';   // 2v2 : createRecorder({ blocks: BLOCKS_2V2, extra: EXTRA_2V2 })

export const SCHEMA = 1;

export function createRecorder({ hz = 30, blocks = BLOCKS_1V1, extra = [] } = {}) {
  const period = 1 / hz;
  let rows = [], header = null, acc = 0, time = 0, seg = 0, brk = false, active = false;
  return {
    get recording() { return active; },
    get samples() { return rows.length; },
    get duration() { return time; },
    start(meta = {}) {
      rows = []; acc = period; time = 0; seg = 0; brk = false; active = true;   // acc = period : premier échantillon immédiat
      header = { schema: SCHEMA, mode: blocks.length === 2 ? '1v1' : '2v2', hz, blocks, extra, cols: columns(blocks, extra),
        cmd_convention: 'f<0 = crochets en avant ; t>0 = tourner a droite ; valeurs dans [-1,1]',
        alignment: 'etat avant le pas physique ; f,t = commandes appliquees pendant ce pas',
        ctl: { 0: 'human', 1: 'baseline_ai', 2: 'model', 3: 'handback' }, ...meta };
    },
    pause() { brk = true; },
    tick(dt, getFrame) {
      if (!active) return;
      time += dt; acc += dt;
      if (acc < period - 1e-9) return;
      acc = Math.min(acc - period, period);
      const frame = getFrame();
      if (!frame || frame.blocks.length !== blocks.length || (frame.extra || []).length !== extra.length) return;
      if (brk) { seg++; brk = false; }
      rows.push(frameToRow(time, seg, frame));
    },
    stop() { active = false; return { header: { ...header, samples: rows.length, duration: Math.round(time * 100) / 100 }, rows }; },
    toJSONL() { const h = { ...header, samples: rows.length, duration: Math.round(time * 100) / 100 }; return JSON.stringify(h) + '\n' + rows.map((r) => JSON.stringify(r)).join('\n') + '\n'; },
  };
}

export function parseJSONL(text) {
  const [h, ...l] = text.split('\n').filter(Boolean);
  return { header: JSON.parse(h), rows: l.map((x) => JSON.parse(x)) };
}
