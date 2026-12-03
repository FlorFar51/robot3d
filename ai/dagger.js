// DAgger : le modèle pilote mon robot ; je reprends la main avec la manette dès que je bouge un stick/une gâchette ; la main revient à l'IA
// quand je lâche tout pendant `off` secondes (ou bouton Options). Logique pure : testable sous Node.
export function createTakeover({ on = 0.35, off = 1.0, enter = 0.05, neutral = 0.15 } = {}) {
  let human = false, hold = 0, quiet = 0, armed = true;
  return {
    get human() { return human; },
    get quiet() { return quiet; },          // secondes de sticks au neutre depuis la dernière action (la main revient à l'IA à `off`)
    update(dt, hc) {
      const mag = Math.max(Math.abs(hc.f), Math.abs(hc.t));
      if (!armed && mag < neutral) armed = true;             // après un retour forcé : les sticks doivent repasser au neutre avant de reprendre
      if (!human) {
        if (armed && mag >= on) { hold += dt; if (hold >= enter) { human = true; quiet = 0; hold = 0; } } else hold = 0;
      } else { quiet = mag < neutral ? quiet + dt : 0; if (quiet >= off) human = false; }
      return human;
    },
    forceModel() { human = false; hold = 0; armed = false; },
    reset() { human = false; hold = quiet = 0; armed = true; },
  };
}

// Bouton « Options » (index 9, mapping standard DualSense) : front montant sur n'importe quelle manette connectée.
export function createButtonEdge(index = 9, getPads = () => (typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : [])) {
  let was = false;
  return () => { const now = getPads().some((p) => p && p.buttons && p.buttons[index] && p.buttons[index].pressed), edge = now && !was; was = now; return edge; };
}
