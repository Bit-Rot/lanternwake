
import { items, type Cost } from './content.ts';

export type Stack = { id: string; amount: number; x: number; y: number };
export type Grid = Stack[];
export const dimensions = { backpack: [10, 4], stash: [10, 12], loot: [10, 6] } as const;
export type Container = keyof typeof dimensions;

export function quantity(grid: Grid, id: string): number {
  return grid.filter(stack => stack.id === id).reduce((total, stack) => total + stack.amount, 0);
}

export function stackAt(grid: Grid, x: number, y: number): Stack | undefined {
  return grid.find(stack => {
    const item = items[stack.id];
    return x >= stack.x && x < stack.x + item.w && y >= stack.y && y < stack.y + item.h;
  });
}

function fits(grid: Grid, id: string, container: Container, x: number, y: number): boolean {
  const [cols, rows] = dimensions[container];
  const item = items[id];
  if (!Number.isInteger(x) || !Number.isInteger(y) ||
      x < 0 || y < 0 || x + item.w > cols || y + item.h > rows) return false;
  return !grid.some(stack => {
    const other = items[stack.id];
    return x < stack.x + other.w && x + item.w > stack.x &&
      y < stack.y + other.h && y + item.h > stack.y;
  });
}

function fill(grid: Grid, container: Container, id: string, amount: number): number {
  const limit = items[id].cap;
  for (const stack of grid) {
    if (stack.id !== id) continue;
    const moved = Math.min(limit - stack.amount, amount);
    stack.amount += moved;
    amount -= moved;
  }
  const [cols, rows] = dimensions[container];
  for (let y = 0; y < rows && amount > 0; y++) {
    for (let x = 0; x < cols && amount > 0; x++) {
      if (!fits(grid, id, container, x, y)) continue;
      const placed = Math.min(limit, amount);
      grid.push({ id, amount: placed, x, y });
      amount -= placed;
    }
  }
  return amount;
}

export function insert(grid: Grid, container: Container, id: string, amount: number): boolean {
  return fill(grid, container, id, amount) === 0;
}

export function spend(grid: Grid, cost: Cost): boolean {
  if (Object.entries(cost).some(([id, amount]) => quantity(grid, id) < amount)) return false;
  for (const [id, requested] of Object.entries(cost)) {
    let amount = requested;
    for (let i = grid.length - 1; i >= 0 && amount > 0; i--) {
      const stack = grid[i];
      if (stack.id !== id) continue;
      const removed = Math.min(amount, stack.amount);
      stack.amount -= removed;
      amount -= removed;
      if (stack.amount === 0) grid.splice(i, 1);
    }
  }
  return true;
}

export function trade(grid: Grid, cost: Cost, reward: Cost = {}): Grid | string {
  const next = structuredClone(grid);
  if (!spend(next, cost)) return 'Required materials must be in your backpack.';
  for (const [id, amount] of Object.entries(reward)) {
    if (items[id].kind === 'key' && quantity(next, id) > 0) return 'You already packed this key.';
    if (!insert(next, 'backpack', id, amount)) return 'There is no room for that in your backpack.';
  }
  return next;
}

export type Place = { container: Container; x: number; y: number };
export type Transfer = { from: 'backpack'; to: 'loot' | 'stash' } | { from: 'loot' | 'stash'; to: 'backpack' };

export function transferAll(grids: Record<Container, Grid>, { from, to }: Transfer) {
  const source = grids[from];
  const destination = grids[to];
  const area = (stack: Stack) => items[stack.id].w * items[stack.id].h;
  const ordered = [...source].sort((a, b) => area(b) - area(a) || a.y - b.y || a.x - b.x);
  let moved = 0;
  let keysStayed = false;
  let ranOutOfSpace = false;
  for (const stack of ordered) {
    if (!canTransfer(stack.id, to)) {
      keysStayed = true;
      continue;
    }
    const remaining = fill(destination, to, stack.id, stack.amount);
    moved += stack.amount - remaining;
    if (remaining) {
      stack.amount = remaining;
      ranOutOfSpace = true;
    } else source.splice(source.indexOf(stack), 1);
  }
  return { moved, keysStayed, ranOutOfSpace };
}

function canTransfer(id: string, to: Container): boolean {
  return to === 'backpack' || items[id].kind !== 'key';
}

export function move(grids: Record<Container, Grid>, from: Place, to: Place): string | null {
  const source = grids[from.container];
  const destination = grids[to.container];
  const stack = stackAt(source, from.x, from.y);
  if (!stack) return 'Select an item first.';
  if (!canTransfer(stack.id, to.container)) return 'Event keys stay in your backpack.';
  const other = stackAt(destination, to.x, to.y);
  if (other && other !== stack && other.id === stack.id) {
    const transferred = Math.min(stack.amount, items[stack.id].cap - other.amount);
    if (!transferred) return 'That stack is full.';
    other.amount += transferred;
    stack.amount -= transferred;
    if (!stack.amount) source.splice(source.indexOf(stack), 1);
    return null;
  }
  const withoutSource = destination.filter(entry => entry !== stack);
  if (!fits(withoutSource, stack.id, to.container, to.x, to.y)) return 'That item won’t fit there.';
  source.splice(source.indexOf(stack), 1);
  destination.push({ ...stack, x: to.x, y: to.y });
  return null;
}

export function validGrid(input: unknown, container: Container): input is Grid {
  if (!Array.isArray(input)) return false;
  const seen: Grid = [];
  for (const stack of input) {
    if (!stack || typeof stack.id !== 'string' || !Object.hasOwn(items, stack.id) ||
        !Number.isInteger(stack.amount) || stack.amount < 1 || stack.amount > items[stack.id].cap ||
        !fits(seen, stack.id, container, stack.x, stack.y)) return false;
    if (items[stack.id].kind === 'key' && (container !== 'backpack' || quantity(seen, stack.id))) return false;
    seen.push(stack);
  }
  return true;
}
