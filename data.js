// Данные конфигуратора: ткани, ножки, размеры, цена и срок. Общий модуль для 3D и интерфейса.
export const FABRICS = [
  { id: 'oat',    name: 'Oat\u00a0bouclé',     code: 'B-102', color: '#DDD3C0', delta: 0,   weeks: 5, kind: 'boucle',  tone: '#D9CDB6', note: 'Looped cotton-wool bouclé. Soft and\u00a0slightly nubbly.' },
  { id: 'sage',   name: 'Sage linen',     code: 'L-310', color: '#B2BC9F', delta: 40,  weeks: 5, kind: 'linen',   tone: '#B3BFA0', note: 'Washed European linen with visible slubs.' },
  { id: 'moss',   name: 'Moss wool',      code: 'W-204', color: '#6B7A4B', delta: 80,  weeks: 5, kind: 'wool',    tone: '#7A8A57', note: 'Tight-woven wool. Takes wear and\u00a0stays crisp.' },
  { id: 'dusk',   name: 'Dusk wool',      code: 'W-221', color: '#46597A', delta: 80,  weeks: 5, kind: 'wool',    tone: '#53688C', note: 'The\u00a0same wool in\u00a0a\u00a0deep inky blue.' },
  { id: 'plum',   name: 'Plum velvet',    code: 'V-518', color: '#7A3F55', delta: 120, weeks: 5, kind: 'velvet',  tone: '#8A4A63', note: 'Cotton-blend velvet. The\u00a0colour shifts with the\u00a0light.' },
  { id: 'cognac', name: 'Cognac leather', code: 'H-730', color: '#8A4724', delta: 420, weeks: 6, kind: 'leather', tone: '#B5683A', note: 'Full-grain leather, vegetable tanned. One\u00a0extra week to\u00a0cure.' },
];
export const LEGS = [
  { id: 'oak',    name: 'Natural oak',   code: 'O-10', delta: 0,   kind: 'wood',  wood: '#C4A57C', metal: 0,   rough: .55, chip: '#C4A57C' },
  { id: 'walnut', name: 'Smoked walnut', code: 'O-24', delta: 60,  kind: 'wood',  wood: '#5C3B27', metal: 0,   rough: .5,  chip: '#5C3B27' },
  { id: 'steel',  name: 'Matte black steel', code: 'S-01', delta: 40, kind: 'metal', color: '#1B1B1D', metal: .85, rough: .5, chip: '#1B1B1D' },
  { id: 'brass',  name: 'Brushed brass', code: 'S-07', delta: 140, kind: 'metal', color: '#C9A15A', metal: 1,   rough: .32, chip: '#C9A15A' },
];
export const SIZES = [
  { id: 'compact',  name: 'Compact',  w: 70, d: 74, h: 76, base: 890,  sx: 0.88, sz: 0.95 },
  { id: 'standard', name: 'Standard', w: 80, d: 78, h: 78, base: 1090, sx: 1,    sz: 1 },
  { id: 'wide',     name: 'Wide',     w: 93, d: 82, h: 78, base: 1290, sx: 1.16, sz: 1.06 },
];
export const DEFAULT = { fabric: 'moss', legs: 'oak', size: 'standard' };
const by = (arr, id) => arr.find(x => x.id === id) || arr[0];
export const getFabric = id => by(FABRICS, id);
export const getLegs = id => by(LEGS, id);
export const getSize = id => by(SIZES, id);
export function price(cfg) {
  const s = getSize(cfg.size), f = getFabric(cfg.fabric), l = getLegs(cfg.legs);
  return { base: s.base, fabric: f.delta, legs: l.delta, total: s.base + f.delta + l.delta };
}
export function weeks(cfg) { return Math.max(getFabric(cfg.fabric).weeks, 5); }
export function shipDate(cfg, from = new Date()) {
  const d = new Date(from); d.setDate(d.getDate() + weeks(cfg) * 7);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
export const money = n => '$' + n.toLocaleString('en-US');
export function encode(cfg) { return `f=${cfg.fabric}&l=${cfg.legs}&s=${cfg.size}`; }
export function decode(str) {
  const p = new URLSearchParams(String(str || '').replace(/^#/, ''));
  const c = { ...DEFAULT };
  if (FABRICS.some(x => x.id === p.get('f'))) c.fabric = p.get('f');
  if (LEGS.some(x => x.id === p.get('l'))) c.legs = p.get('l');
  if (SIZES.some(x => x.id === p.get('s'))) c.size = p.get('s');
  return c;
}
export function orderCode(cfg) {
  const f = getFabric(cfg.fabric), l = getLegs(cfg.legs), s = getSize(cfg.size);
  return `COVE-${s.id[0].toUpperCase()}-${f.code}-${l.code}`;
}
