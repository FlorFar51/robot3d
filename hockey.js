// Règles du mode Hockey : logique pure (aucune dépendance à Three ni à Rapier).
// Testée par hockey.test.js (node --test). Repère : x = largeur, z = longueur, y = haut.
// Équipe 0 (bleue) défend le but z = +L/2 et attaque z = -L/2 ; équipe 1 (rouge) l'inverse.
// Les crochets du robot sont à l'avant du châssis (axe +z local) : « avancer » = crochets devant.

export const RULES = {
  countdown: 3,      // s : compte à rebours avant chaque remise en jeu (valeur d'origine : 3 s)
  intermission: 4,   // s : pause entre la fin du temps réglementaire (égalité) et la mort subite
  stallSpeed: 0.4,   // m/s : en dessous, le palet est considéré immobile
  stallTime: 6,      // s : palet immobile -> remise en jeu au centre
  holdHeight: 4.5,   // m : hauteur où le palet attend la remise en jeu (valeur d'origine)
  periods: 1,        // règlement §4.1 : la partie dure 5 minutes, sans périodes (cfg.periodDuration = durée du match)
  goalBanner: 2,     // s : durée d'affichage du bandeau « BUT »
  flipTime: 3,       // s : un robot renversé aussi longtemps est replacé à sa position de départ
};

// Mise à l'échelle du terrain par format. Le réglage fieldWidth × fieldLength du 1v1 est la référence
// (c'est le terrain déjà réglé par l'utilisateur) ; chaque robot supplémentaire par équipe ajoute 20 %.
export function fieldScale(n) { return 1 + 0.2 * (n - 1); }
export function arenaFor(n, { fieldWidth, fieldLength, fieldGrow }) {
  const scale = fieldGrow === 0 ? 1 : fieldScale(n);   // fieldGrow = 0 : ring unique du règlement Micro, quel que soit le format
  return { width: fieldWidth * scale, length: fieldLength * scale, scale };
}

// Position de départ du robot `slot` (0..n-1) de l'équipe `team`. yaw = π : crochets vers -z.
export function startPose(team, slot, n, arena) {
  const side = team === 0 ? 1 : -1;
  const spacing = arena.width / (n + 1);
  return { x: (slot - (n - 1) / 2) * spacing, z: side * arena.length * 0.3, yaw: team === 0 ? Math.PI : 0 };
}

// Affecte chaque joueur humain à un robot de son équipe. Les robots sont créés par emplacement,
// dans l'ordre équipe 0 puis équipe 1 : index = slot * 2 + team.
export function assignPlayersToTeams(choices, teamSize, { solo = false } = {}) {
  const capacity = Math.max(1, Math.min(3, Math.round(teamSize) || 1));
  const used = [0, 0], assigned = [];
  for (let i = 0; i < choices.length; i++) {
    let team = solo ? 0 : (Number(choices[i]) === 1 ? 1 : 0);
    if (used[team] >= capacity) team = solo ? 0 : 1 - team;
    if (used[team] >= capacity) { assigned.push(-1); continue; }
    const slot = used[team]++;
    assigned.push(solo ? slot : slot * 2 + team);
  }
  return assigned;
}

// Composante verticale de l'axe « haut » du robot (1 = à l'endroit, < 0.35 = renversé).
export function upY(q) { return 1 - 2 * (q.x * q.x + q.z * q.z); }

// Direction horizontale des crochets (axe +z local) à partir du quaternion {x,y,z,w}.
export function hookDir(q) {
  const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
  const l = Math.hypot(fx, fz) || 1;
  return { fx: fx / l, fz: fz / l };
}

// But : le palet doit avoir franchi entièrement la ligne (centre au-delà de ligne + rayon),
// entre les poteaux (palet entièrement dans l'ouverture). Renvoie l'équipe qui marque, ou -1.
export function goalScorer(p, c) {
  const r = c.puckRadius;
  if (Math.abs(p.x) + r >= c.goalWidth / 2) return -1;
  if (p.z > c.arenaL / 2 + r) return 1;
  if (p.z < -c.arenaL / 2 - r) return 0;
  return -1;
}

// Palet sorti du jeu (hors du terrain et des buts) : sert de filet de sécurité.
export function puckOut(p, c) {
  const u = c.unit || 1;
  return Math.abs(p.x) > c.arenaW / 2 + u || Math.abs(p.z) > c.arenaL / 2 + c.goalDepth + u
    || p.y < -2 * u || p.y > c.wallH + 8 * u;
}

