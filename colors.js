// Couleurs d'équipe et « couleur d'origine » par robot (pur, sans DOM sauf applyTokens qui reçoit l'élément racine). Stockage : localStorage 'rpl.colors'.
export const DEFAULT_COLORS = { team0: '#1aa4dc', team1: '#e8553d' };   // bleu / rouge d'origine du jeu
export const PALETTE = ['#1aa4dc', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#e8553d', '#ff9f0a', '#ffd60a', '#30d158', '#64d2ff', '#f5f5f7', '#8e8e93'];
export const STORAGE_KEY = 'rpl.colors';

export const isHex = (s) => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
export const normalizeHex = (s, fallback) => (isHex(s) ? s.toLowerCase() : fallback);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
// k < 0 : assombrit (mélange avec du noir) ; k > 0 : éclaircit (mélange avec du blanc)
export const shade = (h, k) => hex(rgb(h).map((v) => (k < 0 ? v * (1 + k) : v + (255 - v) * k)));
export const luminance = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const inkFor = (h) => (luminance(h) > 0.45 ? '#111418' : '#ffffff');   // texte lisible sur la couleur
// Jetons dérivés d'une couleur d'équipe : base, plaque sombre du tableau de score, teinte claire des bandeaux, couleur du texte
export const tokens = (h) => { const dark = shade(h, -0.32); return { base: h, dark, light: shade(h, 0.55), ink: inkFor(dark) }; };

export const makeConfig = (o = {}) => ({ team0: normalizeHex(o.team0, DEFAULT_COLORS.team0), team1: normalizeHex(o.team1, DEFAULT_COLORS.team1), orig: o.orig && typeof o.orig === 'object' ? { ...o.orig } : {} });
export function load(storage) { try { return makeConfig(JSON.parse(storage.getItem(STORAGE_KEY) || '{}')); } catch { return makeConfig(); } }
export function save(storage, cfg) { try { storage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch { /* stockage indisponible */ } }
export const isOriginal = (cfg, i) => !!cfg.orig[i];
export const setOriginal = (cfg, i, on) => { if (on) cfg.orig[i] = true; else delete cfg.orig[i]; return cfg; };
export const teamColor = (cfg, team) => cfg[team === 0 ? 'team0' : 'team1'];
export const teamInt = (cfg, team) => parseInt(teamColor(cfg, team).slice(1), 16);
export const defaultInt = (team) => parseInt(DEFAULT_COLORS[team === 0 ? 'team0' : 'team1'].slice(1), 16);

// Applique les jetons à l'interface (variables CSS de l'élément racine) : tableau de score, bandeaux, pastilles.
export function applyTokens(root, cfg) {
  for (const t of [0, 1]) { const k = tokens(teamColor(cfg, t)), p = '--team' + t; root.style.setProperty(p, k.base); root.style.setProperty(p + '-dark', k.dark); root.style.setProperty(p + '-light', k.light); root.style.setProperty(p + '-ink', k.ink); }
  root.style.setProperty('--ui-blue', cfg.team0); root.style.setProperty('--ui-red', cfg.team1);
}
