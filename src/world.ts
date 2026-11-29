
export type Point = { x: number; y: number };
export const spawn: Point = { x: 51, y: 69 };
export const landmarks = [
  { id: 'gate', name: 'Run Gate', description: 'Simulate an expedition', x: 56, y: 28, height: 135, width: 115, glyph: '✧', group: 'departure' },
  { id: 'ledger', name: 'Ledger', description: 'Order deliveries', x: 21, y: 37, height: 80, width: 54, glyph: '▤', group: 'supplies' },
  { id: 'cauldron', name: 'Cauldron', description: 'Perform rites and craft tools', x: 37, y: 41, height: 115, width: 99, glyph: '✶', group: 'supplies' },
  { id: 'altar', name: 'Altar', description: 'Unlock and equip sigils', x: 71, y: 37, height: 116, width: 79, glyph: '✹', group: 'loadout' },
  { id: 'garden', name: 'Garden', description: 'Plant and harvest reagents', x: 85, y: 43, height: 79, width: 103, glyph: '❧', group: 'supplies' },
  { id: 'broker', name: 'Broker', description: 'Trade and buy event keys', x: 18, y: 53, height: 133, width: 124, glyph: '✦', group: 'supplies' },
  { id: 'ivo', name: 'Ivo', description: 'Talk to the cartographer', x: 53, y: 46, height: 113, width: 46, glyph: '♥', group: 'people' },
  { id: 'vesper', name: 'Vesper', description: 'Talk to the night gardener', x: 78, y: 52, height: 113, width: 45, glyph: '♥', group: 'people' },
  { id: 'mara', name: 'Mara', description: 'Talk to the smith', x: 25, y: 65, height: 113, width: 45, glyph: '♥', group: 'people' },
  { id: 'stash', name: 'Stash', description: 'Store and retrieve materials', x: 37, y: 65, height: 81, width: 98, glyph: '▣', group: 'supplies' },
  { id: 'dice', name: 'Dice Box', description: 'Inspect and equip starter dice', x: 64, y: 60, height: 99, width: 103, glyph: '⚄', group: 'loadout' },
  { id: 'keepsakes', name: 'Keepsakes', description: 'Equip a companion’s gift', x: 74, y: 66, height: 108, width: 94, glyph: '◈', group: 'loadout' },
  { id: 'familiar', name: 'Familiar', description: 'Bond with Biscuit', x: 83, y: 72, height: 89, width: 61, glyph: '✿', group: 'supplies' },
  { id: 'decorator', name: 'Decorator', description: 'Commission outpost decorations', x: 20, y: 76, height: 83, width: 53, glyph: '✺', group: 'supplies' },
] as const;
export type Landmark = typeof landmarks[number];
export type LandmarkId = Landmark['id'];

const boundary: Point[] = [
  { x: 52, y: 25 }, { x: 61, y: 26 }, { x: 76, y: 29 }, { x: 86, y: 34 }, { x: 93, y: 45 },
  { x: 91, y: 60 }, { x: 85, y: 76 }, { x: 72, y: 88 }, { x: 51, y: 94 }, { x: 33, y: 89 },
  { x: 17, y: 81 }, { x: 9, y: 68 }, { x: 10, y: 53 }, { x: 17, y: 39 }, { x: 23, y: 31 }, { x: 37, y: 31 },
];

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, (a.y - b.y) / 1.5);
}
export function walkable(point: Point): boolean {
  let inside = false;
  for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
    const a = boundary[i], b = boundary[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside && landmarks.every(landmark => distance(point, landmark) > (landmark.id === 'gate' ? 1.9 : 1.6));
}

function clearLine(from: Point, to: Point): boolean {
  const steps = Math.max(1, Math.ceil(distance(from, to) * 2));
  return Array.from({ length: steps }, (_, index) => (index + 1) / steps).every(amount => walkable({
    x: from.x + (to.x - from.x) * amount, y: from.y + (to.y - from.y) * amount,
  }));
}

export function approach(landmark: Point, from: Point): Point | null {
  const candidates = Array.from({ length: 12 }, (_, index) => index * Math.PI / 6).map(angle => ({
    x: landmark.x + Math.cos(angle) * 3.1, y: landmark.y + Math.sin(angle) * 4.65,
  }));
  return candidates.filter(walkable).sort((a, b) => distance(from, a) - distance(from, b))[0] ?? null;
}

const step = 2.5;
const offsets = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => ({ x: x * step, y: y * step })))
  .filter(offset => offset.x || offset.y);
const nodes: Point[] = [];
for (let y = 25; y <= 95; y += step) {
  for (let x = 7.5; x <= 95; x += step) {
    const node = { x, y };
    if (walkable(node)) nodes.push(node);
  }
}
const key = (point: Point) => point.x + ',' + point.y;
const nodeByKey = new Map(nodes.map(node => [key(node), node]));
function closest(point: Point): Point | null {
  return nodes.reduce<Point | null>((best, node) => {
    if (best && distance(best, point) <= distance(node, point)) return best;
    return clearLine(point, node) ? node : best;
  }, null);
}

export function pathBetween(from: Point, to: Point): Point[] | null {
  if (!walkable(to)) return null;
  if (clearLine(from, to)) return [to];
  const start = closest(from);
  const finish = closest(to);
  if (!start || !finish) return null;

  const frontier = new Set([start]);
  const g = new Map<Point, number>([[start, 0]]);
  const parent = new Map<Point, Point>();
  const score = (point: Point) => g.get(point)! + distance(point, finish);
  while (frontier.size) {
    const current = [...frontier].reduce((best, node) => score(node) < score(best) ? node : best);
    if (current === finish) {
      const path: Point[] = [to];
      for (let node: Point | undefined = current; node; node = parent.get(node)) path.unshift(node);
      return path;
    }
    frontier.delete(current);
    for (const offset of offsets) {
      const next = nodeByKey.get(key({ x: current.x + offset.x, y: current.y + offset.y }));
      if (!next || !clearLine(current, next)) continue;
      const cost = g.get(current)! + distance(current, next);
      if (cost >= (g.get(next) ?? Infinity)) continue;
      g.set(next, cost);
      parent.set(next, current);
      frontier.add(next);
    }
  }
  return null;
}
