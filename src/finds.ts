
import { items, type Kind, type Outcome } from './content.ts';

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
  early: { name: 'Early', steps: { bad: 4, okay: 5, success: 7 }, multiplier: 1, weights: [38, 32, 20, 7, 3] },
  mid: { name: 'Mid', steps: { bad: 6, okay: 7, success: 9 }, multiplier: 1.25, weights: [34, 31, 21, 9, 5] },
  hard: { name: 'Hard', steps: { bad: 8, okay: 9, success: 11 }, multiplier: 1.5, weights: [29, 30, 24, 11, 6] },
} as const satisfies Record<string, { name: string; steps: Record<Outcome, number>; multiplier: number; weights: readonly number[] }>;
export type Difficulty = keyof typeof difficulties;
export function scrapYield(cells: number, difficulty: Difficulty): number {
  return Math.floor(cells * (cells + 1) / 2 * difficulties[difficulty].multiplier);
}

type Find = {
  id: string;
  name: string;
  kind: Kind;
  cells: readonly Cell[];
  resource: string;
  amount: number;
};
const catalogue = new Map<string, Find>();

export function chooseFind(resource: string, difficulty: Difficulty, random: () => number, minCells?: number) {
  let roll = random() * 100;
  const drawnSize = difficulties[difficulty].weights.findIndex(weight => (roll -= weight) < 0) + 2;
  const size = Math.max(drawnSize, minCells ?? 2);
  const options = shapes.map((shape, index) => shape.cells.length === size ? index : -1).filter(index => index !== -1);
  return findId(resource, difficulty, options[Math.floor(random() * options.length)]);
}

export function findId(resource: string, difficulty: Difficulty, shape: number): string {
  return ['find', resource, difficulty, shape].join(':');
}

export function findSpec(id: string): Find | undefined {
  const existing = catalogue.get(id);
  if (existing) return existing;
  const [prefix, resource, tier, slot, extra] = id.split(':');
  if (prefix !== 'find' || extra !== undefined || !Object.hasOwn(items, resource) || items[resource].kind === 'key' ||
      !Object.hasOwn(difficulties, tier) || !/^[0-7]$/.test(slot)) return undefined;
  const shape = shapes[Number(slot)];
  const find = {
    id, name: items[resource].name + ' · ' + shape.name, kind: items[resource].kind,
    cells: shape.cells, resource, amount: scrapYield(shape.cells.length, tier as Difficulty),
  };
  catalogue.set(id, find);
  return find;
}
