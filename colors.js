// Couleurs d'équipe et « couleur d'origine » par robot. Stockage : localStorage 'rpl.colors'.
export const DEFAULT_COLORS = { team0: '#1aa4dc', team1: '#e8553d' };
export const PALETTE = ['#1aa4dc', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#e8553d', '#ff9f0a', '#ffd60a', '#30d158', '#64d2ff', '#f5f5f7', '#8e8e93'];
export const STORAGE_KEY = 'rpl.colors';
export const isHex = s => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
export const normalizeHex = (s, fallback) => isHex(s) ? s.toLowerCase() : fallback;
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16));
const hex = a => '#'+a.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
export const shade = (h,k) => hex(rgb(h).map(v=>k<0?v*(1+k):v+(255-v)*k));
export const luminance = h => { const [r,g,b]=rgb(h).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b };
export const inkFor = h => luminance(h)>.45?'#111418':'#ffffff';
export const tokens = h => {const dark=shade(h,-.32);return {base:h,dark,light:shade(h,.55),ink:inkFor(dark)}};
export const makeConfig = (o={}) => ({team0:normalizeHex(o.team0,DEFAULT_COLORS.team0),team1:normalizeHex(o.team1,DEFAULT_COLORS.team1),orig:o.orig&&typeof o.orig==='object'?{...o.orig}:{}});
export function load(storage){try{return makeConfig(JSON.parse(storage.getItem(STORAGE_KEY)||'{}'))}catch{return makeConfig()}}
export function save(storage,cfg){try{storage.setItem(STORAGE_KEY,JSON.stringify(cfg))}catch{}}
export const isOriginal=(cfg,i)=>!!cfg.orig[i];
export const setOriginal=(cfg,i,on)=>{if(on)cfg.orig[i]=true;else delete cfg.orig[i];return cfg};
export const teamColor=(cfg,team)=>cfg[team===0?'team0':'team1'];
export const teamInt=(cfg,team)=>parseInt(teamColor(cfg,team).slice(1),16);
export const defaultInt=team=>parseInt(DEFAULT_COLORS[team===0?'team0':'team1'].slice(1),16);
const COLOR_NAMES=['bleue','bleue','indigo','violette','rose','rouge','orange','jaune','verte','cyan','blanche','grise'];
export function teamColorName(cfg,team){const c=rgb(teamColor(cfg,team));let best=0,distance=Infinity;for(let i=0;i<PALETTE.length;i++){const p=rgb(PALETTE[i]),d=(c[0]-p[0])**2+(c[1]-p[1])**2+(c[2]-p[2])**2;if(d<distance){distance=d;best=i}}return COLOR_NAMES[best]}
export const teamLabel=(cfg,team)=>'Équipe '+teamColorName(cfg,team);
export function applyTokens(root,cfg){for(const t of [0,1]){const k=tokens(teamColor(cfg,t)),p='--team'+t;root.style.setProperty(p,k.base);root.style.setProperty(p+'-dark',k.dark);root.style.setProperty(p+'-light',k.light);root.style.setProperty(p+'-ink',k.ink)}root.style.setProperty('--ui-blue',cfg.team0);root.style.setProperty('--ui-red',cfg.team1)}
