// IA de base comme RÉFÉRENCE de comportement (expérimental). hockey.aiCommand est une fonction pure de l'état (aucune mémoire interne) :
// on peut donc lui demander « que ferais-tu ici ? » pour n'importe quel état enregistré. On n'utilise que le cœur de décision (poursuite / placement derrière le palet),
// sans le bruit de visée, le retard ni l'anti-blocage du jeu (ils dépendent du temps réel).
import { aiCommand, aiProfile } from '../hockey.js';

// mode 'slow' (défaut) : seulement les états où le robot conduit par le modèle est lent (< slowSpeed × unit), c.-à-d. inactivité / recherche ; 'all' : tous les états conduits par le modèle.
// minDist (× 1,3 unit) : états LOIN du palet seulement. Près du palet (contact, poussée lente) la référence est exclue : le robot y pousse, et l'IA de base ne vise pas le but à ce moment-là
// (essai s72, référence sans cette condition : progression vers le but -0,3 m/min, poussées réussies 24 %).
export const REF_DEFAULTS = { weight: 0.1, level: 7, mode: 'slow', slowSpeed: 1.5, minDist: 4 };
export function baseCommand({ self, puck, arena, team = 0, level = REF_DEFAULTS.level }) {
  const c = aiCommand({ self: { x: self.x, z: self.z, fx: self.fx, fz: self.fz }, team, slot: 0, n: 1, role: 'chase', puck, arena, profile: aiProfile(level) });
  return [c.f, c.t];
}