export function createMatch(cfg) {
  return {
    cfg, phase: 'countdown', t: RULES.countdown, period: 1, clock: cfg.periodDuration,
    score: [0, 0], overtime: false, winner: null, stall: 0, lastScorer: -1, armed: true, flash: 0,
  };
}

// Seuls le départ, la pause avant la mort subite et la fin verrouillent les commandes : jamais après un but.
export function isLocked(m) { return m.phase === 'countdown' || m.phase === 'intermission' || m.phase === 'ended'; }

// Palet ramené au centre (phase 'goal' après un but, 'reset' sinon) : les robots restent libres.
function puckReturn(m, ev, phase) { m.phase = phase; m.t = m.cfg.goalDelay; m.stall = 0; ev.push({ type: 'puckReturn' }); }
function faceoff(m, ev) { m.phase = 'countdown'; m.t = RULES.countdown; m.stall = 0; ev.push({ type: 'faceoff' }); }
function finish(m, ev, winner) { m.phase = 'ended'; m.winner = winner; ev.push({ type: 'end', winner }); }

// Fait avancer le match de dt secondes de temps de jeu. Renvoie la liste des événements :
// goal{team}, out, stall, puckReturn, overtime (égalité à la fin du temps), faceoff (départ de match ou de mort subite), release, end{winner}.
// Règlement §4.1/4.4 : un seul temps (cfg.periodDuration, 5 min), pas de limite de score (cfg.winningScore > 0 la rétablit, optionnel),
// et en cas d'égalité une mort subite sans limite de temps : le premier but gagne (le chrono compte alors le temps écoulé).
// cfg.resetPuck : true = le palet revient au centre après un but ; false = il reste en place et le jeu continue.
export function stepMatch(m, dt, puck) {
  const ev = [], c = m.cfg;
  m.flash = Math.max(0, m.flash - dt);
  if (m.phase === 'play') {
    if (m.overtime) m.clock += dt; else m.clock = Math.max(0, m.clock - dt);
    if (!m.armed && Math.abs(puck.z) < c.arenaL / 2 - c.puckRadius) m.armed = true;   // le palet est ressorti du but
    const team = m.armed ? goalScorer(puck, c) : -1;
    if (team >= 0) {
      m.score[team]++; m.lastScorer = team; m.flash = RULES.goalBanner; ev.push({ type: 'goal', team });
      if (m.overtime || (c.winningScore > 0 && m.score[team] >= c.winningScore)) { finish(m, ev, team); return ev; }
      if (c.resetPuck) puckReturn(m, ev, 'goal'); else m.armed = false;   // sans remise : un palet resté dans le but ne marque qu'une fois
      return ev;
    }
    if (puckOut(puck, c)) { ev.push({ type: 'out' }); puckReturn(m, ev, 'reset'); return ev; }
    if (c.autoReturnPuck !== false) {
      m.stall = Math.abs(puck.z) <= c.arenaL / 2 && puck.speed < RULES.stallSpeed * (c.unit || 1) ? m.stall + dt : 0;   // pas de « palet bloqué » au fond d'un but
      if (m.stall >= RULES.stallTime) { ev.push({ type: 'stall' }); puckReturn(m, ev, 'reset'); return ev; }
    } else m.stall = 0;
    if (!m.overtime && m.clock <= 0) {
      if (m.score[0] !== m.score[1]) finish(m, ev, m.score[0] > m.score[1] ? 0 : 1);
      else {   // pas d'égalité au hockey de robots : mort subite, remise en jeu comme au départ
        ev.push({ type: 'overtime' });
        m.overtime = true; m.clock = 0; m.phase = 'intermission'; m.t = RULES.intermission;
      }
    }
  } else if (m.phase === 'goal' || m.phase === 'reset') {
    m.t -= dt; if (m.t <= 0) { m.phase = 'play'; m.armed = true; ev.push({ type: 'release' }); }
  } else if (m.phase === 'intermission') {
    m.t -= dt;
    if (m.t <= 0) {
      faceoff(m, ev);
    }
  } else if (m.phase === 'countdown') {
    m.t -= dt; if (m.t <= 0) { m.phase = 'play'; ev.push({ type: 'release' }); }
  }
  return ev;
}

