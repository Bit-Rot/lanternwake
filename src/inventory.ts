import { items, type Kind } from './content.ts';
import { findSpec, type Cell } from './finds.ts';

export type Rotation = 0 | 1 | 2 | 3;
export type Stack = { id: string; x: number; y: number; rotation: Rotation };
export type Grid = Stack[];
export type Container = 'backpack' | 'loot';
export type BackpackCapacity = 24 | 30 | 36;
export const startingBackpackCapacity = 24;
export type Grids = Record<Container, Grid>;
export type Place = { container: Container; x: number; y: number };
export type Transfer = { from: 'backpack'; to: 'loot' } | { from: 'loot'; to: 'backpack' };
type Dimensions = readonly [number, number];

export function gridSize(container: Container, capacity: BackpackCapacity = startingBackpackCapacity): Dimensions {
  return container === 'backpack' ? [capacity / 6, 6] : [6, 6];
}

export function inventoryName(id: string): string { return findSpec(id)?.name ?? items[id].name; }
export function inventoryKind(id: string): Kind { return findSpec(id)?.kind ?? items[id].kind; }
export function rotate(rotation: Rotation): Rotation { return ((rotation + 1) % 4) as Rotation; }

const footprints = new Map<string, readonly Cell[]>();
export function footprint(id: string, rotation: Rotation): readonly Cell[] {
  const key = id + '/' + rotation;
  const cached = footprints.get(key);
  if (cached) return cached;
  const resource = items[id];
  const unturned = findSpec(id)?.cells ?? Array.from({ length: resource.w * resource.h }, (_, index) =>
    [index % resource.w, Math.floor(index / resource.w)] as const);
  let cells = unturned;
  for (let turn = 0; turn < rotation; turn++) {
    const bottom = Math.max(...cells.map(([, y]) => y));
    cells = cells.map(([x, y]) => [bottom - y, x]);
  }
  const ordered = [...cells].sort(([a, b], [c, d]) => b - d || a - c);
  footprints.set(key, ordered);
  return ordered;
}

export function occupied(grid: Grid) {
  return grid.reduce((sum, stack) => sum + footprint(stack.id, stack.rotation).length, 0);
}

export function stackAt(grid: Grid, x: number, y: number): Stack | undefined {
  return grid.find(stack => footprint(stack.id, stack.rotation).some(([dx, dy]) => stack.x + dx === x && stack.y + dy === y));
}

function fits(grid: Grid, size: Dimensions, candidate: Stack, ignore?: Stack): boolean {
  const [cols, rows] = size;
  if (!Number.isInteger(candidate.x) || !Number.isInteger(candidate.y)) return false;
  return footprint(candidate.id, candidate.rotation).every(([dx, dy]) => {
    const x = candidate.x + dx, y = candidate.y + dy;
    if (x < 0 || y < 0 || x >= cols || y >= rows) return false;
    const at = stackAt(grid, x, y);
    return !at || at === ignore;
  });
}

export function canMove(grids: Grids, from: Place, to: Place, capacity: BackpackCapacity, turns?: Rotation) {
  const stack = stackAt(grids[from.container], from.x, from.y);
  if (!stack || (to.container === 'loot' && !findSpec(stack.id))) return false;
  return fits(grids[to.container], gridSize(to.container, capacity),
    { ...stack, x: to.x, y: to.y, rotation: turns ?? stack.rotation }, from.container === to.container ? stack : undefined);
}

export function move(grids: Grids, from: Place, to: Place, capacity: BackpackCapacity, turns?: Rotation): string | null {
  const source = grids[from.container];
  const stack = stackAt(source, from.x, from.y);
  if (!stack) return 'Select an item first.';
  if (to.container === 'loot' && !findSpec(stack.id)) return 'Event keys stay in your backpack.';
  if (!canMove(grids, from, to, capacity, turns)) return 'That item won’t fit there.';
  source.splice(source.indexOf(stack), 1);
  grids[to.container].push({ ...stack, x: to.x, y: to.y, rotation: turns ?? stack.rotation });
  return null;
}

export function insert(grid: Grid, container: Container, id: string, capacity?: BackpackCapacity, rotation: Rotation = 0) {
  const size = gridSize(container, capacity);
  const [cols, rows] = size;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let turns = rotation;
      for (let i = 0; i < 4; i++, turns = rotate(turns)) {
        const candidate = { id, x, y, rotation: turns };
        if (!fits(grid, size, candidate)) continue;
        grid.push(candidate);
        return true;
      }
    }
  }
  return false;
}

export function transferAll(grids: Grids, { from, to }: Transfer, capacity: BackpackCapacity) {
  const source = grids[from];
  const area = (stack: Stack) => footprint(stack.id, stack.rotation).length;
  const ordered = [...source].sort((a, b) => area(b) - area(a) || a.y - b.y || a.x - b.x);
  let moved = 0;
  let keysStayed = false;
  let ranOutOfSpace = false;
  for (const stack of ordered) {
    if (to === 'loot' && !findSpec(stack.id)) keysStayed = true;
    else if (insert(grids[to], to, stack.id, capacity, stack.rotation)) {
      moved++;
      source.splice(source.indexOf(stack), 1);
    } else ranOutOfSpace = true;
  }
  return { moved, keysStayed, ranOutOfSpace };
}

export function validGrid(input: unknown, container: Container, capacity: BackpackCapacity): input is Grid {
  if (!Array.isArray(input)) return false;
  const seen: Grid = [];
  const size = gridSize(container, capacity);
  for (const stack of input) {
    if (!stack || typeof stack.id !== 'string' || ![0, 1, 2, 3].includes(stack.rotation)) return false;
    if (!findSpec(stack.id) && (container !== 'backpack' || !Object.hasOwn(items, stack.id) ||
      items[stack.id].kind !== 'key' || seen.some(entry => entry.id === stack.id))) return false;
    if (!fits(seen, size, stack)) return false;
    seen.push(stack);
  }
  return true;
}
