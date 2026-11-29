export type Point = { x: number; y: number };
type Vertex = readonly [number, number];
type Floor = readonly Vertex[];

export const spawn: Point = { x: 50, y: 49 };

export const rooms = [
  { id: 'plaza', name: 'Lantern Plaza', glyph: '◇', x: 50, y: 46, floor: [
    [35, 43], [39, 38], [45, 35.5], [55, 35.5], [61, 40], [64, 44],
    [63, 49], [60, 54], [54, 58.7], [49, 59], [44, 57.7], [39, 54], [36, 50],
  ] },
  { id: 'sanctum', name: 'Moon Gate Sanctum', glyph: '✧', x: 50, y: 20, floor: [
    [36, 18], [40, 14.5], [47, 13.5], [53, 13.5], [58, 14.5], [64, 18], [62, 23],
    [57, 25.1], [52, 26], [47, 26], [41, 25], [36.5, 22],
  ] },
  { id: 'market', name: 'Lantern Market', glyph: '✦', x: 18, y: 44, floor: [
    [7, 41], [10, 36], [15, 33.5], [21, 32.6], [27, 35], [28.7, 39.5],
    [29, 45], [24, 48.4], [20.5, 50.8], [14, 51], [10, 49], [7, 45],
  ] },
  { id: 'grove', name: 'Foxglove Grove', glyph: '❧', x: 83, y: 45, floor: [
    [71.5, 43], [74, 37], [78, 34], [85, 32.8], [90, 35.8], [94.6, 40],
    [94, 44], [91, 47.5], [86, 51.3], [79.5, 51.5], [75, 48], [72, 46.3],
  ] },
  { id: 'workshop', name: 'Copper Workshop', glyph: '✹', x: 50, y: 75, floor: [
    [34, 76], [37, 72], [45, 69], [56, 69], [62, 73], [65, 77],
    [61, 81], [56, 84], [49, 85], [42, 83.5], [37, 81],
  ] },
] as const satisfies readonly ({ id: string; name: string; glyph: string; floor: Floor } & Point)[];

export type RoomId = typeof rooms[number]['id'];

export const landmarks = [
  { id: 'gate', name: 'Run Gate', description: 'Simulate an expedition', x: 50, y: 15.7, height: 60, width: 70, glyph: '✧', room: 'sanctum' },
  { id: 'dice', name: 'Dice Box', description: 'Inspect and equip starter dice', x: 41, y: 21, height: 55, width: 57, glyph: '⚄', room: 'sanctum' },
  { id: 'keepsakes', name: 'Keepsakes', description: 'Equip a companion’s gift', x: 59, y: 21, height: 65, width: 56, glyph: '◈', room: 'sanctum' },
  { id: 'broker', name: 'Broker', description: 'Buy event keys and unlock more services', x: 13, y: 39.5, height: 68, width: 64, glyph: '✦', room: 'market' },
  { id: 'ledger', name: 'Ledger', description: 'Order deliveries', x: 22, y: 41.2, height: 52, width: 33, glyph: '▤', room: 'market' },
  { id: 'ivo', name: 'Ivo', description: 'Talk to the cartographer', x: 43, y: 43, height: 75, width: 30, glyph: '♥', room: 'plaza' },
  { id: 'scrapper', name: 'Scrapper', description: 'Break down finds into resources', x: 55.5, y: 50.7, height: 60, width: 58, glyph: '⚙', room: 'plaza' },
  { id: 'altar', name: 'Altar', description: 'Improve permanent run powers', x: 43, y: 52.3, height: 67, width: 43, glyph: '✹', room: 'plaza' },
  { id: 'vesper', name: 'Vesper', description: 'Talk to the night gardener', x: 78, y: 42, height: 75, width: 30, glyph: '♥', room: 'grove' },
  { id: 'garden', name: 'Garden', description: 'Plant and harvest reagents', x: 87, y: 39, height: 43, width: 57, glyph: '❧', room: 'grove' },
  { id: 'familiar', name: 'Familiar', description: 'Bond with Biscuit', x: 89, y: 46.5, height: 54, width: 37, glyph: '✿', room: 'grove' },
  { id: 'mara', name: 'Mara', description: 'Talk to the smith', x: 61, y: 76, height: 75, width: 30, glyph: '♥', room: 'workshop' },
  { id: 'cauldron', name: 'Cauldron', description: 'Unlock stations, expand your backpack, and perform rituals', x: 41.6, y: 75, height: 62, width: 53, glyph: '✶', room: 'workshop' },
  { id: 'decorator', name: 'Decorator', description: 'Commission outpost decorations', x: 53.8, y: 80, height: 51, width: 32, glyph: '✺', room: 'workshop' },
] as const satisfies readonly ({ id: string; name: string; description: string; height: number; width: number; glyph: string; room: RoomId } & Point)[];
export type Landmark = typeof landmarks[number];
export type LandmarkId = Landmark['id'];

const bridges: Floor[] = [
  [[48, 24.6], [51.75, 24.6], [51.75, 37], [48, 37]],
  [[48, 57], [51.75, 57], [51.75, 71], [48, 71]],
  [[24.4, 43], [38, 43], [38, 46.5], [24.4, 46.5]],
  [[62, 43], [76, 43], [76, 46.5], [62, 46.5]],
];

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, (a.y - b.y) / 1.5);
}
function inside(point: Point, floor: Floor): boolean {
  let result = false;
  for (let i = 0, j = floor.length - 1; i < floor.length; j = i++) {
    const [x, y] = floor[i], [otherX, otherY] = floor[j];
    if ((y > point.y) !== (otherY > point.y) && point.x < (otherX - x) * (point.y - y) / (otherY - y) + x) result = !result;
  }
  return result;
}

export function roomAt(point: Point) {
  return rooms.find(room => inside(point, room.floor));
}

export function walkable(point: Point): boolean {
  return (roomAt(point) !== undefined || bridges.some(bridge => inside(point, bridge))) &&
    landmarks.every(landmark => distance(point, landmark) > (landmark.id === 'gate' ? 1.7 : 1.15));
}
function clearLine(from: Point, to: Point): boolean {
  const steps = Math.max(1, Math.ceil(distance(from, to) * 4));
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
for (let y = 12.5; y <= 95; y += step) {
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