// Réglages de l'IA. Valeurs d'ORIGINE du dépôt : un entraînement par auto-jeu (27/11/2026) avait été fait avec aiMode vrai, configuration que le jeu n'utilise PAS en
// hockey (start(false) : les robots IA ont les mêmes paramètres de conduite que le joueur) ; dans la configuration réelle ces valeurs apprises perdaient (35 % de victoires
// contre les valeurs d'origine) et ont donc été abandonnées. Distances en unités de terrain (× arena.unit), angles en rad.
export const AI_TUNING = {
  throttleMax: 0.6,   // gaz du niveau 10 ; le niveau 1 reste à 0,3
  behind: 2.2,        // distance du point d'approche derrière le palet
  push: 2,            // distance de poussée au-delà du palet vers le but
  alongMin: 0.5,      // palet en avant d'au moins ceci pour foncer droit
  latMax: 1.4,        // écart latéral maximal pour foncer droit
  nearSlow: 0.8,      // facteur de gaz près du palet
  nearDist: 3,        // distance « près du palet »
  gain: 0.9,          // gain de braquage
  angCut: 1.2,        // angle au-delà duquel le robot ne roule plus
  clearZone: 0.4,     // contournement seulement si le palet est à moins de cette fraction de la longueur de la ligne de but défendu (1 = partout ; mesuré : partout, l'IA perdait 33 % de ses matchs en 2v2)
  clear: 1.6,         // distance de contournement du palet quand il est sur la trajectoire vers le point d'approche (ajout 28/11/2026)
  guardThr: 0.8,      // gaz relatif du défenseur
  guardX: 0.8,        // suivi latéral du palet par le défenseur (origine 0,5 ; 0,8 le fait bouger davantage sans coût mesuré)
  guardSp: 4,         // écart entre défenseurs
  guardZ: 0.32,       // profondeur de base du défenseur, fraction de la longueur depuis le centre vers son but
  guardK: 0,          // suivi en profondeur : fraction du chemin entre sa position de base et le palet (0 = position fixe, comportement d'origine)
  guardDead: 0.8,     // zone morte du défenseur (unités) : il ne bouge pas s'il est plus près que cela de son point cible (origine 2)
  guardLim: 2,        // marge latérale du défenseur par rapport aux murs
};

// Difficulté de l'IA, de 1 (débutant) à 10 (expert) : vitesse maximale, délai de réaction (s), erreur de visée (rad)
// et approche « derrière le palet » (smart, vrai à TOUS les niveaux : sans elle, le robot pousse le palet n'importe où, y compris dans son propre but ;
// mesuré : niveau 5 sans smart = 2 buts adverses et 0 contre son camp sur 20 scénarios mais dont 18 sans but, niveau 3 = 2 buts contre son camp sur 2). Réglé par mesures (voir PROJECT_CONTEXT.md) : le gain de
// vitesse est régulier de 0,3 à AI_TUNING.throttleMax ; l'anticipation du palet faisait perdre ; l'approche derrière le palet compte en 2v2.
export function aiProfile(level) {
  const l = Math.min(10, Math.max(1, Math.round(Number.isFinite(level) ? level : 5))), t = (l - 1) / 9;
  return { throttle: 0.3 + (AI_TUNING.throttleMax - 0.3) * t, delay: 0.3 * (1 - t), noise: 0.35 * (1 - t), smart: true };
}

