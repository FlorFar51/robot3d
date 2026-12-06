// Pondération « intelligente » des lignes d'entraînement (EXPÉRIMENTAL). Pur, sans DOM.
// Le poids d'une ligne peut dépendre du FUTUR (c'est une importance de la cible) ; les entrées X du réseau, elles, ne changent pas (cf. dataset.js / egoFeatures).
// Signaux, avec les mêmes seuils que metrics.js : contact = distance robot-palet < contactR×unit ; inactif = vitesse < idleSpeed×unit hors contact ;
// recherche inefficace = loin du palet (> 2,5 contactR) sans s'en rapprocher. Aucune fenêtre ne franchit un changement de segment (pause = but, remise en jeu...).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const WEIGHT_DEFAULTS = {
  hz: 30, contactR: 1.3, idleSpeed: 0.2, moveThr: 1.5, neutral: 0.15,
  preWin: 1.0,          // s : une ligne qui précède un contact de moins de preWin secondes est valorisée (d'autant plus que le contact est proche)
  progWin: 1.0, progRef: 1.0,   // s ; progression du palet (× unit) vers le but adverse qui donne le boost maximal
  boostPre: 1.0, boostProg: 1.0, boostCtl: 0.4, ownGoalPenalty: 0.3,
  jumpR: 3.5,          // × unit par ligne (≈ 10 m/s à 30 Hz) : au-delà = téléportation
  idleWeight: 0.35, searchWeight: 0.6, floor: 0.25, cap: 3,
};

// frames : [{ seg, puck:{x,z,vx,vz}, self:{x,z,fx,fz,vx,vz,w,f,t} }] consécutives (toutes les lignes de la session, y compris celles pilotées par le modèle).
export function rowWeights(frames, { team = 0, arena, ...o }) {
  const P = { ...WEIGHT_DEFAULTS, ...o }, U = arena.unit || 1, n = frames.length, az = team === 0 ? -1 : 1;   // az : direction z du but adverse
  const N = Math.max(1, Math.round(P.preWin * P.hz)), M = Math.max(1, Math.round(P.progWin * P.hz));
  const w = new Array(n).fill(1), info = { pre: 0, prog: 0, idle: 0, search: 0, saved: 0, defend: 0, reorient: 0, anticip: 0 };
  const d = frames.map((f) => Math.hypot(f.puck.x - f.self.x, f.puck.z - f.self.z)), con = d.map((v) => v < P.contactR * U);
  // Fin de fenêtre : changement de segment OU saut impossible entre deux lignes (exercice « Placer » : robot/palet téléportés sans pause enregistrée dans les anciennes sessions).
  const jump = (a, b) => Math.hypot(b.puck.x - a.puck.x, b.puck.z - a.puck.z) > P.jumpR * U || Math.hypot(b.self.x - a.self.x, b.self.z - a.self.z) > P.jumpR * U;
  const segEnd = new Array(n); for (let i = n - 1; i >= 0; i--) segEnd[i] = i + 1 < n && frames[i + 1].seg === frames[i].seg && !jump(frames[i], frames[i + 1]) ? segEnd[i + 1] : i;
  const head = (f, dist) => Math.acos(clamp((f.self.fx * (f.puck.x - f.self.x) + f.self.fz * (f.puck.z - f.self.z)) / (dist || 1), -1, 1));
  for (let i = 0; i < n; i++) {
    const f = frames[i], me = f.self, p = f.puck, e1 = Math.min(segEnd[i], i + N), e2 = Math.min(segEnd[i], i + M), spd = Math.hypot(me.vx || 0, me.vz || 0);
    let boost = 0, pre = 0;
    if (!con[i]) for (let j = i + 1; j <= e1; j++) if (con[j]) { pre = 1 - (j - i) / (N + 1); break; }
    boost += P.boostPre * pre;
    let nc = 0, inv = false; for (let j = i; j <= e2; j++) if (con[j]) { nc++; inv = true; }
    boost += P.boostCtl * (nc / (e2 - i + 1));
    let pen = 1;
    if (inv && e2 > i) {   // la progression n'est créditée que si le robot a réellement touché le palet dans la fenêtre
      const prog = az * (frames[e2].puck.z - p.z) / U;
      boost += P.boostProg * clamp(prog / P.progRef, 0, 1);
      if (prog < -0.5 * P.progRef) pen = 1 - P.ownGoalPenalty;
    }
    // comportements à préserver : défense, réorientation, anticipation (jamais réduits)
    const ownZ = -az, dz = ownZ * p.z, vzOwn = ownZ * (p.vz || 0), pspd = Math.hypot(p.vx || 0, p.vz || 0);
    const defend = dz > 0 && (vzOwn > P.moveThr * U || ownZ * me.z > dz + 0.5 * U);
    const eNow = head(f, d[i]), eFut = head(frames[e2], d[e2]);
    const reorient = eNow > 0.5 && (eNow - eFut > 0.3 || Math.abs(me.t || 0) > 0.3);
    const px = p.x + (p.vx || 0) * 0.5 - me.x, pz = p.z + (p.vz || 0) * 0.5 - me.z, pl = Math.hypot(px, pz) || 1;
    const anticip = pspd > P.moveThr * U && ((me.vx || 0) * px + (me.vz || 0) * pz) / pl > 0.3 * U;
    const protect = defend || reorient || anticip;
    let red = 1;
    const idle = spd < P.idleSpeed * U && !con[i] && Math.abs(me.f || 0) < P.neutral && Math.abs(me.t || 0) < P.neutral && pre === 0 && (e2 === i || Math.min(...d.slice(i, e2 + 1)) > d[i] - 0.5 * U);
    const closing = e2 > i ? (d[i] - d[e2]) / ((e2 - i) / P.hz) : Infinity;
    const search = !idle && d[i] > 2.5 * P.contactR * U && closing < 0.3 * U && pre === 0 && !inv;
    if (idle) red = P.idleWeight; else if (search) red = P.searchWeight;
    if (defend) info.defend++; if (reorient) info.reorient++; if (anticip) info.anticip++;
    if ((idle || search) && protect) { red = 1; info.saved++; } else if (idle) info.idle++; else if (search) info.search++;   // saved = réduction annulée car comportement à préserver
    if (pre > 0) info.pre++; if (boost - P.boostPre * pre - P.boostCtl * (nc / (e2 - i + 1)) > 0.2) info.prog++;
    w[i] = clamp((1 + boost) * red * pen, P.floor, P.cap);
  }
  return { w, info, params: P };
}

// Ramène la moyenne des poids à 1 : l'importance relative d'une session (ex. ×2 des corrections DAgger) est conservée.
export function normalizeMean(ws) { const s = ws.reduce((a, b) => a + b, 0); return s > 0 ? ws.map((v) => v * ws.length / s) : ws; }
