// Injection de bruit DART (Laskey et al. 2017) pour l'enregistrement de démonstrations (EXPÉRIMENTAL). Pur, sans DOM.
// Le bruit perturbe la commande APPLIQUÉE au robot ; le fichier d'enregistrement garde la commande VOULUE (propre). Le robot s'écarte ainsi un peu de la trajectoire idéale
// et tu montres comment te rattraper : des démonstrations de récupération sans reprise de main (donc sans le bruit des corrections DAgger).
// Bruit d'Ornstein-Uhlenbeck (corrélé dans le temps, constante tau), indépendant sur f et t, écart-type sigma (échelle de commande [-1, 1]).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function createDartNoise({ sigma = 0.2, tau = 0.4, active = 0.1, rnd = Math.random } = {}) {
  const st = new Map(), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  return {
    sigma,
    reset(key) { key === undefined ? st.clear() : st.delete(key); },
    // cmd = commande voulue {f, t} ; retourne la commande à APPLIQUER (nouvel objet ; cmd n'est jamais modifié). Sans action du pilote (|f|,|t| < active) : aucun bruit.
    apply(key, dt, cmd) {
      if (!(sigma > 0)) return cmd;
      const s = st.get(key) || (st.set(key, { f: 0, t: 0 }), st.get(key));
      const a = Math.exp(-dt / tau), b = sigma * Math.sqrt(1 - a * a);   // processus stationnaire d'écart-type sigma
      s.f = s.f * a + b * gauss(); s.t = s.t * a + b * gauss();
      if (Math.max(Math.abs(cmd.f), Math.abs(cmd.t)) < active) return cmd;
      return { f: clamp(cmd.f + s.f, -1, 1), t: clamp(cmd.t + s.t, -1, 1) };
    },
  };
}