// IA minimale : le robot le plus proche du palet l'attaque (il se place derrière le palet, sur l'axe
// palet -> but adverse, puis fonce), les autres défendent entre le palet et leur but.
// Renvoie {f,t} dans la convention du jeu : f < 0 = rouler crochets en avant ; t > 0 = tourner à droite
// (yaw négatif). self = {x,z,fx,fz} (fx,fz = direction des crochets).
export function aiCommand({ self, team, slot, n, role, puck, arena, profile = aiProfile(10), aimNoise = 0 }) {
  const attack = team === 0 ? -1 : 1, own = -attack, u = arena.unit || 1;   // u : échelle des distances (1 = ancien terrain)
  let tx, tz;
  if (role === 'chase') {
    const px = puck.x, pz = puck.z;
    const gz = attack * arena.length / 2;
    let dx = -px, dz = gz - pz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const rx = px - self.x, rz = pz - self.z;
    const along = rx * dx + rz * dz, lateral = Math.abs(rx * dz - rz * dx);
    if (!profile.smart) { tx = px; tz = pz; }                                  // débutant : fonce droit sur le palet
    else if (along > AI_TUNING.alongMin * u && lateral < AI_TUNING.latMax * u) { tx = px + dx * AI_TUNING.push * u; tz = pz + dz * AI_TUNING.push * u; }
    else {
      // point d'approche derrière le palet, ramené dans le ring ; si on y est déjà (palet collé à un mur), on attaque le palet
      const sx = Math.max(-arena.width / 2 + u, Math.min(arena.width / 2 - u, px - dx * AI_TUNING.behind * u));
      const sz = Math.max(-arena.length / 2 + u, Math.min(arena.length / 2 - u, pz - dz * AI_TUNING.behind * u));
      if (Math.hypot(sx - self.x, sz - self.z) < 0.8 * u) { tx = px; tz = pz; }
      else {
        // Si le palet est sur le chemin vers le point d'approche (robot entre le palet et le but adverse), y aller en ligne droite le pousse vers
        // son propre but (mesuré : tous les buts contre son camp du test à un robot). On passe d'abord sur le côté du palet.
        const clear = AI_TUNING.clear * u, vx = sx - self.x, vz = sz - self.z, vv = vx * vx + vz * vz;
        const k = vv > 0 ? ((px - self.x) * vx + (pz - self.z) * vz) / vv : 0;
        const cx = self.x + vx * Math.max(0, Math.min(1, k)), cz = self.z + vz * Math.max(0, Math.min(1, k));
        const nearOwnGoal = Math.abs(pz - own * arena.length / 2) < AI_TUNING.clearZone * arena.length;   // le contournement coûte du temps : seulement près de son but
        if (nearOwnGoal && k > 0 && k < 1 && Math.hypot(px - cx, pz - cz) < clear) {
          const qx = -dz, qz = dx;                                              // axe latéral, perpendiculaire à palet -> but adverse
          const inside = (side) => { const wx = px + qx * side * clear * 1.5, wz = pz + qz * side * clear * 1.5; return Math.abs(wx) < arena.width / 2 - u && Math.abs(wz) < arena.length / 2 - u; };
          let side = (self.x - px) * qx + (self.z - pz) * qz >= 0 ? 1 : -1;
          if (!inside(side) && inside(-side)) side = -side;
          tx = px + qx * side * clear * 1.5; tz = pz + qz * side * clear * 1.5;
        } else { tx = sx; tz = sz; }
      }
    }
  } else {
    // Défenseur : position de base (guardZ) + suivi latéral du palet (guardX) et, si guardK > 0, suivi en profondeur.
    // Mesuré avec la position fixe d'origine : un défenseur reste immobile jusqu'à 91 % du temps (0,6 m parcourus en 40 s).
    const lim = arena.width / 2 - AI_TUNING.guardLim * u, gz = own * arena.length * AI_TUNING.guardZ;
    tx = Math.max(-lim, Math.min(lim, puck.x * AI_TUNING.guardX + (slot - (n - 1) / 2) * AI_TUNING.guardSp * u));
    tz = gz + (puck.z - gz) * AI_TUNING.guardK;
  }
  tx = Math.max(-arena.width / 2 + u, Math.min(arena.width / 2 - u, tx));
  tz = Math.max(-arena.length / 2 + u, Math.min(arena.length / 2 - u, tz));
  const dx = tx - self.x, dz = tz - self.z, dist = Math.hypot(dx, dz);
  if (role !== 'chase' && dist < AI_TUNING.guardDead * u) return { f: 0, t: 0 };
  // angle signé (yaw positif = de +z vers +x) entre les crochets et la cible
  const ang = Math.atan2(self.fz * dx - self.fx * dz, self.fx * dx + self.fz * dz) + aimNoise;
  // t est une vitesse de rotation demandée (le robot l'asservit) : un simple gain proportionnel sur l'angle suffit, sans dépassement
  const t = Math.max(-1, Math.min(1, -AI_TUNING.gain * ang));
  // près du palet on ralentit : à pleine vitesse le nez le renvoie au lieu de le conduire
  const near = role === 'chase' && Math.hypot(puck.x - self.x, puck.z - self.z) < AI_TUNING.nearDist * u ? AI_TUNING.nearSlow : 1;
  const f = -(Math.abs(ang) > AI_TUNING.angCut ? 0 : (1 - Math.abs(ang) / AI_TUNING.angCut) * (role === 'chase' ? 1 : AI_TUNING.guardThr)) * profile.throttle * near;
  return { f, t };
}

