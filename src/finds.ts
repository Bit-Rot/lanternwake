
import { items, type Cost, type Kind, type Outcome } from './content.ts';

export type Cell = readonly [x: number, y: number];
type Shape = { name: string; cells: readonly Cell[] };
export const shapes = [
  { name: 'Bar', cells: [[0, 0], [1, 0]] },
  { name: 'Elbow', cells: [[0, 0], [0, 1], [1, 1]] },
  { name: 'Fork', cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { name: 'Zigzag', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { name: 'Stair', cells: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]] },
  { name: 'Hook', cells: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
  { name: 'Crown', cells: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2], [2, 2]] },
  { name: 'Long Hook', cells: [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [3, 2]] },
] as const satisfies readonly Shape[];

export const difficulties = {
  early: { name: 'Early', steps: { bad: 2, okay: 5, success: 7 }, multiplier: 1, weights: [38, 32, 20, 7, 3] },
  mid: { name: 'Mid', steps: { bad: 2, okay: 7, success: 9 }, multiplier: 1.25, weights: [34, 31, 21, 9, 5] },
  hard: { name: 'Hard', steps: { bad: 2, okay: 9, success: 11 }, multiplier: 1.5, weights: [29, 30, 24, 11, 6] },
} as const satisfies Record<string, { name: string; steps: Record<Outcome, number>; multiplier: number; weights: readonly number[] }>;
export type Difficulty = keyof typeof difficulties;
export function shapeWeight(cells: number): number {
  return cells * (cells + 1) / 2;
}

type Find = {
  id: string;
  name: string;
  kind: Kind;
  cells: readonly Cell[];
  primary: string;
  rewards: Cost;
};
const catalogue = new Map<string, Find>();

export function chooseShape(difficulty: Difficulty, random: () => number, minCells = 2, rarity = { uncommon: 0, rare: 0 }) {
  const [bar, elbow, uncommon, five, six] = difficulties[difficulty].weights;
  const commonShare = 1 - (rarity.uncommon + rarity.rare) / (bar + elbow);
  const rareShare = 1 + rarity.rare / (five + six);
  const weights = [bar * commonShare, elbow * commonShare, uncommon + rarity.uncommon, five * rareShare, six * rareShare];
  let roll = random() * 100;
  const drawn = weights.findIndex(weight => (roll -= weight) < 0);
  const drawnSize = drawn === -1 ? 6 : drawn + 2;
  const size = Math.max(drawnSize, minCells);
  const options = shapes.map((shape, index) => shape.cells.length === size ? index : -1).filter(index => index !== -1);
  return options[Math.floor(random() * options.length)];
}

export function bundleId(shape: number, rewards: Cost): string {
  return 'bundle:' + shape + ':' + Object.entries(rewards).map(([id, count]) => id + '=' + count).sort().join(',');
}

function isResource(id: string): boolean {
  return Object.hasOwn(items, id) && items[id].kind !== 'key';
}

export function findSpec(id: string): Find | undefined {
  const existing = catalogue.get(id);
  if (existing) return existing;
  const [prefix, first, second, third, extra] = id.split(':');
  const slot = prefix === 'bundle' ? first : third;
  if (!/^[0-7]$/.test(slot) || extra !== undefined) return undefined;
  const shape = shapes[Number(slot)];
  const rewards: Record<string, number> = {};
  if (prefix === 'bundle' && third === undefined && second) {
    for (const entry of second.split(',')) {
      const [resource, text] = entry.split('=');
      if (!/^[a-z0-9-]+=[1-9][0-9]*$/.test(entry) || !isResource(resource) || Object.hasOwn(rewards, resource) ||
          !Number.isSafeInteger(Number(text))) return undefined;
      rewards[resource] = Number(text);
    }
  } else if (prefix === 'find' && isResource(first) && Object.hasOwn(difficulties, second)) {
    // Keep the original payout for finds already in a saved backpack or run.
    rewards[first] = Math.floor(shapeWeight(shape.cells.length) * difficulties[second as Difficulty].multiplier);
  } else return undefined;
  const ids = Object.keys(rewards);
  const primary = ids.find(resource => resource === 'cinder') ??
    ids.find(resource => !['bones', 'ashes', 'psyche'].includes(resource)) ??
    ids.find(resource => resource !== 'bones') ?? ids[0];
  const ordered = { [primary]: rewards[primary], ...rewards };
  const find = {
    id, name: items[primary].name + ' · ' + shape.name, kind: items[primary].kind,
    cells: shape.cells, primary, rewards: ordered,
  };
  catalogue.set(id, find);
  return find;
}

type FindDraft = { shape: number; weight: number; rewards: Record<string, number> };
function addReward(find: FindDraft, resource: string, amount: number) {
  if (amount) find.rewards[resource] = (find.rewards[resource] ?? 0) + amount;
}
function share(finds: FindDraft[], resource: string, amount: number) {
  if (!amount) return;
  const totalWeight = finds.reduce((total, find) => total + find.weight, 0);
  const shares = finds.map(find => ({ find, fraction: amount * find.weight / totalWeight }));
  let remainder = amount;
  for (const { find, fraction } of shares) {
    const whole = Math.floor(fraction);
    addReward(find, resource, whole);
    remainder -= whole;
  }
  shares.sort((a, b) => (b.fraction % 1) - (a.fraction % 1));
  for (const { find } of shares.slice(0, remainder)) addReward(find, resource, 1);
}

export function bundleFinds(shapeIds: number[], budget: Cost, random: () => number): string[] {
  const drafts: FindDraft[] = shapeIds.map(shape => ({ shape, weight: shapeWeight(shapes[shape].cells.length), rewards: {} }));
  // A weighted shuffle gives big finds first pick of the indivisible materials.
  const order = drafts.map(find => ({ find, roll: -Math.log(1 - random()) / find.weight }))
    .sort((a, b) => a.roll - b.roll).map(({ find }) => find);
  const boneCarriers = order.slice(0, Math.min(budget.bones, Math.round(drafts.length * 0.85)));
  const otherCarriers = order.filter(find => !boneCarriers.includes(find));
  for (const find of boneCarriers) addReward(find, 'bones', 1);
  share(boneCarriers, 'bones', budget.bones - boneCarriers.length);

  let ashes = budget.ashes;
  let psyche = budget.psyche;
  if (budget.cinder) {
    addReward(boneCarriers[0], 'cinder', budget.cinder);
    addReward(boneCarriers[0], 'ashes', 1);
    ashes--;
  }
  const materialCarriers = [...otherCarriers, ...boneCarriers];
  const materials = Object.entries(budget).filter(([id]) => !['bones', 'ashes', 'psyche', 'cinder'].includes(id));
  materials.forEach(([resource, amount], index) => addReward(materialCarriers[index % drafts.length], resource, amount));
  for (const find of otherCarriers.filter(entry => Object.keys(entry.rewards).length === 0)) {
    if (ashes) {
      addReward(find, 'ashes', 1);
      ashes--;
    } else {
      addReward(find, 'psyche', 1);
      psyche--;
    }
  }
  share(order, 'ashes', ashes);
  share(order, 'psyche', psyche);
  return drafts.map(find => bundleId(find.shape, find.rewards));
}
