// Compact voxel shapes: shared data for rendering and decoration classification.
export const TABLE = 41, END_TABLE = 42, CHAIR = 43, SOFA = 44, TV = 45, NIGHTSTAND = 46, POOL_CHAIR = 47;
export const POPPY = 48, DANDELION = 49, BLUE_ORCHID = 50, FLOWERPOT = 51;
export const POTTED_POPPY = 52, POTTED_DANDELION = 53, POTTED_ORCHID = 54;
export const FURNITURE = [TABLE, END_TABLE, CHAIR, SOFA, TV, NIGHTSTAND, POOL_CHAIR];
export const FLOWERS = [POPPY, DANDELION, BLUE_ORCHID];
export const POTS = [FLOWERPOT, POTTED_POPPY, POTTED_DANDELION, POTTED_ORCHID];
export const DECORATIONS = [...FURNITURE, ...FLOWERS, ...POTS];
export const pottedFlower = (flower: number) => ({ [POPPY]: POTTED_POPPY, [DANDELION]: POTTED_DANDELION, [BLUE_ORCHID]: POTTED_ORCHID })[flower];
export type VoxelPart = { position: [number, number, number]; size: [number, number, number]; color: string; glow?: boolean };
const wood = '#a67b4c', darkWood = '#69482f', fabric = '#527568', trim = '#d0c1a2';
const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): VoxelPart => ({ position: [x, y, z], size: [w, h, d], color });
const legs = (spread: number, height: number) => [-spread, spread].flatMap(x => [-spread, spread].map(z => box(x, height / 2, z, .1, height, .1, darkWood)));
export function decorationShape(id: number): VoxelPart[] {
  if (id === TABLE || id === END_TABLE) {
    const width = id === TABLE ? .96 : .62;
    return [box(0, .76, 0, width, .12, width, wood), ...legs(width / 2 - .1, .7)];
  }
  if (id === NIGHTSTAND) return [box(0, .36, 0, .7, .64, .62, darkWood), box(0, .73, 0, .76, .1, .68, wood), ...[.22, .5].flatMap(y => [box(0, y, .32, .61, .23, .025, wood), box(0, y, .35, .16, .035, .04, trim)])];
  if (id === CHAIR) return [...legs(.26, .43), box(0, .47, 0, .7, .12, .66, wood), box(0, .75, -.28, .7, .5, .1, darkWood), box(0, .76, -.21, .52, .3, .05, fabric)];
  if (id === SOFA) return [box(0, .2, 0, .94, .22, .8, darkWood), ...[-.21, .21].map(x => box(x, .43, .05, .4, .25, .64, fabric)), box(0, .72, -.32, .94, .5, .2, fabric), ...[-.42, .42].map(x => box(x, .5, 0, .14, .43, .8, fabric))];
  if (id === POOL_CHAIR) return [...legs(.3, .25), box(0, .35, .12, .78, .12, .72, trim), box(0, .64, -.33, .78, .54, .13, trim), ...[-.34, .34].map(x => box(x, .51, 0, .06, .06, .88, wood)), ...[-.1, .13, .36].map(z => box(0, .42, z, .66, .025, .12, '#658da2'))];
  if (id === TV) return [box(0, .06, 0, .58, .08, .32, '#262b30'), box(0, .21, 0, .1, .24, .1, '#393e43'), box(0, .62, 0, .94, .61, .14, '#20262b'), { ...box(0, .62, .077, .82, .48, .018, '#456d87'), glow: true }, ...[-.24, 0, .24].map(x => ({ ...box(x, .62, .09, .16, .36, .01, x === 0 ? '#8ead9f' : '#7d91a8'), glow: true }))];
  const pot = POTS.includes(id);
  const flower = id === POTTED_POPPY ? POPPY : id === POTTED_DANDELION ? DANDELION : id === POTTED_ORCHID ? BLUE_ORCHID : id;
  const parts = pot ? [box(0, .04, 0, .3, .08, .3, '#9c4c32'), ...[-.18, .18].flatMap(a => [box(a, .17, 0, .07, .26, .42, '#b56445'), box(0, .17, a, .29, .26, .07, '#b56445')]), box(0, .23, 0, .28, .04, .28, '#543a28')] : [];
  if (FLOWERS.includes(flower)) {
    const base = pot ? .26 : 0, top = base + .43;
    const petals = flower === POPPY ? '#e64c45' : flower === DANDELION ? '#f5d456' : '#749ddd';
    parts.push(box(0, base + .2, 0, .045, .4, .045, '#4c803e'), box(.09, base + .14, 0, .2, .04, .06, '#649449'), box(-.08, base + .25, 0, .17, .04, .06, '#649449'), box(0, top, 0, .11, .09, .11, '#f4c553'));
    for (const [x,z] of [[-.1,0],[.1,0],[0,-.1],[0,.1]]) parts.push(box(x ?? 0, top, z ?? 0, .13, .065, .13, petals));
  }
  return parts;
}
/** Set small decorations flush on furniture tops instead of floating above them. */
export function decorationOffset(id: number, below: number) {
  if (![...FLOWERS, ...POTS, TV].includes(id)) return 0;
  return below === TABLE || below === END_TABLE ? -.18 : below === NIGHTSTAND ? -.22 : 0;
}