// Nez arrondi du robot (règlement Robocore 15/01/2024, §2.8.5 et 2.8.6). Repère local au nez : x = largeur,
// z = avant (0 = face avant du châssis, noseLength = pointe). Le creux est un arc de cercle (rayon `radius`) dont le
// fond est à `depth` de la pointe. Règles : le palet ne peut pas être retenu au-delà de la moitié de son diamètre
// (depth <= rayon du palet) ; ouverture à la pointe >= minOpening (40 mm en Micro, 80 mm en Pro/Mini).
export function scoopShape({ baseWidth, noseLength, puckDiameter, radius, depth, minOpening = 0.04 }) {
  const rp = puckDiameter / 2;
  let d = Math.max(0.001, Math.min(depth, rp, noseLength - 0.005));            // §2.8.5 + 5 mm de fond plein
  let r = Math.max(radius, rp);                                                  // le palet doit tenir dans le creux
  const need = (minOpening * minOpening / 4 + d * d) / (2 * d);                  // rayon donnant exactement l'ouverture minimale
  r = Math.max(r, need);
  const cap = (baseWidth - 0.02) / 2;                                            // 1 cm de paroi de chaque côté
  if (Math.sqrt(r * r - (r - d) * (r - d)) > cap) r = (cap * cap + d * d) / (2 * d);
  const half = Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))), zc = noseLength - d + r;
  return { radius: r, depth: d, opening: 2 * half, half, zc, noseLength, baseWidth,
           clamped: r !== radius || d !== depth };
}

// Polygones convexes (x,z) du nez : un pour chaque côté plein, `steps` tranches dans le creux. Source unique pour
// l'affichage ET les collisions ; un robot importé fournira ses propres polygones convexes ici.
export function noseParts(sh, steps = 10) {
  const { baseWidth: W, noseLength: N, half, zc, radius: r } = sh, zArc = x => zc - Math.sqrt(Math.max(0, r * r - x * x));
  const parts = [[[-W / 2, 0], [-half, 0], [-half, N], [-W / 2, N]], [[half, 0], [W / 2, 0], [W / 2, N], [half, N]]];
  for (let i = 0; i < steps; i++) {
    const a = -half + 2 * half * i / steps, b = -half + 2 * half * (i + 1) / steps;
    parts.push([[a, 0], [b, 0], [b, zArc(b)], [a, zArc(a)]]);
  }
  return parts;
}

// Conformité au règlement Hockey Micro. Renvoie la liste des écarts (vide = conforme).
export function microCheck(s) {
  const bad = [];
  if (s.mass > 0.454 + 1e-9) bad.push('masse > 454 g');
  if (s.baseWidth > 0.2 + 1e-9) bad.push('largeur > 20 cm');
  if (s.baseLength + s.hookLength > 0.2 + 1e-9) bad.push('longueur > 20 cm');
  if (!s.importedRobot) {   // nez paramétrique ; pour un robot importé, la forme du nez n'est pas contrôlée
    const sh = scoopShape({ baseWidth: s.baseWidth, noseLength: s.hookLength, puckDiameter: s.hockeyPuckDiameter, radius: s.scoopRadius, depth: s.scoopDepth });
    if (sh.opening < 0.04 - 1e-9) bad.push('ouverture du nez < 40 mm');
    if (s.scoopDepth > s.hockeyPuckDiameter / 2 + 1e-9) bad.push('creux plus profond que la moitié du palet');
  }
  return bad;
}

// Contour (x,z) fermé du nez, pour l'affichage : face arrière, côtés, pointes et arc du creux.
export function noseOutline(sh, steps = 10) {
  const { baseWidth: W, noseLength: N, half, zc, radius: r } = sh, pts = [[-W / 2, 0], [W / 2, 0], [W / 2, N], [half, N]];
  for (let i = 0; i <= steps; i++) { const x = half - 2 * half * i / steps; pts.push([x, zc - Math.sqrt(Math.max(0, r * r - x * x))]); }
  return pts.concat([[-half, N], [-W / 2, N]]);
}
